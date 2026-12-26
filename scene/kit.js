// Small helpers shared by the city and the office.

export function random(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// One draw call for many boxes. Each entry is [x, bottom y, z, width, height, depth, color].
// `ground` darkens the foot of every box a little, so it sits on what is under it.
export function boxes(THREE, list, material, ground = 1) {
  const shape = new THREE.BoxGeometry(1, 1, 1);
  const y = shape.attributes.position;
  const shade = new Float32Array(y.count * 3);
  for (let i = 0; i < y.count; i++) shade.fill(y.getY(i) > 0 ? 1 : ground, i * 3, i * 3 + 3);
  shape.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  material.vertexColors = true;

  const mesh = new THREE.InstancedMesh(shape, material, list.length);
  const at = new THREE.Object3D();
  const color = new THREE.Color();
  list.forEach(([x, bottom, z, w, h, d, c], i) => {
    at.position.set(x, bottom + h / 2, z);
    at.scale.set(w, h, d);
    at.updateMatrix();
    mesh.setMatrixAt(i, at.matrix);
    mesh.setColorAt(i, color.set(c));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// a texture painted on a canvas
export function painted(THREE, w, h, paint) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  paint(canvas.getContext('2d'), w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// a soft round pool of light, for lamps and headlights
export const pool = THREE => painted(THREE, 64, 64, (g, w) => {
  const fade = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  fade.addColorStop(0, 'rgb(255 255 255 / 1)');
  fade.addColorStop(.4, 'rgb(255 255 255 / .38)');
  fade.addColorStop(1, 'rgb(255 255 255 / 0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, w, w);
});

// Window panes, all in one draw call. Each entry is { x, y, z, face, w, h, color, delay, live }.
// color null is a dark pane. delay is when it lights up, in seconds. live panes change over now and then.
export function panes(THREE, list, rnd) {
  const shape = new THREE.PlaneGeometry(1, 1);
  const tint = new Float32Array(list.length * 3);
  const data = new Float32Array(list.length * 4);
  const color = new THREE.Color();
  list.forEach((p, i) => {
    color.set(p.color ?? '#000').toArray(tint, i * 3);
    data.set([p.color ? p.delay : 1e6, rnd() < .45 ? rnd() * .6 : 0, rnd(), p.live ? 1 : 0], i * 4);
  });
  shape.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
  shape.setAttribute('aData', new THREE.InstancedBufferAttribute(data, 4));

  const material = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
    vertexShader: `
      #include <common>
      #include <fog_pars_vertex>
      attribute vec3 aTint;
      attribute vec4 aData;
      uniform float uTime;
      varying vec2 vAt;
      varying vec3 vTint;
      varying float vBlind;
      varying float vOn;
      void main() {
        vAt = uv;
        vTint = aTint;
        vBlind = aData.y;
        float turn = fract(uTime / 80. + aData.z);
        float awake = smoothstep(0., .008, turn) - smoothstep(.55, .558, turn);
        vOn = smoothstep(aData.x, aData.x + .3, uTime) * mix(1., awake, aData.w);
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      varying vec2 vAt;
      varying vec3 vTint;
      varying float vBlind;
      varying float vOn;
      void main() {
        vec2 edge = min(vAt, 1. - vAt);
        float glass = step(.06, edge.x) * step(.045, edge.y) * step(.022, abs(vAt.x - .5));
        vec3 dark = mix(vec3(.012, .032, .036), vec3(.05, .105, .112), vAt.y);
        vec3 lit = vTint * (.5 + .7 * vAt.y);
        lit *= vAt.y > 1. - vBlind ? .62 : 1.;
        gl_FragColor = vec4(mix(vec3(.012, .02, .021), mix(dark, lit, vOn), glass), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });

  const mesh = new THREE.InstancedMesh(shape, material, list.length);
  const at = new THREE.Object3D();
  list.forEach((p, i) => {
    at.position.set(p.x, p.y, p.z);
    at.rotation.y = p.face;
    at.scale.set(p.w, p.h, 1);
    at.updateMatrix();
    mesh.setMatrixAt(i, at.matrix);
  });
  mesh.frustumCulled = false;
  return mesh;
}
