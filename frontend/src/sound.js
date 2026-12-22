// Market sounds, all made in code with the Web Audio API: nothing to download.
//
//   playCoin()     "ka-ching" when a shopper buys from you
//   playClink()    a quiet clink when a shopper buys from a rival
//   playHmm()      a doubtful "hmm" when a shopper finds your price too high
//   startCrowd()   market chatter; setLevel(0..1) follows how busy the day is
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
  if (value) stopSpeaking();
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

// Chatter: noise in a few voice-like bands, each band's loudness flickering
// at speech speed, so it reads as many people talking at once.
const BANDS = [
  { freq: 350, q: 1.4, share: 0.5 },
  { freq: 800, q: 1.8, share: 0.35 },
  { freq: 1700, q: 2.2, share: 0.15 },
];

export function startCrowd() {
  const a = audio();
  if (!a) return { setLevel() {}, stop() {} };
  const out = a.createGain();
  out.gain.value = 0;
  out.connect(master);
  let level = 0;

  const layers = BANDS.map((b, i) => {
    const src = a.createBufferSource();
    src.buffer = noise(a);
    src.loop = true;
    const bp = a.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = b.freq;
    bp.Q.value = b.q;
    const g = a.createGain();
    g.gain.value = 0;
    src.connect(bp).connect(g).connect(out);
    src.start(a.currentTime, i * 0.6);
    return { src, g, share: b.share };
  });

  const flicker = setInterval(() => {
    if (a.state !== 'running') return;
    for (const l of layers) {
      l.g.gain.setTargetAtTime(l.share * (0.45 + Math.random() * 0.55), a.currentTime, 0.06);
    }
  }, 110);

  return {
    setLevel(value) {
      level = Math.max(0, Math.min(1, value));
      // The band filters keep only ~10% of the noise, hence the large gain.
      out.gain.setTargetAtTime(level * 3.5, a.currentTime, level ? 0.8 : 0.6);
    },
    stop() {
      clearInterval(flicker);
      out.gain.setTargetAtTime(0, a.currentTime, 0.15);
      const end = a.currentTime + 1;
      for (const l of layers) l.src.stop(end);
      setTimeout(() => out.disconnect(), 1200);
    },
  };
}

// Shoppers speaking, with the browser's built-in voices. One at a time: if
// someone is already talking, say() returns false and the caller can play a
// plain sound instead.
let voices = [];
function loadVoices() {
  const all = window.speechSynthesis.getVoices();
  // Nigerian English first, then other English voices.
  const rank = (v) => (/^en[-_]NG/i.test(v.lang) ? 0 : /^en[-_](GB|ZA|KE|GH)/i.test(v.lang) ? 1 : /^en/i.test(v.lang) ? 2 : 9);
  const english = all.filter((v) => rank(v) < 9).sort((a, b) => rank(a) - rank(b));
  const best = english.length ? rank(english[0]) : 9;
  voices = english.filter((v) => rank(v) === best);
}
const speech = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
if (speech) {
  loadVoices();
  speech.addEventListener?.('voiceschanged', loadVoices);
  document.addEventListener('visibilitychange', () => document.hidden && speech.cancel());
}
let speaking = false;

// `who` (any whole number) picks the voice and pitch, so a shopper keeps theirs.
export function say(text, who = 0) {
  if (muted || !speech || speaking || speech.speaking) return false;
  const u = new SpeechSynthesisUtterance(text);
  if (voices.length) {
    u.voice = voices[who % voices.length];
    u.lang = u.voice.lang;
  } else {
    u.lang = 'en-NG';
  }
  u.pitch = 0.8 + ((who * 7) % 6) * 0.1; // 0.8 – 1.3
  u.rate = 1.1;
  u.volume = 1;
  speaking = true;
  // Some browsers never fire onend; don't let that silence everyone after.
  const done = setTimeout(() => (speaking = false), 3000);
  u.onend = u.onerror = () => {
    clearTimeout(done);
    speaking = false;
  };
  speech.speak(u);
  return true;
}

export function stopSpeaking() {
  speaking = false;
  speech?.cancel();
}
