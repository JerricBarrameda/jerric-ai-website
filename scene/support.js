// The pinned 3D story needs motion allowed, WebGL, and enough height to read a caption over it. On a phone the drawings
// share that height with their words, so a short one gets the stacked page, where they are full width.
export const wants3D = ({ reducedMotion, webgl, width, height }) => !reducedMotion && webgl && height >= (width <= 600 ? 620 : 500);
