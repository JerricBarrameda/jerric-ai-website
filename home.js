import { stateAt, smooth, SLIDE_SCREENS, TOTAL } from './scene/timeline.js';
import { boardScale, boardView, cameraAt, centred } from './scene/camera.js';
import { wants3D } from './scene/support.js';
import { adaptive } from './scene/quality.js';
import { slideAfter } from './scene/carousel.js';

// The page reads as ordinary stacked sections. When 3D is possible, body gets .scrolly: the story pins one
// stage and the scroll position drives the camera from the city to the whiteboard.
const WORK = 3; // screens of scroll to the whiteboard
const PLACE = 'story-place';
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

const story = document.querySelector('.story');
const stage = story.querySelector('.stage');
const canvas = story.querySelector('canvas');
const board = story.querySelector('.board');
const slides = [...board.querySelectorAll('.slide')];
const figures = slides.map(slide => slide.querySelector('figure'));
const says = slides.map(slide => slide.querySelector('.say'));
const drawings = slides.map(slide => slide.querySelector('img'));
const header = document.querySelector('.top');
const captions = [...story.querySelectorAll('.caption')];
const steps = [...story.querySelectorAll('.scene-steps li')];
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const mouse = matchMedia('(hover: hover) and (pointer: fine)');

// ?shot=1, 2 or 3 holds one camera view with no text over it, for taking the stills in assets/
const SHOT = { 1: 0, 2: 1, 3: 2 }[new URLSearchParams(location.search).get('shot')] ?? null;
document.body.classList.toggle('shot', SHOT !== null);

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const mix = (list, at) => {
  const i = Math.min(Math.floor(at), list.length - 2);
  return list[i] + (list[i + 1] - list[i]) * (at - i);
};

const anchor = document.createElement('div');
anchor.className = 'work-anchor';
anchor.style.top = `${WORK * 100}svh`;

let world = null;
let view = null; // the whiteboard on this screen, from boardView
let loading = false;
let lost = false;
let on = false;
let seen = true;
let frame = 0;
let last = 0;
let s = null;
let clock = 0;
let drawn = 0; // when the scene was last rendered
let wasSettled = false;
let paintedAt = null; // the scroll position the page last showed
const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

// The small viewport height: unlike innerHeight it ignores the phone toolbar and pinch zoom.
const probe = document.createElement('div');
probe.style.cssText = 'position: fixed; top: 0; width: 0; height: 100svh; visibility: hidden; pointer-events: none';
document.body.append(probe);

// Has the visitor touched the page yet? Tells their own scrolling from the browser restoring a position.
let touched = false;
for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) {
  addEventListener(type, () => { touched = true; }, { once: true, passive: true });
}

const allowed = () => !lost && wants3D({
  reducedMotion: reduced.matches,
  webgl: 'WebGL2RenderingContext' in window,
  width: root.clientWidth,
  height: probe.offsetHeight,
});
const scrolled = () => SHOT ?? clamp(-story.getBoundingClientRect().top / stage.clientHeight, 0, TOTAL);
const jump = top => scrollTo({ top, behavior: 'instant' });

