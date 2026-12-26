const WINDOW = 30; // frames looked at before deciding
const SLOW = 21; // ms; a phone keeping up is at 17 or less

// Lowers the drawing resolution on a phone that cannot keep up. Feed it the time between frames while the camera
// moves; it returns the next pixel ratio, or null to stay. If a step does not help (a browser held to 30 frames a
// second to save power, say) it goes back up and leaves it there.
export function adaptive(ratio) {
  const levels = [ratio, ratio * 5 / 6, ratio * 2 / 3].filter((r, i) => !i || r >= 1);
  let level = 0;
  let before = 0; // the pace that led to the last step down
  let done = levels.length < 2;
  let times = [];
  return ms => {
    if (done) return null;
    times.push(ms);
    if (times.length < WINDOW) return null;
    const pace = times.sort((a, b) => a - b)[WINDOW / 2];
    times = [];
    if (before && pace > before * .93) {
      done = true;
      return levels[--level];
    }
    before = 0;
    if (pace <= SLOW) return null;
    if (level === levels.length - 1) { done = true; return null; }
    before = pace;
    return levels[++level];
  };
}
