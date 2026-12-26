import { boxes, painted, panes, pool, random } from './kit.js';

// The marked building. x -6..6, z -4..4, five floors of 3. The third floor (y 6..9) is the open office,
// and the whiteboard hangs on its back wall, where camera.js expects it.
const STONE = '#b5a68c';
const TRIM = '#d6c8ab';
const BOARD = [0, 7.5, -3.9];

const clamp = v => Math.min(1, Math.max(0, v));

// A marker sketch of a dashboard. The real one takes its place once the camera is square-on.
function sketch(g, w, h) {
  g.fillStyle = '#eef1ee';
  g.fillRect(0, 0, w, h);
  g.lineCap = g.lineJoin = 'round';
  const u = Math.min(w, h) / 100;
  const pad = 9 * u;
  const stroke = (color, size, points) => {
    g.strokeStyle = color;
    g.lineWidth = size * u;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  const ink = '#2c4043';
  stroke(ink, 1.3, [[pad, pad], [pad + 34 * u, pad - .6 * u]]);
  const box = (w - pad * 2 - 8 * u) / 3;
  for (let i = 0; i < 3; i++) {
    const x = pad + i * (box + 4 * u);
    const top = pad + 8 * u;
    stroke(ink, .8, [[x, top], [x + box, top + .5 * u], [x + box - .4 * u, top + 19 * u], [x + .5 * u, top + 19 * u], [x, top]]);
    stroke('#6f8083', .8, [[x + 4 * u, top + 6 * u], [x + box * .5, top + 6 * u]]);
    stroke(['#0f8f8a', '#c08a2c', ink][i], 2, [[x + 4 * u, top + 13 * u], [x + box * [.7, .45, .58][i], top + 13 * u]]);
  }
  const top = pad + 35 * u;
  const foot = h - pad;
  stroke(ink, 1, [[pad, top], [pad + .4 * u, foot], [w - pad, foot - .4 * u]]);
  const run = [.86, .78, .8, .6, .64, .46, .5, .3, .24, .12].map((v, i) => [pad + 5 * u + (w - pad * 2 - 9 * u) * i / 9, top + (foot - top) * v]);
  stroke('#0f8f8a', 1.6, run);
  g.fillStyle = '#c08a2c';
  g.beginPath();
  g.arc(...run.at(-1), 2 * u, 0, 7);
  g.fill();
}

function screen(g, w, h) {
  g.fillStyle = '#10292b';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#23494b';
  for (let i = 0; i < 3; i++) g.fillRect(12 + i * 78, 14, 68, 34);
  g.fillStyle = '#72d7d3';
  [30, 44, 38, 58, 52, 70, 66, 82].forEach((v, i) => g.fillRect(14 + i * 29, h - 14 - v, 18, v));
}

function boards(g, w, h) {
  const rnd = random(41);
  for (let y = 0, row = 0; y < h; y += 26, row++) {
    for (let x = -(row % 3) * 70; x < w; x += 210) {
      g.fillStyle = ['#8a6544', '#836041', '#906a48', '#876342'][Math.floor(rnd() * 4)];
      g.fillRect(x, y, 210, 26);
      g.fillStyle = 'rgb(40 26 16 / .4)';
      g.fillRect(x, y, 1.5, 26);
    }
    g.fillStyle = 'rgb(40 26 16 / .4)';
    g.fillRect(0, y, w, 1.5);
  }
}

function tiles(g, w, h) {
  g.fillStyle = '#2c3837';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#374544';
  for (let x = 0; x <= w; x += 116) g.fillRect(x - 1, 0, 2, h);
  for (let y = 0; y <= h; y += 104) g.fillRect(0, y - 1, w, 2);
}

// a wall board with one square per unit: occupied, notice, vacant
function units(g, w, h) {
  g.fillStyle = '#d9dcd6';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#26393a';
  g.fillRect(6, 6, w - 12, h - 12);
  'oonooovoonoooooovonooooo'.split('').forEach((c, i) => {
    const x = 20 + (i % 6) * 30;
    const y = 20 + Math.floor(i / 6) * 32;
    g.fillStyle = { o: '#72d7d3', n: '#d8b56a', v: '#8b9292' }[c];
    g.fillRect(x, y, 20, 22);
    if (c === 'v') { g.fillStyle = '#26393a'; g.fillRect(x + 2, y + 2, 16, 18); }
  });
}

export function buildOffice(THREE, { lite }) {
  const group = new THREE.Group();
  const rnd = random(5);
  const lambert = options => new THREE.MeshLambertMaterial(options);

  // outside; ledges are too thin to cast a clean shadow, so they are kept apart
  const ledges = [];
  const shell = [
    [0, 0, 0, 12, 6, 8, STONE],
    [0, 9, 0, 12, 6, 8, STONE],
    [0, 6, -4.1, 12, 3, .2, STONE],
    [-5.9, 6, 0, .2, 3, 7.99, STONE], [5.9, 6, 0, .2, 3, 7.99, STONE],
    [0, 15, 0, 12.3, .45, 8.3, TRIM], [0, 15.02, 0, 11.6, .46, 7.6, '#34474a'],
    [-3.6, 15.48, -2, 1.7, .9, 1.3, '#93a19d'], [-1.4, 15.48, -2.3, 1.1, .7, 1, '#7f8f8c'], [3.9, 15.48, -1.9, 2.2, 1.4, 1.8, '#a3967e'],
    [0, 0, 4.06, 12.1, .5, .14, '#6d6657'],
  ];
  for (const y of [2.86, 5.78, 9.02, 11.82]) ledges.push([0, y, 0, 12.24, .18, 8.24, TRIM]);
  // entrance canopy
  // corner strips, stone courses on the ground floor and brackets under the roof edge
  for (const x of [-5.74, 5.74]) shell.push([x, 0, 4.02, .52, 15, .1, '#c2b498']);
  for (const y of [.72, 1.2, 1.68, 2.16]) ledges.push([0, y, 0, 12.03, .05, 8.03, '#94866e']);
  for (let n = -14; n <= 14; n++) ledges.push([n * .4, 14.72, 4.08, .16, .28, .18, TRIM]);
  // planters by the door, wall lamps beside it
  for (const x of [-1.45, 1.45]) {
    shell.push([x, .16, 4.75, .5, .42, .5, '#4a4d47']);
    ledges.push([x * .86, 1.95, 4.1, .12, .3, .12, '#2b3534']);
  }
  shell.push([0, 2.5, 4.6, 3.4, .14, 1.3, '#2f8582'], [-1.6, .16, 5.1, .1, 2.4, .1, '#3a3c38'], [1.6, .16, 5.1, .1, 2.4, .1, '#3a3c38']);

  const glass = [];
  const add = (x, y, z, face, w, h, color) => glass.push({ x, y, z, face, w, h, color, delay: .1 + rnd() * .35, live: false });
  const status = ['#e6bd72', '#72d7d3', null, '#e6bd72', '#72d7d3', '#e6bd72', null];
  let turn = 0;
  for (const y of [4.4, 10.5, 13.4]) for (let n = -2; n <= 2; n++) {
    add(n * 2.25, y, 4.03, 0, 1.6, 1.9, status[turn++ % 7]);
    ledges.push([n * 2.25, y - 1.08, 4.08, 1.84, .12, .22, TRIM], [n * 2.25, y + .96, 4.06, 1.76, .1, .14, TRIM]);
  }
  for (const y of [4.4, 7.5, 10.5, 13.4]) for (let n = -1; n <= 1; n++) for (const side of [-1, 1]) {
    add(side * 6.03, y, n * 2.4, side * Math.PI / 2, 1.6, 1.9, status[turn++ % 7]);
  }
  for (const x of [-4.4, -2.5, 2.5, 4.4]) add(x, 1.5, 4.03, 0, 1.7, 1.9, '#e6bd72');
  add(0, 1.4, 4.03, 0, 2, 2.3, '#f0d39a');

  const trim = boxes(THREE, ledges, lambert());
  trim.castShadow = false;
  group.add(boxes(THREE, shell, lambert(), .82), trim);
  const lights = panes(THREE, glass, random(23)); // some blinds half down
  group.add(lights);

  // soft light and soft shade, laid flat on a wall or a floor
  const soft = pool(THREE);
  const wash = (color, opacity, x, y, z, w, h, { floor = false, shade = false, fog = false } = {}) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      map: soft, color, opacity, transparent: true, depthWrite: false, fog,
      blending: shade ? THREE.NormalBlending : THREE.AdditiveBlending,
    }));
    if (floor) mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, 1);
    group.add(mesh);
    return mesh;
  };
  for (const x of [-1.25, 1.25]) wash('#ffc987', .5, x, 2, 4.075, 1.5, 2, { fog: true });
  wash('#ffc987', .5, 0, .2, 5.6, 7, 3.4, { floor: true, fog: true });
  const shrub = new THREE.IcosahedronGeometry(.36, 1);
  for (const x of [-1.45, 1.45]) {
    const bush = new THREE.Mesh(shrub, lambert({ color: '#4d8069', flatShading: true }));
    bush.position.set(x, .82, 4.75);
    group.add(bush);
  }

  // The unit-status squares, laid out on the roof: this is the marked building.
  const mark = (x, color) => {
    const square = new THREE.Mesh(new THREE.BoxGeometry(1.7, .1, 1.7), new THREE.MeshBasicMaterial({ color }));
    square.position.set(x, 15.54, 1.7);
    group.add(square);
  };
  mark(-2.3, '#72d7d3');
  mark(0, '#d8b56a');
  mark(2.3, '#8b9292');
  const hollow = new THREE.Mesh(new THREE.BoxGeometry(1.4, .12, 1.4), new THREE.MeshBasicMaterial({ color: '#34474a' }));
  hollow.position.set(2.3, 15.55, 1.7);
  group.add(hollow);

  // the office front: wall around the opening, then mullions and glass. Both clear away before the camera gets there.
  const wall = boxes(THREE, [
    [0, 6, 3.9, 12, .35, .2, STONE], [0, 8.75, 3.9, 12, .27, .2, STONE],
    [-5.4, 6.35, 3.9, 1.2, 2.4, .2, STONE], [5.4, 6.35, 3.9, 1.2, 2.4, .2, STONE],
  ], lambert({ transparent: true }));
  const bars = boxes(THREE, [
    ...[-4.74, -1.6, 1.6, 4.74].map(x => [x, 6.35, 3.93, .1, 2.4, .1, '#3a4543']),
    [0, 6.3, 3.96, 9.7, .1, .16, TRIM], [0, 8.7, 3.96, 9.7, .1, .16, TRIM],
  ], lambert({ transparent: true }));
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 2.4), new THREE.MeshBasicMaterial({ color: '#bfe6e4', transparent: true, opacity: .07, depthWrite: false }));
  pane.position.set(0, 7.55, 3.9);
  bars.castShadow = false;
  group.add(wall, bars, pane);

  // Inside. No fog in here, or the back wall would grey out as the camera closes in.
  const inside = [
    [0, 6, -3.99, 11.6, 3, .02, '#3d6664'],
    [-5.78, 6, -.1, .04, 3, 7.8, '#35595a'], [5.78, 6, -.1, .04, 3, 7.8, '#35595a'],
    [0, 6.02, -3.95, 11.6, .12, .05, '#26393a'],
    [0, 6.02, -1.1, 5.4, .025, 3.4, '#4f7472'], [0, 6.02, -1.1, 5, .032, 3, '#6c8f8a'],
    // desk
    [3, 6.72, -2.5, 2, .07, .95, '#c39a69'], [2.1, 6, -2.5, .06, .74, .8, '#2b3534'], [3.9, 6, -2.5, .06, .74, .8, '#2b3534'],
    [3.55, 6.3, -2.5, .55, .4, .75, '#d8d2c4'],
    // monitor, keyboard, mug
    [3.02, 6.79, -2.72, .3, .03, .2, '#222b2b'], [3.02, 6.8, -2.76, .05, .22, .05, '#222b2b'], [3.02, 6.96, -2.74, 1.02, .62, .05, '#1a2222'],
    [2.97, 6.79, -2.35, .5, .025, .17, '#dfe3df'], [3.5, 6.79, -2.35, .1, .13, .1, '#d8b56a'],
    // chair
    [2.2, 6.42, -1.7, .54, .09, .54, '#2f8582'], [2.2, 6.58, -1.44, .5, .46, .07, '#2f8582'], [2.2, 6.1, -1.7, .07, .34, .07, '#222b2b'],
    [2.2, 6.05, -1.7, .6, .05, .07, '#222b2b'], [2.2, 6.05, -1.7, .07, .05, .6, '#222b2b'],
    // desk lamp
    [3.78, 6.79, -2.7, .2, .03, .2, '#222b2b'], [3.78, 6.8, -2.7, .035, .4, .035, '#222b2b'],
    // low cabinet with binders, on the side the caption uses
    [-3.9, 6, -3.55, 2.4, .72, .7, '#a57f56'], [-3.9, 6.72, -3.55, 2.5, .05, .76, '#c39a69'],
    [-4.5, 6.08, -3.19, 1.1, .56, .02, '#b58d61'], [-3.3, 6.08, -3.19, 1.1, .56, .02, '#b58d61'],
  ];
  ['#2f8582', '#d8b56a', '#d9dcd6', '#2f8582', '#8a5f45', '#d9dcd6'].forEach((c, i) => inside.push([-4.85 + i * .13, 6.77, -3.6, .11, .42 + (i % 3) * .03, .3, c]));
  group.add(boxes(THREE, inside, lambert({ fog: false }), .9));

  // floorboards
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 7.8).rotateX(-Math.PI / 2), lambert({ map: painted(THREE, 928, 624, boards), fog: false }));
  floor.position.set(0, 6.02, -.1);
  floor.receiveShadow = true;
  group.add(floor);

  // the ceiling is unlit: the lamp hangs too close to it to shade it well
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 7.8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map: painted(THREE, 928, 624, tiles), fog: false }));
  ceiling.position.set(0, 8.95, -.1);
  group.add(ceiling);
  // ceiling lights
  for (const x of [-2.6, 2.6]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(3, .05, .22), new THREE.MeshBasicMaterial({ color: '#fff1d2', fog: false }));
    strip.position.set(x, 8.9, -1.2);
    group.add(strip);
    wash('#ffce94', .34, x * 1.15, 8.7, -3.965, 6.4, 3.4); // its light on the wall, the ceiling and the floor
    wash('#ffce94', .2, x, 6.06, -.9, 5, 4, { floor: true });
  }

  // plant
  const green = lambert({ color: '#4f8f6d', flatShading: true, fog: false });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(.24, .18, .42, 10), lambert({ color: '#d9d2c2', fog: false }));
  pot.position.set(4.6, 6.23, -3.1);
  group.add(pot);
  const leaf = new THREE.ConeGeometry(.12, 1.15, 4).translate(0, .57, 0);
  for (let i = 0; i < 11; i++) {
    const blade = new THREE.Mesh(leaf, green);
    blade.position.set(4.6, 6.4, -3.1);
    blade.rotation.set(.12 + (i % 3) * .24, i * 2.4, 0, 'YXZ');
    blade.scale.set(1, .75 + (i % 4) * .14, .35);
    group.add(blade);
  }

  // what stands on the floor darkens it a little, and so does the wall behind the board
  for (const [x, z, w, d] of [[3, -2.4, 3, 1.7], [-3.9, -3.3, 3.4, 1.6], [2.2, -1.7, 1.1, 1.1], [4.6, -3.1, 1, 1]]) {
    wash('#0b1312', .6, x, 6.057, z, w, d, { floor: true, shade: true });
  }
  const behind = wash('#0b1312', .5, 0, 7.4, -3.96, 1, 1, { shade: true });

  // desk lamp
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(.09, .17, .17, 16), new THREE.MeshBasicMaterial({ color: '#ffd89c', fog: false }));
  shade.position.set(3.78, 7.24, -2.7);
  group.add(shade);
  wash('#ffb964', .5, 3.95, 7.15, -3.935, 1.8, 1.7);
  wash('#ffb964', .55, 3.72, 6.795, -2.5, .9, .7, { floor: true });

  // the unit board: the same squares as the roof
  const unitBoard = new THREE.Mesh(new THREE.PlaneGeometry(.9, .69), new THREE.MeshBasicMaterial({ map: painted(THREE, 210, 160, units), fog: false }));
  unitBoard.position.set(4.9, 8.1, -3.95);
  group.add(unitBoard);

  // monitor picture and the light it throws on the desk
  const display = new THREE.Mesh(new THREE.PlaneGeometry(.95, .55), new THREE.MeshBasicMaterial({ map: painted(THREE, 256, 148, screen), fog: false }));
  display.position.set(3.02, 7.27, -2.71);
  group.add(display);
  wash('#3f9a97', .5, 2.9, 7.27, -3.93, 2.4, 1.8);
  wash('#58c4bf', .4, 2.98, 6.8, -2.36, 1.2, .5, { floor: true });

  // a wall clock that shows the visitor's own time
  const clock = new THREE.Group();
  clock.position.set(3.3, 8.25, -3.96);
  const face = new THREE.Mesh(new THREE.CylinderGeometry(.27, .27, .04, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#e8e6df', fog: false }));
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .03, 32).rotateX(Math.PI / 2), lambert({ color: '#26393a', fog: false }));
  const hand = (length, width) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, length, .01).translate(0, length / 2 - .02, .03), new THREE.MeshBasicMaterial({ color: '#17211f', fog: false }));
    clock.add(mesh);
    return mesh;
  };
  clock.add(face, rim);
  const hour = hand(.15, .03);
  const minute = hand(.22, .02);
  group.add(clock);

  // whiteboard
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ fog: false, toneMapped: false }));
  board.position.set(...BOARD);
  const metal = lambert({ color: '#93a5a4', fog: false });
  const frame = [0, 1, 2, 3, 4].map(() => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), metal);
    group.add(bar);
    return bar;
  });
  group.add(board);

  const lamp = new THREE.PointLight('#ffe2b8', 0, 14, 1.1);
  lamp.position.set(0, 8.6, 1.2);
  group.add(lamp);
  if (!lite) {
    const fill = new THREE.PointLight('#ffe2b8', 3, 7, 1.4);
    fill.position.set(2.8, 8.5, -1.2);
    group.add(fill);
  }

  return {
    group,
    board,
    // size the whiteboard and its frame to the screen shape
    fit({ w, h }) {
      board.scale.set(w, h, 1);
      const [x, y, z] = BOARD;
      const bar = (i, px, py, bw, bh, depth, pz = z - .02) => { frame[i].position.set(px, py, pz); frame[i].scale.set(bw, bh, depth); };
      bar(0, x, y + h / 2 + .02, w + .08, .04, .06);
      bar(1, x, y - h / 2 - .02, w + .08, .04, .06);
      bar(2, x - w / 2 - .02, y, .04, h, .06);
      bar(3, x + w / 2 + .02, y, .04, h, .06);
      bar(4, x, y - h / 2 - .05, w * .4, .025, .14, z + .05); // pen tray
      behind.scale.set(w * 1.35, h * 1.45, 1);
      board.material.map?.dispose();
      board.material.map = painted(THREE, Math.round(256 * w), Math.round(256 * h), sketch);
      board.material.needsUpdate = true;
    },
    update(t, cam, now = new Date()) {
      lights.material.uniforms.uTime.value = t;
      lamp.intensity = 15 * clamp((t - .15) / .5);
      const barsLeft = 1 - clamp((cam - 1.6) / .3);
      const wallLeft = 1 - clamp((cam - 2) / .3);
      bars.material.opacity = barsLeft;
      pane.material.opacity = .07 * barsLeft;
      wall.material.opacity = wallLeft;
      bars.visible = pane.visible = barsLeft > 0;
      wall.visible = wallLeft > 0;
      minute.rotation.z = -now.getMinutes() / 60 * Math.PI * 2;
      hour.rotation.z = -(now.getHours() % 12 + now.getMinutes() / 60) / 12 * Math.PI * 2;
    },
  };
}
