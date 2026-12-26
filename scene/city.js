import { boxes, panes, pool, random } from './kit.js';

// Blocks sit on a grid with streets between them. The middle block belongs to the marked building (office.js),
// and the blocks in front of it are a park, so the street view stays open.
const BLOCK = { w: 14, d: 10 };
const PITCH = { x: 18, z: 14 };
const FLOOR = 3;
const WALLS = ['#3f6163', '#34545a', '#4d6b6a', '#2f4a4e', '#5c6f69', '#7b715f', '#46585c'];
const TEAL = '#72d7d3';
const WARM = '#e6bd72';

// Pure, so the tests can check the camera path against it.
export function layout({ lite }) {
  const rnd = random(11);
  const towers = [];
  const parks = [];
  const blocks = [];

  for (let i = -6; i <= 6; i++) for (let j = -7; j <= 7; j++) {
    const x = i * PITCH.x;
    const z = j * PITCH.z;
    const across = Math.abs(x - z) / Math.SQRT2;
    const toward = (x + z) / Math.SQRT2; // positive is nearer to the opening camera
    if (across > (lite ? 36 : 64) || toward > (lite ? 92 : 56) || toward < (lite ? -70 : -84)) continue;
    blocks.push({ x, z });
    if (i === 0 && j === 0) continue;
    if (i === 0 && (j === 1 || j === 2) || rnd() < .06) { parks.push({ x, z }); continue; }

    const cols = rnd() < .3 ? 1 : rnd() < .75 ? 2 : 3;
    const rows = cols > 1 && rnd() < .5 ? 2 : 1;
    const w = (BLOCK.w - 2 - (cols - 1) * .8) / cols;
    const d = (BLOCK.d - 2 - (rows - 1) * .8) / rows;
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      let floors;
      if (i === 0 && j > 0) floors = 1;
      else if (toward > 4) floors = 1 + Math.floor(rnd() * 2.6);
      else floors = 2 + Math.floor(rnd() ** 1.3 * 6);
      towers.push({
        x: x - BLOCK.w / 2 + 1 + w / 2 + c * (w + .8),
        z: z - BLOCK.d / 2 + 1 + d / 2 + r * (d + .8),
        w: w - rnd() * .6, d: d - rnd() * .6, floors, h: floors * FLOOR + .6,
        wall: WALLS[Math.floor(rnd() * WALLS.length)],
      });
    }
  }
  return { towers, parks, blocks };
}

