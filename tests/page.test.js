import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const IDS = ['platform', 'scorecard', 'mcp', 'hub', 'onboarding'];
const slides = [...html.matchAll(/<article class="slide" data-id="([^"]+)">([\s\S]*?)<\/article>/g)];

test('five slides in order', () => assert.deepEqual(slides.map(s => s[1]), IDS));

test('every slide has its words, its stack and its count', () => {
  slides.forEach(([, id, body], i) => {
    for (const part of [/<h3>/, /<p class="problem">/, /<p class="what">/, /<p class="stack">/, /<figure[\s>]/]) assert.match(body, part, `${id} is missing ${part}`);
    assert.match(body, new RegExp(`<p class="count">${i + 1} of 5</p>`), id);
    assert.doesNotMatch(body, /Sample data/, id);
  });
});

test('every slide shows its diagram, with an upright version and a full description', () => {
  for (const [, id, body] of slides) {
    const [, alt] = body.match(new RegExp(`<img src="/assets/diagrams/${id}\\.svg" width="1320" height="600" loading="lazy" decoding="async" alt="([^"]+)"`)) ?? [];
    assert.ok(body.includes(`srcset="/assets/diagrams/${id}-phone.svg" width="360" height="480">`), id);
    assert.ok(alt?.length > 300 && /Decision 1:.*Decision 2:/.test(alt), `${id}: alt`);
    for (const [file, box] of [[id, '0 0 1320 600'], [`${id}-phone`, '0 0 360 480']]) {
      assert.ok(readFileSync(new URL(`../assets/diagrams/${file}.svg`, import.meta.url), 'utf8').includes(`viewBox="${box}"`), file);
    }
  }
});

test('the hub says it is in staging and credits the teammate, in words and in the drawing', () => {
  const [, , body] = slides.find(s => s[1] === 'hub');
  assert.match(body, /in staging/);
  assert.match(body, /<p class="what">[^<]*led by a teammate/);
  for (const file of ['hub', 'hub-phone']) assert.match(readFileSync(new URL(`../assets/diagrams/${file}.svg`, import.meta.url), 'utf8'), /led by a teammate/i);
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

test('email and the résumé are in the header', () => {
  const header = html.match(/<header[\s\S]*?<\/header>/)[0];
  assert.match(header, /<a class="btn" href="mailto:connect@jerricbarrameda\.site">Email me<\/a>/);
  assert.match(header, /<a href="\/assets\/jerric-barrameda-resume\.pdf">Résumé<\/a>/);
});

test('each scene has a described still for visits without 3D, under 200KB', () => {
  const stills = [...html.matchAll(/<img class="still" src="\/(assets\/scene-\d\.jpg)"[^>]* alt="([^"]+)"/g)];
  assert.deepEqual(stills.map(m => m[1]), [1, 2, 3].map(n => `assets/scene-${n}.jpg`));
  for (const [, file, alt] of stills) {
    assert.ok(alt.length > 20, file);
    assert.ok(statSync(new URL(`../${file}`, import.meta.url)).size < 200_000, file);
  }
});
