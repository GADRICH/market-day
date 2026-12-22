import { useEffect, useMemo, useRef, useState } from 'react';
import { naira } from '../format.js';
import { useMedia, TABLET } from '../layout.js';
import { isMuted, setMuted, playCoin, playClink, playHmm, startCrowd, say, stopSpeaking } from '../sound.js';

// Replays the day's shoppers (already decided by the engine) as an animation.
// Every shopper walks in, goes to the stall they chose (or the one they
// looked at), and either buys or walks away.

const BASE_DURATION = 13000; // ms at 1×
const LIFE = 2300; // ms each shopper is on screen at 1×
const PEOPLE = ['🧍🏾', '🧍🏽‍♀️', '🚶🏾', '🚶🏿‍♀️', '🧍🏿', '🚶🏽', '👩🏾‍🦱', '🧔🏾', '👨🏿‍🦲', '👵🏾', '🧑🏾‍🎓', '👩🏿'];
// Wide screens: one row of stalls along the top, shoppers walk up from the bottom.
const WIDE_H = 440;
const WIDE_TOP = 40; // px
const WIDE_FRONT = 0.51; // fraction of scene height where shoppers stand at a stall
// Phones: two rows facing a walkway in the middle, shoppers walk in from the sides.
const NARROW_H = 400;
const STALL_H = 118; // px, approximate stall height
const AISLE = 0.5;

