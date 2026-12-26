import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptive } from '../scene/quality.js';
const run = (adapt, ms, frames = 30) => Array.from({ length: frames }, () => adapt(ms)).filter(r => r !== null);

test('a phone that keeps up is left alone', () => assert.deepEqual(run(adaptive(1.5), 16.7, 300), []));
test('one long frame is not a slow phone', () => {
  const adapt = adaptive(1.5);
  assert.deepEqual([...run(adapt, 16.7, 20), ...run(adapt, 180, 1), ...run(adapt, 16.7, 9)], []);
});
test('a slow phone steps down while it helps, never under 1', () => {
  const adapt = adaptive(1.5);
  assert.deepEqual(run(adapt, 40), [1.25]);
  assert.deepEqual(run(adapt, 32), [1]);
  assert.deepEqual(run(adapt, 25, 300), []);
});
test('goes back up for good when fewer pixels do not help', () => {
  const adapt = adaptive(1.5);
  assert.deepEqual(run(adapt, 33.3), [1.25]);
  assert.deepEqual(run(adapt, 33.3), [1.5]);
  assert.deepEqual(run(adapt, 33.3, 300), []);
});
test('a plain screen has nothing to give up', () => assert.deepEqual(run(adaptive(1), 60, 300), []));
