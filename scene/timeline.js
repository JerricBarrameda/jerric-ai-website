export const SLIDE_COUNT = 5;
export const SLIDE_SCREENS = 0.75;
export const TOTAL = 3 + (SLIDE_COUNT - 1) * SLIDE_SCREENS; // 3 camera moves, then the slides; the last one leaves with the page

const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

// Both paces go 0 to 1 over a move and never stand still, so every bit of scroll moves something.
// The camera slows down at each scene (START and REST are its speed there, 1 being even) and is quickest at the very start.
const START = 1;
const REST = 0.5;
const cameraPace = (t, from) => from * t * (1 - t) ** 2 + t * t * (3 - 2 * t) - REST * t * t * (1 - t);
// Slides slow down more, so there is time to read one while it is nearly square on the board.
const slidePace = t => 0.25 * t + 0.75 * t ** 3 * (t * (6 * t - 15) + 10);

// s is screens scrolled
export function stateAt(s) {
  s = Number.isNaN(s) ? 0 : clamp(s, 0, TOTAL);

  const n = Math.min(Math.floor(s), 3);
  const cam = n < 3 ? n + cameraPace(s - n, n ? REST : START) : 3;

  const u = Math.max(0, s - 3) / SLIDE_SCREENS;
  const slide = Math.min(SLIDE_COUNT - 1, Math.floor(u) + slidePace(u % 1));

  const scene = cam < 0.5 ? 1 : cam < 1.5 ? 2 : cam < 2.5 ? 3 : 4;
  // words stay whole while the camera is near their scene, and are gone before the next ones come
  const captions = [0, 1, 2].map(i => clamp(1.4 - Math.abs(cam - i) * 3.2));
  const board = clamp((cam - 2.7) / 0.3);

  return { s, scene, cam, slide, board, captions };
}

// Frame-rate independent follow; dt in seconds. It evens out the uneven steps of a touch scroll and is about
// 90 ms behind, with a sixth of the way covered in the first frame.
export function smooth(current, target, dt) {
  return current === null ? target : current + (target - current) * (1 - 1e-5 ** Math.max(0, dt));
}
