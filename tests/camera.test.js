import test from 'node:test';
import assert from 'node:assert/strict';
import { boardView, boardScale, fitDistance, cameraAt } from '../scene/camera.js';
const view = (width, height, words = 90) => boardView({ width, height, top: 80, words });
const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);

test('fit distance', () => near(fitDistance(4, 2.25, 30, 16 / 9, 1), 4.199));
test('city view is isometric', () => {
  const c = cameraAt(0, 16 / 9, view(1600, 900));
  const d = c.position.map((v, i) => (v - c.target[i]) / c.distance);
  d.forEach(v => near(v, 0.5774, 0.001));
});
const SIZES = [[320, 568, 150], [390, 844, 130], [768, 1024, 90], [1024, 768, 90], [1280, 500, 80], [1280, 800, 80], [1920, 1080, 60]];

test('the camera ends square-on to the board, at the size boardView gives', () => {
  for (const [w, h, words] of SIZES) {
    const board = view(w, h, words);
    const { position, fov } = cameraAt(3, w / h, board);
    near(position[0], 0); near(position[1], 7.5);
    const px = h / (2 * (position[2] + 3.9) * Math.tan(fov * Math.PI / 360));
    near(board.w * px, board.width, .5); near(board.h * px, board.height, .5);
    near(boardScale(3, w / h, board), 1);
    assert.ok(boardScale(2.7, w / h, board) < 1, 'it grows on the way in');
  }
});
test('the board sits between the header and its words, and the words above the step bar', () => {
  for (const [w, h, words] of SIZES) {
    const b = view(w, h, words);
    assert.ok(b.top >= 88 && b.left > 0, `${w}x${h}`);
    assert.ok(b.top + b.height + 24 + words <= h - 54, `${w}x${h}: words reach the step bar`);
    assert.ok(b.h < 2.8 && b.w <= 4.001, `${w}x${h}: too large for the room`);
  }
});
test('the board is large: most of a phone or laptop screen wide', () => {
  assert.ok(view(390, 844, 130).width > 390 * .9);
  assert.ok(view(1280, 800, 80).width > 1280 * .95);
  assert.ok(view(1280, 500, 80).width >= 680, 'and never a sliver on a short one');
});
test('the board is centred before the HTML board fades in over it', () => {
  for (const [w, h] of [[375, 812], [1600, 900]]) for (const cam of [2.7, 2.85, 3]) near(cameraAt(cam, w / h, view(w, h)).target[0], 0, 1e-9);
});
