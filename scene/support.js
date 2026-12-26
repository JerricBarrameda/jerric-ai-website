// The pinned 3D story needs motion allowed, WebGL, and enough height to read a caption over it.
export const wants3D = ({ reducedMotion, webgl, height }) => !reducedMotion && webgl && height >= 500;
