// Small helps on every page. Everything here is added by script, or does nothing without it.

export const readingMinutes = words => Math.max(1, Math.round(words / 220));

// An id for a heading, not one of `taken`; adds it to the set.
export function slugify(text, taken) {
  const base = text.toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'section';
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  taken.add(id);
  return id;
}

// The blog lists posts newest first, so the previous (older) post is the one after.
export function neighbours(newestFirst, current) {
  const i = newestFirst.indexOf(current);
  return i < 0 ? { previous: undefined, next: undefined } : { previous: newestFirst[i + 1], next: newestFirst[i - 1] };
}

// How far through an article the reader is, 0 to 1. top is the article's, relative to the window.
export function readProgress(top, height, view) {
  if (height <= view) return top < 0 ? 1 : 0;
  return Math.min(1, Math.max(0, -top / (height - view)));
}

function make(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

function menu() {
  const header = document.querySelector('.top');
  const button = header.querySelector('.menu');
  const set = open => {
    header.classList.toggle('open', open);
    button.setAttribute('aria-expanded', open);
  };
  const isOpen = () => header.classList.contains('open');
  button.addEventListener('click', () => set(!isOpen()));
  header.querySelector('nav').addEventListener('click', e => { if (e.target.closest('a')) set(false); });
  document.addEventListener('click', e => { if (isOpen() && !header.contains(e.target)) set(false); });
  header.addEventListener('focusout', e => { if (e.relatedTarget && !header.contains(e.relatedTarget)) set(false); });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !isOpen()) return;
    set(false);
    button.focus();
  });
  matchMedia('(max-width: 800px)').addEventListener('change', () => set(false));
}

const announcer = () => document.querySelector('.announce')
  ?? document.body.appendChild(make('p', { className: 'announce sr', role: 'status' }));

// A button that copies text and says so for a moment.
function copyButton(label, text) {
  const button = make('button', { type: 'button', className: 'tool copy', textContent: label });
  const status = announcer();
  let timer;
  button.addEventListener('click', async () => {
    let said = 'Copied';
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      said = 'Could not copy';
    }
    button.style.minWidth ||= `${button.offsetWidth}px`; // no jump when the words change
    button.textContent = status.textContent = said;
    clearTimeout(timer);
    timer = setTimeout(() => { button.textContent = label; status.textContent = ''; }, 2000);
  });
  return button;
}

function copyEmail() {
  if (!navigator.clipboard) return;
  for (const link of document.querySelectorAll('footer a[href^="mailto:"], .close .actions .text[href^="mailto:"]')) {
    link.after(copyButton('Copy email', link.getAttribute('href').slice('mailto:'.length)));
  }
}

function backToTop() {
  const button = make('button', { type: 'button', className: 'to-top' });
  button.setAttribute('aria-label', 'Back to top');
  button.innerHTML = '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 16V4M5 9l5-5 5 5"/></svg>';
  document.body.append(button);
  const story = document.querySelector('.story');
  const show = () => {
    const box = button.getBoundingClientRect();
    // never over the home story's slides, nor over a button or link near the end of the page
    const covers = el => {
      const b = el.getBoundingClientRect();
      return b.right > box.left && b.left < box.right && b.bottom > box.top && b.top < box.bottom;
    };
    const shown = scrollY > innerHeight
      && !(story && story.getBoundingClientRect().bottom > box.top)
      && ![...document.querySelectorAll('main .btn, main .tool, main .chat, main .pager a, footer a, footer .tool')].some(covers);
    button.classList.toggle('shown', shown);
  };
  button.addEventListener('click', () => {
    document.querySelector('main').focus({ preventScroll: true });
    scrollTo({ top: 0 }); // smooth from the stylesheet, unless motion is reduced
  });
  addEventListener('scroll', show, { passive: true });
  addEventListener('resize', show);
  show();
}

function contents(article, after) {
  const headings = [...article.querySelectorAll('h2, h3')];
  if (headings.length < 3) return;
  const taken = new Set([...document.querySelectorAll('[id]')].map(el => el.id));
  const list = make('ul');
  for (const heading of headings) {
    heading.id ||= slugify(heading.textContent, taken);
    list.append(make('li', { className: heading.localName }, make('a', { href: `#${heading.id}`, textContent: heading.textContent })));
  }
  const details = make('details', { className: 'toc', open: matchMedia('(min-width: 801px)').matches },
    make('summary', { textContent: 'Contents' }), list);
  after.after(details);
  // a link straight to a section was followed before the ids existed
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
}

function progressBar(article) {
  const bar = make('div', { className: 'read-bar' });
  bar.setAttribute('aria-hidden', 'true');
  document.body.append(bar);
  const set = () => {
    const box = article.getBoundingClientRect();
    bar.style.scale = `${readProgress(box.top, box.height, innerHeight)} 1`;
  };
  addEventListener('scroll', set, { passive: true });
  new ResizeObserver(set).observe(article);
}

// Previous and next come from the blog page, so a new post only has to be listed there.
async function pager(article) {
  let posts;
  try {
    const response = await fetch('/blog.html');
    if (!response.ok) return;
    const page = new DOMParser().parseFromString(await response.text(), 'text/html');
    posts = [...page.querySelectorAll('.posts h2 a')].map(a => ({ path: a.getAttribute('href'), title: a.textContent }));
  } catch {
    return;
  }
  // a host may serve the post without its .html
  const bare = path => path.replace(/\.html$/, '');
  const { previous, next } = neighbours(posts.map(p => bare(p.path)), bare(location.pathname));
  const link = (path, label, rel) => {
    const post = posts.find(p => bare(p.path) === path);
    return post && make('a', { href: post.path, rel, className: rel }, make('span', { textContent: label }), post.title);
  };
  const links = [link(previous, 'Previous article', 'prev'), link(next, 'Next article', 'next')].filter(Boolean);
  if (!links.length) return;
  const nav = make('nav', { className: 'pager' }, ...links);
  nav.setAttribute('aria-label', 'More articles');
  article.append(nav);
}

function articles() {
  const article = document.querySelector('article.post');
  const meta = article?.querySelector('.meta');
  if (!meta) return; // the privacy policy is not an article
  const back = article.querySelector('a[href="/blog.html"]')?.parentElement;
  const text = [...article.children].filter(el => el !== meta && el !== back).map(el => el.textContent).join(' ');
  meta.append(` · ${readingMinutes(text.split(/\s+/).filter(Boolean).length)}\u00a0min\u00a0read`);
  if (back && navigator.clipboard) {
    back.classList.add('post-tools');
    back.append(copyButton('Copy link', document.querySelector('link[rel="canonical"]')?.href ?? location.href));
  }
  contents(article, meta);
  progressBar(article);
  pager(article);
}

if (typeof document !== 'undefined') {
  menu();
  copyEmail();
  articles();
  backToTop();
}
