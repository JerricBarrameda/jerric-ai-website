import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { readingMinutes, slugify, neighbours, readProgress } from '../site.js';
import { slideAfter } from '../scene/carousel.js';

const root = new URL('../', import.meta.url);
const pages = readdirSync(root).filter(f => f.endsWith('.html')).map(f => [f, readFileSync(new URL(f, root), 'utf8')]);

test('reading time is at least a minute, at 220 words a minute', () => {
  assert.equal(readingMinutes(0), 1);
  assert.equal(readingMinutes(220), 1);
  assert.equal(readingMinutes(329), 1);
  assert.equal(readingMinutes(330), 2);
  assert.equal(readingMinutes(1159), 5);
});

test('heading ids are readable and never repeat', () => {
  const taken = new Set(['main']);
  assert.equal(slugify('1. Separate privileges, so it can’t do damage', taken), '1-separate-privileges-so-it-cant-do-damage');
  assert.equal(slugify('What next?', taken), 'what-next');
  assert.equal(slugify('What next?', taken), 'what-next-2');
  assert.equal(slugify('Main', taken), 'main-2');
  assert.equal(slugify('???', taken), 'section');
});

test('previous is the older post and next the newer, from a newest-first list', () => {
  const list = ['c', 'b', 'a'];
  assert.deepEqual(neighbours(list, 'b'), { previous: 'a', next: 'c' });
  assert.deepEqual(neighbours(list, 'c'), { previous: 'b', next: undefined });
  assert.deepEqual(neighbours(list, 'a'), { previous: undefined, next: 'b' });
  assert.deepEqual(neighbours(list, 'x'), { previous: undefined, next: undefined });
});

test('reading progress runs from the top of the article to its last screen', () => {
  assert.equal(readProgress(200, 3000, 800), 0);
  assert.equal(readProgress(-1100, 3000, 800), .5);
  assert.equal(readProgress(-2200, 3000, 800), 1);
  assert.equal(readProgress(-9000, 3000, 800), 1);
  assert.equal(readProgress(10, 500, 800), 0);
  assert.equal(readProgress(-10, 500, 800), 1);
});

test('arrow keys move one slide and stop at the ends', () => {
  assert.equal(slideAfter(0, 1), 1);
  assert.equal(slideAfter(3.4, -1), 2);
  assert.equal(slideAfter(0, -1), 0);
  assert.equal(slideAfter(4, 1), 4);
});

test('every page loads site.js, has a skip link to its main content, and a menu button before the nav', () => {
  for (const [f, html] of pages) {
    assert.match(html, /<script type="module" src="\/site\.js" onerror="[^"]*no-site[^"]*"><\/script>/, f);
    assert.match(html, /<body[^>]*>\n<a class="skip" href="#main">Skip to content<\/a>/, f);
    assert.match(html, /<main id="main" tabindex="-1">/, f);
    assert.match(html, /<button class="menu" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Menu">[\s\S]*?<nav id="site-nav">/, f);
  }
});

test('the sitemap lists every page but the 404', () => {
  const map = readFileSync(new URL('sitemap.xml', root), 'utf8');
  const listed = [...map.matchAll(/<loc>https:\/\/www\.jerricbarrameda\.site\/([^<]*)<\/loc>/g)].map(m => m[1] || 'index.html');
  assert.deepEqual(listed.sort(), pages.map(([f]) => f).filter(f => f !== '404.html').sort());
});
