import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boardView } from '../scene/camera.js';

const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

test('no rule ever hides the problem or the stack of a slide', () => {
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/\.say(?![-\w])|\.problem|\.stack/.test(selector)) assert.doesNotMatch(body, /display:\s*none|clip-path|visibility|width:\s*1px/, selector.trim());
  }
});

test('the whole drawing shows, never cropped or squashed', () => {
  const [, body] = css.match(/\.diagram img \{([^}]*)\}/);
  assert.match(body, /object-fit: contain/);
});

test('the board and the page switch to upright drawings on the same screens', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const media = new Set([...html.matchAll(/<source media="([^"]+)"/g)].map(m => m[1]));
  assert.equal(media.size, 1);
  assert.ok(css.includes(`@media ${[...media][0]} {\n  .diagram { aspect-ratio: 360 / 480;`));
  const shape = (width, height) => { const b = boardView({ width, height, top: 80, words: 100 }); return b.width / b.height; };
  assert.ok(shape(390, 844) < 1 && shape(768, 1024) < 1.2, 'upright');
  assert.ok(shape(1280, 800) > 2, 'wide');
});