async function load() {
  const THREE = await import(THREE_URL);
  const [{ buildCity }, { buildOffice }] = await Promise.all([import('./scene/city.js'), import('./scene/office.js')]);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const lite = root.clientWidth < 760;
  const ratio = Math.min(devicePixelRatio, lite ? 1.5 : 2);
  renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // the light never moves, so shadows are drawn once
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(12, 1, 1, 500);
  const haze = [new THREE.Color('#151b1b'), new THREE.Color('#34474a')]; // over the city, at street level
  scene.fog = new THREE.Fog(haze[0].clone(), 1, 100);

  // dusk sky; the horizon is the fog color, so the ground runs into it without a seam
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    uniforms: { haze: { value: scene.fog.color }, warm: { value: new THREE.Color('#8a6a48') }, top: { value: new THREE.Color('#131a1c') } },
    vertexShader: 'varying float h; void main() { h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform vec3 haze, warm, top;
      varying float h;
      void main() {
        vec3 c = mix(haze, warm, .55 * smoothstep(.0, .1, h) * (1. - smoothstep(.1, .3, h)));
        gl_FragColor = vec4(mix(c, top, smoothstep(.08, .42, h)), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);

  scene.add(new THREE.HemisphereLight('#c3d6dc', '#5d6462', 2.7));
  const sun = new THREE.DirectionalLight('#ffd6a6', 2.8);
  sun.position.set(-48, 62, 66);
  sun.castShadow = true;
  const reach = lite ? 50 : 75;
  sun.shadow.mapSize.setScalar(lite ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 260 });
  sun.shadow.normalBias = lite ? .16 : .12;
  scene.add(sun);

  const city = buildCity(THREE, { lite });
  const office = buildOffice(THREE, { lite });
  scene.add(city.group, office.group);
  return { renderer, scene, camera, sky, haze, city, office, lite, adapt: adaptive(ratio) };
}

// Where the subject sits, as a share of the screen away from the middle, for each camera key.
// It leaves room for the caption, and ends where boardView puts the board so the HTML lines up with it.
// Upright screens have the words on top, so the subject goes to the middle of what is left under them.
let below = [0, 0, 0];
const shiftAt = (cam, w, h) => {
  if (w / h < .8) return [0, cam > 2 ? mix([below[2], view.shift], centred(cam - 2)) : mix(below, cam)];
  const side = w <= 800 || w / h <= 1.15 ? .26 : .17; // narrow windows need more of their width for the words
  return [mix([side, side, .1, 0], cam), mix([.02, .04, 0, view.shift], cam)];
};

function fitCaptions(h) {
  below = captions.map((caption, i) => {
    const last = [...caption.children].findLast(el => el.offsetHeight);
    const words = last.offsetTop + last.offsetHeight;
    caption.style.setProperty('--words', `${words}px`); // how far down the ground behind them goes
    const rise = i ? 0 : .03; // the building stands above the point the first camera looks at
    return clamp((words + h - 48) / 2 / h - .5 + rise, 0, .3);
  });
}

function place(cam) {
  const { camera, scene, sky, haze } = world;
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  const { position, target, fov, distance } = cameraAt(cam, w / h, view);

  // a slow drift and a little pointer parallax, both gone by the time the board fills the screen
  const loose = clamp(1 - cam / 2.4);
  const swing = loose * (pointer.x * .1 + Math.sin(clock * .16) * .022);
  const lift = loose * distance * (pointer.y * -.05);
  const dx = position[0] - target[0];
  const dz = position[2] - target[2];
  camera.position.set(
    target[0] + dx * Math.cos(swing) + dz * Math.sin(swing),
    position[1] + lift,
    target[2] + dz * Math.cos(swing) - dx * Math.sin(swing),
  );
  camera.lookAt(...target);
  camera.fov = fov;
  camera.aspect = w / h;
  camera.near = Math.max(.1, distance * .05);
  camera.far = distance + 500;
  const [sx, sy] = SHOT > 0 ? [0, 0] : shiftAt(cam, w, h);
  camera.setViewOffset(w, h, -sx * w, -sy * h, w, h); // also updates the projection

  scene.fog.color.lerpColors(haze[0], haze[1], clamp(cam));
  scene.fog.near = distance - 4;
  scene.fog.far = distance + 80;
  sky.position.copy(camera.position);
  sky.scale.setScalar(distance + 400);
}

// Pictures move by transform and words fade by opacity, so the browser moves finished layers and repaints nothing.
let slid = null; // the carousel position on screen
let step = 1; // a picture and the gap after it, in px
function slideTo(pos) {
  if (pos === slid) return;
  slides.forEach((slide, i) => {
    const near = Math.abs(i - pos) < 1.5; // the next one is ready before it comes in
    if (slid !== null && !near && Math.abs(i - slid) >= 1.5) return; // off the board before and after: leave it alone
    figures[i].style.transform = `translate3d(${(i - pos) * step}px, 0, 0)`;
    says[i].style.opacity = clamp(1.6 - Math.abs(i - pos) * 3.2);
    slide.classList.toggle('near', near);
  });
  slid = pos;
}

