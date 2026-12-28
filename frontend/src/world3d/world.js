// The street, buildings and stalls.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { drawPattern } from './people.js';
import { SPOTS, TRAY, onTray } from './piles.js';

let seed = 7;
const rnd = (a = 1, b) => {
  seed = (seed * 16807) % 2147483647;
  const r = seed / 2147483647;
  return b === undefined ? r * a : a + r * (b - a);
};
export const canvas = (w, h, draw) => {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

// Collects plain coloured shapes into one mesh.
export class Batch {
  constructor() {
    this.list = [];
  }
  add(g, color, m) {
    g = g.index ? g.toNonIndexed() : g;
    if (m) g.applyMatrix4(m);
    const c = new THREE.Color(color),
      n = g.attributes.position.count,
      a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
    this.list.push(g);
    return this;
  }
  mesh(opts = {}) {
    const m = new THREE.Mesh(mergeGeometries(this.list), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...opts }));
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}
export const M = (x, y, z, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1),
  );
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const rbox = (w, h, d, r = 0.03) => new RoundedBoxGeometry(w, h, d, 2, r);
export const cyl = (a, b, h, s = 12) => new THREE.CylinderGeometry(a, b, h, s);

function corrugated(w, d, color, rust) {
  const n = Math.round(w * 9),
    g = new THREE.PlaneGeometry(w, d, n * 2, 1).rotateX(-Math.PI / 2),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, (i % (n * 2 + 1)) % 2 ? 0.03 : 0);
  g.computeVertexNormals();
  const t = canvas(512, 256, (c, W, H) => {
    c.fillStyle = color;
    c.fillRect(0, 0, W, H);
    for (let k = 0; k < 120; k++) {
      c.fillStyle = `rgba(${rust},${rnd(0.03, 0.2)})`;
      const x = rnd(W);
      c.fillRect(x, rnd(H) - 60, rnd(3, 24), rnd(40, 200));
    }
    c.fillStyle = 'rgba(0,0,0,.18)';
    c.fillRect(0, H / 2, W, 3);
  });
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.15, side: THREE.DoubleSide }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

