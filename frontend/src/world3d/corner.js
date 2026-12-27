// The noisy corner of the market: a woman frying akara (bean cakes) with her
// radio beside her, a boy waiting for his, and a small generator.
import * as THREE from 'three';
import { isCalling } from '../recordings.js';
import { Person, LOOKS } from './people.js';
import { Batch, M, box, rbox, cyl, canvas, makeHandUmbrella } from './world.js';

const FRYER = {
  woman: true,
  style: 'wrapper',
  top: { pattern: 'leaves' },
  skin: '#84523a',
  head: 'scarf',
  scarf: '#1f7a8c',
  sleeve: 'short',
  wide: 1.14,
  shoe: 'sandal',
  apron: '#f4ede0',
};
const OIL = 0.83; // how high the oil stands
const POT = [0, 0, 0.62]; // in front of her

// Bean cakes: flatter and rougher than puff-puff, and a deeper orange-brown.
function akaraShape() {
  const g = new THREE.IcosahedronGeometry(0.062, 3),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)],
      k = 1 + 0.09 * Math.sin(x * 95 + z * 40) * Math.sin(y * 80 + 1) + 0.05 * Math.sin(z * 170 + y * 60);
    p.setXYZ(i, x * k * 1.08, y * k * 0.72, z * k);
  }
  g.computeVertexNormals();
  return g;
}
function akara(count) {
  const mesh = new THREE.InstancedMesh(akaraShape(), new THREE.MeshStandardMaterial({ roughness: 0.75 }), count);
  const tints = ['#b5551f', '#9c4418', '#c46a2a', '#a84c1c'].map((c) => new THREE.Color(c));
  for (let i = 0; i < count; i++) mesh.setColorAt(i, tints[(i * 3) % 4]);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

const puff = () =>
  canvas(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,.75)');
    g.addColorStop(0.5, 'rgba(255,255,255,.28)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });

// Puffs that rise, spread and fade, then start again.
class Smoke {
  constructor(map, { count, at, rise, size, color, strength }) {
    Object.assign(this, { at, rise, size, strength, t: 0, group: new THREE.Group() });
    this.puffs = Array.from({ length: count }, (_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, opacity: 0 }));
      s.userData.k = i / count;
      this.group.add(s);
      return s;
    });
  }
  step(dt) {
    this.t += dt;
    for (const s of this.puffs) {
      const k = (this.t * 0.32 + s.userData.k) % 1,
        [x, y, z] = this.at;
      s.position.set(x + Math.sin(this.t * 0.9 + s.userData.k * 9) * 0.1 * k + k * 0.22, y + k * this.rise, z);
      s.scale.setScalar(this.size * (0.45 + k * 1.3));
      s.material.opacity = this.strength * Math.min(1, k * 6) * (1 - k);
    }
  }
}

function fryingPlace() {
  const b = new Batch(),
    [px, , pz] = POT;
  // an oil drum cut in half for a stove, with the fire showing at its door
  b.add(cyl(0.34, 0.34, 0.62, 22), '#5b5a58', M(px, 0.35, pz));
  for (const y of [0.1, 0.36, 0.62]) b.add(new THREE.TorusGeometry(0.343, 0.014, 6, 26).rotateX(Math.PI / 2), '#76736e', M(px, y, pz));
  b.add(rbox(0.3, 0.2, 0.05, 0.02), '#1c1411', M(px, 0.2, pz + 0.325));
  for (const [x, r] of [[-0.09, 0.3], [0.03, -0.2], [0.1, 0.1]]) b.add(cyl(0.028, 0.034, 0.44, 7), '#6b4427', M(px + x, 0.12, pz + 0.42, Math.PI / 2 - 0.1, r));
  // wide black pot
  b.add(
    new THREE.LatheGeometry(
      [[0, 0.62], [0.26, 0.64], [0.4, 0.74], [0.46, 0.9], [0.49, 0.905], [0.485, 0.92], [0.44, 0.91], [0.38, 0.76], [0.25, 0.68], [0, 0.66]].map((q) => new THREE.Vector2(...q)),
      32,
    ),
    '#2a2725',
    M(px, 0, pz),
  );
  for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.06, 0.014, 6, 12), '#2a2725', M(px + 0.5 * s, 0.88, pz));
  // low table with the tray of finished akara and the bowl of beans batter
  b.add(box(1.0, 0.05, 0.62), '#96683f', M(-0.92, 0.6, 0.55));
  for (const x of [-1.36, -0.48]) for (const z of [0.3, 0.8]) b.add(box(0.05, 0.6, 0.05), '#7b5536', M(x, 0.3, z));
  b.add(cyl(0.3, 0.24, 0.06, 26), '#dfe6ea', M(-1.08, 0.655, 0.56));
  b.add(cyl(0.19, 0.13, 0.17, 22), '#2f6db3', M(-0.62, 0.71, 0.58)).add(cyl(0.165, 0.165, 0.02, 22), '#ecd9ae', M(-0.62, 0.788, 0.58));
  // stool with the radio
  b.add(rbox(0.5, 0.05, 0.36, 0.02), '#a8713f', M(0.98, 0.5, 0.42));
  for (const x of [0.79, 1.17]) for (const z of [0.3, 0.54]) b.add(box(0.045, 0.5, 0.045), '#7b5536', M(x, 0.25, z));
  b.add(rbox(0.42, 0.25, 0.13, 0.03), '#b3261e', M(0.98, 0.655, 0.42));
  for (const s of [-1, 1]) {
    b.add(cyl(0.075, 0.075, 0.02, 20), '#22262a', M(0.98 + 0.115 * s, 0.645, 0.488, Math.PI / 2)).add(cyl(0.032, 0.032, 0.026, 14), '#a9b0b5', M(0.98 + 0.115 * s, 0.645, 0.489, Math.PI / 2));
  }
  b.add(box(0.13, 0.035, 0.02), '#f4ede0', M(0.98, 0.742, 0.486))
    .add(new THREE.TorusGeometry(0.13, 0.011, 6, 16, Math.PI), '#22262a', M(0.98, 0.775, 0.42))
    .add(cyl(0.005, 0.005, 0.52, 6), '#c9ccd0', M(1.24, 1.0, 0.4, 0, 0, -0.35));
  return b.mesh({ roughness: 0.7 });
}

