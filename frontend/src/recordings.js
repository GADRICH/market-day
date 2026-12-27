// Real market recordings that play under the sounds made in sound.js: a Lagos
// market crowd, rain on a tin roof, frying oil, a generator and a far-off radio.
// Sources and licences: frontend/public/sounds/LICENCES.txt.
//
// They download after the game has opened (about 1.2 MB, kept by the browser).
// Until then, or if they don't arrive, the market plays without them.

const LAYERS = {
  crowd: { pan: 0 },
  rain: { pan: 0 },
  frying: { pan: 0.35 },
  generator: { pan: -0.7 },
  radio: { pan: 0.45 },
};
const file = (id) => `/static/game/sounds/${id}.mp3`;
// frying and radio come from the akara seller's side, the generator from the other (world3d/corner.js)
const FADE = 1.5; // seconds of the end blended into the start, so a loop has no seam

// How loud each recording is. `level` is how busy the day is, from 0 to 1; at 0
// the shoppers have gone home and only a murmur is left. Rain keeps people away.
export function mix({ level, weather }) {
  const rain = weather === 'rainy';
  const open = level > 0;
  return {
    crowd: (open ? 0.25 + 0.95 * level : 0.12) * (rain ? 0.6 : 1),
    rain: rain ? (open ? 0.8 : 0.5) : 0,
    frying: open ? 0.36 : 0.12, // the akara seller
    generator: open ? 0.22 : 0.12,
    radio: (open ? 0.26 : 0.18) * (rain ? 0.6 : 1),
  };
}

const files = {}; // id -> promise of the mp3's bytes, or null if it didn't arrive
function download(id) {
  files[id] ||= fetch(file(id))
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .catch(() => null)
    .then((bytes) => {
      if (!bytes) delete files[id]; // try again on the next market day
      return bytes;
    });
  return files[id];
}

// Fetches the recordings early, unless the player asked their browser to save data.
export function preloadRecordings() {
  if (navigator.connection?.saveData) return;
  const go = () => Object.keys(LAYERS).forEach(download);
  if (window.requestIdleCallback) window.requestIdleCallback(go, { timeout: 8000 });
  else setTimeout(go, 3000);
}

function seamless(a, buf) {
  const rate = buf.sampleRate;
  const fade = Math.floor(FADE * rate);
  const skip = Math.floor(0.1 * rate); // mp3 files start and end with a little silence
  const len = buf.length - 2 * skip - fade;
  const out = a.createBuffer(buf.numberOfChannels, len, rate);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const from = buf.getChannelData(c).subarray(skip, buf.length - skip);
    const to = out.getChannelData(c);
    to.set(from.subarray(0, len));
    for (let i = 0; i < fade; i++) {
      const k = (i / fade) * (Math.PI / 2);
      to[i] = from[i] * Math.sin(k) + from[len + i] * Math.cos(k);
    }
  }
  return out;
}

const loops = {}; // id -> promise of the loop, ready to play
function loop(a, id) {
  loops[id] ||= download(id)
    .then((bytes) => bytes && a.decodeAudioData(bytes.slice(0)))
    .then((buf) => buf && seamless(a, buf))
    .catch(() => null)
    .then((ready) => {
      if (!ready) delete loops[id];
      return ready;
    });
  return loops[id];
}

// Plays the recordings into `out` for one market day.
export function startRecordings(a, out, { weather }) {
  if (navigator.connection?.saveData) return { setLevel() {}, stop() {} };
  let level = 0;
  let begun = false; // silent until the first setLevel
  let stopped = false;
  const playing = {};
  const apply = (time = 0.8) => {
    const want = mix({ level, weather });
    for (const [id, p] of Object.entries(playing)) p.gain.gain.setTargetAtTime(begun ? want[id] : 0, a.currentTime, time);
  };
  const needed = mix({ level: 1, weather });
  for (const [id, { pan }] of Object.entries(LAYERS)) {
    if (!needed[id]) continue;
    loop(a, id).then((buffer) => {
      if (!buffer || stopped) return;
      const gain = a.createGain();
      gain.gain.value = 0;
      const place = a.createStereoPanner ? a.createStereoPanner() : a.createGain();
      if (place.pan) place.pan.value = pan;
      gain.connect(place).connect(out);
      const src = a.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(gain);
      src.start(0, Math.random() * buffer.duration); // every day starts at a different moment
      playing[id] = { src, gain, place };
      apply();
    });
  }
  return {
    setLevel(value) {
      level = value;
      begun = true;
      apply();
    },
    stop() {
      stopped = true;
      begun = false;
      apply(0.15);
      const end = a.currentTime + 1;
      for (const p of Object.values(playing)) p.src.stop(end);
      setTimeout(() => Object.values(playing).forEach((p) => p.place.disconnect()), 1200);
    },
  };
}
