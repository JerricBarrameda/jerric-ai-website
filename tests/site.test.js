import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const pages = Object.fromEntries(readdirSync(root).filter(f => f.endsWith('.html'))
  .map(f => [f, readFileSync(new URL(f, root), 'utf8')]));
const ARTICLES = ['building-your-first-ai-agent.html', 'the-future-of-ai-automation.html',
  'the-cost-of-intelligence-optimizing-llm-spend.html', 'prompt-injection-securing-the-new-attack-surface.html'];
const CURRENT = { 'services.html': '/services.html', 'blog.html': '/blog.html', 'privacy-policy.html': '/privacy-policy.html',
  ...Object.fromEntries(ARTICLES.map(f => [f, '/blog.html'])) };

const part = (html, tag) => html.match(new RegExp(`<${tag}[ >][\\s\\S]*?</${tag}>`))?.[0];
const unmarked = s => s?.replaceAll(' aria-current="page"', '');

test('the pages this site has, including a 404', () => {
  for (const f of ['index.html', '404.html', ...Object.keys(CURRENT)]) assert.ok(pages[f], `${f} is missing`);
});

test('each page has one h1, a title, a description and the favicon', () => {
  for (const [f, html] of Object.entries(pages)) {
    assert.equal(html.match(/<h1[ >]/g)?.length, 1, `${f}: h1`);
    assert.match(html, /<title>[^<]+<\/title>/, `${f}: title`);
    assert.match(html, /<meta name="description" content="[^"]+">/, `${f}: description`);
    assert.match(html, /<link rel="icon" href="\/favicon\.svg"/, `${f}: favicon`);
  }
});

test('every page has the same header and footer', () => {
  const header = part(pages['index.html'], 'header'), footer = part(pages['index.html'], 'footer');
  for (const href of ['/#work', '/services.html', '/blog.html']) assert.ok(header.includes(`href="${href}"`), href);
  for (const [f, html] of Object.entries(pages)) {
    assert.equal(unmarked(part(html, 'header')), header, `${f}: header`);
    assert.equal(unmarked(part(html, 'footer')), footer, `${f}: footer`);
  }
});

test('the current page is marked, and only it', () => {
  for (const [f, html] of Object.entries(pages)) {
    const marked = [...html.matchAll(/<a href="([^"]+)" aria-current="page"/g)].map(m => m[1]);
    assert.deepEqual(marked, CURRENT[f] ? [CURRENT[f]] : [], f);
  }
});

test('every internal href and src resolves to a file or an id', () => {
  for (const [f, html] of Object.entries(pages)) {
    for (const [, url] of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
      // other origins, mail, and the analytics script the host serves
      if (/^(https?:|mailto:|\/_vercel\/)/.test(url)) continue;
      const [path, id] = url.split('#');
      const file = path === '' ? f : path === '/' ? 'index.html' : path.replace(/^\//, '');
      assert.ok(existsSync(new URL(file, root)), `${f}: ${url}`);
      if (id !== undefined) assert.match(pages[file] ?? '', new RegExp(`\\sid="${id}"`), `${f}: ${url}`);
    }
  }
});

test('the 404 page leads home and to booking, with root paths only', () => {
  const main = part(pages['404.html'] ?? '', 'main') ?? '';
  assert.match(main, /href="\/"/);
  assert.match(main, /href="https:\/\/calendar\.app\.google\/EJRJKYmPR8bZQxyt6"/);
  // Vercel serves this file at any depth, so a relative path would break
  assert.doesNotMatch(pages['404.html'] ?? '', /(?:href|src)="(?!\/|https?:|mailto:|#)/);
});
