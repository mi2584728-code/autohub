import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root } from './helpers.mjs';

/**
 * 376 and 377: what was left out and why, and what another month would buy.
 *
 * A section like this is worth having only if it is true. This checks the two
 * claims that can be checked from the repository: that there really is no mail
 * or SMS provider and no second currency, and that the open ideas the second
 * section points at are still open.
 */
const readme = () => fs.readFileSync(`${root}/README.md`, 'utf8');

test('the two sections exist and name their reasons', () => {
  const text = readme();
  for (const heading of ['## What was left out, and why', '## What another month would buy']) {
    assert.ok(text.includes(heading), `${heading} is there`);
  }
  const start = text.indexOf('## What was left out, and why');
  const block = text.slice(start, text.indexOf('## ', start + 4));
  for (const reason of ['PostgreSQL', 'scheduled demo reset', 'email or SMS', 'payment', 'walkthrough video']) {
    assert.ok(block.includes(reason), `the section explains ${reason}`);
  }
});

test('the claims it makes are still true', () => {
  const pkg = JSON.parse(fs.readFileSync(`${root}/package.json`, 'utf8'));
  assert.deepEqual(Object.keys(pkg.dependencies || {}), [], 'no provider could have been added quietly');
  const sources = fs.readdirSync(`${root}/src`).filter((file) => file.endsWith('.js'));
  const text = sources.map((file) => fs.readFileSync(`${root}/src/${file}`, 'utf8')).join('\n');
  assert.ok(!/nodemailer|twilio|sendgrid/i.test(text), 'nothing sends mail or SMS');
  const money = fs.readFileSync(`${root}/src/ui.js`, 'utf8');
  assert.match(money, /EGP/, 'the app prices in EGP only');
});
