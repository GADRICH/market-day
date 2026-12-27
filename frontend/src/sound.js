// Market sounds. The ones listed here are made in code with the Web Audio API;
// recordings.js adds real recordings of a market underneath them.
//
//   playCoin()     "ka-ching" when a shopper buys from you
//   playClink()    a quiet clink when a shopper buys from a rival
//   playHmm()      a doubtful "hmm" when a shopper finds your price too high
//   playTap(up)    a soft knock when you change your price or stock, higher for more
//   startCrowd()   street rumble, horns and the recordings; setLevel(0..1) follows how busy the day is
//
// Sound is on by default; the choice to mute is remembered on this device.
// Browsers only allow sound after the player taps or presses a key, so the
// audio context is unlocked on the first tap anywhere on the page.

import { startRecordings } from './recordings.js';

const STORE_KEY = 'md-sound-muted';

let ctx = null;
let master = null;
let recorded = null; // the recordings' own volume, so a rush of coins doesn't duck the crowd
let muted = readMuted();
const last = { coin: -1, clink: -1, hmm: -1, tap: -1 };

function readMuted() {
  try {
    return localStorage.getItem(STORE_KEY) === '1';
  } catch {
    return false;
  }
}

function audio() {
  if (ctx) return ctx;
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  ctx = new AC();
  // A compressor keeps a rush of coins from clipping.
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 6;
  comp.connect(ctx.destination);
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.8;
  master.connect(comp);
  const soft = ctx.createDynamicsCompressor();
  soft.threshold.value = -14;
  soft.ratio.value = 4;
  soft.connect(ctx.destination);
  recorded = ctx.createGain();
  recorded.gain.value = muted ? 0 : 1;
  recorded.connect(soft);
  return ctx;
}

function unlock() {
  const a = audio();
  if (a && a.state === 'suspended') a.resume();
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else ctx.resume();
  });
}

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = value;
  try {
    localStorage.setItem(STORE_KEY, value ? '1' : '0');
  } catch {
    /* private browsing: keep the choice for this visit only */
  }
  const a = audio();
  if (a) {
    master.gain.setTargetAtTime(value ? 0 : 0.8, a.currentTime, 0.05);
    recorded.gain.setTargetAtTime(value ? 0 : 1, a.currentTime, 0.05);
    if (!value) unlock();
  }
}

// Ready to play now, and not played within `gap` seconds?
function ready(kind, gap) {
  if (muted) return null;
  const a = audio();
  if (!a || a.state !== 'running') return null;
  if (a.currentTime - last[kind] < gap) return null;
  last[kind] = a.currentTime;
  return a;
}

const wobble = (amount) => 1 + (Math.random() * 2 - 1) * amount;