export function buildCity(THREE, { lite }) {
  const group = new THREE.Group();
  const rnd = random(29);
  const { towers, parks, blocks } = layout({ lite });
  const solid = [];
  const glass = [];
  const trees = [];
  const lamps = [];

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshLambertMaterial({ color: '#263234' }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  for (const { x, z } of blocks) {
    solid.push([x, 0, z, BLOCK.w, .16, BLOCK.d, '#5a6b69']);
    // dashed centre lines on the two streets this block touches
    for (let k = -2; k <= 2; k++) solid.push([x + k * 3, .01, z + PITCH.z / 2, 1.3, .02, .12, '#8c9a96']);
    for (let k = -1; k <= 1; k++) solid.push([x + PITCH.x / 2, .01, z + k * 3, .12, .02, 1.3, '#8c9a96']);
    lamps.push([x - 6.6, z + 4.7], [x + 6.6, z + 4.7]);
    if ((x || z) && rnd() < .7) trees.push([x - 2.5 + rnd() * 5, z + 4.5, .7 + rnd() * .25]);
  }

  // crossings around the marked building
  for (const side of [-1, 1]) for (let k = 0; k < 6; k++) {
    solid.push([side * 6.2, .012, 5.45 + k * .62, 1.6, .02, .3, '#a3aeaa']);
  }

  for (const { x, z } of parks) {
    solid.push([x, .16, z, BLOCK.w - 1.4, .06, BLOCK.d - 1.4, '#35564a'], [x, .2, z, 1.6, .05, BLOCK.d - 1.4, '#8a8674'], [x, .2, z, BLOCK.w - 1.4, .06, 1.4, '#8a8674']);
    for (let k = 0; k < 13; k++) {
      const tx = x + (rnd() < .5 ? -1 : 1) * (1.8 + rnd() * 4);
      const tz = z + (rnd() < .5 ? -1 : 1) * (1.4 + rnd() * 2.4);
      trees.push([tx, tz, .6 + rnd() * .4]);
    }
  }

  const window = (t, face, n, y) => {
    const wide = face % Math.PI === 0 ? t.w : t.d;
    const out = (face % Math.PI === 0 ? t.d : t.w) / 2 + .02;
    const count = Math.floor((wide - .6) / 1.75);
    const u = (n - (count - 1) / 2) * 1.75;
    const x = t.x + Math.sin(face) * out + Math.cos(face) * u;
    const z = t.z + Math.cos(face) * out - Math.sin(face) * u;
    const r = rnd();
    glass.push({
      x, y, z, face, w: 1.15, h: 1.6,
      color: r < .3 ? WARM : r < .53 ? TEAL : null,
      // the light spreads outward from the marked building
      delay: .15 + Math.min(1, Math.hypot(x, z) / 70) * .8 + rnd() * .15,
      live: rnd() < .04,
    });
  };

  for (const t of towers) {
    solid.push(
      [t.x, .16, t.z, t.w, t.h, t.d, t.wall],
      [t.x, t.h + .16, t.z, t.w + .16, .22, t.d + .16, '#8d9d98'],
      [t.x, t.h + .17, t.z, t.w - .3, .24, t.d - .3, '#2c3c3e'],
    );
    const units = Math.floor(rnd() * 4);
    for (let k = 0; k < units; k++) {
      solid.push([t.x + (rnd() - .5) * (t.w - 1.8), t.h + .4, t.z + (rnd() - .5) * (t.d - 1.8), .6 + rnd() * .7, .4 + rnd() * .5, .6 + rnd() * .5, '#7f8f8c']);
    }
    // the camera only ever sees the front and the sides that face the avenue
    const faces = t.x > 0 ? [0, Math.PI / 2, -Math.PI / 2] : [0, Math.PI / 2];
    for (const face of faces) {
      const wide = face === 0 ? t.w : t.d;
      for (let f = 0; f < t.floors; f++) for (let n = 0; n < Math.floor((wide - .6) / 1.75); n++) window(t, face, n, f * FLOOR + 1.85);
    }
  }

  for (const [x, z] of lamps) solid.push([x, .16, z, .09, 2.6, .09, '#1f2b2c'], [x, 2.72, z + .25, .1, .06, .6, '#1f2b2c']);

  group.add(boxes(THREE, solid, new THREE.MeshLambertMaterial(), .62));
  const lights = panes(THREE, glass, rnd);
  group.add(lights);

  // trees
  const at = new THREE.Object3D();
  const color = new THREE.Color();
  const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), trees.length);
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.08, .1, 1, 5), new THREE.MeshLambertMaterial({ color: '#4b3f31' }), trees.length);
  trees.forEach(([x, z, size], i) => {
    at.rotation.set(0, rnd() * 6, 0);
    at.position.set(x, .7, z); at.scale.setScalar(1); at.updateMatrix(); trunk.setMatrixAt(i, at.matrix);
    at.position.y = 1.1 + size; at.scale.set(size, size * 1.2, size); at.updateMatrix(); crown.setMatrixAt(i, at.matrix);
    crown.setColorAt(i, color.set(['#3f7564', '#4d8069', '#5f8560'][i % 3]));
  });
  crown.castShadow = crown.receiveShadow = true;
  group.add(crown, trunk);

  // street lamps: a warm head and a soft pool on the pavement
  const glow = pool(THREE);
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const soft = (tint, opacity) => new THREE.MeshBasicMaterial({ map: glow, color: tint, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(.24, .08, .3), new THREE.MeshBasicMaterial({ color: '#ffe3ae' }), lamps.length);
  const pools = new THREE.InstancedMesh(flat, soft('#e6a957', .42), lamps.length);
  at.rotation.set(0, 0, 0);
  lamps.forEach(([x, z], i) => {
    at.position.set(x, 2.68, z + .5); at.scale.setScalar(1); at.updateMatrix(); heads.setMatrixAt(i, at.matrix);
    at.position.set(x, .24, z + .5); at.scale.set(5, 1, 5); at.updateMatrix(); pools.setMatrixAt(i, at.matrix);
  });
  group.add(heads, pools);

  // Traffic: cars drive the cross streets and the avenues, on the right-hand side
  const cars = [];
  const range = lite ? 74 : 92;
  for (let k = 0; k < (lite ? 34 : 64); k++) {
    const alongX = rnd() < .55;
    const way = rnd() < .5 ? 1 : -1;
    // the first few always use the street in front of the marked building
    const lane = k < 5 ? 0 : Math.floor(rnd() * 8) - 5;
    cars.push(alongX || k < 5
      ? { alongX: true, way, line: PITCH.z * (lane + .5) + way * .95, start: rnd() * range * 2, speed: 2.6 + rnd() * 1.6 }
      : { alongX: false, way, line: PITCH.x * (Math.floor(rnd() * 6) - 3 + .5) - way * .95, start: rnd() * range * 2, speed: 2.6 + rnd() * 1.6 });
  }
  const part = (shape, material) => {
    const mesh = new THREE.InstancedMesh(shape, material, cars.length);
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  const body = part(new THREE.BoxGeometry(2.1, .5, .95).translate(0, .42, 0), new THREE.MeshLambertMaterial());
  const cabin = part(new THREE.BoxGeometry(1.15, .38, .8).translate(-.1, .84, 0), new THREE.MeshLambertMaterial({ color: '#1b2a2d' }));
  const front = part(new THREE.BoxGeometry(.06, .14, .8).translate(1.05, .46, 0), new THREE.MeshBasicMaterial({ color: '#fff0cf' }));
  const back = part(new THREE.BoxGeometry(.06, .12, .8).translate(-1.05, .48, 0), new THREE.MeshBasicMaterial({ color: '#c4513a' }));
  const beam = part(new THREE.PlaneGeometry(4.2, 2.4).rotateX(-Math.PI / 2).translate(2.9, .06, 0), soft('#ffe2ac', .55));
  const parts = [body, cabin, front, back, beam];
  for (const mesh of parts) mesh.instanceMatrix = body.instanceMatrix; // they move as one, so one list to fill and send
  cars.forEach((_, i) => body.setColorAt(i, color.set(['#b9c4c1', '#54787a', '#caa35c', '#3b4c50', '#8f9b98'][i % 5])));

  return {
    group,
    update(t) {
      lights.material.uniforms.uTime.value = t;
      cars.forEach((c, i) => {
        const along = c.way * (((c.start + t * c.speed) % (range * 2)) - range);
        at.position.set(c.alongX ? along : c.line, 0, c.alongX ? c.line : along);
        at.rotation.y = c.alongX ? (c.way > 0 ? 0 : Math.PI) : -c.way * Math.PI / 2;
        at.scale.setScalar(1);
        at.updateMatrix();
        body.setMatrixAt(i, at.matrix);
      });
      body.instanceMatrix.needsUpdate = true;
    },
  };
}
