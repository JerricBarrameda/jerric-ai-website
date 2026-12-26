import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

test('no rule ever hides the words of a slide', () => {
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/\.say(?![-\w])|\.problem|\.does/.test(selector)) assert.doesNotMatch(body, /display:\s*none|clip-path|visibility|width:\s*1px/, selector.trim());
  }
});

test('pictures are cropped, never squashed', () => {
  const [, body] = css.match(/\.shot img \{([^}]*)\}/);
  assert.match(body, /object-fit: cover/);
});