function tone(a, { freq, type = 'sine', start, attack = 0.003, decay, gain, dest = master }) {
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(gain, start + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
  osc.connect(g).connect(dest);
  osc.start(start);
  osc.stop(start + attack + decay + 0.05);
  return osc;
}

let noiseBuffer = null;
function noise(a) {
  if (noiseBuffer) return noiseBuffer;
  const len = a.sampleRate * 2;
  noiseBuffer = a.createBuffer(1, len, a.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return noiseBuffer;
}

export function playCoin() {
  const a = ready('coin', 0.07);
  if (!a) return;
  const t = a.currentTime;
  const p = wobble(0.04);
  // "ka": a short metallic click
  const click = a.createBufferSource();
  click.buffer = noise(a);
  const hp = a.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 3000;
  const cg = a.createGain();
  cg.gain.setValueAtTime(0.4, t);
  cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
  click.connect(hp).connect(cg).connect(master);
  click.start(t);
  click.stop(t + 0.04);
  // "ching": bright bell partials
  const s = t + 0.045;
  tone(a, { freq: 2637 * p, start: s, decay: 0.32, gain: 0.3 });
  tone(a, { freq: 3951 * p, start: s, decay: 0.22, gain: 0.15 });
  tone(a, { freq: 5274 * p, start: s, decay: 0.14, gain: 0.07 });
}

export function playClink() {
  const a = ready('clink', 0.14);
  if (!a) return;
  tone(a, { freq: 1760 * wobble(0.08), type: 'triangle', start: a.currentTime, decay: 0.1, gain: 0.08 });
}

export function playTap(up) {
  const a = audio();
  // After a refresh this can be the first tap on the page, before sound has woken up.
  if (a && !muted && a.state === 'suspended') {
    a.resume().then(() => tap(up));
  } else tap(up);
}

function tap(up) {
  const a = ready('tap', 0.04);
  if (!a) return;
  const t = a.currentTime;
  const freq = up ? 660 : 440;
  const osc = tone(a, { freq, start: t, decay: 0.09, gain: 0.35 });
  osc.frequency.exponentialRampToValueAtTime(freq * (up ? 1.25 : 0.8), t + 0.06);
  tone(a, { freq: freq * 3, type: 'triangle', start: t, attack: 0.001, decay: 0.025, gain: 0.12 });
}

export function playHmm() {
  const a = ready('hmm', 0.4);
  if (!a) return;
  const t = a.currentTime;
  const p = wobble(0.15);
  const osc = a.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(165 * p, t);
  osc.frequency.linearRampToValueAtTime(125 * p, t + 0.38);
  const lp = a.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 650;
  lp.Q.value = 2;
  const g = a.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.25, t + 0.05);
  g.gain.setValueAtTime(0.25, t + 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
  osc.connect(lp).connect(g).connect(master);
  osc.start(t);
  osc.stop(t + 0.45);
}

// ── Market crowd ─────────────────────────────────────────────────────────
// A low street rumble with a little echo, and okada and car horns now and
// then. Busier days bring more horns.

const rand = (lo, hi) => lo + Math.random() * (hi - lo);

function panner(a) {
  return a.createStereoPanner ? a.createStereoPanner() : a.createGain();
}

function echo(a) {
  // Short, soft echo from decaying noise, so sounds feel outdoors, not flat.
  const len = Math.floor(a.sampleRate * 0.7);
  const ir = a.createBuffer(2, len, a.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  }
  const conv = a.createConvolver();
  conv.buffer = ir;
  return conv;
}

function honk(a, dest, t) {
  const pan = panner(a);
  if (pan.pan) pan.pan.value = rand(-1, 1);
  const lp = a.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1800;
  const g = a.createGain();
  g.gain.value = 0;
  lp.connect(g).connect(pan).connect(dest);
  const pitch = rand(0.85, 1.2);
  const oscs = [415, 523].map((f) => {
    const o = a.createOscillator();
    o.type = 'square';
    o.frequency.value = f * pitch;
    o.connect(lp);
    o.start(t);
    return o;
  });
  // "beep-beep" or one long "beeeep"
  const beeps = Math.random() < 0.7 ? [[0, 0.12], [0.2, 0.22]] : [[0, 0.5]];
  const loud = rand(0.03, 0.07);
  for (const [at, len] of beeps) {
    g.gain.setValueAtTime(0, t + at);
    g.gain.linearRampToValueAtTime(loud, t + at + 0.01);
    g.gain.setValueAtTime(loud, t + at + len - 0.02);
    g.gain.linearRampToValueAtTime(0, t + at + len);
  }
  const end = t + beeps[beeps.length - 1][0] + beeps[beeps.length - 1][1] + 0.05;
  for (const o of oscs) o.stop(end);
}

export function startCrowd(day) {
  const a = audio();
  if (!a) return { setLevel() {}, stop() {} };
  const out = a.createGain();
  out.gain.value = 0;
  out.connect(master);
  const dry = a.createGain();
  dry.connect(out);
  const wet = a.createGain();
  wet.gain.value = 0.25;
  const room = echo(a);
  dry.connect(room).connect(wet).connect(out);

  // Low rumble of a busy street, felt more than heard.
  const rumble = a.createBufferSource();
  rumble.buffer = noise(a);
  rumble.loop = true;
  const rlp = a.createBiquadFilter();
  rlp.type = 'lowpass';
  rlp.frequency.value = 280;
  const rg = a.createGain();
  rg.gain.value = 0.25;
  rumble.connect(rlp).connect(rg).connect(dry);
  rumble.start();

  const recordings = startRecordings(a, recorded, day);
  let level = 0;
  let nextHonk = a.currentTime + rand(3, 8);

  // Plan sound a little ahead of time, so it never stutters.
  const plan = setInterval(() => {
    const now = a.currentTime;
    const ahead = now + 0.4;
    if (!level) return;
    if (nextHonk < ahead) {
      honk(a, dry, Math.max(nextHonk, now));
      nextHonk = now + rand(5, 16) / (0.5 + level);
    }
  }, 60);

  return {
    setLevel(value) {
      level = Math.max(0, Math.min(1, value));
      recordings.setLevel(level);
      out.gain.setTargetAtTime(level ? 0.9 + level * 0.6 : 0, a.currentTime, level ? 0.8 : 0.6);
    },
    stop() {
      clearInterval(plan);
      recordings.stop();
      level = 0;
      out.gain.setTargetAtTime(0, a.currentTime, 0.15);
      const end = a.currentTime + 1;
      rumble.stop(end);
      setTimeout(() => out.disconnect(), 1200);
    },
  };
}
