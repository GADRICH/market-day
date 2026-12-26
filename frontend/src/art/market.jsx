// The market street and its stalls, drawn as SVG.
import { memo } from 'react';
import { Seller } from './people.jsx';

const INK = '#17211d';

// Table cloths and the sky. Put one of these in each <svg> that shows a stall.
export function ArtDefs() {
  return (
    <defs>
      <pattern id="md-adire" width="36" height="36" patternUnits="userSpaceOnUse">
        <rect width="36" height="36" fill="#2350b8" />
        <circle cx="18" cy="18" r="10" fill="none" stroke="#a9c4f5" strokeWidth="3" />
        {[[18, 18, 3], [0, 0, 4], [36, 0, 4], [0, 36, 4], [36, 36, 4]].map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#a9c4f5" />)}
      </pattern>
      <pattern id="md-check" width="32" height="32" patternUnits="userSpaceOnUse">
        <rect width="32" height="32" fill="#fff" /><path d="M0 0H16V32H0ZM0 0H32V16H0Z" fill="#e2432e" opacity=".55" />
      </pattern>
      <pattern id="md-ankara" width="40" height="30" patternUnits="userSpaceOnUse">
        <rect width="40" height="30" fill="#2fb5a5" />
        <path d="M0 15L10 3L20 15L10 27ZM20 15L30 3L40 15L30 27Z" fill="#ffc928" />
        <circle cx="10" cy="15" r="3.5" fill="#0f4a3c" /><circle cx="30" cy="15" r="3.5" fill="#0f4a3c" />
      </pattern>
      <pattern id="md-stripe" width="28" height="28" patternUnits="userSpaceOnUse">
        <rect width="28" height="28" fill="#ffc928" /><path d="M0 0H14V28H0Z" fill="#1f9d6b" />
      </pattern>
      <pattern id="md-dots" width="26" height="26" patternUnits="userSpaceOnUse">
        <rect width="26" height="26" fill="#7b2a86" /><circle cx="7" cy="7" r="4" fill="#f3b8d9" /><circle cx="20" cy="20" r="4" fill="#f3b8d9" />
      </pattern>
      <linearGradient id="md-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7fcfe0" /><stop offset="1" stopColor="#d8f1ea" /></linearGradient>
      <linearGradient id="md-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e79a68" /><stop offset="1" stopColor="#d6713f" /></linearGradient>
    </defs>
  );
}

// umbrella colours and table cloth
const STYLES = {
  you: ['#e2432e', '#ffc928', 'url(#md-adire)'],
  tunde: ['#ffc928', '#ffffff', 'url(#md-ankara)'],
  chidi: ['#2350b8', '#ffffff', '#f3f0ea'],
  bola: ['#1f9d6b', '#ffffff', 'url(#md-check)'],
  emeka: ['#e58a2b', '#ffffff', 'url(#md-stripe)'],
  aisha: ['#7b2a86', '#f3b8d9', 'url(#md-dots)'],
};

export const Umbrella = memo(function Umbrella({ w, h = 92, a, b, n = 6 }) {
  const u = Array.from({ length: n + 1 }, (_, i) => -Math.cos((Math.PI * i) / n) * w);
  return (
    <g>
      <path d={`M${-w} 0L${w} 0L${w * 0.9} 13L${-w * 0.9} 13Z`} fill={INK} opacity=".28" />
      {u.slice(0, n).map((p, i) => {
        const q = u[i + 1];
        return (
          <path
            key={p}
            d={`M0 ${-h}C${p * 0.62} ${-h * 0.96} ${p * 0.96} ${-h * 0.5} ${p} 0Q${(p + q) / 2} 20 ${q} 0C${q * 0.96} ${-h * 0.5} ${q * 0.62} ${-h * 0.96} 0 ${-h}Z`}
            fill={i % 2 ? a : b}
          />
        );
      })}
      <path d={`M0 ${-h}C${w * 0.62} ${-h * 0.96} ${w * 0.96} ${-h * 0.5} ${w} 0Q${w * 0.93} 14 ${u[n - 1]} 0C${u[n - 1]} ${-h * 0.5} ${w * 0.4} ${-h * 0.96} 0 ${-h}Z`} fill={INK} opacity=".16" />
      <path d={`M0 ${-h}v-13`} stroke="#5a6660" strokeWidth="7" strokeLinecap="round" />
    </g>
  );
});

function Table({ w, cloth }) {
  const folds = [];
  for (let x = -w + 40; x < w - 20; x += 58) folds.push(x);
  return (
    <g>
      <ellipse cx="14" cy="100" rx={w + 22} ry="15" fill="#7a3218" opacity=".4" />
      <path d={`M${-w + 10} 60V104M${w - 10} 60V104`} stroke="#5a3520" strokeWidth="10" />
      <path d={`M${-w} 8H${w}V84Q${w * 0.75} 96 ${w * 0.5} 84T0 84T${-w * 0.5} 84T${-w} 84Z`} fill={cloth} />
      {folds.map((x) => <path key={x} d={`M${x} 14L${x + 4} 92`} stroke={INK} strokeOpacity=".16" strokeWidth="6" />)}
      <path d={`M${-w - 8} -6H${w + 8}V10H${-w - 8}Z`} fill="#a4683a" />
      <path d={`M${-w - 8} 6H${w + 8}V12H${-w - 8}Z`} fill="#6d4022" />
    </g>
  );
}

const ITEMS = {
  puffpuff: {
    dx: 22, dy: 17.5,
    draw: () => (
      <>
        <circle cy="-8" r="13" fill="#a9571b" /><circle cx="-1.6" cy="-9.8" r="10.9" fill="#d08333" />
        <path d="M-6.5 -12.5Q-2.6 -18.4 3.2 -16" stroke="#f2bd72" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      </>
    ),
  },
  zobo: {
    dx: 23, dy: 15,
    draw: () => (
      <>
        <path d="M-10 6V-20Q-10 -28 -5 -31V-38H5V-31Q10 -28 10 -20V6Z" fill="#8c1437" />
        <path d="M4 -31Q10 -28 10 -20V6H3Z" fill="#5f0a24" />
        <path d="M-10 -18H10V-6H-10Z" fill="#fff" /><path d="M-6 -43H6V-36H-6Z" fill="#ffc928" />
      </>
    ),
  },
  chargers: {
    dx: 29, dy: 24,
    draw: () => (
      <>
        <path d="M-13 -24H13V0H-13Z" fill="#fff" /><path d="M7 -24H13V0H7Z" fill="#cfd9d6" />
        <path d="M-13 -24H13V-18H-13Z" fill="#2350b8" />
        <path d="M-6 -13H3V-5H-6ZM-3.5 -13V-16M.5 -13V-16" fill="#17211d" stroke="#17211d" strokeWidth="1.8" />
      </>
    ),
  },
};

// The goods on a tray: 0 to 5 rows high.
export const Goods = memo(function Goods({ product, rows }) {
  const item = ITEMS[product] || ITEMS.puffpuff;
  const wide = product === 'chargers' ? 1 : 2;
  const bottles = product === 'zobo';
  const pile = Array.from({ length: rows }, (_, k) => {
    const n = bottles ? 6 - (k % 2) : rows - k + wide;
    return Array.from({ length: Math.min(n, 7) }, (_, i) => [(i - (Math.min(n, 7) - 1) / 2) * item.dx, -k * item.dy, `${k}-${i}`]);
  });
  if (bottles) pile.reverse(); // back rows first, so the front row of bottles stays whole
  return (
    <g>
      {pile.flat().map(([x, y, key]) => <g key={key} transform={`translate(${x} ${y})`}>{item.draw()}</g>)}
      <path d="M-93.6 -9H93.6L78 12H-78Z" fill="#fff" />
      <path d="M39 -9H93.6L78 12H34Z" fill="#d5dfe2" />
      <path d="M-93.6 -9H93.6" stroke="#2350b8" strokeWidth="5" strokeLinecap="round" />
    </g>
  );
});

export function PriceBoard({ text, size = 42 }) {
  const w = Math.max(112, text.length * size * 0.62 + 16);
  return (
    <g transform="rotate(-3)">
      <path d={`M${-w / 2 - 6} -6H${w / 2 + 6}V62H${-w / 2 - 6}Z`} fill="#8a5630" />
      <path d={`M${-w / 2} 0H${w / 2}V56H${-w / 2}Z`} fill="#17302a" />
      <text className="md-sign" x="0" y={28 + size * 0.36} textAnchor="middle" fontSize={size} fill="#fff">{text}</text>
    </g>
  );
}

// One seller's stall. Its origin is the middle of the table top.
export const Stall = memo(function Stall({ who, name, price, product, rows, soldOut, w = 160, nameSize = 26 }) {
  const [a, b, cloth] = STYLES[who] || STYLES.bola;
  const plate = Math.max(110, name.length * nameSize * 0.62 + 30);
  return (
    <g>
      <path d={`M${w * 0.55} 95V-250`} stroke="#6d7a74" strokeWidth="9" />
      <g transform="translate(0 -103)"><Seller who={who} /></g>
      <Table w={w} cloth={cloth} />
      <g transform={`translate(${w * 0.46} -14) scale(.86)`}><Goods product={product} rows={rows} /></g>
      <g transform={`translate(${-w * 0.56} -64)`}><PriceBoard text={price} /></g>
      <g transform="translate(0 -240)"><Umbrella w={w + 40} a={a} b={b} /></g>
      <g transform="translate(0 48)">
        <path d={`M${-plate / 2} ${-nameSize * 0.72}H${plate / 2}V${nameSize * 0.72}H${-plate / 2}Z`} fill={who === 'you' ? '#ffc928' : '#fff'} />
        <text className="md-sign" x="0" y={nameSize * 0.34} textAnchor="middle" fontSize={nameSize} fill={INK}>{name}</text>
      </g>
      {soldOut && (
        <g transform={`translate(${w * 0.46} -52) rotate(-6)`}>
          <path d="M-70 -22H70V22H-70Z" fill="#c9321f" />
          <text className="md-sign" x="0" y="10" textAnchor="middle" fontSize="28" fill="#fff">Sold out</text>
        </g>
      )}
    </g>
  );
});

function Danfo({ x, y, s }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="80" cy="2" rx="96" ry="8" fill="#7a3218" opacity=".4" />
      <path d="M0 -8V-62Q2 -78 20 -78H132Q146 -78 154 -58L162 -36V-8Z" fill="#ffc928" />
      <path d="M0 -38H161V-31H0ZM0 -26H162V-20H0Z" fill={INK} />
      <path d="M10 -68H38V-45H10ZM46 -68H76V-45H46ZM84 -68H112V-45H84ZM120 -68H132Q140 -66 146 -45H120Z" fill="#3b6470" />
      {[34, 126].map((cx) => <g key={cx}><circle cx={cx} cy="-7" r="13" fill={INK} /><circle cx={cx} cy="-7" r="5" fill="#cfd8d8" /></g>)}
    </g>
  );
}

