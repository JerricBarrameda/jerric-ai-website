import test from 'node:test';
import assert from 'node:assert/strict';
import { wants3D } from '../scene/support.js';
import { layout } from '../scene/city.js';
import { boardView, cameraAt } from '../scene/camera.js';

test('3D only with motion allowed, WebGL and enough height', () => {
  const ok = { reducedMotion: false, webgl: true, width: 375, height: 812 };
  assert.equal(wants3D(ok), true);
  assert.equal(wants3D({ ...ok, reducedMotion: true }), false);
  assert.equal(wants3D({ ...ok, webgl: false }), false);
  assert.equal(wants3D({ ...ok, height: 375 }), false);
  assert.equal(wants3D({ ...ok, width: 320, height: 568 }), false, 'too short a phone to read a drawing beside its words');
  assert.equal(wants3D({ ...ok, width: 1280, height: 568 }), true);
});

test('the camera never flies through a building', () => {
  for (const [aspect, lite] of [[375 / 812, true], [768 / 1024, false], [1, false], [1.6, false], [16 / 9, false], [21 / 9, false]]) {
    const { towers } = layout({ lite });
    const board = boardView({ width: 900 * aspect, height: 900, top: 80, words: 90 });
    assert.ok(towers.length > 20, 'the city is empty');
    for (let cam = 0; cam <= 3; cam += 0.01) {
      const [x, y, z] = cameraAt(cam, aspect, board).position;
      const hit = towers.find(t => Math.abs(x - t.x) < t.w / 2 + 1 && Math.abs(z - t.z) < t.d / 2 + 1 && y < t.h + 1);
      assert.equal(hit, undefined, `aspect ${aspect.toFixed(2)} cam ${cam.toFixed(2)}`);
    }
  }
});

test('nothing tall stands between the street view and the marked building', () => {
  for (const lite of [true, false]) {
    const near = layout({ lite }).towers.filter(t => t.z > 4 && Math.abs(t.x) - t.w / 2 < 7);
    assert.ok(near.every(t => t.h < 5));
  }
});
