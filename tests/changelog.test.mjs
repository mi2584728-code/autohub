import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { root } from './helpers.mjs';

/**
 * Idea 78: a short changelog, one entry per round.
 *
 * The point of a changelog here is that a reader can see what each round was
 * for without reading ninety-eight commit subjects. These tests keep it from
 * rotting into a file nobody updated: it has to name every round, say where its
 * history came from, and stay short.
 */

const changelog = fs.readFileSync(nodePath.join(root, 'CHANGELOG.md'), 'utf8');

test('every round has an entry', () => {
  const rounds = [...changelog.matchAll(/^## Round (\d+)/gm)].map((match) => Number(match[1]));
  assert.deepEqual(rounds, [3, 2, 1], 'the changelog should carry rounds 3, 2 and 1, newest first');
  for (const round of rounds) {
    const start = changelog.indexOf(`## Round ${round}`);
    const body = changelog.slice(start, changelog.indexOf('\n## Round', start + 1) > -1 ? changelog.indexOf('\n## Round', start + 1) : undefined);
    assert.ok(body.length > 300, `round ${round} says almost nothing`);
  }
});

test('it says where the history comes from', () => {
  assert.match(changelog, /history starts on 13 December 2026/, 'the gap between the rounds and the commits must be stated');
});

test('it stays short enough to read', () => {
  assert.ok(changelog.split('\n').length < 160, `the changelog is ${changelog.split('\n').length} lines; a round should be a page, not a novel`);
});

test('the walkthrough video is linked, and the README does not invent its length', () => {
  const readme = fs.readFileSync(nodePath.join(root, 'README.md'), 'utf8');
  const video = nodePath.join(root, 'docs', 'walkthrough.mp4');
  assert.ok(fs.existsSync(video), 'docs/walkthrough.mp4 is missing');
  assert.ok(fs.statSync(video).size > 300000, 'the recording looks too small to be the walkthrough');
  assert.match(readme, /\[`docs\/walkthrough\.mp4`\]\(docs\/walkthrough\.mp4\)/, 'the README should link the recording');

  // Measured with ffprobe on 14 December 2026: 57.2 seconds. The README said 65,
  // which is the kind of number a reader checks and then distrusts everything else.
  const stated = /(\d+)-second recording/.exec(readme);
  assert.ok(stated, 'the README should say how long the recording is');
  assert.equal(Number(stated[1]), 57, 'the stated length no longer matches the file (it is 57 seconds)');
});

test('the newest round carries the state a reader can check', () => {
  assert.match(changelog, /127 tests/, 'the round should say what the gate was at the end');
  assert.match(changelog, /autohub-f1p8|live demo/, 'and that the demo is live');
});
