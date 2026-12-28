// The market street and its stalls, built from pictures inside an SVG so that
// prices, names and stock can change on top of them.
import { memo } from 'react';
import { LIFT, SPOTS, onTray } from '../world3d/piles.js';
import { picture } from './pictures.js';
import { useSeller } from './people.jsx';

const INK = '#17211d';
const TABLES = ['you', 'tunde', 'chidi', 'bola', 'emeka', 'aisha'];

export function ProductArt({ product, size = 120 }) {
  return <img className="md-icon" src={picture(`tray-${product}`)} width={size} height={Math.round((size * 328) / 664)} alt="" />;
}

// The tray, with one drawing for each thing the seller has left, in the same places as
// in 3D. Seen from TILT above, UNIT drawing units to the metre.
const TILT = 0.32;
const UNIT = 151;
const Tray = memo(function Tray({ product, count }) {
  const spots = SPOTS.slice(0, count).sort((a, b) => a[2] - b[2]); // nearer ones in front
  return (
    <g transform="translate(89 -4)">
      <image href={picture('tray-empty')} x={-0.7 * UNIT} y={-0.35 * UNIT} width={1.4 * UNIT} height={0.7 * UNIT} />
      {spots.map(([x, y, z]) => (
        <image
          key={`${x} ${z}`} href={picture(`one-${product}`)} width={0.24 * UNIT} height={0.48 * UNIT}
          x={((x - 0.12) * UNIT).toFixed(1)} y={((z * Math.sin(TILT) - (y + LIFT) * Math.cos(TILT) - 0.24) * UNIT).toFixed(1)}
        />
      ))}
    </g>
  );
});

// One seller's stall. Its origin is the middle of the table top; from the top
// of the seller's head to the ground it runs from about -175 to 157.
export const STALL = { above: 175, below: 157, width: 343 };
export const Stall = memo(function Stall({ who, name, price, product, left, soldOut, nameSize = 26 }) {
  const seller = useSeller(who);
  const cloth = TABLES.includes(who) ? who : 'bola';
  const plate = Math.max(110, name.length * nameSize * 0.62 + 30);
  const priceSize = Math.min(43, 100 / (price.length * 0.6));
  return (
    <g>
      <ellipse cx="8" cy="153" rx="172" ry="13" fill="#2a1408" opacity=".34" />
      <image href={picture(`seller-${seller}`)} x="-84" y="-199" width="173" height="230.7" />
      <image href={picture(`table-${cloth}`)} x="-171.7" y="-12.75" width="343.4" height="172.6" />
      <image href={picture('board')} x="-165" y="-137" width="133" height="143.6" />
      <text className="md-sign" x="-98" y={-76 + priceSize * 0.36} textAnchor="middle" fontSize={priceSize} fill="#f4f4ec">{price}</text>
      <Tray product={product} count={onTray(left)} />
      <g transform="translate(0 44)">
        <path d={`M${-plate / 2} ${-nameSize * 0.72}H${plate / 2}V${nameSize * 0.72}H${-plate / 2}Z`} fill={who === 'you' ? '#ffc928' : '#fff'} />
        <text className="md-sign" x="0" y={nameSize * 0.34} textAnchor="middle" fontSize={nameSize} fill={INK}>{name}</text>
      </g>
      {soldOut && (
        <g transform="translate(90 -44) rotate(-6)">
          <path d="M-70 -22H70V22H-70Z" fill="#c9321f" />
          <text className="md-sign" x="0" y="10" textAnchor="middle" fontSize="28" fill="#fff">Sold out</text>
        </g>
      )}
    </g>
  );
});

// The street picture is 1493 x 640 and its shops meet the road at about y = 430.
// `feet` is where the back row of stalls stands, `look` the part of the photo in the middle.
const STREET = { width: 1493, height: 640, road: 430 };
const TINT = { rainy: ['#3d5868', 0.42], hot: ['#ffa030', 0.14] };
export const Street = memo(function Street({ width, height, feet, look = 574, weather = 'sunny' }) {
  const scale = Math.max((height - feet) / (STREET.height - STREET.road), feet / STREET.road, 1);
  const x = Math.min(0, Math.max(width - STREET.width * scale, width / 2 - look * scale)); // always cover both edges
  const [tint, strength] = TINT[weather] || [];
  return (
    <g>
      <image href={picture('street')} x={x} y={feet - STREET.road * scale} width={STREET.width * scale} height={STREET.height * scale} preserveAspectRatio="none" />
      {tint && <rect x="-400" y="-50" width={width + 800} height={height + 100} fill={tint} opacity={strength} />}
    </g>
  );
});

// Slanted rain in front of everything.
export function Rain({ width, height }) {
  const drops = Array.from({ length: 90 }, (_, i) => [(i * 173) % width, (i * 97) % height]);
  return <path aria-hidden="true" d={drops.map(([x, y]) => `M${x} ${y}l-7 30`).join('')} stroke="#fff" strokeOpacity=".42" strokeWidth="2" strokeLinecap="round" />;
}
