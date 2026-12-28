// Draws the still pictures. Opened by scripts/pictures.mjs through pictures.html.
import * as THREE from 'three';
import { Person, LOOKS, SELLERS } from './people.js';
import { LIFT, SPOTS, TRAY } from './piles.js';
import { makeStreet, makeStall, makeBag, makeHandUmbrella } from './world.js';

const IDS = ['you', 'tunde', 'chidi', 'bola', 'emeka', 'aisha'];
await document.fonts.load('800 40px Grandstander');

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

function lit(...things) {
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight('#fff0d8', 2.6),
    fill = new THREE.DirectionalLight('#fff1e0', 0.9);
  sun.position.set(-4, 8, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, far: 40 });
  fill.position.set(3, 3, 12);
  scene.add(new THREE.HemisphereLight('#e6f1ff', '#c58a5c', 1.8), sun, fill, ...things);
  return scene;
}
function shoot(scene, camera, w, h, quality = 0.84) {
  renderer.setSize(w, h, false);
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/webp', quality);
}
// A flat view of a box `wide` x `high` metres around (x, y), from slightly above.
function flat(wide, high, x, y, pitch = 0.13, z = 0) {
  const c = new THREE.OrthographicCamera(-wide / 2, wide / 2, high / 2, -high / 2, 0.1, 40);
  c.position.set(x, y + Math.sin(pitch) * 12, z + Math.cos(pitch) * 12);
  c.lookAt(x, y, z);
  return c;
}
const person = (look, turn = 0) => {
  const p = new Person(look, `${JSON.stringify(look)}`);
  p.t = 0;
  p.pose(0.001, 0);
  p.rotation.y = turn;
  return p;
};

export const pictures = {};
for (const id of ['female', 'male', 'tunde', 'chidi', 'bola', 'emeka', 'aisha']) {
  pictures[`seller-${id}`] = () => shoot(lit(person(SELLERS[id])), flat(1.15, 1.54, 0, 1.43), 346, 461);
  pictures[`face-${id}`] = () => {
    const scene = lit(person(SELLERS[id], 0.12));
    scene.background = new THREE.Color('#9fd0e6');
    return shoot(scene, flat(0.6, 0.6, 0, 1.63, 0.04), 200, 200);
  };
}
// Only the named part of a stall, seen from the front.
function part(id, keep, product = 'puffpuff', stock = 1) {
  const s = makeStall(id, true);
  s.setProduct(product);
  s.setStock(stock);
  s.setPrice('');
  s.group.children.forEach((c, i) => {
    c.visible = !!keep(c, i);
  });
  return lit(s.group);
}
const isBasin = (c) => Math.abs(c.position.x - TRAY.x) < 0.01;
const isBoard = (c) => c.isGroup && !isBasin(c);
for (const id of IDS)
  pictures[`table-${id}`] = () =>
    shoot(
      part(id, (c, i) => i === 1 || i === 2),
      flat(2.42, 1.216, 0, 0.44),
      687,
      345,
    );
pictures.board = () => shoot(part('you', isBoard), flat(0.887, 0.957, -0.74, 1.1), 266, 287);
const FULL = 99;
// These two are laid over each other by the flat market, so both are centred on where the goods stand.
pictures['tray-empty'] = () => shoot(part('you', isBasin, 'puffpuff', 0), flat(1.4, 0.7, TRAY.x, TRAY.y, 0.32, 0.04), 664, 332);
for (const id of ['puffpuff', 'zobo', 'chargers']) {
  pictures[`one-${id}`] = () => {
    const [x, y, z] = SPOTS[0];
    return shoot(part('you', (c) => isBasin(c) && c.isGroup, id, 1), flat(0.24, 0.48, TRAY.x + x, TRAY.y + y + LIFT, 0.32, 0.04 + z), 160, 320);
  };
  pictures[`tray-${id}`] = () => shoot(part('you', isBasin, id, FULL), flat(1.6, 0.79, TRAY.x, 1.15, 0.32), 664, 328);
}
for (let n = 1; n <= 6; n++)
  for (const [view, rain] of ['back', 'front', 'bag'].flatMap((v) => [[v, false], [v, true]])) {
    pictures[`shopper-${n}-${view}${rain ? '-rain' : ''}`] = () => {
      const look = { ...LOOKS[n - 1] };
      const p = person(look, view === 'back' ? Math.PI : 0.25);
      if (rain) p.hold(makeHandUmbrella(n));
      for (let k = 0; k < 40; k++) p.pose(0.03, 0.045);
      if (view === 'bag') {
        const b = makeBag('#ffffff');
        b.position.set(0, -0.33, 0);
        p.bones[6].add(b);
      }
      // Same scale and same ground line, with room for the umbrella.
      return rain ? shoot(lit(p), flat(1.4, 2.6, 0, 1.245, 0.1), 287, 532) : shoot(lit(p), flat(0.86, 2.17, 0, 1.03, 0.1), 176, 444);
    };
  }
pictures.street = () => {
  const scene = lit();
  makeStreet(scene);
  scene.background = new THREE.Color('#a9d3e8');
  const c = new THREE.PerspectiveCamera(32, 1493 / 640, 0.1, 90);
  c.position.set(0, 2.6, 14);
  c.lookAt(0, 2.28, 0);
  return shoot(scene, c, 1493, 640, 0.72);
};
// For the home page: big goods, and people standing full length.
for (const id of ['puffpuff', 'zobo', 'chargers']) pictures[`home-${id}`] = () => shoot(part('you', isBasin, id, FULL), flat(1.4, 0.916, TRAY.x, 1.12, 0.36), 1100, 720);
for (const id of ['female', 'male', 'tunde', 'chidi', 'bola']) {
  pictures[`home-${id}`] = () => {
    const p = person(SELLERS[id], { female: 0.25, male: -0.2, tunde: 0.2, chidi: 0, bola: -0.25 }[id]);
    if (id === 'female' || id === 'chidi') p.wave = id === 'female' ? 1 : 0;
    p.t = 0.35;
    p.pose(0.001, 0);
    return shoot(lit(p), flat(1.2, 2.2, 0, 1.06, 0.08), 600, 1100);
  };
}
window.pictures = pictures;
