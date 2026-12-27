import test from 'node:test';
import assert from 'node:assert/strict';
import { stateAt, smooth, SLIDE_SCREENS, TOTAL } from '../scene/timeline.js';
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test('camera reaches each key on its screen', () => {
  for (const s of [0, 1, 2, 3]) near(stateAt(s).cam, s);
  assert.equal(stateAt(0).scene, 1); assert.equal(stateAt(3).scene, 4);
});
test('slides are square on the board one by one', () => {
  for (let i = 0; i < 5; i++) near(stateAt(3 + i * SLIDE_SCREENS).slide, i);
  near(stateAt(3 + SLIDE_SCREENS / 2).slide, .5); near(stateAt(TOTAL).slide, 4);
});
test('moves from the first pixel, and never stands still', () => {
  const at = s => { const { cam, slide } = stateAt(s); return cam + slide; };
  assert.ok(at(20 / 844) > .02, 'opens at least as fast as the page');
  for (let s = 0; s < TOTAL - .01; s += .01) assert.ok(at(s + .01) - at(s) > .003, `stands still at ${s}`);
});
test('never rushes', () => {
  const at = s => { const { cam, slide } = stateAt(s); return cam + slide * SLIDE_SCREENS; };
  for (let s = 0; s < TOTAL - .01; s += .01) assert.ok(at(s + .01) - at(s) < .018, `rushes at ${s}`);
});
test('words are whole at their scene and never overlap the next', () => {
  for (const i of [0, 1, 2]) near(stateAt(i).captions[i], 1);
  near(stateAt(1.15).captions[1], 1);
  for (let s = 0; s < 3; s += .01) assert.ok(stateAt(s).captions.filter(v => v > 0).length <= 1, `two at ${s}`);
});
test('clamps a fling past either end', () => {
  assert.deepEqual(stateAt(99), stateAt(TOTAL));
  assert.deepEqual(stateAt(-1), stateAt(0));
  assert.deepEqual(stateAt(NaN), stateAt(0));
});
test('first frame does not replay from the start', () => {
  assert.equal(smooth(null, 5, 0.016), 5);
  const v = smooth(0, 5, 0.016); assert.ok(v > 0 && v < 5);
});
test('the follow moves in the first frame and does not depend on the frame rate', () => {
  assert.ok(smooth(0, 1, 1 / 60) > .15);
  near(smooth(smooth(0, 1, .01), 1, .01), smooth(0, 1, .02));
  assert.equal(smooth(1, 2, -.005), 1);
});