// The browser's own lazy loading does not see pictures waiting off the side of the board, so ask for them by name.
function loadDrawings(count) {
  for (const img of drawings.slice(0, count)) if (img.loading === 'lazy') img.loading = 'eager';
}

// Draw the current moment. Behind the full-size board nothing moves but the clock hands, so once a second is plenty,
// and on a phone the traffic alone gets every other frame.
let sceneShown = 0;
function paint(now, force) {
  const state = stateAt(s);
  const settled = state.cam > 3 - .004; // a few pixels of scroll: a jump to the board can land just short
  const pause = settled && wasSettled ? 1000 : world.lite && s === paintedAt ? 30 : 0;
  if (force || now - drawn >= pause) {
    drawn = now;
    place(state.cam);
    world.city.update(clock);
    world.office.update(clock, state.cam, SHOT === null ? undefined : new Date(2026, 9, 1, 17, 40));
    world.renderer.render(world.scene, world.camera);
    canvas.classList.add('ready');
  }
  wasSettled = settled;
  if (!force && s === paintedAt) return; // the page over the scene follows the scroll only
  paintedAt = s;

  captions.forEach((caption, i) => {
    const shown = state.captions[i];
    caption.style.opacity = shown;
    caption.style.translate = `0 ${(state.cam - i) * -40}px`;
    caption.inert = shown === 0;
  });
  if (state.scene !== sceneShown) steps.forEach((step, i) => {
    const current = state.scene === i + 1;
    step.classList.toggle('on', current);
    if (current) step.firstElementChild.setAttribute('aria-current', 'step');
    else step.firstElementChild.removeAttribute('aria-current');
  });
  sceneShown = state.scene;
  // until it is fully there the board must not catch clicks meant for the caption under it
  board.style.opacity = settled ? 1 : state.board;
  // on the way in it stays on the drawn board
  if (state.board > 0 && !settled) {
    const { clientWidth: w, clientHeight: h } = stage;
    const [x, y] = shiftAt(state.cam, w, h);
    board.style.transform = `translate(${x * w}px, ${(y - view.shift) * h}px) scale(${boardScale(state.cam, w / h, view)})`;
  } else board.style.transform = '';
  board.style.pointerEvents = settled ? 'auto' : 'none';
  // not inert while invisible: that would hide the project headings from screen readers
  slideTo(state.slide);
  if (state.cam > 1.5) loadDrawings(Math.ceil(state.slide) + 3);
}

function draw(now) {
  frame = 0;
  if (!on || !seen || document.hidden) return;
  const took = now - last;
  const dt = clamp(took, 0, 64) / 1000; // waking up can put `last` a moment ahead
  last = now;
  clock = SHOT === null ? clock + dt : 6;
  const goal = scrolled();
  s = smooth(s, goal, dt);
  if (Math.abs(goal - s) < 1e-4) s = goal;
  if (s !== paintedAt && !wasSettled && took < 1000) {
    const ratio = world.adapt(took);
    if (ratio) world.renderer.setPixelRatio(ratio); // clears the canvas; paint fills it in this same frame
  }
  pointer.x += (pointer.tx - pointer.x) * (1 - .03 ** dt);
  pointer.y += (pointer.ty - pointer.y) * (1 - .03 ** dt);
  paint(now, false);
  frame = requestAnimationFrame(draw);
}

function wake() {
  if (frame || !on) return;
  last = performance.now();
  frame = requestAnimationFrame(draw);
}

