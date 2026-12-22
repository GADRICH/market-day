// Market sounds, all made in code with the Web Audio API: nothing to download.
//
//   playCoin()     "ka-ching" when a shopper buys from you
//   playClink()    a quiet clink when a shopper buys from a rival
//   playHmm()      a doubtful "hmm" when a shopper finds your price too high
//   startCrowd()   market crowd: talk, hawkers, horns; setLevel(0..1) follows how busy the day is
//
// Sound is on by default; the choice to mute is remembered on this device.
// Browsers only allow sound after the player taps or presses a key, so the
// audio context is unlocked on the first tap anywhere on the page.

const STORE_KEY = 'md-sound-muted';

let ctx = null;
let master = null;
let muted = readMuted();
const last = { coin: -1, clink: -1, hmm: -1 };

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
// Many made-up voices talking over each other (a buzzing tone shaped into
// vowel sounds, syllable by syllable, with consonant clicks and pauses),
// hawkers calling out in sing-song notes, okada and car horns, a low rumble,
// and a little echo to blend it. Busier days bring more talkers, calls and
// horns.

const VOWELS = [[730, 1090], [530, 1840], [270, 2290], [570, 840], [300, 870], [660, 1720], [490, 1350]];
const MAX_TALKERS = 10;
const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

function panner(a) {
  return a.createStereoPanner ? a.createStereoPanner() : a.createGain();
}

function echo(a) {
  // Short, soft room echo from decaying noise: blends voices into one crowd.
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

// One voice. It moves to a new spot (and becomes a new person) at each phrase.
function makeVoice(a, dest) {
  const osc = a.createOscillator();
  osc.type = 'sawtooth';
  const f1 = a.createBiquadFilter();
  f1.type = 'bandpass';
  f1.Q.value = 6;
  const f2 = a.createBiquadFilter();
  f2.type = 'bandpass';
  f2.Q.value = 9;
  const f2g = a.createGain();
  f2g.gain.value = 0.6;
  const env = a.createGain();
  env.gain.value = 0;
  osc.connect(f1).connect(env);
  osc.connect(f2).connect(f2g).connect(env);

  const hiss = a.createBufferSource();
  hiss.buffer = noise(a);
  hiss.loop = true;
  const hp = a.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 3500;
  const henv = a.createGain();
  henv.gain.value = 0;
  hiss.connect(hp).connect(henv);

  const far = a.createBiquadFilter();
  far.type = 'lowpass';
  const vol = a.createGain();
  const pan = panner(a);
  env.connect(far);
  henv.connect(far);
  far.connect(vol).connect(pan).connect(dest);
  osc.start();
  hiss.start(a.currentTime, rand(0, 1.5));

  const v = {
    next: a.currentTime + rand(0, 1.2),
    // Move and become someone else; returns [pitch, formant shift].
    newPerson(t, nearMin = 0) {
      const near = rand(nearMin, 1);
      if (pan.pan) pan.pan.setValueAtTime(rand(-0.9, 0.9), t);
      far.frequency.setValueAtTime(1200 + near * 3300, t);
      vol.gain.setValueAtTime(0.25 + near * 0.75, t);
      const female = Math.random() < 0.5;
      return female ? [rand(185, 250), 1.15] : [rand(100, 145), 1];
    },
    syllable(t, dur, pitch, shift, [F1, F2], peak, glide = 0.04) {
      f1.frequency.setTargetAtTime(F1 * shift, t, 0.02);
      f2.frequency.setTargetAtTime(F2 * shift, t, 0.02);
      osc.frequency.setTargetAtTime(pitch, t, glide);
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(peak, t + Math.min(0.05, dur / 3));
      env.gain.linearRampToValueAtTime(peak * 0.7, t + dur * 0.7);
      env.gain.linearRampToValueAtTime(0, t + dur);
    },
    click(t) {
      henv.gain.setValueAtTime(0, t);
      henv.gain.linearRampToValueAtTime(rand(0.04, 0.1), t + 0.008);
      henv.gain.linearRampToValueAtTime(0, t + rand(0.03, 0.07));
    },
    // Ordinary talk: a run of quick syllables, the pitch drifting down.
    talk(excite) {
      let t = v.next;
      const [base, shift] = v.newPerson(t);
      let pitch = base * (1 + excite * 0.2) * rand(1, 1.12);
      const n = Math.floor(rand(3, 12));
      for (let k = 0; k < n; k++) {
        if (Math.random() < 0.45) v.click(t);
        const dur = rand(0.09, 0.26);
        v.syllable(t + 0.02, dur, pitch * rand(0.94, 1.08), shift, pickOne(VOWELS), rand(0.6, 1));
        pitch *= rand(0.96, 1);
        t += 0.02 + dur + rand(0.01, 0.06);
      }
      v.next = t + rand(0.25, 1.8) * (1 - excite * 0.5);
    },
    // A hawker's call: a few long, sung notes, loud and fairly close.
    call(t) {
      const [base, shift] = v.newPerson(t, 0.4);
      const tonic = base * 1.5;
      const notes = Math.floor(rand(2, 5));
      const vowel = pickOne([VOWELS[0], VOWELS[3], VOWELS[1]]);
      for (let k = 0; k < notes; k++) {
        const dur = k === notes - 1 ? rand(0.5, 0.8) : rand(0.25, 0.45);
        v.syllable(t, dur, tonic * pickOne([1, 1.125, 1.25, 1.5]), shift, vowel, 1.3, 0.02);
        t += dur + 0.04;
      }
      v.next = t + 0.3;
    },
  };
  v.stop = (when) => {
    osc.stop(when);
    hiss.stop(when);
  };
  return v;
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

export function startCrowd() {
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

  const talkers = Array.from({ length: MAX_TALKERS }, () => makeVoice(a, dry));
  const crier = makeVoice(a, dry);
  let level = 0;
  let nextCall = a.currentTime + rand(1.5, 4);
  let nextHonk = a.currentTime + rand(3, 8);

  // Plan sound a little ahead of time, so it never stutters.
  const plan = setInterval(() => {
    const now = a.currentTime;
    const ahead = now + 0.4;
    if (!level) return;
    const active = Math.round(2 + level * (MAX_TALKERS - 2));
    talkers.forEach((v, i) => {
      if (v.next < now) v.next = now + rand(0, 0.3);
      if (i < active && v.next < ahead) v.talk(level);
    });
    if (nextCall < ahead) {
      crier.call(Math.max(nextCall, crier.next, now));
      nextCall = crier.next + rand(3, 9) / (0.5 + level);
    }
    if (nextHonk < ahead) {
      honk(a, dry, Math.max(nextHonk, now));
      nextHonk = now + rand(5, 16) / (0.5 + level);
    }
  }, 60);

  return {
    setLevel(value) {
      level = Math.max(0, Math.min(1, value));
      out.gain.setTargetAtTime(level ? 0.9 + level * 0.6 : 0, a.currentTime, level ? 0.8 : 0.6);
    },
    stop() {
      clearInterval(plan);
      level = 0;
      out.gain.setTargetAtTime(0, a.currentTime, 0.15);
      const end = a.currentTime + 1;
      rumble.stop(end);
      for (const v of [...talkers, crier]) v.stop(end);
      setTimeout(() => out.disconnect(), 1200);
    },
  };
}
