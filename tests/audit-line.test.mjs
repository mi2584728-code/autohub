import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 171: an audit line on every edit - who, when, what changed.
 *
 * Most handlers write their own line ("Sale recorded", "Car edited"), and those
 * are the lines worth reading. This covers the floor underneath them: a request
 * that changes something and writes nothing still leaves a row with the person's
 * name on it, so an edit can never be silent because someone forgot the call.
 */

const csrfOf = (html) => (/name="_csrf" value="([^"]+)"/.exec(html) || [])[1];
const rows = (app) => app.db.prepare('SELECT * FROM ActivityLog ORDER BY LogID').all();

test('an edit that says nothing about itself still leaves a line with the name', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const before = rows(app).length;
  const token = csrfOf(await (await admin.request('/admin/settings')).text());
  await admin.request('/admin/settings', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: token, 'site.name': 'أوتو هب الجديدة' }),
  });

  const added = rows(app).slice(before);
  assert.equal(added.length, 1, 'the settings save left exactly one line');
  assert.match(added[0].Action, /\/admin\/settings/, 'the line names the address that was edited');
  assert.equal(added[0].ActorName, 'Mohamed Ibrahem', 'and the person who did it');
  assert.equal(added[0].ActorType, 'admin', 'with the role they acted as');
  assert.ok(added[0].CreatedAt, 'and when');
});

test('an edit that writes its own line does not get a second one', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const car = app.db.prepare("SELECT * FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 1").get();
  const customer = app.db.prepare('SELECT CustomerID FROM Customer ORDER BY CustomerID LIMIT 1').get();

  const before = rows(app).length;
  const token = csrfOf(await (await admin.request('/staff/sales/new')).text());
  await admin.request('/staff/sales', {
    method: 'POST',
    body: new URLSearchParams({
      _csrf: token,
      carId: String(car.CarID),
      customerId: String(customer.CustomerID),
      amount: String(Number(car.Price)),
      paymentMethod: 'Cash',
    }),
  });

  const added = rows(app).slice(before);
  assert.equal(added.length, 1, 'one sale, one line');
  assert.match(added[0].Action, /Sale recorded/, 'and it is the handler’s own line, not a generic one');
});

test('a form that is refused for a missing field changed nothing and says nothing', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const token = csrfOf(await (await admin.request('/staff/sales/new')).text());

  const before = rows(app).length;
  const response = await admin.request('/staff/sales', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: token, amount: '1000' }),
  });
  assert.ok(response.status === 303 || response.status === 400, 'the form was refused');
  assert.equal(rows(app).length, before, 'and nothing was written to the log');
});

test('reading a page is not an edit', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const before = rows(app).length;
  await admin.request('/staff/cars');
  await admin.request('/staff/reports');
  assert.equal(rows(app).length, before, 'a page view leaves no line');
});

test('the activity page shows the line to the person reading it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const token = csrfOf(await (await admin.request('/admin/settings')).text());
  await admin.request('/admin/settings', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: token, 'site.name': 'أوتو هب الجديدة' }),
  });

  const page = await (await admin.request('/staff/activity')).text();
  assert.ok(page.includes('Mohamed Ibrahem'), 'the name is on the page');
  assert.ok(page.includes('عدّل /admin/settings'), 'and so is what was edited, in Arabic');
  assert.ok(!page.includes('Edited /admin/settings'), 'with no English action left');
});
