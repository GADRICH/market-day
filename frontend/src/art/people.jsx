// The people in the market: sellers behind their stalls and shoppers.
import { memo, useContext } from 'react';
import { AvatarContext } from '../avatar.js';
import { picture } from './pictures.js';

const SELLERS = ['female', 'male', 'tunde', 'chidi', 'bola', 'emeka', 'aisha'];

// 'you' is the character the student chose.
export function useSeller(who) {
  const avatar = useContext(AvatarContext);
  const id = who === 'you' ? avatar : who;
  return SELLERS.includes(id) ? id : 'bola';
}

// A seller's face on a round badge, for lists.
export function Face({ who, size = 40 }) {
  const id = useSeller(who);
  return <img className="md-face" src={picture(`face-${id}`)} width={size} height={size} alt="" />;
}

// Six people, each also shown mirrored.
export const LOOKS = 12;
const HEIGHT = 250;

// A shopper standing at 0,0. front: facing us on the way home. bag: they bought something. rain: under an umbrella.
export const Walker = memo(function Walker({ look, front, walking, bag, rain }) {
  const n = (look % 6) + 1;
  const view = front ? (bag ? 'bag' : 'front') : 'back';
  // The rain pictures are at the same scale, but wider and taller to fit an umbrella.
  const width = HEIGHT * (rain ? 1.4 / 2.17 : 220 / 555);
  const height = HEIGHT * (rain ? 2.6 / 2.17 : 1);
  return (
    <g transform={look % LOOKS >= 6 ? 'scale(-1 1)' : undefined}>
      <ellipse cx="8" cy="-6" rx="46" ry="8" fill="#2a1408" opacity=".32" />
      <image className={walking ? 'md-walk' : undefined} href={picture(`shopper-${n}-${view}${rain ? '-rain' : ''}`)} x={-width / 2} y={-height + 4} width={width} height={height} />
    </g>
  );
});
