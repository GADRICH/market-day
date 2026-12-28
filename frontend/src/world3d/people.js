// Characters built in code: one skinned mesh each, with a real walk.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const B = {
  hips: 0,
  spine: 1,
  head: 2,
  armL: 3,
  foreL: 4,
  armR: 5,
  foreR: 6,
  thighL: 7,
  shinL: 8,
  thighR: 9,
  shinR: 10,
  footL: 11,
  footR: 12,
};
const PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 0, 9, 8, 10];
const HIP = 0.86,
  KNEE = 0.47,
  ANKLE = 0.085,
  L1 = HIP - KNEE,
  L2 = KNEE - ANKLE;
const REST = [
  [0, 0.92, 0],
  [0, 1.02, 0],
  [0, 1.4, 0],
  [0.2, 1.31, 0],
  [0.2, 1.06, 0],
  [-0.2, 1.31, 0],
  [-0.2, 1.06, 0],
  [0.09, HIP, 0],
  [0.09, KNEE, 0],
  [-0.09, HIP, 0],
  [-0.09, KNEE, 0],
  [0.09, ANKLE, 0],
  [-0.09, ANKLE, 0],
];

// ---- cloth patterns, all in one texture so each person is one draw call ----
const CELLS = 4,
  CELL = 256;
const PATTERNS = {
  plain: () => {},
  suns: (c, s) =>
    tile(c, s, 4, '#14508c', (x, y, r) => {
      ring(c, x, y, r * 0.9, '#f2b632');
      ring(c, x, y, r * 0.66, '#14508c');
      ring(c, x, y, r * 0.42, '#e8542f');
      ring(c, x, y, r * 0.18, '#fff4d8');
    }),
  leaves: (c, s) =>
    tile(c, s, 5, '#b3261e', (x, y, r, i, j) => {
      leaf(c, x, y, r, i + j, '#ffcf45');
      leaf(c, x, y, r * 0.55, i + j, '#1d6b4a');
    }),
  diamonds: (c, s) =>
    tile(c, s, 5, '#176b52', (x, y, r) => {
      dia(c, x, y, r, '#f6c33c');
      dia(c, x, y, r * 0.62, '#e4572e');
      dia(c, x, y, r * 0.3, '#fff2cf');
    }),
  adire: (c, s) =>
    tile(c, s, 5, '#1d2f6f', (x, y, r) => {
      c.strokeStyle = '#c9d6f5';
      c.lineWidth = 4;
      for (const k of [0.85, 0.5]) {
        c.beginPath();
        c.arc(x, y, r * k, 0, 7);
        c.stroke();
      }
      ring(c, x, y, r * 0.18, '#eef2ff');
    }),
  zigzag: (c, s) => {
    const col = ['#5d2a7d', '#f0a92e', '#5d2a7d', '#e9e0f2'];
    for (let k = -1; k < 13; k++) {
      c.fillStyle = col[(k + 4) % 4];
      c.beginPath();
      for (let x = 0; x <= s; x += s / 12) c.lineTo(x, (k * s) / 12 + ((x / (s / 12)) % 2) * 14);
      for (let x = s; x >= 0; x -= s / 12) c.lineTo(x, ((k + 1) * s) / 12 + 2 + ((x / (s / 12)) % 2) * 14);
      c.fill();
    }
  },
  asooke: (c, s) => {
    const col = ['#8e1f3c', '#d9a441', '#8e1f3c', '#5f1027', '#e9d3a3', '#5f1027'];
    for (let k = 0; k < 24; k++) {
      c.fillStyle = col[k % 6];
      c.fillRect((k * s) / 24, 0, s / 24 + 1, s);
    }
  },
  check: (c, s) => {
    c.fillStyle = '#f4f7fb';
    c.fillRect(0, 0, s, s);
    c.fillStyle = 'rgba(40,98,176,.55)';
    for (let k = 0; k < 14; k++) {
      c.fillRect((k * s) / 14, 0, s / 28, s);
      c.fillRect(0, (k * s) / 14, s, s / 28);
    }
  },
  denim: (c, s) => {
    c.fillStyle = '#2f4668';
    c.fillRect(0, 0, s, s);
    for (let k = 0; k < 2600; k++) {
      c.fillStyle = k % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.09)';
      c.fillRect(Math.random() * s, Math.random() * s, 1.5, 7);
    }
  },
  petals: (c, s) =>
    tile(c, s, 4, '#f3e6cf', (x, y, r) => {
      for (let k = 0; k < 6; k++)
        ring(c, x + Math.cos(k * 1.047) * r * 0.5, y + Math.sin(k * 1.047) * r * 0.5, r * 0.3, k % 2 ? '#d1495b' : '#1f7a8c');
      ring(c, x, y, r * 0.24, '#edae49');
    }),
  waves: (c, s) => {
    c.fillStyle = '#0f7173';
    c.fillRect(0, 0, s, s);
    c.lineWidth = 7;
    for (let k = 0; k < 14; k++) {
      c.strokeStyle = k % 2 ? '#f5b841' : '#f4ede0';
      c.beginPath();
      for (let x = 0; x <= s; x += 4) c.lineTo(x, (k * s) / 13 + Math.sin((x / s) * 6.283 * 4) * 8);
      c.stroke();
    }
  },
  // Drawn narrow, two to a tile, because a tablecloth stretches it sideways.
  blooms: (c, s) =>
    tile(c, s, 4, '#f2b01e', (x, y, r) => {
      for (const side of [-0.5, 0.5]) {
        c.save();
        c.translate(x + side * r, y);
        c.scale(0.5, 1);
        for (const dy of [-1, 1]) dia(c, r, dy * r, r * 0.3, '#14655a');
        for (let k = 0; k < 4; k++) ring(c, Math.cos(k * 1.571) * r * 0.4, Math.sin(k * 1.571) * r * 0.4, r * 0.34, '#a8231c');
        ring(c, 0, 0, r * 0.24, '#fbe9c4');
        c.restore();
      }
    }),
};
const ring = (c, x, y, r, f) => {
  c.fillStyle = f;
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
};
const dia = (c, x, y, r, f) => {
  c.fillStyle = f;
  c.beginPath();
  c.moveTo(x, y - r);
  c.lineTo(x + r, y);
  c.lineTo(x, y + r);
  c.lineTo(x - r, y);
  c.fill();
};
const leaf = (c, x, y, r, k, f) => {
  c.fillStyle = f;
  c.beginPath();
  c.ellipse(x, y, r * 0.42, r, k % 2 ? 0.7 : -0.7, 0, 7);
  c.fill();
};
function tile(c, s, n, bg, draw) {
  c.fillStyle = bg;
  c.fillRect(0, 0, s, s);
  const d = s / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) draw((i + 0.5) * d, (j + 0.5) * d, d / 2, i, j);
}
export function drawPattern(name, c, s) {
  c.fillStyle = '#fff';
  c.fillRect(0, 0, s, s);
  PATTERNS[name](c, s);
}
const NAMES = Object.keys(PATTERNS);

