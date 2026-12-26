// The chat beside the agents list. The panel stays hidden unless the server says the chat is on.

export const MAX_TURNS = 8;
export const MAX_CHARS = 500;
const TIMEOUT = 45_000;
const BOOK = 'https://calendar.app.google/EJRJKYmPR8bZQxyt6';

const clip = text => text.slice(0, MAX_CHARS).replace(/[\uD800-\uDBFF]$/, ''); // never half an emoji

// The newest turns the server accepts, opening with the visitor's.
export function toSend(turns) {
  const recent = turns.slice(-MAX_TURNS);
  const first = recent.findIndex(turn => turn.role === 'user');
  return first < 0 ? [] : recent.slice(first).map(({ role, content }) => ({ role, content: clip(content) }));
}

// Retry-After is seconds or a date. Returns words that follow "try again".
export function retryText(header, now = Date.now()) {
  const value = header?.trim();
  const seconds = !value ? NaN : /^\d+$/.test(value) ? Number(value) : (Date.parse(value) - now) / 1000;
  if (!(seconds > 0)) return 'in a few minutes';
  const say = (n, unit) => `in about ${n} ${unit}${n === 1 ? '' : 's'}`;
  if (seconds < 60) return say(Math.ceil(seconds), 'second');
  if (seconds < 3600) return say(Math.ceil(seconds / 60), 'minute');
  return say(Math.ceil(seconds / 3600), 'hour');
}

export function problemText(status, retryAfter) {
  if (status === 429) return `The chat has reached its message limit. Your message is back in the box, so you can try again ${retryText(retryAfter)}.`;
  if (status === 400 || status === 413) return 'That message could not be accepted. Try a shorter one.';
  if (status === 403 || status === 503) return 'The chat is not available right now. You can still book a call or email me.';
  return 'No reply came back. Your message is back in the box, so you can send it again.';
}

function bookLink() {
  const link = document.createElement('a');
  link.href = BOOK;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Book a call';
  return link;
}

function start(panel) {
  const log = panel.querySelector('.chat-log');
  const ideas = panel.querySelector('.chat-ideas');
  const status = panel.querySelector('.chat-status');
  const form = panel.querySelector('form');
  const input = form.querySelector('textarea');
  const button = form.querySelector('button');
  const turns = [];
  let busy = false;

  const add = (className, who, text) => {
    const line = document.createElement('p');
    line.className = className;
    const name = document.createElement('span');
    name.className = 'sr';
    name.textContent = `${who}: `;
    line.append(name);
    // Strings go in as text, never as markup. The one link made is our own booking page.
    text.split(BOOK).forEach((part, i) => line.append(...(i ? [bookLink()] : []), part));
    log.append(line);
    // a long reply starts at its first line
    log.scrollTop = className === 'reply' ? line.offsetTop - log.offsetTop - 16 : log.scrollHeight;
    return line;
  };
  const say = (text, problem = false) => {
    status.classList.toggle('problem', problem);
    status.textContent = text;
  };
  const setBusy = value => {
    busy = value;
    input.readOnly = value; // not disabled: that would drop the focus
    button.setAttribute('aria-disabled', value);
  };

  async function ask(text) {
    if (busy || !text) return;
    setBusy(true);
    const line = add('you', 'You', text);
    ideas.hidden = true;
    input.value = '';
    say('Waiting for a reply');
    let problem;
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: toSend([...turns, { role: 'user', content: text }]) }),
        signal: AbortSignal.timeout(TIMEOUT),
      });
      const reply = response.ok ? (await response.json()).reply : null;
      if (typeof reply === 'string' && reply.trim()) {
        turns.push({ role: 'user', content: text }, { role: 'assistant', content: reply.trim() });
        say('');
        add('reply', 'ChatGPT', reply.trim());
      } else {
        problem = problemText(response.status, response.headers.get('Retry-After'));
      }
    } catch {
      problem = problemText();
    }
    if (problem) {
      line.remove();
      input.value = text;
      if (!turns.length) {
        // the log is about to go, and the focus may be in it
        if (document.activeElement === log) input.focus({ preventScroll: true });
        ideas.hidden = false;
      }
      say(problem, true);
    }
    setBusy(false);
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    ask(input.value.trim());
  });
  input.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    ask(input.value.trim());
  });
  ideas.addEventListener('click', e => {
    const idea = e.target.closest('button');
    if (!idea || busy) return;
    ask(idea.textContent);
    log.focus({ preventScroll: true }); // the button is gone; the message box would open a phone's keyboard
  });
}

// Showing the panel makes the page longer, so hold it where the visitor is reading.
function reveal(panel) {
  const el = [...document.querySelectorAll('main > section, footer')].find(part => part.getBoundingClientRect().bottom > innerHeight / 2);
  const top = el?.getBoundingClientRect().top;
  panel.hidden = false;
  const moved = el ? el.getBoundingClientRect().top - top : 0;
  if (moved) scrollBy({ top: moved, behavior: 'instant' });
}

async function init() {
  const panel = document.querySelector('.chat');
  if (!panel) return;
  try {
    const response = await fetch('/api/chat');
    if (!response.ok || (await response.json()).enabled !== true) return;
  } catch {
    return;
  }
  start(panel);
  reveal(panel);
}

if (typeof document !== 'undefined') init();
