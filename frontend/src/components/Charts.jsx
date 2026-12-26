import { useState } from 'react';
import { naira } from '../format.js';

// Small SVG charts. One series each (no legend needed), recessive axes,
// hover tooltips with hit targets larger than the marks.

const W = 340;
const H = 200;
const PAD = { l: 46, r: 14, t: 14, b: 34 };

function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}
function ticks(max, count = 4) {
  return Array.from({ length: count + 1 }, (_, i) => (max / count) * i);
}
const compact = (v) => (v >= 10000 ? `${Math.round(v / 1000)}K` : Math.round(v).toLocaleString());

function Frame({ xTicks, yTicks, x, y, xLabel, yLabel, yFmt = compact, xFmt = compact, children }) {
  return (
    <>
      {yTicks.map((t) => (
        <g key={`y${t}`}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth="1" />
          <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="var(--text-tertiary)">{yFmt(t)}</text>
        </g>
      ))}
      {xTicks.map((t) => (
        <text key={`x${t}`} x={x(t)} y={H - PAD.b + 14} textAnchor="middle" fontSize="10" fill="var(--text-tertiary)">{xFmt(t)}</text>
      ))}
      <text x={(PAD.l + W - PAD.r) / 2} y={H - 4} textAnchor="middle" fontSize="11" fill="var(--text-secondary)">{xLabel}</text>
      <text x={12} y={(PAD.t + H - PAD.b) / 2} textAnchor="middle" fontSize="11" fill="var(--text-secondary)" transform={`rotate(-90 12 ${(PAD.t + H - PAD.b) / 2})`}>{yLabel}</text>
      {children}
    </>
  );
}

// Each day is one dot: the price you charged vs how many you sold.
// Over a game the dots trace your own demand curve.
export function PriceSalesChart({ history, product }) {
  const [hover, setHover] = useState(null);
  if (!history.length) return null;
  const maxP = niceMax(Math.max(...history.map((d) => d.price)) * 1.1);
  const minP = 0;
  const maxS = niceMax(Math.max(1, ...history.map((d) => d.sold)) * 1.1);
  const x = (v) => PAD.l + ((v - minP) / (maxP - minP)) * (W - PAD.l - PAD.r);
  const y = (v) => H - PAD.b - (v / maxS) * (H - PAD.t - PAD.b);
  const last = history[history.length - 1];

  return (
    <div className="md-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Scatter chart of your price against units sold, one dot per day">
        <Frame xTicks={ticks(maxP)} yTicks={ticks(maxS)} x={x} y={y} xLabel="Your price (₦)" yLabel={`${product.units} sold`}>
          {history.map((d) => (
            <g key={d.day} onMouseEnter={() => setHover(d)} onMouseLeave={() => setHover(null)}>
              <circle cx={x(d.price)} cy={y(d.sold)} r="14" fill="transparent" />
              <circle cx={x(d.price)} cy={y(d.sold)} r={d === last ? 6 : 5} fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth="2" />
            </g>
          ))}
          <text x={x(last.price) + 9} y={y(last.sold) - 8} fontSize="10" fill="var(--text-secondary)">Day {last.day}</text>
        </Frame>
      </svg>
      {hover && (
        <div className="md-tooltip" style={{ left: `${(x(hover.price) / W) * 100}%`, top: `${(y(hover.sold) / H) * 100}%` }}>
          <strong>Day {hover.day}</strong> · {naira(hover.price)} → {hover.sold} sold
        </div>
      )}
    </div>
  );
}

