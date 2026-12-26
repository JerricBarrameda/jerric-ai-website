import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const BOOK = 'https://calendar.app.google/EJRJKYmPR8bZQxyt6';
const IDS = ['performance', 'work-orders', 'labor', 'hub', 'onboarding', 'marketing', 'scorecard'];
const slides = [...html.matchAll(/<article class="slide" data-id="([^"]+)">([\s\S]*?)<\/article>/g)];

test('seven slides in order', () => assert.deepEqual(slides.map(s => s[1]), IDS));

test('every slide has its text, a figure and the sample data label', () => {
  assert.equal(slides.length, IDS.length);
  for (const [, id, body] of slides) {
    for (const part of [/<h3>/, /<p class="shows">/, /<p class="problem">/, /<p class="does">/, /<figure[\s>]/, /Sample data/]) {
      assert.match(body, part, `${id} is missing ${part}`);
    }
  }
});

test('every slide shows a real screen, with its size, a phone version and a description', () => {
  slides.forEach(([, id, body], i) => {
    const [, src, alt] = body.match(/<img src="\/(assets\/shots\/[^"]+)" width="2400" height="1143" loading="lazy" decoding="async" alt="([^"]+)"/) ?? [];
    const [, phone] = body.match(/<source media="\(max-width: 600px\)" srcset="\/(assets\/shots\/[^"]+)" width="1050" height="1635">/) ?? [];
    assert.ok(src && phone, id);
    assert.ok(alt.length > 40, `${id}: alt`);
    for (const file of [src, phone]) assert.ok(statSync(new URL(`../${file}`, import.meta.url)).size < 120_000, file);
    assert.match(body, new RegExp(`<p class="count">${i + 1} of 7</p>`), id);
  });
});

test('nothing in a slide takes focus or is hidden from assistive tech', () => {
  for (const [whole, id, body] of slides) {
    assert.doesNotMatch(body, /<a[\s>]|<button|<input|<select|tabindex/, id);
    assert.doesNotMatch(whole.slice(0, whole.indexOf('>') + 1), /aria-hidden|inert/, id);
  }
  const board = html.match(/<div class="board"[^>]*>/);
  assert.ok(board, 'no .board');
  assert.match(board[0], /id="work"/);
  assert.doesNotMatch(board[0], /aria-hidden|inert/);
});

test('story scaffolding for the 3D layer', () => {
  assert.match(html, /<canvas aria-hidden="true">/);
  assert.deepEqual([...html.matchAll(/class="caption" data-scene="(\d)"/g)].map(m => m[1]), ['1', '2', '3']);
  const steps = html.match(/<ol class="scene-steps">([\s\S]*?)<\/ol>/);
  assert.equal(steps?.[1].match(/<li><button type="button">/g)?.length, 4);
  assert.match(html, /<a class="skip-tour" href="#build"/);
  assert.match(html, /<section class="wrap" id="build"/);
  assert.equal([...html.matchAll(/id="work"/g)].length, 1);
});

test('booking link is in the header', () => {
  assert.ok(html.match(/<header[\s\S]*?<\/header>/)[0].includes(`href="${BOOK}"`));
});

test('each scene has a described still for visits without 3D, under 200KB', () => {
  const stills = [...html.matchAll(/<img class="still" src="\/(assets\/scene-\d\.jpg)"[^>]* alt="([^"]+)"/g)];
  assert.deepEqual(stills.map(m => m[1]), [1, 2, 3].map(n => `assets/scene-${n}.jpg`));
  for (const [, file, alt] of stills) {
    assert.ok(alt.length > 20, file);
    assert.ok(statSync(new URL(`../${file}`, import.meta.url)).size < 200_000, file);
  }
});