let material;
function getMaterial() {
  if (material) return material;
  const cv = document.createElement('canvas');
  cv.width = cv.height = CELLS * CELL;
  const c = cv.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, cv.width, cv.height);
  NAMES.forEach((n, i) => {
    c.save();
    c.translate((i % CELLS) * CELL, Math.floor(i / CELLS) * CELL);
    c.beginPath();
    c.rect(0, 0, CELL, CELL);
    c.clip();
    drawPattern(n, c, CELL);
    c.restore();
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.flipY = false;
  return (material = new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: 0.82 }));
}

// ---- shapes ----
// A smooth tube through rings [y, rx, rz, x, z].
function tube(rings, seg = 18, sub = 3) {
  const pts = rings.map((r) => [r[0], r[1], r[2] ?? r[1], r[3] || 0, r[4] || 0]);
  const rows = [];
  for (let i = 0; i < pts.length - 1; i++)
    for (let k = 0; k < sub; k++) {
      const t = k / sub,
        a = pts[Math.max(0, i - 1)],
        b = pts[i],
        c = pts[i + 1],
        d = pts[Math.min(pts.length - 1, i + 2)];
      rows.push(
        b.map((_, n) => {
          const v =
            0.5 *
            (2 * b[n] +
              (c[n] - a[n]) * t +
              (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t +
              (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t);
          return n === 1 || n === 2 ? Math.max(0.0005, v) : v;
        }),
      );
    }
  rows.push(pts.at(-1));
  const pos = [],
    uv = [],
    idx = [],
    y0 = pts[0][0],
    y1 = pts.at(-1)[0];
  rows.forEach(([y, rx, rz, x, z], r) => {
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      pos.push(x - Math.sin(a) * rx, y, z - Math.cos(a) * rz);
      uv.push(s / seg, (y - y0) / (y1 - y0 || 1));
      if (r && s) {
        const p = r * (seg + 1) + s,
          q = p - seg - 1;
        idx.push(q - 1, p - 1, p, q - 1, p, q);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(y1 < y0 ? idx : idx.reverse());
  g.computeVertexNormals();
  const n = g.attributes.normal,
    v = new THREE.Vector3();
  for (let r = 0; r < rows.length; r++) {
    const a = r * (seg + 1),
      b = a + seg;
    v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}
const ball = (x, y, z, rx, ry = rx, rz = rx, w = 16, h = 12) => new THREE.SphereGeometry(1, w, h).scale(rx, ry, rz).translate(x, y, z);
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const only = (b) => () => [[b, 1]];
const armW = (L) => (x, y) => {
  const e = smooth(1.1, 1.02, y),
    s = smooth(1.3, 1.38, y);
  return [
    [L ? B.foreL : B.foreR, e],
    [L ? B.armL : B.armR, (1 - e) * (1 - s)],
    [B.spine, s],
  ];
};
const legW = (L) => (x, y) => {
  const k = smooth(KNEE + 0.05, KNEE - 0.05, y),
    h = smooth(HIP - 0.04, HIP + 0.05, y);
  return [
    [L ? B.shinL : B.shinR, k],
    [L ? B.thighL : B.thighR, (1 - k) * (1 - h)],
    [B.hips, h],
  ];
};
const bodyW = (x, y) => {
  const s = smooth(0.92, 1.1, y);
  return [
    [B.spine, s],
    [B.hips, 1 - s],
  ];
};
// A skirt or long shirt is pulled by both legs, more towards the hem.
const skirtW = (x, y) => {
  const d = smooth(0.92, 0.6, y) * 0.92,
    side = smooth(-0.1, 0.1, x),
    k = smooth(KNEE + 0.12, KNEE - 0.2, y) * 0.55;
  return [
    [B.hips, 1 - d],
    [B.thighL, d * side * (1 - k)],
    [B.thighR, d * (1 - side) * (1 - k)],
    [side > 0.5 ? B.shinL : B.shinR, d * k * Math.abs(side - 0.5) * 2],
    [B.hips, d * k * (1 - Math.abs(side - 0.5) * 2)],
  ];
};

function build(look) {
  const parts = [];
  const col = new THREE.Color();
  const add = (g, color, weights, pattern = 'plain') => {
    if (!g.index) throw new Error('index');
    const n = g.attributes.position.count,
      p = g.attributes.position,
      uv = g.attributes.uv;
    const c = new Float32Array(n * 3),
      si = new Uint16Array(n * 4),
      sw = new Float32Array(n * 4);
    const cell = NAMES.indexOf(pattern),
      cx = cell % CELLS,
      cy = Math.floor(cell / CELLS);
    col.set(color);
    for (let i = 0; i < n; i++) {
      c.set([col.r, col.g, col.b], i * 3);
      uv.setXY(i, (cx + 0.03 + uv.getX(i) * 0.94) / CELLS, (cy + 0.03 + Math.min(1, Math.max(0, uv.getY(i))) * 0.94) / CELLS);
      const acc = {};
      for (const [b, w] of weights(p.getX(i), p.getY(i))) acc[b] = (acc[b] || 0) + w;
      const top = Object.entries(acc)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4),
        sum = top.reduce((s, e) => s + e[1], 0);
      top.forEach(([b, w], k) => {
        si[i * 4 + k] = +b;
        sw[i * 4 + k] = w / sum;
      });
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    parts.push(g);
  };
  const { skin, woman, top, bottom, wide = 1 } = look;
  const cloth = (g, c, w) => add(g, c.color || '#ffffff', w, c.pattern);
  const long = look.style === 'wrapper',
    gown = look.style === 'gown',
    kaftan = look.style === 'kaftan',
    tee = look.style === 'tee';
  const H = only(B.head);

  // legs and feet
  for (const L of [true, false]) {
    const s = L ? 1 : -1,
      x = 0.09 * s,
      bare = long || gown || look.shorts;
    const f = kaftan ? 1.2 : 1;
    if (bare)
      add(
        tube(
          [
            [0.9, 0.08, 0.09, x],
            [0.7, 0.075, 0.08, x],
            [0.5, 0.054, 0.058, x],
            [0.36, 0.055, 0.062, x, -0.008],
            [0.2, 0.038, 0.042, x],
            [0.07, 0.034, 0.04, x],
          ],
          12,
        ),
        skin,
        legW(L),
      );
    if (!bare || look.shorts)
      cloth(
        tube(
          look.shorts
            ? [
                [0.95, 0.05, 0.08, x],
                [0.86, 0.092, 0.107, x],
                [0.7, 0.098, 0.108, x],
                [0.55, 0.095, 0.1, x],
                [0.545, 0.07, 0.07, x],
              ]
            : [
                [0.95, 0.05, 0.08, x],
                [0.86, 0.09, 0.105, x],
                [0.7, 0.086 * f, 0.098 * f, x],
                [KNEE, 0.068 * f, 0.075 * f, x],
                [0.28, 0.062 * f, 0.07 * f, x],
                [0.085, 0.056 * f, 0.066 * f, x],
                [0.083, 0.03, 0.03, x],
              ],
          14,
        ),
        bottom,
        legW(L),
      );
    const fw = only(L ? B.footL : B.footR);
    if (look.shoe === 'sandal') {
      add(ball(x, 0.055, 0.035, 0.042, 0.034, 0.1), skin, fw);
      add(ball(x, 0.022, 0.035, 0.048, 0.02, 0.115), '#4a2a18', fw);
      add(new THREE.TorusGeometry(0.042, 0.009, 6, 14).scale(1, 0.95, 1).translate(x, 0.05, 0.075), '#7a4425', fw);
    } else {
      add(ball(x, 0.055, 0.035, 0.048, 0.046, 0.108), look.shoe || '#26272b', fw);
      add(ball(x, 0.022, 0.037, 0.051, 0.021, 0.115), '#ece8e0', fw);
    }
  }
  // body
  const w = wide,
    bust = woman ? 0.015 : 0;
  const torso = [
    [1.41, 0.05, 0.05],
    [1.385, 0.1, 0.075],
    [1.34, 0.185 * (w * 0.3 + 0.7), 0.1],
    [1.25, 0.183 * w, 0.115 + bust, 0, bust * 0.6],
    [1.12, 0.16 * w, 0.112 * w + bust * 0.6, 0, bust * 0.4],
    [1.0, (woman ? 0.142 : 0.156) * w, 0.106 * w],
  ];
  if (long || gown) {
    cloth(
      tube(
        [
          ...torso,
          [0.92, 0.17 * w, 0.125 * w],
          [0.86, 0.186 * w, 0.14 * w],
          ...(long
            ? [
                [0.6, 0.182 * w, 0.15 * w],
                [0.35, 0.178 * w, 0.152 * w],
                [0.14, 0.182 * w, 0.155 * w],
                [0.135, 0.12, 0.1],
              ]
            : [
                [0.68, 0.225 * w, 0.18 * w],
                [0.44, 0.26 * w, 0.21 * w],
                [0.435, 0.15, 0.12],
              ]),
        ],
        26,
        4,
      ),
      top,
      (x, y) => (y > 0.92 ? bodyW(x, y) : skirtW(x, y)),
    );
    if (long)
      cloth(
        tube(
          [
            [1.06, 0.158 * w, 0.118 * w],
            [1.03, 0.172 * w, 0.132 * w],
            [0.9, 0.196 * w, 0.152 * w],
            [0.84, 0.2 * w, 0.156 * w],
            [0.835, 0.15, 0.12],
          ],
          24,
        ),
        look.sash || top,
        bodyW,
      );
    else
      add(
        tube(
          [
            [1.03, 0.15 * w, 0.115 * w],
            [1.02, 0.157 * w, 0.12 * w],
            [0.985, 0.157 * w, 0.12 * w],
            [0.975, 0.148 * w, 0.112 * w],
          ],
          22,
        ),
        look.belt || '#7b3f1d',
        bodyW,
      );
  } else if (kaftan)
    cloth(
      tube([...torso, [0.88, 0.19 * w, 0.14 * w], [0.7, 0.212 * w, 0.158 * w], [0.54, 0.225 * w, 0.168 * w], [0.535, 0.14, 0.1]], 26, 4),
      top,
      (x, y) => (y > 0.92 ? bodyW(x, y) : skirtW(x, y)),
    );
  else {
    cloth(tube([...torso, [0.9, 0.186 * w, 0.138 * w], [0.8, 0.202 * w, 0.156 * w], [0.795, 0.13, 0.09]], 24, 4), top, (x, y) => {
      if (y > 0.92) return bodyW(x, y);
      const d = smooth(0.92, 0.79, y) * 0.62,
        side = smooth(-0.1, 0.1, x);
      return [
        [B.hips, 1 - d],
        [B.thighL, d * side],
        [B.thighR, d * (1 - side)],
      ];
    });
    if (look.collar)
      for (const s of [1, -1])
        add(
          new THREE.SphereGeometry(1, 10, 8)
            .scale(0.045, 0.012, 0.032)
            .rotateX(0.9)
            .rotateZ(-0.4 * s)
            .translate(0.045 * s, 1.385, 0.066),
          look.collar,
          only(B.spine),
        );
  }
  if (look.apron) {
    const g = new THREE.CylinderGeometry(0.176 * w, 0.215 * w, 0.62, 18, 6, true, -1.0, 2.0).scale(1, 1, 0.8).translate(0, 0.93, 0.012);
    add(g, look.apron, (x, y) => (y > 0.92 ? bodyW(x, y) : skirtW(x, y)));
    add(new THREE.BoxGeometry(0.17, 0.1, 0.012).translate(0, 0.9, 0.166 * w), '#e8e2d5', bodyW);
  }
  // arms
  for (const L of [true, false]) {
    const x = L ? 0.2 : -0.2,
      wt = armW(L);
    add(
      tube(
        [
          [1.36, 0.03, 0.035, x],
          [1.32, 0.05, 0.052, x],
          [1.2, 0.045, 0.047, x],
          [1.06, 0.037, 0.038, x],
          [0.98, 0.037, 0.038, x],
          [0.84, 0.026, 0.028, x],
          [0.82, 0.02, 0.02, x],
        ],
        12,
      ),
      skin,
      wt,
    );
    const hand = only(L ? B.foreL : B.foreR);
    add(ball(x, 0.775, 0.004, 0.027, 0.052, 0.036, 12, 10), skin, hand);
    add(ball(x, 0.8, 0.036, 0.012, 0.03, 0.013, 8, 6), skin, hand);
    const sl = look.sleeve || (tee || gown ? 'short' : 'long');
    cloth(
      tube(
        sl === 'short'
          ? [
              [1.385, 0.03, 0.04, x * 0.8],
              [1.35, 0.062, 0.066, x * 0.97],
              [1.26, 0.064, 0.066, x],
              [1.16, 0.063, 0.064, x],
              [1.157, 0.045, 0.045, x],
            ]
          : sl === 'bell'
            ? [
                [1.385, 0.03, 0.04, x * 0.8],
                [1.35, 0.062, 0.066, x * 0.97],
                [1.22, 0.066, 0.068, x],
                [1.08, 0.082, 0.086, x],
                [1.0, 0.105, 0.108, x],
                [0.997, 0.06, 0.06, x],
              ]
            : [
                [1.385, 0.03, 0.04, x * 0.8],
                [1.35, 0.062, 0.066, x * 0.97],
                [1.2, 0.06, 0.062, x],
                [1.06, 0.054, 0.056, x],
                [0.9, 0.05, 0.052, x],
                [0.86, 0.052, 0.054, x],
                [0.858, 0.03, 0.03, x],
              ],
        14,
      ),
      look.sleeveCloth || top,
      wt,
    );
    if (look.watch && L) add(new THREE.TorusGeometry(0.029, 0.009, 6, 16).rotateX(1.57).translate(x, 0.845, 0), '#1c1c1f', hand);
    if (look.bangle && !L) add(new THREE.TorusGeometry(0.031, 0.006, 6, 16).rotateX(1.57).translate(x, 0.845, 0), '#e3b23c', hand);
  }
  // neck and head
  add(
    tube(
      [
        [1.5, 0.046, 0.05],
        [1.44, 0.047, 0.05],
        [1.36, 0.062, 0.058],
      ],
      14,
    ),
    skin,
    (x, y) => {
      const t = smooth(1.38, 1.46, y);
      return [
        [B.head, t],
        [B.spine, 1 - t],
      ];
    },
  );
  const hy = 1.585;
  add(
    tube(
      [
        [1.735, 0.001, 0.001],
        [1.728, 0.055, 0.06],
        [1.69, 0.105, 0.115, 0, -0.004],
        [1.62, 0.127, 0.137, 0, -0.004],
        [1.56, 0.122, 0.131, 0, 0.002],
        [1.5, 0.101, 0.112, 0, 0.012],
        [1.458, 0.066, 0.078, 0, 0.026],
        [1.44, 0.03, 0.038, 0, 0.034],
        [1.438, 0.001, 0.001, 0, 0.034],
      ],
      24,
      4,
    ),
    skin,
    H,
  );
  const dark = new THREE.Color(skin).multiplyScalar(0.72),
    lip = new THREE.Color(skin).lerp(new THREE.Color(woman ? '#a3323a' : '#7d3b34'), woman ? 0.6 : 0.4);
  for (const s of [1, -1]) {
    add(ball(0.126 * s, hy - 0.012, -0.004, 0.016, 0.032, 0.022, 10, 8), skin, H);
    add(ball(0.045 * s, hy + 0.004, 0.117, 0.0245, 0.0215, 0.012), '#fbf8f2', H);
    add(ball(0.043 * s, hy + 0.004, 0.1262, 0.0138, 0.0155, 0.0052, 12, 10), '#24140d', H);
    add(ball(0.047 * s, hy + 0.0095, 0.1305, 0.0042, 0.0042, 0.002, 6, 6), '#ffffff', H);
    add(
      new THREE.TorusGeometry(0.0275, 0.0044, 6, 12, 2.2)
        .rotateZ(0.47)
        .scale(1, 0.78, 1)
        .rotateY(0.3 * s)
        .translate(0.045 * s, hy + 0.003, 0.1235),
      '#1a0f0b',
      H,
    );
    add(
      new THREE.TorusGeometry(0.034, woman ? 0.0042 : 0.0062, 6, 12, 1.7)
        .rotateZ(0.72)
        .scale(1, 0.62, 1)
        .rotateY(0.32 * s)
        .translate(0.049 * s, hy + 0.027, 0.117),
      '#170d0a',
      H,
    );
    if (woman && look.earring !== false) add(ball(0.133 * s, hy - 0.052, 0.002, 0.009, 0.012, 0.009, 8, 6), '#e8bd4a', H);
  }
  add(ball(0, hy - 0.032, 0.131, 0.0195, 0.0145, 0.014), new THREE.Color(skin).multiplyScalar(0.95), H);
  add(ball(0, hy - 0.012, 0.128, 0.0095, 0.028, 0.009), skin, H);
  add(
    new THREE.TorusGeometry(0.037, 0.0068, 8, 20, 2.0)
      .rotateZ(Math.PI + 0.57)
      .scale(1, 0.6, 0.8)
      .rotateX(0.2)
      .translate(0, hy - 0.056, 0.131),
    lip,
    H,
  );
  if (look.glasses)
    for (const s of [1, -1]) add(new THREE.TorusGeometry(0.031, 0.0035, 6, 22).translate(0.045 * s, hy + 0.003, 0.139), '#2a1c14', H);
  if (look.beard)
    add(
      tube(
        [
          [1.52, 0.108, 0.118, 0, 0.004],
          [1.5, 0.105, 0.117, 0, 0.011],
          [1.458, 0.07, 0.083, 0, 0.026],
          [1.436, 0.03, 0.04, 0, 0.034],
          [1.434, 0.001, 0.001, 0, 0.034],
        ],
        22,
      ),
      '#1b110d',
      H,
    );
  // hair and headwear
  const hair = '#17100d';
  const cap = (k = 1, front = 0) =>
    add(
      new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, 1.62)
        .scale(0.136 * k, 0.142 * k, 0.146 * k)
        .rotateX(-0.36 - front)
        .translate(0, 1.612, -0.008),
      hair,
      H,
    );
  const hw = look.head;
  if (hw === 'fade') cap(0.985, 0.16);
  if (hw === 'afro') {
    cap(1.03);
    add(ball(0, 1.68, -0.02, 0.152, 0.13, 0.152, 20, 14), hair, H);
  }
  if (hw === 'bun' || hw === 'braids') cap(1.03);
  if (hw === 'bun') add(ball(0, 1.79, -0.05, 0.065), hair, H);
  if (hw === 'braids')
    for (let k = 0; k < 9; k++) {
      const a = 1.9 + (k / 8) * 2.48;
      add(
        tube(
          [
            [1.64, 0.016, 0.016, Math.sin(a) * 0.125, Math.cos(a) * 0.13],
            [1.5, 0.017, 0.017, Math.sin(a) * 0.138, Math.cos(a) * 0.142],
            [1.36, 0.015, 0.015, Math.sin(a) * 0.135, Math.cos(a) * 0.15],
            [1.27, 0.006, 0.006, Math.sin(a) * 0.13, Math.cos(a) * 0.15],
          ],
          7,
        ),
        k % 3 === 1 ? '#5b2a1a' : hair,
        H,
      );
    }
  if (hw === 'gele') {
    cap(1.02);
    const g = look.gele;
    cloth(
      tube(
        [
          [1.842, 0.001, 0.001, 0, -0.06],
          [1.838, 0.07, 0.07, 0, -0.06],
          [1.825, 0.11, 0.105, 0, -0.055],
          [1.8, 0.16, 0.15, 0, -0.04],
          [1.72, 0.166, 0.166, 0, -0.018],
          [1.655, 0.142, 0.154, 0, -0.008],
          [1.635, 0.13, 0.142, 0, -0.008],
        ],
        26,
      ),
      g,
      H,
    );
    for (const [r, y, z, t] of [
      [0.15, 1.765, 0.0, 0.32],
      [0.125, 1.81, -0.03, 0.12],
    ])
      cloth(new THREE.TorusGeometry(r, 0.03, 8, 26).rotateX(Math.PI / 2 + t).translate(0, y, z), g, H);
    cloth(ball(0.12, 1.79, 0.05, 0.075, 0.05, 0.03), g, H);
  }
  if (hw === 'scarf') {
    cap(1.02);
    add(
      new THREE.TorusGeometry(0.133, 0.021, 8, 26)
        .scale(1, 1.06, 1.5)
        .rotateX(Math.PI / 2 - 0.22)
        .translate(0, 1.662, -0.006),
      look.scarf,
      H,
    );
    add(ball(0, 1.75, -0.07, 0.09, 0.075, 0.08), hair, H);
  }
  if (hw === 'fila') {
    cap(1);
    cloth(
      tube(
        [
          [1.815, 0.02, 0.02, 0.05, -0.02],
          [1.812, 0.085, 0.1, 0.045, -0.02],
          [1.77, 0.134, 0.142, 0.022, -0.012],
          [1.7, 0.143, 0.153, 0, -0.008],
          [1.65, 0.139, 0.151, 0, -0.008],
          [1.645, 0.12, 0.13, 0, -0.008],
        ],
        24,
      ),
      look.fila,
      H,
    );
  }
  if (hw === 'capbill') {
    cap(1);
    add(new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, 1.5).scale(0.145, 0.13, 0.155).translate(0, 1.64, -0.006), look.cap, H);
    add(ball(0, 1.65, 0.16, 0.095, 0.011, 0.085), look.cap, H);
  }

  return mergeGeometries(parts);
}

const cache = new Map();
const v = new THREE.Vector3();

export class Person extends THREE.Group {
  constructor(look, key) {
    super();
    if (!cache.has(key)) cache.set(key, build(look));
    const bones = REST.map(() => new THREE.Bone());
    bones.forEach((b, i) => {
      const p = PARENT[i];
      const r = REST[i];
      if (p < 0) b.position.set(...r);
      else {
        const q = REST[p];
        b.position.set(r[0] - q[0], r[1] - q[1], r[2] - q[2]);
        bones[p].add(b);
      }
    });
    const mesh = new THREE.SkinnedMesh(cache.get(key), getMaterial());
    mesh.add(bones[0]);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bones));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.add(mesh);
    this.bones = bones;
    this.look = look;
    this.scale.setScalar(look.size || 1);
    bones[2].scale.setScalar(look.size ? 1.3 : 1.17); // slightly big heads, so faces read from far away
    this.swing = look.style === 'wrapper' ? 0.3 : look.style === 'gown' || look.style === 'kaftan' ? 0.37 : 0.41;
    this.phase = Math.random() * 6;
    this.walk = 0;
    this.reach = 0;
    this.turnHead = 0;
    this.t = Math.random() * 9;
    this.carry = 0;
    this.shake = 0;
    this.nod = 0;
    this.wave = 0;
    this.headLoad = false;
    this.umbrella = null;
  }
  // Puts an open umbrella in the left hand, over the head. null puts it away.
  hold(umbrella) {
    if (this.umbrella) this.bones[1].remove(this.umbrella);
    this.umbrella = umbrella;
    if (!umbrella) return;
    umbrella.position.set(0.19, 0.235, 0.31); // where the pose below puts the hand
    umbrella.rotation.set(-0.2, 0, 0.12); // leans back over the head
    this.bones[1].add(umbrella);
  }
  // Moves the skeleton. dist: metres walked since the last frame, so feet never slide.
  pose(dt, dist) {
    this.t += dt;
    const b = this.bones,
      stride = 4 * (L1 + L2) * Math.sin(this.swing) * 1.02 * (this.look.size || 1);
    this.phase += (dist / stride) * Math.PI * 2;
    const want = Math.min(1, dist / Math.max(dt, 1e-4) / 0.7);
    this.walk += (want - this.walk) * Math.min(1, dt * 9);
    const w = this.walk,
      p = this.phase,
      A = this.swing * w,
      breathe = Math.sin(this.t * 1.7);
    const leg = (ph) => {
      const th = A * Math.sin(ph) + 0.03 * w,
        kn = 0.03 + w * (0.1 + this.swing * 1.75 * Math.max(0, Math.cos(ph + 0.35)) ** 1.4);
      return [th, kn];
    };
    const [tl, kl] = leg(p),
      [tr, kr] = leg(p + Math.PI);
    b[7].rotation.x = -tl;
    b[8].rotation.x = kl;
    b[9].rotation.x = -tr;
    b[10].rotation.x = kr;
    const toe = (ph, th, kn) => th - kn + w * (0.24 * Math.max(0, Math.sin(ph + 0.1)) - 0.34 * Math.max(0, -Math.sin(ph - 0.25)) ** 3) * -1;
    b[11].rotation.x = toe(p, tl, kl);
    b[12].rotation.x = toe(p + Math.PI, tr, kr);
    const drop = Math.max(L1 * Math.cos(tl) + L2 * Math.cos(tl - kl), L1 * Math.cos(tr) + L2 * Math.cos(tr - kr));
    const sway = Math.sin(this.t * 0.8) * 0.012 * (1 - w);
    b[0].position.set(sway - Math.cos(p) * 0.012 * w, ANKLE + drop + (REST[0][1] - HIP), 0);
    b[0].rotation.set(0.02 * w, Math.sin(p) * -0.1 * w, Math.cos(p) * 0.045 * w - sway * 1.5);
    b[1].rotation.set(0.045 * w + breathe * 0.008 + this.reach * 0.1, Math.sin(p) * 0.2 * w, Math.cos(p) * -0.05 * w + sway);
    b[2].rotation.set(
      -0.04 * w + this.nod * Math.sin(this.t * 9) * 0.13 + (1 - w) * Math.sin(this.t * 0.9) * 0.03,
      Math.sin(p) * -0.1 * w + this.turnHead + this.shake * Math.sin(this.t * 11) * 0.38,
      0,
    );
    const arm = 0.62 * w,
      out = 0.1 + (this.look.wide || 1) * 0.03;
    const back = Math.sin(p) * arm;
    b[3].rotation.set(back, 0, out);
    b[4].rotation.set(-0.16 - w * (0.22 + Math.max(0, -Math.sin(p)) * 0.4), 0, -0.06);
    b[5].rotation.set(-back * (1 - this.carry * 0.65), 0, -out);
    b[6].rotation.set((-0.16 - w * (0.22 + Math.max(0, Math.sin(p)) * 0.4)) * (1 - this.carry * 0.75), 0, 0.06);
    if (this.reach) {
      const r = this.reach;
      b[5].rotation.x += (-0.95 - b[5].rotation.x) * r;
      b[6].rotation.x += (-0.55 - b[6].rotation.x) * r;
    }
    if (this.wave) {
      const r = this.wave;
      b[3].rotation.x *= 1 - r;
      b[3].rotation.z += (2.5 - out) * r;
      b[4].rotation.set(0, 0, (0.35 + Math.sin(this.t * 8) * 0.35) * r);
    }
    if (this.headLoad) {
      b[3].rotation.set(-0.35, 0, 2.62);
      b[4].rotation.set(-0.25, 0, 0.62);
      b[2].rotation.set(0, 0, 0);
      b[1].rotation.z = 0;
    }
    if (this.umbrella) {
      b[3].rotation.set(-0.35, 0, 0.02);
      b[4].rotation.set(-1.9, 0, 0);
    }
  }
  release() {
    this.children[0].skeleton.dispose();
  }
  hand(target) {
    return this.bones[6].localToWorld(target.set(0, -0.3, 0));
  }
  top(target = v) {
    return target.copy(this.position).setY(this.position.y + (this.umbrella ? 2.32 : 1.95) * (this.look.size || 1));
  }
}

const c = (color) => ({ color }),
  pat = (pattern) => ({ pattern });
const S = ['#6f4329', '#84523a', '#9a6545', '#ad7852', '#5f3a26'];
export const LOOKS = [
  {
    woman: true,
    style: 'wrapper',
    top: pat('suns'),
    skin: S[1],
    head: 'gele',
    gele: c('#f2b632'),
    sleeve: 'bell',
    wide: 1.16,
    shoe: 'sandal',
    bangle: true,
  },
  { style: 'tee', top: c('#e4572e'), bottom: pat('denim'), skin: S[0], head: 'fade', shoe: '#f1efe9', watch: true },
  { woman: true, style: 'tee', top: c('#f7c548'), bottom: c('#22304d'), skin: S[2], head: 'braids', shoe: 'sandal' },
  {
    style: 'kaftan',
    top: c('#dfe8ee'),
    bottom: c('#dfe8ee'),
    skin: S[4],
    head: 'fila',
    fila: pat('asooke'),
    shoe: 'sandal',
    wide: 1.12,
    beard: true,
  },
  { woman: true, style: 'gown', top: pat('leaves'), skin: S[3], head: 'bun', shoe: 'sandal', bangle: true },
  { style: 'tee', top: c('#1f7a8c'), bottom: c('#8a7556'), skin: S[1], head: 'fade', collar: '#19606e', shoe: '#5a3520' },
  {
    woman: true,
    style: 'wrapper',
    top: pat('petals'),
    sash: c('#1f7a8c'),
    skin: S[4],
    head: 'gele',
    gele: c('#1f7a8c'),
    sleeve: 'bell',
    wide: 1.08,
    shoe: 'sandal',
  },
  {
    style: 'tee',
    top: pat('check'),
    bottom: c('#1f3f7a'),
    shorts: true,
    skin: S[2],
    head: 'fade',
    collar: '#ffffff',
    shoe: '#1d1d20',
    size: 0.76,
  },
  {
    woman: true,
    style: 'gown',
    top: pat('check'),
    skin: S[1],
    head: 'braids',
    shoe: '#1d1d20',
    size: 0.77,
    belt: '#1f3f7a',
    earring: false,
  },
  { style: 'kaftan', top: pat('adire'), bottom: c('#1d2f6f'), skin: S[2], head: 'fila', fila: c('#1d2f6f'), shoe: 'sandal', wide: 1.04 },
  { woman: true, style: 'wrapper', top: pat('waves'), skin: S[3], head: 'gele', gele: pat('waves'), sleeve: 'short', shoe: 'sandal' },
  { style: 'tee', top: c('#f4f1ea'), bottom: c('#4c5a3a'), skin: S[4], head: 'afro', shoe: '#d2452f', watch: true },
];
export const SELLERS = {
  female: {
    woman: true,
    style: 'tee',
    top: c('#ffffff'),
    bottom: pat('denim'),
    skin: S[1],
    head: 'scarf',
    scarf: '#d5342a',
    shoe: '#f1efe9',
    apron: '#f4b52e',
  },
  male: { style: 'tee', top: c('#ffffff'), bottom: pat('denim'), skin: S[1], head: 'fade', shoe: '#f1efe9', apron: '#f4b52e' },
  tunde: {
    woman: true,
    style: 'wrapper',
    top: pat('diamonds'),
    skin: S[2],
    head: 'gele',
    gele: c('#6b2d8a'),
    sleeve: 'bell',
    wide: 1.18,
    shoe: 'sandal',
    glasses: true,
    bangle: true,
  },
  chidi: {
    style: 'tee',
    sleeve: 'long',
    top: c('#22335c'),
    bottom: c('#2a2a30'),
    skin: S[4],
    head: 'fila',
    fila: pat('asooke'),
    apron: '#f3f0e8',
    beard: true,
  },
  bola: { woman: true, style: 'gown', top: c('#c8324b'), skin: S[3], head: 'bun', shoe: 'sandal' },
  emeka: {
    style: 'tee',
    top: c('#f0c23a'),
    bottom: c('#3b4a6b'),
    skin: S[2],
    head: 'capbill',
    cap: '#23324f',
    collar: '#d3a628',
    shoe: '#1d1d20',
  },
  aisha: {
    woman: true,
    style: 'wrapper',
    top: pat('waves'),
    sash: c('#d1495b'),
    skin: S[3],
    head: 'gele',
    gele: c('#d1495b'),
    sleeve: 'bell',
    shoe: 'sandal',
    bangle: true,
  },
  hawker: {
    woman: true,
    style: 'wrapper',
    top: pat('zigzag'),
    skin: S[0],
    head: 'scarf',
    scarf: '#5d2a7d',
    sleeve: 'short',
    shoe: 'sandal',
  },
};
