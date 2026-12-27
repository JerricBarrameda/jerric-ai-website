// The slide an arrow key goes to from pos: one over, stopping at the ends.
export function slideAfter(pos, direction, count = 5) {
  return Math.min(count - 1, Math.max(0, Math.round(pos) + direction));
}
