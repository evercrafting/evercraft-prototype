import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {ordinaryShellPlan} from '../.github/release/verify-assets.mjs';

test('production verification reads the real worker and its pinned installed assets', () => {
  const root = new URL('../', import.meta.url);
  const worker = readFileSync(new URL('sw.js', root));
  const plan = ordinaryShellPlan(worker);
  for (const key of ['sw.js', './', 'index.html', 'privacy.html']) assert.ok(plan.has(key), key);
  for (const [key, expected] of plan) {
    const file = new URL(key === './' ? 'index.html' : key, root);
    file.search = '';
    const actual = 'sha256-' + createHash('sha256').update(readFileSync(file)).digest('base64');
    assert.equal(actual, expected, key);
  }
});
