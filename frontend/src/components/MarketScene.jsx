import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { naira, plural } from '../format.js';
import { useMedia, TABLET } from '../layout.js';
import { isMuted, setMuted, playCoin, playClink, playHmm, startCrowd } from '../sound.js';
import { Rain, Stall, Street, STALL, rowsFor } from '../art/market.jsx';
import { Walker, LOOKS } from '../art/people.jsx';
import { Icon } from '../art/icons.jsx';
import Market3D from './Market3D.jsx';

// Replays the day's shoppers (already decided by the engine) as an animation.
// Everyone who buys from the student is drawn, and what they say they bought is what
// one person bought. On a very busy day some of the others stand for two or three.
// They walk to the stall they chose (or the one they looked at), say what they
// think, and walk home with or without a bag. The counters, the goods on the
// tables and the sounds change only when one of them decides at a stall.

// A day takes about 25 seconds at 1× in 3D: the last shoppers still have to queue
// and decide after they arrive, so crowd size matters as much as this number.
const BASE_DURATION = 20000; // ms at 1× over which shoppers arrive
const CROWD = { phone: 36, wide: 40 }; // people drawn in a day, or a few more
const LIFE = 4200; // ms each shopper is on screen at 1×
const ARRIVE = 0.38; // fraction of LIFE when they reach the stall and decide
const LEAVE = 0.64;

// What shoppers say in their speech bubble, in English and Pidgin.
const SAY = {
  too_expensive: ['Too expensive!', 'E too cost!', "I won't buy.", 'Abeg reduce am!', 'Ah, too much!', 'I no go buy.'],
  sold_out: ['Ah, sold out!', 'E don finish?', 'No more left?'],
  queue: ['This queue is too long!', "I can't wait.", 'E too slow!', 'I go come back.'],
  bargain: ['Too cheap!', 'E cheap o!', 'So cheap!', 'Cheap! I go buy.'],
};
// A bargain: your price is well under what this shopper was ready to pay.
const BARGAIN = 0.6;
function remark(s, price, product) {
  if (s.outcome === 'bought') {
    if (s.stall !== 'you') return null;
    return price <= s.budget * BARGAIN ? SAY.bargain[s.i % SAY.bargain.length] : `+${plural(s.units, product.unit, product.units)}`;
  }
  const list = SAY[s.outcome];
  return list ? list[s.i % list.length] : null;
}

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

// Where every stall stands, with its shoppers in front of it. One row on wide
// screens, two rows on phones. `feet` is where the back row meets the ground.
export function layoutStalls(ids, narrow) {
  if (!narrow) {
    const gap = 1280 / ids.length;
    const s = Math.min(0.86, gap / (STALL.width + 29));
    const y = 252;
    return {
      width: 1280, height: 640, feet: y + STALL.below * s, walker: 1, text: 23,
      spots: ids.map((id, i) => ({ id, x: gap * (i + 0.5), y, s, stand: 612, spread: Math.min(gap * 0.32, 130), row: 1, nameSize: 26 })),
    };
  }
  const cols = Math.ceil(ids.length / 2);
  const gap = 780 / cols;
  const s = Math.min(0.92, gap / (STALL.width + 29));
  const first = STALL.above * s + 24;
  const stand = STALL.below * s + 100; // from a table top down to its shoppers' feet
  const second = first + stand + 60 + STALL.above * s * 0.3;
  return {
    width: 780, height: second + stand + 24, feet: first + STALL.below * s, walker: 0.86, text: 34,
    spots: ids.map((id, i) => {
      const row = i < cols ? 0 : 1;
      const inRow = row === 0 ? cols : ids.length - cols;
      const y = row === 0 ? first : second;
      return { id, x: (780 / inRow) * ((row === 0 ? i : i - cols) + 0.5), y, s, stand: y + stand, spread: gap * 0.26, row, nameSize: cols > 2 ? 38 : 32 };
    }),
  };
}

