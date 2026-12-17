import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root } from './helpers.mjs';

/**
 * 360: the English and the Arabic run guide stay in step.
 *
 * README-OFFLINE.md is the guide a person follows with no internet: Arabic first,
 * then English. The two halves drift the moment one is edited alone, so this
 * checks that each has the same number of steps, names the same files, and says
 * the same thing about what has to be installed.
 */
const text = () => fs.readFileSync(`${root}/README-OFFLINE.md`, 'utf8');

const half = (body, heading) => {
  const start = body.indexOf(heading);
  assert.ok(start >= 0, `the guide has a ${heading} half`);
  const next = body.indexOf('\n## ', start + heading.length);
  return body.slice(start, next < 0 ? body.length : next);
};

test('both halves of the offline guide are there', () => {
  const body = text();
  assert.ok(half(body, '## العربية').length > 200, 'the Arabic half has its steps');
  assert.ok(half(body, '## English').length > 200, 'and so does the English one');
});

test('the two halves name the same files and the same version of Node', () => {
  const body = text();
  const arabic = half(body, '## العربية');
  const english = half(body, '## English');
  for (const name of ['autohub-source.zip', 'START-AutoHub.bat', 'start-autohub.command', 'start-autohub.sh']) {
    assert.ok(arabic.includes(name), `the Arabic half names ${name}`);
    assert.ok(english.includes(name), `the English half names ${name}`);
  }
  for (const part of [arabic, english]) {
    assert.match(part, /22\.13/, 'both halves ask for the same Node version');
  }
});

test('both halves count the same number of numbered steps', () => {
  const body = text();
  const count = (part) => (part.match(/^\d+\.\s/gm) || []).length;
  const arabic = count(half(body, '## العربية'));
  const english = count(half(body, '## English'));
  assert.ok(arabic > 0 && english > 0, 'both halves are numbered');
  assert.equal(arabic, english, `the halves have the same number of steps (${arabic} vs ${english})`);
});