export function CashChart({ history, startCash }) {
  const [hover, setHover] = useState(null);
  const points = [{ day: 0, cash: startCash }, ...history.map((d) => ({ day: d.day, cash: d.cashEnd }))];
  const days = Math.max(points.length - 1, 1);
  const minC = Math.min(0, ...points.map((p) => p.cash));
  const maxC = niceMax(Math.max(...points.map((p) => p.cash)) * 1.1);
  const x = (d) => PAD.l + (d / days) * (W - PAD.l - PAD.r);
  const y = (v) => H - PAD.b - ((v - minC) / (maxC - minC)) * (H - PAD.t - PAD.b);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.day)},${y(p.cash)}`).join(' ');
  const last = points[points.length - 1];

  const onMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const d = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * days);
    setHover(points[Math.max(0, Math.min(points.length - 1, d))]);
  };

  return (
    <div className="md-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Line chart of your cash at the end of each day" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <Frame xTicks={points.map((p) => p.day).filter((d) => days <= 7 || d % 2 === 0)} yTicks={ticks(maxC)} x={x} y={(v) => y(v)} xLabel="Day" yLabel="Cash (₦)">
          <line x1={PAD.l} x2={W - PAD.r} y1={y(startCash)} y2={y(startCash)} stroke="var(--text-secondary)" strokeWidth="1.5" strokeDasharray="6 4" />
          <text x={W - PAD.r} y={y(startCash) + 14} textAnchor="end" fontSize="10" fill="var(--text-secondary)">Start {compact(startCash)}</text>
          <path d={`${path} L${x(last.day)},${y(Math.max(minC, 0))} L${x(0)},${y(Math.max(minC, 0))} Z`} fill="var(--series-1)" opacity="0.1" />
          <path d={path} fill="none" stroke="var(--series-1)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={x(last.day)} cy={y(last.cash)} r="5" fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth="2" />
          {hover && (
            <>
              <line x1={x(hover.day)} x2={x(hover.day)} y1={PAD.t} y2={H - PAD.b} stroke="var(--text-tertiary)" strokeWidth="1" />
              <circle cx={x(hover.day)} cy={y(hover.cash)} r="5" fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth="2" />
            </>
          )}
        </Frame>
      </svg>
      {hover && (
        <div className="md-tooltip" style={{ left: `${(x(hover.day) / W) * 100}%`, top: `${(y(hover.cash) / H) * 100}%` }}>
          <strong>{hover.day === 0 ? 'Start' : `Day ${hover.day}`}</strong> · {naira(hover.cash)}
        </div>
      )}
    </div>
  );
}

// Where the shoppers who noticed your stall went.
const SEGMENTS = [
  { key: 'boughtYou', label: 'Bought from you', color: 'var(--series-1)' },
  { key: 'choseRival', label: 'Chose a rival', color: 'var(--series-2)' },
  { key: 'tooExpensive', label: 'Too expensive', color: 'var(--series-3)' },
  { key: 'missedSoldOut', label: 'You were sold out', color: 'var(--series-4)' },
];

const QUEUE = { key: 'missedQueue', label: 'Your queue was too long', color: 'var(--series-5)' }; // Week 3
export function ShopperBar({ stats }) {
  const segments = stats.missedQueue === undefined ? SEGMENTS : [...SEGMENTS, QUEUE];
  const [hover, setHover] = useState(null);
  const total = segments.reduce((a, s) => a + stats[s.key], 0);
  if (!total) return <p className="md-muted">No shoppers noticed your stall today.</p>;
  return (
    <div>
      <div className="md-stackbar" role="img" aria-label={segments.map((s) => `${s.label}: ${stats[s.key]}`).join(', ')}>
        {segments.filter((s) => stats[s.key] > 0).map((s) => {
          const pct = (stats[s.key] / total) * 100;
          return (
            <div key={s.key} style={{ width: `${pct}%`, background: s.color }} title={`${s.label}: ${stats[s.key]}`}
              onMouseEnter={() => setHover(s)} onMouseLeave={() => setHover(null)} />
          );
        })}
      </div>
      <div className="md-legend">
        {segments.map((s) => (
          <span key={s.key} style={{ fontWeight: hover === s ? 800 : 400 }}>
            <span className="sw" style={{ background: s.color }} />
            {s.label} <strong className="md-num" style={{ color: 'var(--text-primary)' }}>{stats[s.key]}</strong>
          </span>
        ))}
      </div>
    </div>
  );
}