// Picks who to draw. Usually that is everyone. When too many come, all the student's
// buyers are still drawn, and an even spread of each other kind of shopper. `stands` is
// how many shoppers each one stands for, and `units` how many goods they bought between
// them; together they add up to the whole day.
export function sampleCrowd(timeline, most) {
  if (timeline.length <= most) return timeline.map((s) => ({ ...s, stands: 1 }));
  const mine = timeline.filter((s) => s.stall === 'you' && s.outcome === 'bought').map((s) => ({ ...s, stands: 1 }));
  const others = timeline.filter((s) => s.stall !== 'you' || s.outcome !== 'bought');
  const every = Math.min(3, Math.max(1, others.length / Math.max(1, most - mine.length)));
  const kinds = {};
  for (const s of others) (kinds[`${s.stall}:${s.outcome}`] ||= []).push(s);
  return mine.concat(Object.values(kinds)
    .flatMap((list) => {
      const n = Math.max(1, Math.round(list.length / every));
      return Array.from({ length: n }, (_, k) => {
        const group = list.slice(Math.floor((k * list.length) / n), Math.floor(((k + 1) * list.length) / n));
        return { ...group[group.length >> 1], stands: group.length, units: group.reduce((sum, s) => sum + s.units, 0) };
      });
    }))
    .sort((a, b) => a.i - b.i);
}

// What you have after selling `sold` packs: the stall fee is paid in the evening.
export function stockAndCash(report, sold) {
  return { stock: report.stockOpen - sold, cash: report.cashOpen + sold * report.price };
}

const Bubble = memo(function Bubble({ x, y, text, width, size }) {
  const w = text.length * size * 0.56 + size * 1.3;
  const c = Math.max(w / 2 + 6, Math.min(width - w / 2 - 6, x));
  const h = size * 1.6;
  const mine = text[0] === '+';
  return (
    <g>
      <path d={`M${x - 9} ${y - 16}L${x} ${y}L${x + 9} ${y - 16}Z`} fill={mine ? '#0f4a3c' : '#fff'} />
      <rect x={c - w / 2} y={y - 14 - h} width={w} height={h} rx={h * 0.34} fill={mine ? '#0f4a3c' : '#fff'} />
      <text className="md-sign" x={c} y={y - 14 - h / 2 + size * 0.34} textAnchor="middle" fontSize={size} fill={mine ? '#fff' : '#17211d'}>{text}</text>
    </g>
  );
});

let lastSpeed = 1; // stays as the player set it from one day to the next