// The words wrap to the board's width and the board leaves room for the words, so settle the two together.
function fitBoard(width, height) {
  let words = 0;
  for (let i = 0; i < 5; i++) {
    view = boardView({ width, height, top: header.offsetHeight, words });
    for (const side of ['left', 'top', 'width', 'height']) board.style.setProperty(`--${side}`, `${view[side]}px`);
    const needed = Math.max(words, ...says.map(say => say.offsetHeight));
    if (needed === words) break;
    words = needed;
  }
  step = figures[0].offsetWidth + parseFloat(getComputedStyle(board).getPropertyValue('--gap'));
  slid = null;
}

function size() {
  if (!on) return;
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  world.renderer.setSize(w, h, false);
  fitBoard(w, h);
  world.office.fit(view);
  world.renderer.shadowMap.needsUpdate = true;
  if (spot.height && spot.height !== h) {
    const past = pastStory();
    if (past > 0) jumpPast(past);
    else jump(scrollY + story.getBoundingClientRect().top + spot.screens * h);
    spot.height = 0;
    s = null;
  }
  fitCaptions(h);
  note();
  // resizing clears the canvas, so fill it again before the browser shows it
  s ??= scrolled();
  paint(performance.now(), true);
  wake();
}

// Where the visitor is in the pinned story, in screens. Noted while the layout is steady, because by the time
// a resize is reported the story has already changed height under them.
const spot = { screens: 0, height: 0 };
function note() {
  if (!on || (spot.height && spot.height !== stage.clientHeight)) return;
  spot.height = stage.clientHeight;
  spot.screens = -story.getBoundingClientRect().top / spot.height;
}
const pastStory = () => (spot.screens - TOTAL - 1) * spot.height;
const jumpPast = px => jump(scrollY + story.getBoundingClientRect().bottom + px);

// The same places in both layouts: each caption and slide, and how many screens into the pinned story it comes.
const stops = [
  ...captions.map((el, i) => ({ el, at: i })),
  ...slides.map((el, i) => ({ el, at: WORK + i * SLIDE_SCREENS })),
];
let reading = 0; // the one being read in the stacked page
let readingWidth = innerWidth;
function noteStacked() {
  if (on || innerWidth !== readingWidth) return; // mid-rotation the old place is the right one
  reading = Math.max(0, stops.findLastIndex(({ el }) => el.getBoundingClientRect().top < innerHeight / 2));
}

// Turning the story on or off changes the page height, so keep the visitor at the same content.
function enter() {
  if (on) return;
  const past = -story.getBoundingClientRect().bottom;
  const stop = reading;
  on = true;
  document.body.classList.add('scrolly');
  story.style.setProperty('--screens', TOTAL + 1);
  board.removeAttribute('id');
  anchor.id = 'work';
  story.append(anchor);
  s = null;
  spot.height = 0;
  if (past > 0) jumpPast(past);
  else if (scrollY > 0) jump(stops[stop].at * stage.clientHeight);
  size();
}

function leave() {
  if (!on) return;
  const past = pastStory();
  const stop = stops.findLast(({ at }) => at <= spot.screens + .3) ?? stops[0];
  on = false;
  cancelAnimationFrame(frame);
  frame = 0;
  document.body.classList.remove('scrolly', 'on-stage');
  anchor.remove();
  board.id = 'work';
  board.removeAttribute('style');
  [...figures, ...says].forEach(el => el.removeAttribute('style'));
  slides.forEach(slide => slide.classList.remove('near'));
  slid = paintedAt = null;
  sceneShown = 0;
  captions.forEach(caption => { caption.removeAttribute('style'); caption.inert = false; });
  if (past > 0) jumpPast(past);
  else if (stop === stops[0]) jump(0);
  else stop.el.scrollIntoView({ behavior: 'instant' });
}

// No 3D on this visit: show the stills instead. They take up room, so hold the page where the visitor is reading.
function still() {
  if (document.body.classList.contains('stills')) return;
  const el = [...stops.map(stop => stop.el), ...document.querySelectorAll('main > section:not(.story)')]
    .find(part => part.getBoundingClientRect().bottom > innerHeight / 2);
  const top = el?.getBoundingClientRect().top;
  const from = scrollY;
  document.body.classList.add('stills');
  if (from > 0 && el) jump(scrollY + el.getBoundingClientRect().top - top);
}

