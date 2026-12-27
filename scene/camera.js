// World: ground y = 0, the marked building's front face is z = +4, the board sits in the third-floor office.
const BOARD_CENTER = [0, 7.5, -3.9];

const isPortrait = aspect => aspect < 0.8;
const rad = deg => (deg * Math.PI) / 180;
const lerp = (a, b, t) => a + (b - a) * t;
const lerpLog = (a, b, t) => a * (b / a) ** t;

const BAR = 54; // the step bar at the foot of the stage

// The whiteboard on screen, in CSS pixels: as large as it can be between the header and its words, which sit
// between it and the step bar. w and h are its size in the room, span how much of the room the screen is wide,
// and shift how far down from the middle it sits, as a share of the screen.
export function boardView({ width, height, top, words }) {
  const room = Math.max(120, height - top - 8 - 24 - words - 12 - BAR);
  // the upright drawings are for these screens; the same test as the <source> in index.html
  const upright = width <= 600 || (width <= 900 && height >= width);
  // almost the full width; on a short screen not much wider than the drawings' shape, but never too narrow for the words
  const wide = Math.min(width - (width <= 600 ? 16 : 40), 1800, Math.max(room * 2.4, 1000));
  const tall = Math.min(room, wide * (upright ? 1.36 : .47)); // drawings are 3 by 4 upright and 11 by 5 otherwise, plus the edge of the board
  const y = top + 8 + (room - tall) / 2;
  const scale = Math.min(4 / wide, 2.7 / tall); // the room is 3 high
  return {
    left: (width - wide) / 2, top: y, width: wide, height: tall,
    w: wide * scale, h: tall * scale, span: width * scale, shift: (y + tall / 2) / height - .5,
  };
}

// distance at which a w x h plane takes up `fill` of the view (fov is vertical)
export function fitDistance(w, h, fovDeg, aspect, fill) {
  const t = Math.tan(rad(fovDeg) / 2);
  return Math.max(h / (2 * t), w / (2 * t * aspect)) / fill;
}

// city, building, office, board
function keys(aspect, board) {
  const portrait = isPortrait(aspect);
  return [
    { target: [0, 4, 0], az: 45, el: 35.264, fov: 12, w: 44, h: 30, fill: 1 },
    { target: [0, 7.5, 4], az: 0, el: 4, fov: 35, w: 16, h: 17, fill: 1 },
    // an upright screen is too narrow for the whole room, so it frames the board and the desk beside it
    { target: [portrait ? 1.1 : 0, 7.5, -1], az: 0, el: 0, fov: 40, w: portrait ? 5.4 : 7, h: 4, fill: 1 },
    { target: BOARD_CENTER, az: 0, el: 0, fov: 30, w: board.span, h: 0, fill: 1 },
  ];
}

// On the last move the board is centred by cam 2.7, before the HTML board fades in over it.
export const centred = t => 1 - (1 - Math.min(t / .7, 1)) ** 2;

// cam runs 0..3, one unit per key
export function cameraAt(cam, aspect, board) {
  const list = keys(aspect, board);
  const i = Math.min(Math.max(Math.floor(cam), 0), list.length - 2);
  const t = Math.min(Math.max(cam - i, 0), 1);
  const a = list[i];
  const b = list[i + 1];

  const target = a.target.map((v, n) => lerp(v, b.target[n], i === 2 && n === 0 ? centred(t) : t));
  const az = rad(lerp(a.az, b.az, t));
  const el = rad(lerp(a.el, b.el, t));
  const fov = lerp(a.fov, b.fov, t);
  // distance is solved after interpolating, so framing stays steady mid-move
  const distance = fitDistance(lerpLog(a.w, b.w, t), lerpLog(a.h, b.h, t), fov, aspect, lerp(a.fill, b.fill, t));

  const dir = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
  const position = target.map((v, n) => v + distance * dir[n]);

  return { position, target, fov, distance };
}

// how large the board looks on the way in, 1 being its size at cam = 3
export function boardScale(cam, aspect, board) {
  const size = at => {
    const { position, fov } = cameraAt(at, aspect, board);
    return 1 / ((position[2] - BOARD_CENTER[2]) * Math.tan(rad(fov) / 2));
  };
  return size(cam) / size(3);
}