function skimmer() {
  const b = new Batch();
  b.add(cyl(0.011, 0.011, 0.56, 8), '#b9bec2', M(0, -0.28, 0)).add(cyl(0.085, 0.07, 0.02, 18), '#9aa0a5', M(0, -0.57, 0.03, 0.5));
  return b.mesh({ roughness: 0.4, metalness: 0.3 });
}

export function makeAkaraSeller() {
  const group = new THREE.Group(),
    map = puff();
  const seller = new Person(FRYER, 'akara-seller');
  seller.position.z = -0.08;
  const spoon = skimmer();
  spoon.position.set(0, -0.28, 0.02);
  seller.bones[6].add(spoon);
  const buyer = new Person(LOOKS[7], 'look-7');
  buyer.position.set(0.86, 0, 0.0);
  buyer.rotation.y = -0.7;
  group.add(fryingPlace(), seller, buyer);

  const oil = new THREE.Mesh(new THREE.CircleGeometry(0.415, 30).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#c07a1c', roughness: 0.12 }));
  oil.position.set(POT[0], OIL, POT[2]);
  oil.receiveShadow = true;
  const fire = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.13), new THREE.MeshBasicMaterial({ color: '#ff7a1a', toneMapped: false }));
  fire.position.set(POT[0], 0.19, POT[2] + 0.353);
  group.add(oil, fire);

  const frying = akara(9),
    done = akara(24),
    m = new THREE.Matrix4(),
    turn = new THREE.Euler();
  for (let i = 0; i < 24; i++) {
    const layer = i < 14 ? 0 : i < 21 ? 1 : 2,
      n = [14, 7, 3][layer],
      k = i - [0, 14, 21][layer],
      r = layer === 0 ? (k < 10 ? 0.215 : 0.09) : layer === 1 ? 0.13 : 0.055,
      a = ((layer === 0 ? (k < 10 ? k / 10 : (k - 10) / 4) : k / n) + layer * 0.07) * Math.PI * 2;
    m.makeRotationFromEuler(turn.set(i * 0.4, i * 1.3, 0.2)).setPosition(-1.08 + Math.cos(a) * r, 0.725 + layer * 0.07, 0.56 + Math.sin(a) * r);
    done.setMatrixAt(i, m);
  }
  group.add(frying, done);

  const steam = new Smoke(map, { count: 7, at: [POT[0], OIL + 0.12, POT[2]], rise: 1.5, size: 0.6, color: '#ffffff', strength: 0.75 });
  group.add(steam.group);
  let shade = null,
    t = 0,
    calling = 0; // 0 to 1, how far her free arm is up
  return {
    group,
    buyer,
    shelter(wet) {
      if (wet && !shade) {
        shade = makeHandUmbrella(5);
        shade.scale.setScalar(1.2);
        shade.position.set(-0.05, 0.8, -0.25);
        shade.rotation.x = 0.12;
        group.add(shade);
      }
      if (shade) shade.visible = wet;
      if (wet !== !!buyer.umbrella) buyer.hold(wet ? makeHandUmbrella(1) : null);
    },
    step(dt) {
      t += dt;
      // She stirs for a while, then lifts some out on to the tray.
      const lift = THREE.MathUtils.smoothstep(Math.sin(t * 0.7), 0.72, 0.95);
      seller.pose(dt, 0);
      const { bones } = seller;
      bones[1].rotation.x += 0.13;
      bones[1].rotation.y += 0.5 * lift * -1;
      bones[2].rotation.x += 0.22 * (1 - lift * 0.5);
      bones[5].rotation.set(-0.72 - lift * 0.35 + Math.sin(t * 3.1) * 0.09, 0, 0.12 + Math.cos(t * 3.1) * 0.12);
      bones[6].rotation.set(-0.62 - lift * 0.35, 0, 0.1);
      // Her free hand rests, or waves people over while she calls them.
      calling += ((isCalling() ? 1 : 0) - calling) * Math.min(1, dt * 7);
      const c = calling;
      bones[3].rotation.set(-0.3 - 0.9 * c, 0, 0.32 + 0.75 * c);
      bones[4].rotation.set(-1.0 - (0.45 + Math.sin(t * 9) * 0.4) * c, 0, -0.5 + 0.5 * c);
      bones[2].rotation.x -= 0.26 * c;
      spoon.rotation.x = 0.75 + lift * 0.4;
      buyer.nod = 0.5; // to the music
      buyer.pose(dt, 0);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + t * 0.16,
          r = 0.115 * Math.sqrt(i);
        m.makeRotationFromEuler(turn.set(Math.sin(t * 2.1 + i) * 0.16, i, Math.cos(t * 1.7 + i * 2) * 0.16)).setPosition(POT[0] + Math.cos(a) * r, OIL + 0.012 + Math.sin(t * 5 + i * 1.9) * 0.008, POT[2] + Math.sin(a) * r);
        frying.setMatrixAt(i, m);
      }
      frying.instanceMatrix.needsUpdate = true;
      fire.scale.set(1, 0.8 + Math.sin(t * 13) * 0.12 + Math.sin(t * 7.3) * 0.12, 1);
      fire.material.color.setHSL(0.065 + Math.sin(t * 9) * 0.015, 1, 0.5);
      steam.step(dt);
    },
  };
}

