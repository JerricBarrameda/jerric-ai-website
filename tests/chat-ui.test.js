import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toSend, retryText, problemText } from '../chat.js';

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const html = read('index.html');
const turn = (role, content) => ({ role, content });

test('at most eight turns are sent, opening with the visitor, each within 500 characters', () => {
  const long = Array.from({ length: 11 }, (_, i) => turn(i % 2 ? 'assistant' : 'user', `${i}`.padEnd(900, 'x')));
  const sent = toSend(long);
  assert.equal(sent.length, 7);
  assert.equal(sent[0].role, 'user');
  assert.deepEqual(sent.at(-1).content.slice(0, 2), '10');
  assert.ok(sent.every(t => t.content.length === 500));
  assert.equal(toSend([turn('user', `${'x'.repeat(499)}😀`)])[0].content, 'x'.repeat(499));
  assert.deepEqual(toSend([]), []);
});

test('Retry-After reads as seconds, minutes, hours or a date', () => {
  assert.equal(retryText('1'), 'in about 1 second');
  assert.equal(retryText('59'), 'in about 59 seconds');
  assert.equal(retryText('61'), 'in about 2 minutes');
  assert.equal(retryText('7200'), 'in about 2 hours');
  assert.equal(retryText('Sat, 26 Dec 2026 10:05:00 GMT', Date.parse('2026-12-26T10:00:00Z')), 'in about 5 minutes');
  for (const none of [null, '', '0', 'soon']) assert.equal(retryText(none), 'in a few minutes');
});

test('every failure has its own plain words', () => {
  assert.match(problemText(429, '120'), /message limit.*in about 2 minutes/);
  assert.match(problemText(413), /shorter/);
  assert.match(problemText(503), /not available/);
  assert.match(problemText(502), /send it again/);
  assert.match(problemText(), /send it again/);
});

test('the agents always show, the chat starts hidden and says where messages go', () => {
  const list = html.match(/<ul class="agent-list">([\s\S]*?)<\/ul>/)[1];
  assert.equal(list.match(/<li>/g).length, 6);
  assert.equal(list.match(/<p class="where">/g).length, 6);
  const chat = html.match(/<section class="chat"[^>]*>/)[0];
  assert.match(chat, / hidden/);
  assert.match(html, /Replies come from ChatGPT and may be wrong\. Messages are sent to OpenAI\./);
  assert.match(html, /<label for="chat-input">/);
  assert.match(html, /<textarea id="chat-input"[^>]*maxlength="500"/);
  assert.doesNotMatch(read('chat.js'), /innerHTML|insertAdjacentHTML|outerHTML/);
});
