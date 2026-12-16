import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 212: a photograph of the fault, attached to the job.
 *
 * A worn pad in a picture answers the question a customer asks at the counter,
 * and it is the workshop's own evidence for the work it charged for. The photo
 * lives on the job card, on screen - a printed sheet carries the words and the
 * figures, and a thumbnail on paper is a smudge.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

/** A one-pixel PNG, so the upload is a real image without a file on disk. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function multipart(fields, file) {
  const boundary = '----autohubtest' + Math.random().toString(16).slice(2);
  const parts = [];
  for (const [name, value] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  }
  parts.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${file.field}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`,
    ),
  );
  parts.push(file.data, Buffer.from(`\r\n--${boundary}--\r\n`));
  return { body: Buffer.concat(parts), contentType: `multipart/form-data; boundary=${boundary}` };
}

function aJob(app) {
  return app.db
    .prepare(
      `SELECT m.MaintenanceID AS id FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       WHERE c.DeletedAt IS NULL ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get();
}

test('a photo of the fault is attached to the job and shown on its card', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = aJob(app);
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  assert.match(page, /صور العيب/, 'the card offers photos of the fault');
  assert.match(page, /مفيش صور على أمر الشغل ده لسه/, 'and says there are none yet');

  const { body, contentType } = multipart({ _csrf: csrfOf(page), caption: 'Worn pad, front left' }, {
    field: 'photo',
    filename: 'fault.png',
    contentType: 'image/png',
    data: PNG,
  });
  const uploaded = await admin.request(`/staff/maintenance/${job.id}/photos`, {
    method: 'POST',
    headers: { 'content-type': contentType },
    body,
  });
  assert.ok([302, 303].includes(uploaded.status), 'the upload redirects back to the card');

  const row = app.db.prepare('SELECT Url, Caption FROM JobPhoto WHERE MaintenanceID = ?').get(job.id);
  assert.ok(row, 'the photo is recorded against the job');
  assert.ok(row.Url.startsWith('/'), 'with a local address');
  assert.equal(row.Caption, 'Worn pad, front left', 'and the caption the workshop typed');

  const after = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  assert.ok(after.includes(row.Url), 'the card shows the photo');
  assert.ok(after.includes('Worn pad, front left'), 'with its caption');
  assert.doesNotMatch(after, /مفيش صور على أمر الشغل ده لسه/, 'and no longer says there are none');
});

test('a photo can be taken off the job again', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = aJob(app);
  app.db
    .prepare('INSERT INTO JobPhoto (MaintenanceID, Url, FileName, Caption, UploadedAt) VALUES (?, ?, ?, ?, ?)')
    .run(job.id, '/uploads/none.png', null, null, new Date().toISOString());
  const photo = app.db.prepare('SELECT JobPhotoID AS id FROM JobPhoto WHERE MaintenanceID = ?').get(job.id);
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/photos/${photo.id}/remove`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page) }),
  });
  const gone = app.db.prepare('SELECT COUNT(*) AS n FROM JobPhoto WHERE MaintenanceID = ?').get(job.id).n;
  assert.equal(Number(gone), 0, 'the photo is gone from the job');
});

test('a photo that is not an image is refused', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = aJob(app);
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  const { body, contentType } = multipart({ _csrf: csrfOf(page) }, {
    field: 'photo',
    filename: 'notes.txt',
    contentType: 'text/plain',
    data: Buffer.from('not an image'),
  });
  await admin.request(`/staff/maintenance/${job.id}/photos`, {
    method: 'POST',
    headers: { 'content-type': contentType },
    body,
  });
  const count = app.db.prepare('SELECT COUNT(*) AS n FROM JobPhoto WHERE MaintenanceID = ?').get(job.id).n;
  assert.equal(Number(count), 0, 'nothing is recorded for a file that is not an image');
});

test('the customer reading their own service history sees the photo', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // A visit on the demo customer's own car, with a photo of the fault on it.
  const car = app.db.prepare('SELECT CarID AS id FROM LiveSale WHERE CustomerID = 1 ORDER BY SaleID LIMIT 1').get();
  const job = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id FROM Maintenance m WHERE m.CarID = ? ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get(car.id);
  assert.ok(job, 'the car has a visit');
  app.db
    .prepare('INSERT INTO JobPhoto (MaintenanceID, Url, FileName, Caption, UploadedAt) VALUES (?, ?, ?, ?, ?)')
    .run(job.id, '/uploads/fault.png', null, 'Worn pad', new Date().toISOString());
  // The timeline is the owner's: a visitor sees the service section without it.
  const owner = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const page = await (await owner.request(`/cars/${car.id}`)).text();
  assert.ok(page.includes('/uploads/fault.png'), 'the visit shows the photo');
  assert.match(page, /timeline-photos/, 'in the timeline');
});
