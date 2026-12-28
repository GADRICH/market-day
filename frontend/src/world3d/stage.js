// The 3D market. One stage is made for the whole game and moved between
// screens, because phones only allow a few 3D pictures on a page.
import * as THREE from 'three';
import { naira } from '../format.js';
import { Person, LOOKS, SELLERS } from './people.js';
import { makeStreet, makeStall, makeBag, makeHeadTray, makeHandUmbrella, makeRain } from './world.js';
import { makeAkaraSeller, makeGenerator } from './corner.js';
import { stallPlaces, cornerPlaces, cameraFor, isTall } from './places.js';

const { smoothstep } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const BAGS = ['#ffffff', '#1f1f22', '#d2352c', '#2f6db3'];
const PASSERS_BY = [7, 8, 1, 4];
const WEATHER = {
  sunny: {
    sky: 'linear-gradient(#7fbfe6,#cfe6ee 38%,#f6e3c6 62%,#f3dcc0)',
    fog: '#f3dcc0',
    sun: ['#ffe3b5', 3.1],
    air: ['#dcecff', '#c58a5c', 1.75],
    ground: '#ffffff',
  },
  hot: {
    sky: 'linear-gradient(#8cc3dc,#f0e2b8 40%,#fbd9a0 62%,#f6cf98)',
    fog: '#f8d6a2',
    sun: ['#ffd08a', 3.9],
    air: ['#fff0d0', '#d08c50', 1.8],
    ground: '#fff0d8',
  },
  rainy: {
    sky: 'linear-gradient(#7d8f9b,#a9b7be 45%,#bcc3c2)',
    fog: '#a9b4b8',
    sun: ['#d5e2ee', 1.2],
    air: ['#dbe8f4', '#a08a7c', 2.7],
    ground: '#cdbfba',
  },
};
const TURN = 4.5; // the fastest anyone turns round while walking, in radians a second
const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

const GIVE_UP_AFTER = 6; // seconds without 3D before showing the flat picture