const SHOPS = [
  [-400, 190, '#8fc6cf'], [-200, 200, '#f3d9a4'], [10, 190, '#f7e3b5'], [210, 170, '#9fd0c4'], [390, 220, '#f2b8a0', 'PROVISIONS'],
  [620, 190, '#bcd3ef'], [820, 200, '#f7e3b5', 'TAILOR'], [1030, 180, '#9fd0c4'], [1220, 220, '#f2b8a0'], [1450, 230, '#bcd3ef'],
];
const FRONDS = [[-70, 6], [-58, 34], [62, 6], [54, 36], [-34, -40], [36, -38]];
const PATCHES = [[60, 60, 130], [420, 110, 90], [870, 80, 160], [1130, 150, 120], [240, 170, 150], [700, 190, 120]];

// Sky, hills, shops and the red earth. `ground` is where the shops meet the street.
export const Street = memo(function Street({ ground, height, weather = 'sunny', vans = [] }) {
  const g = ground;
  const rain = weather === 'rainy';
  return (
    <g>
      <rect x="-400" width="2080" height={g + 10} fill="url(#md-sky)" />
      {rain ? (
        <g>
          <rect x="-400" width="2080" height={g + 10} fill="#5d7f8f" opacity=".55" />
          {[[180, 46, 1], [560, 34, 1.2], [1010, 50, 1.1]].map(([x, y, s]) => (
            <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M-70 20C-96 18 -92 -16 -62 -14C-56 -42 -12 -46 0 -22C24 -40 58 -24 52 0C78 0 78 22 58 22Z" fill="#dfe9ec" />
          ))}
        </g>
      ) : <circle cx="1050" cy={g * 0.36} r={weather === 'hot' ? 58 : 40} fill={weather === 'hot' ? '#ffd95c' : '#fff3b8'} />}
      <path
        d={`M-400 ${g}V${g - 120}Q-330 ${g - 175} -260 ${g - 130}Q-180 ${g - 190} -90 ${g - 140}Q0 ${g - 200} 90 ${g - 140}Q170 ${g - 180} 250 ${g - 130}Q360 ${g - 200} 470 ${g - 140}Q560 ${g - 180} 660 ${g - 135}Q780 ${g - 205} 890 ${g - 140}Q1000 ${g - 180} 1090 ${g - 135}Q1190 ${g - 195} 1300 ${g - 140}Q1500 ${g - 190} 1680 ${g - 120}V${g}Z`}
        fill="#7dbf9c"
      />
      {[232, 905].map((x) => (
        <g key={x} transform={`translate(${x} ${g - 60})`}>
          <path d="M0 60Q8 -20 -4 -120" stroke="#6b7f5a" strokeWidth="10" fill="none" />
          {FRONDS.map(([dx, dy]) => <path key={`${dx}${dy}`} d={`M-4 -120Q${dx * 0.5} ${-150 + Math.abs(dy) * 0.1} ${dx} ${-120 + dy}Q${dx * 0.45} ${-128 + dy * 0.3} -4 -120Z`} fill="#2f8f68" />)}
        </g>
      ))}
      {SHOPS.map(([x, w, color, sign], i) => {
        const h = 78 + ((i * 17) % 26);
        const y = g - h;
        const ridges = [];
        for (let k = 16; k < w - 6; k += 18) ridges.push(k);
        return (
          <g key={x}>
            <path d={`M${x} ${y}h${w}v${h}h${-w}Z`} fill={color} />
            <path d={`M${x + w * 0.72} ${y}h${w * 0.28}v${h}h${-w * 0.28}Z`} fill={INK} opacity=".08" />
            <path d={`M${x + 18} ${y + 34}h${w * 0.32}v${h - 34}h${-w * 0.32}Z`} fill="#4e6f73" opacity=".7" />
            <path d={`M${x + w * 0.55} ${y + 36}h${w * 0.27}v26h${-w * 0.27}Z`} fill="#4e6f73" opacity=".55" />
            <path d={`M${x - 8} ${y + 6}L${x + 6} ${y - 18}H${x + w - 6}L${x + w + 8} ${y + 6}Z`} fill="#b5683f" />
            {ridges.map((k) => <path key={k} d={`M${x + k} ${y - 18}l-3 24`} stroke="#8e4a2a" strokeWidth="2.5" />)}
            {sign && <text className="md-sign" x={x + w / 2} y={y + 27} textAnchor="middle" fontSize="17" fill="#7c2f1c">{sign}</text>}
          </g>
        );
      })}
      <rect x="-400" y={g} width="2080" height={height - g + 300} fill="url(#md-ground)" />
      <path d={`M-400 ${g}H1680V${g + 16}H-400Z`} fill="#b9582f" opacity=".5" />
      {PATCHES.map(([x, dy, w]) => <path key={x} d={`M${x} ${g + dy}q${w / 2} -9 ${w} 0q${-w / 2} 9 ${-w} 0Z`} fill={rain ? '#8fb6bd' : '#f0b083'} opacity={rain ? 0.7 : 0.6} />)}
      {vans.map((x) => <Danfo key={x} x={x} y={g + 22} s={0.8} />)}
    </g>
  );
});

// Slanted rain in front of everything.
export function Rain({ width, height }) {
  const drops = Array.from({ length: 70 }, (_, i) => [(i * 173) % width, (i * 97) % height]);
  return <path aria-hidden="true" d={drops.map(([x, y]) => `M${x} ${y}l-8 26`).join('')} stroke="#fff" strokeOpacity=".5" strokeWidth="3" strokeLinecap="round" />;
}

// How many rows of goods to draw for an amount of stock.
export function rowsFor(stock, full, most = 5) {
  if (stock <= 0) return 0;
  return Math.max(1, Math.min(most, Math.ceil((stock / Math.max(1, full)) * most)));
}