export default function MarketScene({ report, product, weather, paused, onSold, onDone }) {
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const narrow = !useMedia(TABLET);
  const [speed, setSpeedNow] = useState(reduced ? 4 : lastSpeed);
  const setSpeed = (v) => { lastSpeed = v; setSpeedNow(v); };

  const sellers = useMemo(() => [
    { id: 'you', name: 'Your stall', price: report.price, stock: report.stockOpen },
    ...report.rivals.map((r) => ({ id: r.id, name: r.name, price: r.price, stock: r.stock })),
  ], [report]);
  const layout = useMemo(() => layoutStalls(sellers.map((s) => s.id), narrow), [sellers, narrow]);
  const fullest = Math.max(...sellers.map((s) => s.stock), 1);

  const crowd = useMemo(() => {
    const visits = {};
    return sampleCrowd(report.timeline, narrow ? CROWD.phone : CROWD.wide).map((s) => {
      const n = (visits[s.stall] = (visits[s.stall] ?? -1) + 1);
      const spawn = s.t * (BASE_DURATION - LIFE);
      return { ...s, spawn, arrive: spawn + LIFE * ARRIVE, place: ((n * 2) % 5) / 2 - 1, drift: ((s.i * 53) % 130) - 65, look: (n * 5) % LOOKS, words: remark(s, report.price, product) };
    });
  }, [report, narrow, product]);
  const grouped = crowd.length < report.timeline.length;

  // Everyone who has made up their mind so far, by shopper number.
  const [decided, setDecided] = useState({});
  const [skipped, setSkipped] = useState(false);
  const skippedRef = useRef(false);
  skippedRef.current = skipped;
  const decide = useCallback((s) => {
    if (skippedRef.current) return;
    setDecided((d) => (d[s.i] ? d : { ...d, [s.i]: s }));
    if (s.outcome === 'bought') {
      if (s.stall === 'you') playCoin();
      else playClink();
    } else if (s.stall === 'you' && s.outcome === 'too_expensive') playHmm();
  }, []);
  const done = skipped ? crowd : Object.values(decided);
  const soldSoFar = {};
  let arrived = 0;
  for (const s of done) {
    arrived += s.stands;
    if (s.outcome === 'bought') soldSoFar[s.stall] = (soldSoFar[s.stall] || 0) + s.units;
  }
  const youSold = soldSoFar.you || 0;
  useEffect(() => { onSold(stockAndCash(report, youSold)); }, [onSold, report, youSold]);
  const finished = arrived >= report.timeline.length;

  // Sound: chatter as loud as the day is busy, and a sound as each shopper decides.
  const [muted, setMutedState] = useState(isMuted);
  const toggleSound = () => {
    setMuted(!muted);
    setMutedState(!muted);
  };
  const crowdRef = useRef(null);
  useEffect(() => {
    const chatter = startCrowd({ weather });
    crowdRef.current = chatter;
    return () => chatter.stop();
  }, [weather]);
  // About 0.3 on a quiet day, 0.55 on a normal one, up to 1 on the busiest.
  const busyness = report.shoppers / product.shoppers;
  useEffect(() => {
    crowdRef.current?.setLevel(finished ? 0 : 0.55 + (busyness - 1) * 0.5);
  }, [finished, busyness]);
  const crowd3d = useMemo(() => crowd.map((s) => ({ ...s, arrive: s.arrive / 1000 })), [crowd]);
  const shown = sellers.map((s) => ({ id: s.id, name: s.name.replace(' Deluxe', ''), price: s.price, stock: Math.max(0, s.stock - (soldSoFar[s.id] || 0)) / fullest }));

  return (
    <div>
      <Market3D
        view="market" product={product} weather={weather} sellers={shown} crowd={crowd3d} speed={paused ? 0 : speed} onDecide={decide}
        label="The open market. Shoppers walk to a stall, then buy or walk away."
        fallback={<Drawing {...{ layout, narrow, sellers, soldSoFar, fullest, crowd, speed: paused ? 0 : speed, onDecide: decide, product, weather }} />}
      />
      <div className="md-progress" aria-hidden="true"><div style={{ width: `${(arrived / Math.max(1, report.timeline.length)) * 100}%` }} /></div>

      <div className="md-controls">
        <dl className="md-ticker">
          <div><dt>Sold</dt><dd>{youSold} {youSold === 1 ? product.unit : product.units}</dd></div>
          <div><dt>Left</dt><dd className={youSold >= report.stockOpen ? 'md-bad' : ''}>{report.stockOpen - youSold}</dd></div>
          <div><dt>Money in</dt><dd>{naira(youSold * report.price)}</dd></div>
          <div className="md-wide-only"><dt>Shoppers so far</dt><dd>{arrived} of {report.shoppers}</dd></div>
        </dl>
        <div className={`md-speed ${finished ? 'done' : ''}`}>
          <span>Speed</span>
          {[1, 2, 4].map((v) => (
            <button key={v} className={`md-pill ${speed === v ? 'on' : ''}`} onClick={() => setSpeed(v)} aria-pressed={speed === v}>{v}×</button>
          ))}
          <button className="md-pill" onClick={() => setSkipped(true)} disabled={finished}>Skip</button>
          <button className="md-pill md-sound" onClick={toggleSound} aria-pressed={!muted} aria-label={muted ? 'Turn sound on' : 'Turn sound off'}><Icon name={muted ? 'soundOff' : 'soundOn'} size={24} /></button>
        </div>
      </div>
      {grouped && <p className="md-note">It's very busy, so some people you see stand for two or three shoppers. Everyone who buys from you is shown.</p>}

      <div className="md-actionbar" hidden={!finished}>
        <button className="md-btn md-btn-primary md-btn-big" onClick={onDone}>See how you did</button>
      </div>
    </div>
  );
}

// The same market as a flat picture, for devices without 3D.
function Drawing({ layout, narrow, sellers, soldSoFar, fullest, crowd, speed, onDecide, product, weather }) {
  const [elapsed, setElapsed] = useState(0);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  useEffect(() => {
    let raf;
    let now = 0;
    let last = performance.now();
    const waiting = [...crowd].sort((a, b) => a.arrive - b.arrive);
    const tick = (time) => {
      now += (time - last) * speedRef.current;
      last = time;
      while (waiting.length && waiting[0].arrive <= now) onDecide(waiting.shift());
      setElapsed(now);
      if (now < BASE_DURATION) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [crowd, onDecide]);
  const spotOf = Object.fromEntries(layout.spots.map((s) => [s.id, s]));
  const bubbles = {};
  const people = crowd.filter((s) => elapsed >= s.spawn && elapsed <= s.spawn + LIFE).map((s) => {
    const life = (elapsed - s.spawn) / LIFE;
    const spot = spotOf[s.stall];
    let x;
    let y;
    let walking = true;
    if (!spot) { // walked through without stopping
      x = lerp(-60, layout.width + 60, s.i % 2 ? life : 1 - life);
      y = layout.height - 24;
    } else {
      const at = spot.x + s.place * spot.spread;
      const stand = spot.stand + (s.i % 3) * 8;
      // Shoppers come up from the street; on phones the back row's shoppers come in from the sides.
      const side = s.i % 2 ? -70 : layout.width + 70;
      const from = spot.row === 0 ? [side, stand + 10] : [at + s.drift, layout.height + 200];
      const to = spot.row === 0 ? [layout.width - side, stand + 14] : [at - s.drift, layout.height + 200];
      if (life < ARRIVE) {
        const k = ease(life / ARRIVE);
        x = lerp(from[0], at, k); y = lerp(from[1], stand, k);
      } else if (life < LEAVE) {
        x = at; y = stand; walking = false;
        if (s.words) bubbles[s.stall] = { x, y: y - (weather === 'rainy' ? 292 : 254) * layout.walker, text: s.words };
      } else {
        const k = ease((life - LEAVE) / (1 - LEAVE));
        x = lerp(at, to[0], k); y = lerp(stand, to[1], k);
      }
    }
    const bought = s.outcome === 'bought';
    return (
      <g key={s.i} data-y={y} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${layout.walker})`}>
        <Walker look={s.look} walking={walking} front={life >= LEAVE - 0.05} bag={bought && life > ARRIVE + 0.1} rain={weather === 'rainy'} />
      </g>
    );
  });
  people.sort((a, b) => a.props['data-y'] - b.props['data-y']); // nearer people in front
  const frontRowTop = layout.spots.find((s) => s.row === 1)?.y ?? 0;
  const drawStall = (spot) => {
    const s = sellers.find((x) => x.id === spot.id);
    const left = Math.max(0, s.stock - (soldSoFar[s.id] || 0));
    return (
      <g key={s.id} transform={`translate(${spot.x} ${spot.y}) scale(${spot.s})`}>
        <Stall who={s.id} name={narrow && s.id !== 'you' ? s.name.replace(' Deluxe', '') : s.name} price={naira(s.price)} product={product.id} rows={rowsFor(left, fullest, 4)} soldOut={left === 0} nameSize={spot.nameSize} />
      </g>
    );
  };

  return (
    <svg className="md-scene md-scene-market" viewBox={`0 0 ${layout.width} ${layout.height}`} role="img" aria-label="The open market. Shoppers walk to a stall, then buy or walk away.">
      <Street width={layout.width} height={layout.height} feet={layout.feet} look={narrow ? 760 : 574} weather={weather} />
      {layout.spots.filter((s) => s.row === 0).map(drawStall)}
      {narrow && people.filter((p) => p.props['data-y'] < frontRowTop)}
      {layout.spots.filter((s) => s.row === 1).map(drawStall)}
      {narrow ? people.filter((p) => p.props['data-y'] >= frontRowTop) : people}
      {weather === 'rainy' && <Rain width={layout.width} height={layout.height} />}
      {Object.entries(bubbles).map(([id, b]) => <Bubble key={id} {...b} width={layout.width} size={layout.text} />)}
    </svg>
  );
}
