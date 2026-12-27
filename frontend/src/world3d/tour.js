// The home page's market: one 3D scene that the camera moves through as the
// visitor scrolls, from morning to evening. See src/home.js.
import * as THREE from 'three';
import { Stage } from './stage.js';

const mix = THREE.MathUtils.lerp;
const ease = (t) => t * t * (3 - 2 * t);

// Where the camera is at each stop. `wide`: how many metres must fit across
// the picture; `far`: never closer than this; x and `up` are the camera's
// place and `at` the height it looks at. `dx`, `dy` slide the picture, as a
// share of its size, to leave room for the words.
const STOPS = {
  wide: [
    { x: 0, wide: 15, far: 11.5, up: 2.1, at: 1.6, dx: 0, dy: -0.27 },
    { x: -4.75, wide: 9.2, far: 8, up: 2.5, at: 1.45, dx: 0.17, dy: -0.05 },
    { x: -0.6, wide: 17.5, far: 10, up: 3.4, at: 1.3, dx: -0.2, dy: -0.03 },
    { x: 0, wide: 15, far: 11, up: 2.7, at: 1.5, dx: 0.14, dy: -0.06 },
  ],
  tall: [
    { x: -3.35, wide: 6.6, far: 9, up: 2.3, at: 1.6, dx: 0, dy: -0.25 },
    { x: -4.75, wide: 3.7, far: 5, up: 2.2, at: 1.4, dx: 0, dy: 0.17 },
    { x: -3.35, wide: 6, far: 8, up: 3.8, at: 1.2, dx: 0, dy: 0.16 },
    { x: -1.7, wide: 6.8, far: 8, up: 3, at: 1.5, dx: 0, dy: 0.17 },
  ],
};
const FOV = 32;
const DAY = { sun: ['#ffe3b5', 3.1], air: ['#dcecff', '#c58a5c', 1.75], fog: '#f3dcc0' };
const DUSK = { sun: ['#ff9a5a', 1], air: ['#8f93d6', '#7a4a48', 1.45], fog: '#b9788a' };
const colours = [DAY, DUSK].map((d) => ({ sun: new THREE.Color(d.sun[0]), sky: new THREE.Color(d.air[0]), earth: new THREE.Color(d.air[1]), fog: new THREE.Color(d.fog) }));

export class Tour extends Stage {
  constructor() {
    super();
    this.canvas.style.pointerEvents = 'none';
    this.scene.fog.near *= 1.6; // this camera stands further back than the game's
    this.scene.fog.far *= 1.6;
    this.street.wires.visible = false; // the headline goes there
    this.akara.group.visible = this.generator.group.visible = false; // the page's pictures don't have them
    this.at = 0; // where the camera is between the stops, 0 to 3
    this.to = 0;
    this.pointer = [0, 0];
    this.lean = [0, 0];
    // A bulb under each umbrella, lit in the evening. Phones get two that shine on things.
    this.bulbs = [];
    this.glow = new THREE.MeshBasicMaterial({ color: '#f3ead6' });
    this.lights = Array.from({ length: Math.min(window.innerWidth, window.innerHeight) < 640 ? 2 : 4 }, () => {
      const l = new THREE.PointLight('#ffbf70', 0, 6, 1.6);
      this.scene.add(l);
      return l;
    });
  }

  setWeather(weather) {
    super.setWeather(weather);
    this.canvas.style.background = 'none'; // the page draws the sky
  }

  show(what) {
    super.show(what);
    this.stalls.forEach((s, i) => {
      if (s.bulb) return;
      s.bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), this.glow);
      s.bulb.position.set(0.1, 2.16, 0.2);
      s.group.add(s.bulb);
      s.group.updateMatrixWorld();
      if (this.lights[i]) this.lights[i].position.copy(s.bulb.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0, -0.1, 0.25));
    });
  }

  resize() {
    super.resize();
    if (!this.w) return;
    this.stops = STOPS[this.w / this.h < 0.95 ? 'tall' : 'wide'];
    this.camera.fov = FOV;
    this.aim(0);
  }

  // Moves the camera, and the time of day, towards where the visitor has scrolled to.
  aim(dt) {
    if (!this.stops) return;
    this.at += (this.to - this.at) * (dt ? Math.min(1, dt * 4.5) : 0);
    const i = Math.min(2, Math.floor(this.at)),
      t = ease(this.at - i),
      a = this.stops[i],
      b = this.stops[i + 1],
      aspect = this.w / this.h;
    const v = (k) => mix(a[k], b[k], t);
    const away = (s) => Math.max(s.far, s.wide / (2 * Math.tan((FOV * Math.PI) / 360) * aspect));
    for (const k of [0, 1]) this.lean[k] += (this.pointer[k] - this.lean[k]) * Math.min(1, dt * 3);
    this.eye.set(v('x') + this.lean[0] * 0.5, v('up') - this.lean[1] * 0.2, mix(away(a), away(b), t));
    this.look.set(v('x'), v('at'), 0);
    this.camera.setViewOffset(this.w, this.h, v('dx') * this.w, v('dy') * this.h, this.w, this.h);

    const dusk = ease(Math.max(0, Math.min(1, (this.at - 2.15) / 0.7)));
    if (dusk !== this.dusk) {
      this.dusk = dusk;
      const [d, n] = colours;
      this.sun.color.lerpColors(d.sun, n.sun, dusk);
      this.sun.intensity = mix(DAY.sun[1], DUSK.sun[1], dusk);
      this.air.color.lerpColors(d.sky, n.sky, dusk);
      this.air.groundColor.lerpColors(d.earth, n.earth, dusk);
      this.air.intensity = mix(DAY.air[2], DUSK.air[2], dusk);
      this.scene.fog.color.lerpColors(d.fog, n.fog, dusk);
      this.glow.color.set('#f3ead6').lerp(new THREE.Color('#ffe9b0'), dusk);
      for (const l of this.lights) l.intensity = dusk * 9;
      this.onDusk?.(dusk);
    }
  }

  draw(dt) {
    this.aim(dt);
    const { camera, eye, look } = this;
    camera.position.copy(eye);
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

  // More shoppers for a day that is already going on.
  more(crowd) {
    const from = this.day.t;
    this.day.queue = crowd.map((s, k) => ({ ...s, k, at: from + s.arrive }));
  }
}