export function makeGenerator() {
  const group = new THREE.Group(),
    engine = new THREE.Group(),
    b = new Batch();
  b.add(rbox(0.62, 0.2, 0.4, 0.05), '#d2352c', M(0, 0.5, 0)) // fuel tank
    .add(cyl(0.05, 0.05, 0.04, 14), '#1f1f22', M(0.12, 0.62, 0))
    .add(rbox(0.3, 0.27, 0.32, 0.03), '#3a3d42', M(-0.13, 0.25, 0))
    .add(cyl(0.13, 0.13, 0.26, 20), '#8b9096', M(0.17, 0.24, 0, 0, 0, Math.PI / 2))
    .add(rbox(0.12, 0.13, 0.26, 0.03), '#6e6a66', M(-0.36, 0.33, 0))
    .add(cyl(0.02, 0.02, 0.12, 8), '#4b4845', M(-0.44, 0.36, 0.06, 0, 0, Math.PI / 2))
    .add(rbox(0.24, 0.15, 0.03, 0.01), '#f4ede0', M(0.1, 0.3, 0.19));
  for (const z of [-0.22, 0.22]) {
    b.add(cyl(0.017, 0.017, 0.76, 8), '#1f1f22', M(0, 0.07, z, 0, 0, Math.PI / 2)).add(cyl(0.017, 0.017, 0.76, 8), '#1f1f22', M(0, 0.64, z, 0, 0, Math.PI / 2));
    for (const x of [-0.38, 0.38]) b.add(cyl(0.017, 0.017, 0.58, 8), '#1f1f22', M(x, 0.355, z));
  }
  engine.add(b.mesh({ roughness: 0.45 }));
  group.add(engine);
  const smoke = new Smoke(puff(), { count: 4, at: [-0.55, 0.4, 0.06], rise: 0.6, size: 0.24, color: '#8a8782', strength: 0.4 });
  group.add(smoke.group);
  let t = 0;
  return {
    group,
    step(dt) {
      t += dt;
      engine.position.set(Math.sin(t * 61) * 0.005, Math.abs(Math.sin(t * 47)) * 0.006, 0); // it shakes as it runs
      smoke.step(dt);
    },
  };
}