export class Stage {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'md-3d-canvas';
    const small = Math.min(window.innerWidth, window.innerHeight) < 640;
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.12;
    this.renderer = r;
    this.sharpness = small ? 1.5 : 1.75;
    // Phones take 3D away when you switch to another app, and give it back when
    // you return (three.js then sets itself up again). So wait for it, and only
    // give up if it stays away while the page is being looked at.
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      this.away = 0;
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.slow = this.since = 0; // setting up again is slow, but it isn't a slow phone
      this.sizeKey = '';
      this.resize();
    });

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#f3dcc0', 20, 52);
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 90);
    this.air = new THREE.HemisphereLight('#dcecff', '#c58a5c', 1.75);
    const fill = new THREE.DirectionalLight('#fff1e0', 0.85); // keeps faces bright under the umbrellas
    fill.position.set(3, 3, 12);
    const sun = new THREE.DirectionalLight('#ffe3b5', 3.1);
    sun.position.set(-8, 13, 9);
    sun.target.position.set(0, 0, -1);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 11, bottom: -10, near: 1, far: 40 });
    sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = small ? 0.045 : 0.025;
    this.sun = sun;
    this.scene.add(this.air, fill, sun, sun.target);
    this.street = makeStreet(this.scene);
    this.rain = makeRain();
    this.rain.visible = false;
    this.scene.add(this.rain);

    this.akara = makeAkaraSeller();
    this.generator = makeGenerator();
    this.scene.add(this.akara.group, this.generator.group);

    this.made = {}; // stalls by seller
    this.stalls = []; // the ones on show, in order
    this.people = [];
    this.view = 'market';
    this.speed = 1;
    this.passer = 0;
    this.umbrellas = 0; // handed out so far, so that colours take turns
    this.drag = this.dragTo = 0;
    this.slow = 0;
    this.level = 0;
    this.eye = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.spare = new THREE.Vector3();
    this.watchDrag();
    this.resizer = new ResizeObserver(() => this.resize());
    this.seen = new IntersectionObserver((list) => {
      this.visible = list[list.length - 1].isIntersecting;
    });
    this.frame = this.frame.bind(this);
  }

  // ---- on and off the page ----
  attach(box, labels, onFail) {
    this.detach();
    this.box = box;
    this.labels = labels;
    this.onFail = onFail;
    this.visible = true;
    box.prepend(this.canvas);
    this.resizer.observe(box);
    this.seen.observe(box);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  detach() {
    cancelAnimationFrame(this.raf);
    this.resizer.disconnect();
    this.seen.disconnect();
    this.clear();
    for (const s of this.stalls) s.tag?.remove();
    for (const s of this.stalls) s.tag = null;
    this.canvas.remove();
    this.box = null;
  }

  fail() {
    this.failed = true;
    this.onFail?.();
  }

  // ---- what is on show ----
  // sellers: [{ id, look, name, price, stock }], stock is how many are left. The first one is you.
  show({ view, sellers, product, weather }) {
    this.view = view;
    const ids = sellers.map((s) => s.id).join();
    if (ids !== this.ids) {
      for (const s of this.stalls) {
        this.scene.remove(s.group);
        s.tag?.remove();
        s.tag = null;
      }
      this.stalls = sellers.map(({ id }) => {
        const s = (this.made[id] ||= { ...makeStall(id), id });
        s.slots = [null, null, null];
        this.scene.add(s.group);
        return s;
      });
      this.ids = ids;
    }
    sellers.forEach((d, i) => {
      const s = this.stalls[i];
      if (s.lookId !== d.look) {
        if (s.seller) s.group.remove(s.seller);
        s.seller = new Person(SELLERS[d.look] || SELLERS.bola, `seller-${d.look}`);
        s.seller.position.set(-0.02, 0, -0.78);
        s.group.add(s.seller);
        s.lookId = d.look;
      }
      const text = naira(d.price);
      if (s.priceText !== text) {
        s.setPrice(text);
        s.priceText = text;
      }
      s.setProduct(product);
      s.setStock(d.stock);
      s.stock = d.stock;
      if (!s.tag) {
        s.tag = document.createElement('div');
        this.labels.append(s.tag);
      }
      const out = d.stock <= 0 && view === 'market';
      const key = `${d.name}|${text}|${out}`;
      if (s.tagKey !== key || !s.tag.firstChild) {
        s.tag.className = `md-3d-tag${d.id === 'you' ? ' mine' : ''}${out ? ' out' : ''}`;
        const name = document.createElement('span');
        name.textContent = d.name;
        const price = document.createElement('strong');
        price.textContent = out ? 'Sold out' : text;
        s.tag.replaceChildren(name, price);
        s.tagKey = key;
      }
    });
    if (weather !== this.weather) this.setWeather(weather);
    this.resize();
  }

  setWeather(weather) {
    const w = WEATHER[weather] || WEATHER.sunny;
    this.weather = weather;
    this.canvas.style.background = w.sky;
    this.scene.fog.color.set(w.fog);
    this.sun.color.set(w.sun[0]);
    this.sun.intensity = w.sun[1];
    this.air.color.set(w.air[0]);
    this.air.groundColor.set(w.air[1]);
    this.air.intensity = w.air[2];
    this.street.ground.material.color.set(w.ground);
    this.rain.visible = weather === 'rainy';
    for (const p of this.people) this.shelter(p);
    this.akara.shelter(weather === 'rainy');
  }

  // Everyone in the street has an umbrella up while it rains.
  shelter(p) {
    if (p.headLoad) return; // hands full
    const wet = this.weather === 'rainy';
    if (wet !== !!p.umbrella) p.hold(wet ? makeHandUmbrella(this.umbrellas++) : null);
  }

  resize() {
    if (!this.box || !this.stalls.length) return;
    const w = this.box.clientWidth,
      h = this.box.clientHeight;
    if (!w || !h) return;
    const tall = this.view === 'market' && isTall(w / h);
    const key = [w, h, this.view, this.ids, this.level].join();
    if (key === this.sizeKey) return;
    this.sizeKey = key;
    this.w = w;
    this.h = h;
    this.tall = tall;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.sharpness));
    this.renderer.setSize(w, h, false);
    stallPlaces(this.stalls.length, tall).forEach((p, i) => {
      const s = this.stalls[i];
      s.back = p.back;
      s.group.position.set(p.x, 0, p.z);
      s.group.rotation.y = p.turn;
      s.group.updateMatrixWorld();
    });
    const corner = cornerPlaces(this.stalls.length, tall);
    for (const k of ['akara', 'generator']) {
      const { group } = this[k];
      group.position.set(corner[k].x, 0, corner[k].z);
      group.rotation.y = corner[k].turn;
    }
    this.akara.buyer.visible = tall; // out of sight behind a table on wide screens
    const c = cameraFor(this.stalls.length, w / h, this.view, this.stalls[0].group.position, w < 640);
    this.camera.aspect = w / h;
    this.camera.fov = c.fov;
    this.camera.updateProjectionMatrix();
    this.eye.set(...c.position);
    this.look.set(...c.look);
    this.swing = c.swing;
    this.draw(0);
  }

  // ---- the day ----
  // crowd: shoppers with { stall, outcome, words, look, arrive }, arrive in seconds.
  // onDecide(shopper) is called as each one buys, or gives up on buying.
  startDay(crowd, onDecide) {
    this.clear();
    const lead = 6;
    this.day = { t: -lead, onDecide, queue: crowd.map((s, k) => ({ ...s, k, at: s.arrive - (s.stall ? 4.6 : 5) })) };
    for (let t = 0; t < lead; t += 0.05) this.step(0.05); // the first shoppers are already on their way
  }

  clear() {
    for (const p of this.people) this.remove(p);
    this.people = [];
    this.day = null;
    for (const s of this.stalls) s.slots = [null, null, null];
  }

  remove(p) {
    this.scene.remove(p);
    p.bubble?.el.remove();
    p.release();
  }

  // ---- shoppers ----
  edge(side) {
    return new THREE.Vector3(
      side * (this.tall ? 5.2 : 4.5 + this.stalls.length * 1.6),
      0,
      this.tall ? 5.6 + Math.random() * 1.1 : 2.9 + Math.random() * 1.9,
    );
  }

  add(key, look, from) {
    const p = new Person(look, key);
    p.position.copy(from);
    p.speed = (look.size ? 0.88 : 1) * (1.45 + Math.random() * 0.3) * (look.style === 'wrapper' ? 0.92 : 1.05);
    p.path = [];
    p.spin = 0; // how fast they are turning
    this.shelter(p);
    this.scene.add(p);
    this.people.push(p);
    return p;
  }

  enter(s) {
    const stall = this.stalls.find((q) => q.id === s.stall);
    // Most people come from the nearer end of the street.
    const near = stall && Math.abs(stall.group.position.x) > 1 ? Math.sign(stall.group.position.x) : 0;
    const side = near && s.k % 4 ? near : s.k % 2 ? 1 : -1;
    const n = (s.k * 5) % LOOKS.length; // neighbours never look alike
    const p = this.add(`look-${n}`, LOOKS[n], this.edge(side));
    p.s = s;
    p.stall = stall;
    p.rotation.y = -side * 1.57;
    p.exit = near || (s.k % 3 ? -side : side);
    p.state = stall ? 'wait' : 'leave';
    if (!stall) {
      p.path = [this.edge(-side)];
      this.decide(p);
    }
  }

  decide(p) {
    if (p.decided) return;
    p.decided = true;
    this.day?.onDecide?.(p.s);
  }

  slotAt(stall, k) {
    const g = stall.group;
    return new THREE.Vector3((k - 1) * 0.74 + 0.05, 0, 1.12 + (k === 1 ? 0.06 : 0)).applyAxisAngle(UP, g.rotation.y).add(g.position);
  }

  lane(stall) {
    return stall.back ? -0.8 : this.tall ? 5.2 : 2.7;
  }

  // Someone who will find the stall empty lets the last buyers go first.
  tooSoon(p) {
    return p.s.outcome === 'sold_out' && p.stall.stock > 0
      && this.people.some((q) => q.stall === p.stall && q.s.outcome === 'bought' && !q.decided);
  }

  // To a spot in the street a little way off the stall.
  approach(p) {
    if (p.near) {
      if (!p.path.length) p.rotation.y += turnTo(p.rotation.y, Math.PI + p.stall.group.rotation.y) * 0.08;
      return;
    }
    p.near = true;
    const g = p.stall.group.position,
      z = this.lane(p.stall),
      spread = ((p.s.k % 5) - 2) * 0.5;
    const spot = new THREE.Vector3(g.x + spread, 0, z + (p.stall.back ? 0.3 : 0.5 + (p.s.k % 2) * 0.6));
    const side = Math.sign(p.position.x) || 1;
    p.path = p.stall.back ? [new THREE.Vector3(side * 3.5, 0, 4.4), new THREE.Vector3(side * 3.2, 0, z), spot] : [spot];
  }

  goTo(p, k) {
    p.path = [this.slotAt(p.stall, k)];
    p.state = 'go';
  }

  leave(p) {
    p.path = p.stall.back
      ? [new THREE.Vector3(0, 0, 0.1), new THREE.Vector3(0, 0, 4.6), this.edge(p.exit)]
      : [new THREE.Vector3(p.position.x + p.exit * 0.5, 0, this.lane(p.stall) + 0.4), this.edge(p.exit)];
    p.state = 'leave';
  }

  say(p, text) {
    const el = document.createElement('div');
    el.className = `md-3d-say${text[0] === '+' ? ' mine' : ''}`;
    el.textContent = text;
    this.labels.append(el);
    p.bubble = { el, t: 1.9 };
  }

  walk(p, dt) {
    const to = p.path[0],
      last = p.path.length === 1;
    const dx = to.x - p.position.x,
      dz = to.z - p.position.z,
      d = Math.hypot(dx, dz);
    // Only a place at the table needs an exact stop. Asking for one elsewhere
    // makes people circle round the spot, because they can't turn that tightly.
    if (d < (!last || p.state === 'leave' ? 0.55 : p.state === 'go' ? 0.05 : 0.3)) {
      p.path.shift();
      if (!p.path.length) {
        if (p.state === 'wait') return 0;
        if (p.state === 'go') {
          p.state = 'shop';
          p.time = p.spin = 0;
        } else p.state = 'gone';
      }
      return 0;
    }
    const arriving = last && p.state === 'go' && d < 0.8;
    let vx = dx / d,
      vz = dz / d;
    if (!arriving) {
      // step around other people
      for (const q of this.people) {
        const ax = p.position.x - q.position.x,
          az = p.position.z - q.position.z,
          r = Math.hypot(ax, az);
        if (q === p || r >= 0.95 || r < 0.001) continue;
        const f = (0.95 - r) * 1.5;
        vx += (ax / r) * f - (az / r) * f * 0.7;
        vz += (az / r) * f + (ax / r) * f * 0.7;
      }
    }
    const turn = turnTo(p.rotation.y, Math.atan2(vx, vz));
    // Ease into and out of each turn, so nobody snaps round or twitches in a crowd.
    const spin = Math.max(-TURN, Math.min(TURN, turn * 6));
    p.spin += (spin - p.spin) * Math.min(1, dt * 14);
    p.rotation.y += p.spin * dt;
    const moved = Math.min(d, p.speed * Math.max(0.12, Math.cos(turn)) * (last && p.state === 'go' ? Math.min(1, 0.35 + d) : 1) * dt);
    p.position.x += (arriving ? dx / d : Math.sin(p.rotation.y)) * moved;
    p.position.z += (arriving ? dz / d : Math.cos(p.rotation.y)) * moved;
    return moved;
  }

  shop(p, dt) {
    const s = p.stall,
      buying = p.s.outcome === 'bought';
    const t = (p.time += dt);
    p.rotation.y += turnTo(p.rotation.y, Math.PI + s.group.rotation.y + (p.slot - 1) * 0.22) * Math.min(1, dt * 7);
    if (buying) {
      p.reach = smoothstep(t, 0.5, 0.9) * (1 - smoothstep(t, 1.5, 1.9));
      s.serve = Math.max(s.serve || 0, p.reach);
      if (t > 1.2 && !p.bag) {
        p.bag = makeBag(BAGS[p.s.k % BAGS.length]);
        p.bag.position.set(0, -0.33, 0);
        p.bones[6].add(p.bag);
        p.carry = 1;
      }
    } else p.shake = t > 0.6 && t < 1.5 ? 1 : 0;
    if (t > (buying ? 1.2 : 0.6)) this.decide(p);
    if (t > (buying ? 1.2 : 0.6) && p.s.words && !p.said) {
      p.said = true;
      // Nobody says it is sold out while there is still some on the table.
      if (p.s.outcome !== 'sold_out' || s.stock <= 0) this.say(p, p.s.words);
    }
    if (t > (buying ? 2 : 1.7)) {
      p.shake = p.reach = 0;
      s.slots[p.slot] = null;
      this.leave(p);
    }
  }

  step(dt) {
    if (this.day) {
      this.day.t += dt;
      const { queue } = this.day,
        most = this.tall ? 16 : 26;
      while (queue.length && queue[0].at <= this.day.t && this.people.length < most) this.enter(queue.shift());
    }
    this.passBy(dt);
    for (const p of this.people) {
      if (p.state === 'wait') {
        // Take a place at the table once near it; until then walk up, or stand in line.
        const g = p.stall.group.position,
          near = Math.hypot(p.position.x - g.x, p.position.z - g.z) < 4.4;
        const k = near && !this.tooSoon(p) ? [1, 0, 2].find((q) => !p.stall.slots[q]) : undefined;
        if (k === undefined) this.approach(p);
        else {
          p.stall.slots[k] = p;
          p.slot = k;
          this.goTo(p, k);
        }
      }
      const moved = p.path.length ? this.walk(p, dt) : 0;
      if (p.state === 'shop') this.shop(p, dt);
      p.pose(dt, moved);
      if (p.bag) p.bag.rotation.x = -(p.bones[5].rotation.x + p.bones[6].rotation.x) * 0.9; // hangs straight down
      if (p.bubble && (p.bubble.t -= dt) <= 0) {
        p.bubble.el.remove();
        p.bubble = null;
      }
      if (p.state === 'gone') this.remove(p);
    }
    this.people = this.people.filter((p) => p.state !== 'gone');
    this.stalls.forEach((s, i) => {
      const me = s.seller;
      me.reach += ((s.serve || 0) - me.reach) * Math.min(1, dt * 8);
      s.serve = 0;
      me.wave = me.reach < 0.1 ? Math.max(0, Math.sin(me.t * 0.5 + i * 1.7) * 4 - 3) : 0;
      me.pose(dt, 0);
    });
    if (this.akara.group.visible) {
      this.akara.step(dt);
      this.generator.step(dt);
    }
    if (this.rain.visible) this.rain.userData.fall(dt);
  }

  // Someone who is only passing: a hawker with oranges, or a child in uniform.
  passBy(dt) {
    this.passer -= dt;
    if (this.passer > 0) return;
    this.passer = this.day ? 12 : 6;
    if (this.people.length > 12) return;
    const side = Math.random() < 0.5 ? 1 : -1,
      hawker = this.weather !== 'rainy' && Math.random() < 0.5, // no hand free for an umbrella
      n = pickOne(PASSERS_BY);
    const z = this.view === 'morning' ? 2.4 : this.tall ? 6.2 : 4.4;
    const p = this.add(hawker ? 'hawker' : `look-${n}`, hawker ? SELLERS.hawker : LOOKS[n], this.edge(side).setZ(z));
    p.state = 'leave';
    p.path = [this.edge(-side).setZ(z)];
    p.rotation.y = -side * 1.57;
    if (hawker) {
      p.headLoad = true;
      const tray = makeHeadTray();
      tray.position.set(0, 0.37, -0.01);
      p.bones[2].add(tray);
    }
  }

  // ---- drawing ----
  watchDrag() {
    let from = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      from = [e.clientX, this.dragTo];
    });
    window.addEventListener('pointermove', (e) => {
      if (from) this.dragTo = Math.max(-1, Math.min(1, from[1] - (e.clientX - from[0]) / 260));
    });
    for (const end of ['pointerup', 'pointercancel'])
      window.addEventListener(end, () => {
        from = null;
      });
  }

  place(el, at) {
    const p = at.project(this.camera),
      half = el.offsetWidth / 2 + 4;
    const x = Math.max(half, Math.min(this.w - half, (p.x * 0.5 + 0.5) * this.w)),
      y = Math.max(el.offsetHeight + 4, (0.5 - p.y * 0.5) * this.h);
    el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
    return p.x > -1.02 && p.x < 1.02;
  }

  draw(dt) {
    this.drag += (this.dragTo - this.drag) * Math.min(1, dt * 5);
    const a = this.drag * this.swing,
      { eye, look, camera } = this,
      r = eye.z - look.z;
    camera.position.set(look.x + Math.sin(a) * r, eye.y, look.z + Math.cos(a) * r);
    camera.lookAt(look);
    camera.updateMatrixWorld();
    this.renderer.render(this.scene, camera);
    for (const s of this.stalls) {
      if (!s.tag) continue;
      const seen = this.place(s.tag, this.spare.set(0.1, 2.42, 0.25).applyMatrix4(s.group.matrixWorld));
      s.tag.style.visibility = seen ? '' : 'hidden';
    }
    for (const p of this.people) if (p.bubble) this.place(p.bubble.el, p.top(this.spare));
  }

  frame(now) {
    this.raf = requestAnimationFrame(this.frame);
    const gap = (now - this.last) / 1000;
    if (this.paused || !this.visible || !this.w) {
      this.last = now;
      return;
    }
    if (this.view === 'morning' && gap < 0.03) return; // half the frames are enough while planning: saves battery
    this.last = now;
    if (this.lost) {
      this.away += Math.min(0.25, gap);
      if (this.away > GIVE_UP_AFTER) this.fail();
      return; // the market waits, so no shopper is missed
    }
    let left = Math.min(0.25, gap) * (this.view === 'market' ? this.speed : 1);
    while (left > 0.001) {
      const dt = Math.min(0.05, left);
      this.step(dt);
      left -= dt;
    }
    this.draw(Math.min(0.1, gap));
    if (gap < 0.5) this.watchSpeed(gap);
  }

  // If the phone can't keep up, draw less: fewer pixels, then no shadows, then
  // fewer pixels again. Only a phone that still can't manage 4 pictures a second gets
  // the flat market, where nobody swings their arms or legs.
  watchSpeed(gap) {
    this.slow += (gap - this.slow) * 0.04;
    this.since = (this.since || 0) + gap;
    if (this.since < 3 || this.slow < 0.045) return;
    this.since = 0;
    this.level = Math.min(4, this.level + 1);
    if (this.level === 1) this.sharpness = 1;
    else if (this.level === 2) {
      this.sun.castShadow = false;
      this.sharpness = 0.8;
    } else if (this.level === 3) this.sharpness = 0.6;
    else if (this.slow > 0.25) {
      this.fail();
      return;
    }
    this.resize();
  }
}

let stage = null;
export function getStage() {
  stage ||= new Stage();
  return stage;
}