// What shoppers say (shown in their bubble, and spoken at your stall).
const SAY = {
  too_expensive: ['Too expensive!', "I won't buy.", 'Reduce the price!', 'Ah, too much!'],
  sold_out: ['Ah, sold out!', 'No more left?'],
  bargain: ['Too cheap! I will buy.', 'So cheap!', 'Cheap! I will take it.'],
};
// A bargain: your price is well under what this shopper was ready to pay.
const BARGAIN = 0.6;
function remark(s, price) {
  const list = s.outcome === 'bought' ? (price <= s.budget * BARGAIN ? SAY.bargain : null) : SAY[s.outcome];
  return list ? list[s.i % list.length] : null;
}

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export default function MarketScene({ report, product, onDone }) {
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const narrow = !useMedia(TABLET);
  const [speed, setSpeed] = useState(reduced ? 4 : 1);
  const [elapsed, setElapsed] = useState(0);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  const stalls = useMemo(() => {
    const list = [
      { id: 'you', name: 'You', emoji: product.emoji, price: report.price, stock: report.stockStart, color: '#f2b01e' },
      ...report.rivals.map((r) => ({ id: r.id, name: r.name, emoji: r.emoji, price: r.price, stock: r.stock, color: r.color })),
    ];
    if (!narrow) {
      return list.map((s, i) => ({ ...s, x: ((i + 0.5) / list.length) * 100, top: WIDE_TOP, front: WIDE_FRONT, width: `min(140px, ${92 / list.length}%)` }));
    }
    const cols = Math.ceil(list.length / 2);
    const bottomTop = NARROW_H - 12 - STALL_H;
    return list.map((s, i) => {
      const row = i < cols ? 0 : 1;
      const inRow = row === 0 ? cols : list.length - cols;
      const col = row === 0 ? i : i - cols;
      return {
        ...s,
        x: ((col + 0.5) / inRow) * 100,
        top: row === 0 ? 12 : bottomTop,
        front: row === 0 ? (12 + STALL_H + 4) / NARROW_H : (bottomTop - 6) / NARROW_H,
        width: `${Math.min(46, 94 / cols)}%`,
      };
    });
  }, [report, product, narrow]);
  const stallById = useMemo(() => Object.fromEntries(stalls.map((s) => [s.id, s])), [stalls]);

  const shoppers = useMemo(
    () =>
      report.timeline.map((s) => {
        const spawn = s.t * (BASE_DURATION - LIFE);
        const x0 = ((s.i * 37) % 90) + 5;
        const exitDir = s.i % 2 ? 1 : -1;
        const words = s.stall === 'you' || s.outcome !== 'bought' ? remark(s, report.price) : null;
        return { ...s, spawn, arrive: spawn + LIFE * 0.45, x0, exitDir, words, emoji: PEOPLE[s.i % PEOPLE.length] };
      }),
    [report],
  );

  // Animation clock (virtual time so speed can change mid-way).
  useEffect(() => {
    let raf;
    let last = performance.now();
    const tick = (now) => {
      const dt = now - last;
      last = now;
      setElapsed((e) => {
        const next = Math.min(BASE_DURATION, e + dt * speedRef.current);
        if (next < BASE_DURATION) raf = requestAnimationFrame(tick);
        return next;
      });
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const finished = elapsed >= BASE_DURATION;

  // Sound: chatter as loud as the day is busy, and a sound as each shopper decides.
  const [muted, setMutedState] = useState(isMuted);
  const toggleSound = () => {
    setMuted(!muted);
    setMutedState(!muted);
  };
  const crowdRef = useRef(null);
  useEffect(() => {
    const crowd = startCrowd();
    crowdRef.current = crowd;
    return () => {
      crowd.stop();
      stopSpeaking();
    };
  }, []);
  // About 0.3 on a quiet day, 0.55 on a normal one, up to 1 on the busiest.
  const busyness = report.shoppers / product.shoppers;
  useEffect(() => {
    crowdRef.current?.setLevel(finished ? 0 : 0.55 + (busyness - 1) * 0.5);
  }, [finished, busyness]);
  const heardUpTo = useRef(0);
  useEffect(() => {
    const from = heardUpTo.current;
    heardUpTo.current = elapsed;
    if (elapsed - from > 1000) return; // skipped ahead: stay quiet, don't play a burst
    for (const s of shoppers) {
      if (s.arrive <= from || s.arrive > elapsed) continue;
      if (s.outcome === 'bought') {
        if (s.stall === 'you') playCoin();
        else playClink();
      }
      // At your stall, the shopper says their remark if nobody else is talking.
      if (s.stall === 'you' && s.words && !say(s.words, s.i) && s.outcome === 'too_expensive') playHmm();
    }
  }, [elapsed, shoppers]);

  // Sales so far at each stall
  const soldSoFar = {};
  let arrived = 0;
  for (const s of shoppers) {
    if (s.arrive <= elapsed) {
      arrived += 1;
      if (s.outcome === 'bought') soldSoFar[s.stall] = (soldSoFar[s.stall] || 0) + 1;
    }
  }
  const youSold = soldSoFar.you || 0;

  const visible = shoppers.filter((s) => elapsed >= s.spawn && elapsed <= s.spawn + LIFE);

  return (
    <div className="md-stack">
      <div className="md-scene" style={{ height: narrow ? NARROW_H : WIDE_H }} aria-label="Animated market. Shoppers choose a stall or walk away.">
        <div className="md-scene-sky" />
        {stalls.map((s) => {
          const left = Math.max(0, s.stock - (soldSoFar[s.id] || 0));
          return (
            <div key={s.id} className={`md-stall ${s.id === 'you' ? 'you' : ''}`} style={{ left: `${s.x}%`, top: s.top, width: s.width, '--c': s.color }}>
              {left === 0 && s.stock >= 0 && arrived > 0 && <div className="md-soldout">SOLD OUT</div>}
              <div className="md-awning" />
              <div className="md-stall-body">
                <div className="md-stall-face">{s.id === 'you' ? '🧑🏾‍💼' : s.emoji}</div>
                <div className="md-stall-name">{s.id === 'you' ? '⭐ You' : narrow ? s.name.split(' ')[0] : s.name}</div>
                <div className="md-stall-price md-num">{naira(s.price)}</div>
                <div className="md-stock-bar" title={`${left} left`}>
                  <div className="md-stock-fill" style={{ width: `${s.stock ? (left / s.stock) * 100 : 0}%`, background: left === 0 ? 'var(--bad)' : undefined }} />
                </div>
                <div className="md-faint md-num md-stock-left">{left} left</div>
              </div>
            </div>
          );
        })}

        {visible.map((s) => {
          const life = (elapsed - s.spawn) / LIFE;
          const st = stallById[s.stall];
          const tx = st ? st.x : 50;
          const ty = st ? st.front : AISLE;
          // Where the shopper comes from and leaves to
          const from = narrow ? { x: s.exitDir > 0 ? -6 : 106, y: AISLE + ((s.i % 5) - 2) * 0.02 } : { x: s.x0, y: 1.08 };
          const to = narrow ? { x: s.exitDir > 0 ? 106 : -6, y: AISLE } : { x: tx + s.exitDir * 18, y: 1.1 };
          let x;
          let y;
          if (life < 0.45) {
            const k = ease(life / 0.45);
            x = lerp(from.x, tx, k);
            y = lerp(from.y, ty, k);
          } else if (life < 0.62) {
            x = tx;
            y = ty;
          } else {
            const k = ease((life - 0.62) / 0.38);
            x = lerp(tx, to.x, k);
            y = lerp(ty, to.y, k);
          }
          const showBubble = life >= 0.45 && life < 0.75 && (s.stall === 'you' || s.outcome !== 'bought');
          return (
            <div key={s.i} className="md-shopper" style={{ left: `${x}%`, top: `${y * 100}%`, opacity: life > 0.9 ? (1 - life) * 10 : 1 }}>
              {s.outcome === 'bought' && life >= 0.5 ? '🛍️' : s.emoji}
              {showBubble && (
                <span className={`md-bubble ${s.outcome}`}>
                  {s.words || `+${naira(report.price)}`}
                </span>
              )}
            </div>
          );
        })}

      </div>

      <div className="md-progress" aria-hidden="true"><div style={{ width: `${(elapsed / BASE_DURATION) * 100}%` }} /></div>
      <div className="md-scene-ticker">
        <span className="md-chip md-num"><small>Shoppers</small>👥 {arrived}/{report.shoppers}</span>
        <span className="md-chip md-num"><small>You sold</small>🛍️ {youSold}</span>
        <span className="md-chip md-num"><small>Takings</small>{naira(youSold * report.price)}</span>
      </div>

      <div className="md-speed">
        <span className="md-muted">Speed:</span>
        {[1, 2, 4].map((v) => (
          <button key={v} className={`md-btn md-btn-sm ${speed === v ? 'md-btn-primary' : ''}`} onClick={() => setSpeed(v)} aria-pressed={speed === v}>{v}×</button>
        ))}
        {!finished && <button className="md-btn md-btn-sm md-btn-ghost" onClick={() => setElapsed(BASE_DURATION)}>Skip ⏭</button>}
        <button className="md-btn md-btn-sm md-btn-ghost md-sound" onClick={toggleSound} aria-pressed={!muted}>
          {muted ? '🔇 Sound off' : '🔊 Sound on'}
        </button>
      </div>

      <div className="md-actionbar">
        <button className="md-btn md-btn-primary md-btn-big" onClick={onDone} disabled={!finished}>
          {finished ? 'Market closed: see results →' : 'Market is open…'}
        </button>
      </div>
    </div>
  );
}