async function check() {
  if (!allowed()) {
    leave();
    still();
    return;
  }
  if (!world) {
    if (loading) return;
    loading = true;
    try {
      world = await load();
    } catch {
      lost = true; // no 3D here: the stacked page stays
      still();
      return;
    }
    if (scrollY > 0 && (touched || !placed())) {
      // They are already reading the stacked page. Leave it alone for this visit.
      lost = true;
      world.renderer.dispose();
      world = null;
      still();
      return;
    }
    if (!allowed()) return;
    enter();
    arrive();
    (window.requestIdleCallback ?? setTimeout)(() => loadDrawings(2));
    return;
  }
  enter();
}

// First entry: a link to #work, or a reload part way down, was measured against the shorter stacked page.
const returning = () => ['reload', 'back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type);
// the browser, not the visitor, may have done the scrolling
const placed = () => returning() || location.hash === '#work';
function arrive() {
  let saved = null;
  try { saved = sessionStorage.getItem(PLACE); } catch {}
  if (SHOT !== null) return;
  if (saved !== null && returning()) jump(Number(saved) * stage.clientHeight);
  else if (location.hash === '#work') anchor.scrollIntoView({ behavior: 'instant' });
}

const moved = () => {
  note();
  noteStacked();
  document.body.classList.toggle('on-stage', on && story.getBoundingClientRect().bottom > header.offsetHeight + 1);
};

// Smooth by the stylesheet, and the camera follows the scroll on the way.
const travel = screens => scrollTo({ top: scrollY + story.getBoundingClientRect().top + screens * stage.clientHeight });
steps.forEach((step, i) => step.firstElementChild.addEventListener('click', () => travel([0, 1, 2, WORK][i])));

story.querySelector('.skip-tour').addEventListener('click', e => {
  e.preventDefault(); // going there smoothly would play the whole tour
  const next = document.querySelector(e.currentTarget.hash);
  next.scrollIntoView({ behavior: 'instant' });
  next.focus({ preventScroll: true });
});

// Left and right move the whiteboard one slide, by scrolling to it.
let aim = null; // where the last press is heading, while the scroll is still on its way
for (const type of ['wheel', 'touchstart', 'pointerdown']) addEventListener(type, () => { aim = null; }, { passive: true });
addEventListener('keydown', e => {
  const direction = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!direction || !on || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  // only while the board is what is on screen
  const at = scrolled();
  if (at < WORK - .1 || story.getBoundingClientRect().bottom < stage.clientHeight * .75) return;
  const now = performance.now();
  const from = aim && now - aim.time < 800 ? aim.slide : stateAt(at).slide;
  const to = slideAfter(from, direction, slides.length);
  if (to === from) return; // already at that end: leave the key alone
  e.preventDefault();
  aim = { slide: to, time: now };
  travel(WORK + aim.slide * SLIDE_SCREENS);
});

addEventListener('scroll', moved, { passive: true });
addEventListener('resize', () => { check(); readingWidth = innerWidth; moved(); });
reduced.addEventListener('change', check);
addEventListener('pagehide', () => {
  try {
    if (on) sessionStorage.setItem(PLACE, scrollY / stage.clientHeight);
    else sessionStorage.removeItem(PLACE);
  } catch {}
});
document.addEventListener('visibilitychange', wake);
addEventListener('pointermove', e => {
  if (!mouse.matches) return;
  pointer.tx = e.clientX / innerWidth - .5;
  pointer.ty = e.clientY / innerHeight - .5;
}, { passive: true });
canvas.addEventListener('webglcontextlost', () => { lost = true; leave(); still(); });
new ResizeObserver(size).observe(stage);
document.fonts.ready.then(size); // the fit depends on the real fonts
new IntersectionObserver(entries => { seen = entries.at(-1).isIntersecting; if (seen) wake(); }).observe(stage);
check().then(moved);
setTimeout(() => { if (!on) still(); }, 6000); // the 3D is taking too long
