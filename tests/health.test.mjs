import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client } from './helpers.mjs';

/**
 * Idea 75: a health check that reports the database, not only the process.
 *
 * A monitor that only asks "did the port answer" cannot tell a working showroom
 * from a service whose database is locked. This one reads the database and
 * answers 503 when it cannot.
 */

test('health reports the database it can actually read', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);

  const response = await browser.request('/health');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') || '', /application\/json/);
  const body = await response.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.database.ok, true);
  assert.ok(body.database.cars > 1000, `cars looks wrong: ${body.database.cars}`);
  assert.ok(body.database.staff > 0, 'staff count must be there');
  assert.ok(typeof body.database.latencyMs === 'number');
  assert.ok(body.uptimeSeconds >= 0);
});

test('health says 503 when the database cannot be read', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);

  // A missing table is what a broken database looks like from the route's side:
  // closing the handle would break the request pipeline before the route runs.
  app.db.exec('PRAGMA foreign_keys = OFF');
  app.db.exec('DROP TABLE Car');
  const response = await browser.request('/health');
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.equal(body.status, 'degraded');
  assert.equal(body.database.ok, false);
  assert.doesNotMatch(JSON.stringify(body), /SQLITE|stack|at Object\./, 'no internals on a public endpoint');
});

test('the health check is cheap enough to poll', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/health');
  const started = Date.now();
  for (let i = 0; i < 5; i += 1) await browser.request('/health');
  const each = (Date.now() - started) / 5;
  assert.ok(each < 200, `five health checks averaged ${Math.round(each)}ms each`);
});