function building(x, z, ry, w, h, wall, trim, sign, roof) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  const t = canvas(512, 512, (c, W, H) => {
    c.fillStyle = wall;
    c.fillRect(0, 0, W, H);
    for (let k = 0; k < 500; k++) {
      c.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '60,30,10'},${rnd(0.01, 0.05)})`;
      c.fillRect(rnd(W), rnd(H), rnd(8, 70), rnd(5, 50));
    }
    c.fillStyle = trim;
    c.fillRect(0, H * 0.76, W, H * 0.24);
    const s = c.createLinearGradient(0, H * 0.7, 0, H);
    s.addColorStop(0, 'rgba(150,70,30,0)');
    s.addColorStop(1, 'rgba(150,70,30,.55)');
    c.fillStyle = s;
    c.fillRect(0, H * 0.7, W, H * 0.3);
  });
  const body = new THREE.Mesh(box(w, h, 3), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }));
  body.position.y = h / 2;
  body.castShadow = body.receiveShadow = true;
  g.add(body);
  const b = new Batch(),
    n = Math.max(1, Math.floor(w / 2.1));
  for (let i = 0; i < n; i++) {
    const cx = (i + 0.5) * (w / n) - w / 2,
      door = i % 2 === 0,
      dc = ['#2f6f73', '#7a4a2a', '#356a9a'][i % 3];
    if (door) {
      b.add(box(1.12, 2.12, 0.1), '#e9dcc4', M(cx, 1.06, 1.51))
        .add(box(0.46, 1.98, 0.08), dc, M(cx - 0.245, 1.0, 1.55))
        .add(box(0.46, 1.98, 0.08), dc, M(cx + 0.245, 1.0, 1.55));
      for (const s of [-1, 1])
        for (let k = 0; k < 3; k++)
          b.add(box(0.32, 0.44, 0.03), new THREE.Color(dc).multiplyScalar(0.72), M(cx + s * 0.245, 0.42 + k * 0.58, 1.6));
    } else {
      b.add(box(1.0, 0.95, 0.1), '#e9dcc4', M(cx, 1.55, 1.51)).add(box(0.84, 0.8, 0.06), '#26323a', M(cx, 1.55, 1.545));
      for (let k = -2; k < 3; k++) b.add(box(0.025, 0.8, 0.03), '#d8cdb8', M(cx + k * 0.17, 1.55, 1.59));
      for (const s of [-1, 1]) b.add(box(0.42, 0.86, 0.05), dc, M(cx + s * 0.7, 1.55, 1.58, 0, -0.35 * s));
    }
  }
  for (const s of [-1, 0, 1]) b.add(cyl(0.045, 0.055, 2.5, 8), '#6b4a30', M(s * (w / 2 - 0.15), 1.25, 2.75));
  b.add(box(w + 0.1, 0.16, 1.6), '#b9a88c', M(0, 0.08, 2.2));
  g.add(b.mesh());
  const main = corrugated(w + 0.7, 4.0, roof, '110,52,20');
  main.position.set(0, h + 0.3, 0.1);
  main.rotation.x = 0.16;
  g.add(main);
  const porch = corrugated(w + 0.3, 1.6, roof, '110,52,20');
  porch.position.set(0, 2.62, 2.2);
  porch.rotation.x = 0.2;
  g.add(porch);
  if (sign) {
    const st = canvas(1024, 160, (c, W, H) => {
      c.fillStyle = sign[1];
      c.fillRect(0, 0, W, H);
      c.strokeStyle = 'rgba(255,255,255,.75)';
      c.lineWidth = 8;
      c.strokeRect(12, 12, W - 24, H - 24);
      c.fillStyle = sign[2] || '#fff';
      c.font = '800 86px Grandstander, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(sign[0], W / 2, H / 2 + 6, W - 70);
    });
    const s = new THREE.Mesh(box(Math.min(w * 0.72, 4.2), 0.62, 0.07), new THREE.MeshStandardMaterial({ map: st, roughness: 0.7 }));
    s.position.set(0, 3.08, 1.6);
    s.castShadow = true;
    g.add(s);
  }
  return g;
}

function palm(x, z, h, lean) {
  const b = new Batch();
  let px = x,
    py = 0;
  const n = 12;
  for (let i = 0; i < n; i++) {
    const r = 0.17 - i * 0.006;
    b.add(cyl(r * 0.86, r, (h / n) * 1.08, 9), i % 2 ? '#8a6a48' : '#7a5c3d', M(px, py + h / n / 2, z, 0, 0, -lean * i * 0.02));
    px += lean * i * 0.028;
    py += h / n;
  }
  for (let k = 0; k < 13; k++) {
    const a = (k / 13) * Math.PI * 2 + 0.2,
      up = k % 2 ? 0.55 : 0.12,
      L = rnd(1.9, 2.5),
      g = new THREE.PlaneGeometry(0.62, L, 6, 12),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) + L / 2) / L,
        w = p.getX(i) * Math.sin(Math.min(1, t * 1.15 + 0.08) * Math.PI) * 1.15,
        zig = (i % 7) % 2 ? 0.02 : 0;
      p.setXYZ(i, w, up * t * 1.4 - t * t * 1.75 - Math.abs(w) * 0.55 + zig, t * L * 0.94);
    }
    const back = g.clone();
    back.index.array.reverse();
    g.computeVertexNormals();
    back.computeVertexNormals();
    for (const q of [g, back]) b.add(q, k % 3 ? '#4d8a3a' : '#67a045', M(px, py, z, 0, a));
  }
  for (let k = 0; k < 5; k++)
    b.add(new THREE.SphereGeometry(0.12, 10, 8), '#a9772f', M(px + Math.cos(k * 1.3) * 0.2, py - 0.15, z + Math.sin(k * 1.3) * 0.2));
  return b.mesh();
}
const lumpy = (g) => {
  const p = g.attributes.position,
    v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + 0.07 * Math.sin(v.x * 9) * Math.sin(v.y * 8 + 1) + 0.06 * Math.sin(v.z * 13 + v.y * 5);
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  g.computeVertexNormals();
  return g;
};
function tree(x, z, s) {
  const b = new Batch();
  b.add(cyl(0.14 * s, 0.24 * s, 2.4 * s, 9), '#6b4a30', M(x, 1.2 * s, z));
  for (let k = 0; k < 15; k++) {
    const a = k * 2.4,
      r = 0.35 * s * Math.sqrt(k),
      g = lumpy(new THREE.SphereGeometry(rnd(0.7, 1.0) * s, 22, 16));
    b.add(
      g,
      ['#3f7d3a', '#4f9142', '#36702f'][k % 3],
      M(x + Math.cos(a) * r, 3.1 * s + rnd(-0.35, 0.7) * s + (1.4 - r / s) * 0.4, z + Math.sin(a) * r),
    );
  }
  return b.mesh();
}
function danfo(x, z, ry) {
  const b = new Batch(),
    Y = '#f6b81a';
  b.add(rbox(3.9, 1.5, 1.7, 0.22), Y, M(0, 1.15, 0))
    .add(rbox(3.4, 0.5, 1.6, 0.2), Y, M(0.1, 1.95, 0))
    .add(box(3.94, 0.16, 1.72), '#1b1b1d', M(0, 0.98, 0));
  for (const s of [1, -1]) {
    for (let k = 0; k < 3; k++) b.add(rbox(0.86, 0.52, 0.04, 0.02), '#2b3c47', M(-0.95 + k * 1.0, 1.65, 0.85 * s));
    for (const wx of [-1.2, 1.25])
      b.add(cyl(0.37, 0.37, 0.24, 20), '#1d1d1f', M(wx, 0.37, 0.78 * s, Math.PI / 2)).add(
        cyl(0.18, 0.18, 0.26, 14),
        '#c9c9c9',
        M(wx, 0.37, 0.78 * s, Math.PI / 2),
      );
  }
  b.add(rbox(0.05, 0.6, 1.4, 0.02), '#2b3c47', M(1.95, 1.62, 0))
    .add(cyl(0.13, 0.13, 0.05, 14), '#fff6d8', M(1.96, 0.85, 0.6, 0, 0, Math.PI / 2))
    .add(cyl(0.13, 0.13, 0.05, 14), '#fff6d8', M(1.96, 0.85, -0.6, 0, 0, Math.PI / 2))
    .add(box(0.1, 0.18, 1.7), '#333', M(1.95, 0.48, 0));
  const m = b.mesh({ roughness: 0.4 });
  m.position.set(x, 0, z);
  m.rotation.y = ry;
  return m;
}

export function makeStreet(scene) {
  const ground = canvas(1024, 1024, (c, W, H) => {
    c.fillStyle = '#c97f4c';
    c.fillRect(0, 0, W, H);
    for (let k = 0; k < 900; k++) {
      const x = rnd(W),
        y = rnd(H),
        r = rnd(10, 90),
        a = rnd(0.02, 0.07),
        g = c.createRadialGradient(x, y, 0, x, y, r),
        t = rnd() > 0.5 ? '238,176,122' : '132,66,32';
      g.addColorStop(0, `rgba(${t},${a})`);
      g.addColorStop(1, `rgba(${t},0)`);
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let k = 0; k < 1500; k++) {
      const x = rnd(W),
        y = rnd(H),
        r = rnd(0.6, 2.6);
      c.fillStyle = 'rgba(90,42,20,.35)';
      c.beginPath();
      c.arc(x + 1, y + 1, r, 0, 7);
      c.fill();
      c.fillStyle = rnd() > 0.5 ? '#dca57b' : '#a9673d';
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
    }
  });
  ground.wrapS = ground.wrapT = THREE.RepeatWrapping;
  ground.repeat.set(7, 7);
  const g = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: ground, roughness: 1 }),
  );
  g.receiveShadow = true;
  scene.add(g);
  scene.add(building(-8.4, -9.6, 0.1, 6.4, 3.5, '#e9b44c', '#a3552a', ['MAMA NKECHI STORES', '#1c6e5a'], '#9a6a4c'));
  scene.add(building(-1.4, -11.4, 0, 6.6, 3.7, '#7fb6ae', '#3a6f74', ['BLESSED PHARMACY', '#c8322b'], '#a8744f'));
  scene.add(building(5.6, -10.4, -0.05, 6.2, 3.4, '#e58a6a', '#8c3f2c', ['OKON BARBING SALON', '#22335c', '#ffd35a'], '#8d5f45'));
  scene.add(building(12.6, -8.2, -0.35, 6.2, 3.6, '#e7dcc3', '#8a7556', ['FAITH TAILORS', '#7a2d6b'], '#9a6a4c'));
  scene.add(building(-15, -7.2, 0.45, 6.4, 3.4, '#cfe0c3', '#55764a', ['CITY PHONES', '#e4572e'], '#a8744f'));
  scene.add(
    palm(-4.9, -13, 5.9, 0.9),
    palm(9.4, -13, 5.6, -0.8),
    palm(18.3, -12, 8.6, -0.8),
    palm(-19, -11, 8, 0.7),
    tree(2.3, -15.5, 1.32),
    tree(-11.6, -14.8, 1.35),
    tree(14, -15.5, 1.4),
    tree(-6.8, -17, 1.25),
    tree(7.4, -17, 1.2),
  );
  scene.add(danfo(10.4, -4.1, -0.25));
  const w = new Batch();
  for (const x of [-11.5, 1.95, 15]) {
    w.add(cyl(0.08, 0.11, 7, 9), '#6f5a45', M(x, 3.5, -7.6)).add(box(1.7, 0.09, 0.09), '#6f5a45', M(x, 6.5, -7.6));
  }
  for (const [a, e] of [
    [-11.5, 1.95],
    [1.95, 15],
    [-26, -11.5],
  ])
    for (const o of [-0.7, 0, 0.7]) {
      const pts = [];
      for (let k = 0; k <= 12; k++) {
        const t = k / 12;
        pts.push(new THREE.Vector3(a + (e - a) * t + o, 6.55 - Math.sin(t * Math.PI) * 0.75, -7.6));
      }
      w.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.014, 4), '#2b2622');
    }
  const wires = w.mesh();
  scene.add(wires);
  const b = new Batch();
  // sacks, crates and basins along the shops
  for (const [x, z] of [
    [-6.9, -6.2],
    [-6.3, -6.35],
    [7.9, -6.4],
  ])
    b.add(new THREE.SphereGeometry(1, 14, 10).scale(0.34, 0.42, 0.3), '#e3d3ae', M(x, 0.38, z)).add(
      cyl(0.13, 0.2, 0.14, 12),
      '#d2bf95',
      M(x, 0.8, z),
    );
  for (const [x, y, z, k] of [
    [3.1, 0.2, -7.2, '#c8322b'],
    [3.1, 0.55, -7.2, '#2f6db3'],
    [3.75, 0.2, -7.1, '#e8b02e'],
    [-3.6, 0.2, -7.6, '#2f6db3'],
    [-3.6, 0.55, -7.6, '#c8322b'],
  ])
    b.add(rbox(0.56, 0.32, 0.42), k, M(x, y, z, 0, rnd(-0.2, 0.2)));
  scene.add(b.mesh());
  return { ground: g, wires };
}

export function makeRain() {
  const n = 420,
    p = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const x = rnd(-13, 13),
      y = rnd(0, 9),
      z = rnd(-8, 9);
    p.set([x, y, z, x - 0.07, y + 0.42, z], i * 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#e8f4ff', transparent: true, opacity: 0.55, fog: false }));
  m.frustumCulled = false;
  m.userData.fall = (dt) => {
    for (let i = 0; i < n; i++) {
      const o = i * 6,
        d = p[o + 1] < 0 ? 9 : -11 * dt;
      p[o + 1] += d;
      p[o + 4] += d;
    }
    g.attributes.position.needsUpdate = true;
  };
  return m;
}

const UMB = {
  you: ['#f4b52e', '#fff6e2'],
  tunde: ['#1c8a62', '#fff6e2'],
  chidi: ['#2a4b9b', '#fff6e2'],
  bola: ['#d2352c', '#fff6e2'],
  emeka: ['#e8762b', '#fff6e2'],
  aisha: ['#0f7f86', '#fff6e2'],
};
// Your own table is plain wood.
const CLOTH = { tunde: 'diamonds', chidi: 'zigzag', bola: 'petals', emeka: 'suns', aisha: 'leaves' };

// One puff-puff: a ball of dough dropped into hot oil by hand. It is lumpy, with a
// small tail where it left the hand, dark where it fried longest, and a paler
// band round the middle where it floated.
function puffPuff(detail) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(0.069, detail).deleteAttribute('uv').deleteAttribute('normal')),
    p = g.attributes.position,
    v = new THREE.Vector3(),
    c = new THREE.Color(),
    [pale, gold, brown] = ['#e6ab62', '#b66a2a', '#733713'].map((k) => new THREE.Color(k)),
    shade = [];
  // smooth noise: waves in slanted directions, bent by one another so no grid shows
  const lumps = (f, o) => {
    const { x, y, z } = v,
      a = Math.sin(f * (0.8 * x + 0.5 * y - 0.33 * z) + o + 1.7 * Math.sin(f * (0.31 * z - 0.72 * y + 0.2 * x) + o * 2.3)),
      b = Math.sin(f * (0.62 * z - 0.55 * x + 0.56 * y) + o * 1.9 + 1.7 * Math.sin(f * (0.66 * x + 0.4 * z - 0.2 * y) + o * 3.1));
    return a * b * 0.6;
  };
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const big = lumps(2.2, 0.8) * 0.1 + lumps(4.4, 2.2) * 0.045,
      small = detail > 8 ? lumps(13, 1.1) * 0.012 + lumps(29, 4.2) * 0.006 : 0,
      crease = Math.exp(-(((v.y + 0.12 * Math.sin(v.x * 5 + v.z * 3)) / 0.07) ** 2)),
      tail = Math.max(0, v.x * 0.8 + v.y * 0.6 - 0.86) * 1.6;
    const band = Math.exp(-(((v.y + 0.1 * Math.sin(v.x * 4 + 1) + 0.05 * Math.sin(v.z * 9)) / 0.2) ** 2));
    const fried = THREE.MathUtils.clamp(0.4 + lumps(2.6, 5) * 0.8 + lumps(7, 2) * 0.3 + (detail > 8 ? lumps(34, 3) * 0.28 : 0) + tail * 0.9, 0, 1);
    c.copy(gold).lerp(brown, fried * 0.85).lerp(pale, band * 0.75);
    shade.push(c.r, c.g, c.b);
    v.multiplyScalar(0.069 * (1 + big + small - crease * 0.045 + tail));
    p.setXYZ(i, v.x, v.y * 0.93, v.z);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  g.computeVertexNormals();
  return g;
}

// What is for sale: one pack, bottle or charger.
const GOODS = {
  // A paper pack with puff-puff heaped to the top.
  puffpuff(fine) {
    const b = new Batch();
    b.add(new THREE.CylinderGeometry(0.076, 0.062, 0.1, 4, 1, true).rotateY(Math.PI / 4), '#fbf3e0', M(0, 0.05, 0))
      .add(new THREE.CylinderGeometry(0.073, 0.06, 0.098, 4, 1, true).rotateY(Math.PI / 4).scale(-1, 1, 1), '#c9b48e', M(0, 0.05, 0));
    const ball = puffPuff(fine ? 12 : 2).toNonIndexed();
    // four in a pack (packOf in engine/products.js), the back two higher so all of them show
    [
      [-0.028, 0.104, 0.028],
      [0.029, 0.106, 0.027],
      [-0.026, 0.144, -0.022],
      [0.029, 0.142, -0.023],
    ].forEach(([x, y, z], i) => {
      b.list.push(ball.clone().applyMatrix4(M(x, y, z, i * 1.9, i * 2.6, i * 0.8).scale(new THREE.Vector3(0.48, 0.48, 0.48))));
    });
    return { shape: mergeGeometries(b.list), turn: 0.16, roughness: 0.7 };
  },
  zobo() {
    const b = new Batch();
    b.add(
      new THREE.LatheGeometry(
        [
          [0, 0],
          [0.05, 0],
          [0.056, 0.012],
          [0.056, 0.17],
          [0.05, 0.21],
          [0.022, 0.25],
          [0.022, 0.262],
        ].map((q) => new THREE.Vector2(...q)),
        14,
      ),
      '#6d0f2c',
    )
      .add(new THREE.CylinderGeometry(0.0575, 0.0575, 0.075, 14, 1, true), '#fff3dc', M(0, 0.11, 0))
      .add(cyl(0.027, 0.027, 0.034, 12), '#e23b2e', M(0, 0.277, 0));
    return { shape: mergeGeometries(b.list), roughness: 0.3 };
  },
  chargers() {
    const b = new Batch();
    b.add(rbox(0.13, 0.085, 0.13, 0.02), '#f4f5f7').add(box(0.05, 0.02, 0.012), '#2b2f36', M(0, 0.0, 0.066));
    for (const s of [-1, 1]) b.add(box(0.014, 0.045, 0.03), '#b9a15a', M(0.03 * s, 0.06, 0));
    b.add(new THREE.TorusGeometry(0.05, 0.009, 6, 18), '#1f6fd0', M(0.0, 0.05, -0.05, 1.2, 0, 0.3));
    return { shape: mergeGeometries(b.list).translate(0, 0.043, 0), turn: 0.3, tints: ['#ffffff', '#434a55', '#ffffff'], roughness: 0.35 };
  },
};
function makePile(product, fine) {
  const { shape, tints = ['#ffffff'], turn = 0, roughness } = (GOODS[product] || GOODS.puffpuff)(fine);
  shape.scale(0.98, 0.98, 0.98);
  const mesh = new THREE.InstancedMesh(shape, new THREE.MeshStandardMaterial({ roughness, vertexColors: true }), SPOTS.length),
    m = new THREE.Matrix4(),
    c = new THREE.Color();
  SPOTS.forEach(([x, y, z], i) => {
    mesh.setMatrixAt(i, m.makeRotationY(rnd(-turn, turn)).setPosition(x, y, z));
    mesh.setColorAt(i, c.set(tints[i % tints.length]));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

// A table under a patterned cloth.
function clothTable(pattern) {
  const g = new THREE.Group(),
    b = new Batch();
  g.name = 'table';
  for (const x of [-1, 1]) for (const z of [-0.36, 0.36]) b.add(box(0.07, 0.8, 0.07), '#7b5536', M(x, 0.4, z));
  b.add(box(2.2, 0.06, 0.92), '#96683f', M(0, 0.82, 0));
  // cloth: a soft drape over the front and sides
  const t = canvas(1024, 512, (c, W, H2) => {
    for (const x of [0, 512]) {
      c.save();
      c.translate(x, 0);
      drawPattern(pattern, c, 512);
      c.restore();
    }
    const e = c.createLinearGradient(0, H2 - 60, 0, H2);
    e.addColorStop(0, 'rgba(0,0,0,0)');
    e.addColorStop(1, 'rgba(60,20,0,.35)');
    c.fillStyle = e;
    c.fillRect(0, H2 - 60, W, 60);
  });
  const nx = 120,
    ny = 10,
    geo = new THREE.PlaneGeometry(1, 1, nx, ny),
    p = geo.attributes.position,
    w = 1.13,
    d = 0.49,
    per = 2 * w + 2 * d;
  for (let i = 0; i < p.count; i++) {
    const s = (p.getX(i) + 0.5) * per,
      v = 0.5 - p.getY(i);
    let x,
      z,
      ox = 0,
      oz = 0;
    if (s < d) {
      x = -w;
      z = -d + s * 2 - 0;
      z = -d + (s / d) * 2 * d;
      ox = -1;
    } else if (s > per - d) {
      x = w;
      z = d - ((s - per + d) / d) * 2 * d;
      ox = 1;
    } else {
      x = -w + (s - d);
      z = d;
      oz = 1;
    }
    const fold = (Math.sin(s * 21) * 0.5 + Math.sin(s * 9.3 + 1) * 0.5) * 0.045 * v + 0.05 * v;
    p.setXYZ(i, x + ox * fold, 0.872 - v * 0.7 + Math.sin(s * 7) * 0.012 * v, z + oz * fold);
  }
  geo.computeVertexNormals();
  const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide }));
  cloth.castShadow = cloth.receiveShadow = true;
  const topT = canvas(512, 256, (c) => {
    c.save();
    c.scale(1, 1);
    drawPattern(pattern, c, 512);
    c.restore();
  });
  const top = new THREE.Mesh(rbox(2.28, 0.03, 1.0, 0.014), new THREE.MeshStandardMaterial({ map: topT, roughness: 0.9 }));
  top.position.y = 0.868;
  top.receiveShadow = true;
  g.add(b.mesh(), cloth, top);
  return g;
}
// A plain wooden table: planks on a frame, with a rail between the legs.
function woodTable() {
  const b = new Batch(),
    planks = ['#b07c4b', '#a87345', '#b98553', '#a56f41', '#b38050'];
  planks.forEach((color, i) => b.add(rbox(2.28, 0.05, 0.192, 0.012), color, M(0, 0.858, (i - 2) * 0.2)));
  for (const z of [-0.4, 0.4]) {
    b.add(box(2.08, 0.13, 0.04), '#8f6038', M(0, 0.768, z)).add(box(2.02, 0.06, 0.04), '#80552f', M(0, 0.25, z));
    for (const x of [-1.02, 1.02]) b.add(rbox(0.09, 0.835, 0.09, 0.012), '#7b5536', M(x, 0.4175, z));
  }
  for (const x of [-1.02, 1.02]) b.add(box(0.04, 0.13, 0.76), '#8f6038', M(x, 0.768, 0)).add(box(0.04, 0.06, 0.76), '#80552f', M(x, 0.25, 0));
  const table = b.mesh();
  table.name = 'table';
  return table;
}

// `fine`: smoother goods, for pictures taken close up.
export function makeStall(id, fine = false) {
  const g = new THREE.Group(),
    b = new Batch();
  // umbrella: eight panels, two colours
  const R = 1.55,
    H = 0.62,
    panels = 8;
  for (let k = 0; k < panels; k++) {
    const u = new THREE.SphereGeometry(1, 6, 8, (k / panels) * Math.PI * 2, (Math.PI * 2) / panels, 0, 1.32),
      p = u.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i)),
        r = Math.hypot(p.getX(i), p.getZ(i)),
        f = (((a / ((Math.PI * 2) / panels)) % 1) + 1) % 1,
        scallop = 1 - Math.sin(f * Math.PI) * 0.07;
      p.setXYZ(i, p.getX(i) * R * scallop, (p.getY(i) - 0.25) * H * (1 + 0.0 * r), p.getZ(i) * R * scallop);
    }
    u.computeVertexNormals();
    const inner = u.clone();
    inner.index.array.reverse();
    inner.computeVertexNormals();
    const m = M(0.1, 2.52, -0.72, 0.05, 0.2, -0.05);
    b.add(u, UMB[id][k % 2], m).add(inner, new THREE.Color(UMB[id][k % 2]).multiplyScalar(0.8), m);
  }
  b.add(cyl(0.028, 0.028, 2.95, 10), '#e8e2d5', M(0.14, 1.5, -1.08, 0, 0, -0.02))
    .add(new THREE.SphereGeometry(0.05, 10, 8), '#e8e2d5', M(0.1, 3.02, -0.72))
    .add(cyl(0.24, 0.28, 0.14, 16), '#8d8478', M(0.14, 0.07, -1.08));
  g.add(b.mesh());
  g.add(CLOTH[id] ? clothTable(CLOTH[id]) : woodTable());
  // enamel tray with the goods on it
  const basin = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        [0, 0],
        [0.42, 0],
        [0.465, 0.045],
        [0.49, 0.05],
        [0.485, 0.06],
        [0.455, 0.055],
        [0.415, 0.02],
        [0, 0.02],
      ].map((q) => new THREE.Vector2(...q)),
      40,
    ),
    new THREE.MeshStandardMaterial({ color: '#f7f6f1', roughness: 0.25, side: THREE.DoubleSide }),
  );
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.488, 0.01, 8, 44).rotateX(Math.PI / 2).translate(0, 0.056, 0),
    new THREE.MeshStandardMaterial({ color: '#1f4f9b', roughness: 0.3 }),
  );
  basin.add(rim);
  basin.castShadow = basin.receiveShadow = true;
  basin.scale.x = TRAY.wide;
  basin.position.set(TRAY.x, TRAY.y, 0.04);
  g.add(basin);
  const goods = new THREE.Group();
  goods.position.copy(basin.position);
  g.add(goods);
  let pile = null,
    left = 0,
    selling = null;
  // `n`: how many the seller has left. The tray shows exactly that many.
  const setStock = (n) => {
    left = n;
    if (pile) pile.count = onTray(left);
  };
  const setProduct = (id) => {
    if (id === selling) return;
    selling = id;
    if (pile) {
      goods.remove(pile);
      pile.dispose();
    }
    pile = makePile(id, fine);
    goods.add(pile);
    setStock(left);
  };
  // chalkboard with the price
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 400;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const setPrice = (text) => {
    const c = cv.getContext('2d');
    c.fillStyle = '#23302b';
    c.fillRect(0, 0, 512, 400);
    for (let k = 0; k < 40; k++) {
      c.fillStyle = 'rgba(255,255,255,.018)';
      c.fillRect(rnd(400), rnd(360), rnd(60, 260), rnd(8, 40));
    }
    c.fillStyle = '#fffdf4';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '800 176px Grandstander, sans-serif';
    c.fillText(text, 256, 214, 470);
    tex.needsUpdate = true;
  };
  const board = new THREE.Group(),
    fr = new Batch();
  fr.add(box(0.8, 0.05, 0.05), '#a8713f', M(0, 0.3, 0))
    .add(box(0.8, 0.05, 0.05), '#a8713f', M(0, -0.3, 0))
    .add(box(0.05, 0.65, 0.05), '#a8713f', M(-0.4, 0, 0))
    .add(box(0.05, 0.65, 0.05), '#a8713f', M(0.4, 0, 0))
    .add(box(0.04, 0.5, 0.04), '#8a5a30', M(0, -0.12, -0.12, 0.4));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.6), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
  board.add(fr.mesh(), face);
  board.position.set(-0.74, 1.17, 0.16);
  board.rotation.set(-0.12, 0.14, 0);
  g.add(board);
  return { group: g, setPrice, setStock, setProduct };
}

export function makeBag(color) {
  const b = new Batch();
  b.add(rbox(0.2, 0.22, 0.09, 0.03), color, M(0, -0.2, 0));
  for (const s of [1, -1]) b.add(new THREE.TorusGeometry(0.05, 0.007, 6, 14, Math.PI), color, M(0, -0.09, 0.025 * s));
  return b.mesh();
}
// A shopper's umbrella, held in the left hand (see Person.hold). Each colour is made once and shared.
const HAND_UMB = [
  ['#c8322b', '#c8322b'],
  ['#23407c', '#23407c'],
  ['#f4b52e', '#fff6e2'],
  ['#1f7a5a', '#1f7a5a'],
  ['#2b2d33', '#2b2d33'],
  ['#d1495b', '#fff6e2'],
  ['#1f8a99', '#fff6e2'],
];
const handUmbrellas = [];
export function makeHandUmbrella(n) {
  const k = n % HAND_UMB.length;
  if (!handUmbrellas[k]) {
    const b = new Batch(),
      R = 0.56,
      H = 0.3,
      top = 1.02, // from the hand to the tip
      panels = 8,
      step = (Math.PI * 2) / panels;
    for (let i = 0; i < panels; i++) {
      const u = new THREE.SphereGeometry(1, 6, 6, i * step, step, 0, 1.35),
        p = u.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const f = (((Math.atan2(p.getZ(j), p.getX(j)) / step) % 1) + 1) % 1,
          scallop = 1 - Math.sin(f * Math.PI) * 0.08;
        p.setXYZ(j, p.getX(j) * R * scallop, top - (1 - p.getY(j)) * H, p.getZ(j) * R * scallop);
      }
      u.computeVertexNormals();
      const inner = u.clone();
      inner.index.array.reverse();
      inner.computeVertexNormals();
      const colour = HAND_UMB[k][i % 2];
      b.add(u, colour).add(inner, new THREE.Color(colour).multiplyScalar(0.7));
    }
    b.add(cyl(0.009, 0.009, top + 0.1, 8), '#c9ccd0', M(0, (top + 0.1) / 2 - 0.04, 0))
      .add(cyl(0.017, 0.017, 0.16, 8), '#4a2a18', M(0, -0.03, 0))
      .add(new THREE.TorusGeometry(0.03, 0.013, 6, 10, Math.PI).rotateX(Math.PI), '#4a2a18', M(0.03, -0.11, 0));
    handUmbrellas[k] = b.mesh();
  }
  return handUmbrellas[k].clone();
}
export function makeHeadTray() {
  const b = new Batch();
  b.add(cyl(0.34, 0.26, 0.09, 24), '#d9e2ea', M(0, 0.045, 0));
  for (let k = 0; k < 19; k++) {
    const a = k * 2.4,
      r = 0.065 * Math.sqrt(k);
    b.add(
      new THREE.SphereGeometry(0.062, 12, 9),
      k % 4 ? '#ef8a1f' : '#f3a53a',
      M(Math.cos(a) * r, 0.13 + (0.28 - r) * 0.32, Math.sin(a) * r),
    );
  }
  return b.mesh({ roughness: 0.6 });
}
