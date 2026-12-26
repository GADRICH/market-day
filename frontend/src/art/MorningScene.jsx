import { naira } from '../format.js';
import { Rain, Stall, Street, rowsFor } from './market.jsx';

// Your stall in front, everyone else's around it: [x, y, scale]
const LEFT = { 1: [[208, 244, 0.62]], 2: [[104, 250, 0.54], [298, 244, 0.54]] };
const RIGHT = {
  1: [[1070, 244, 0.62]],
  2: [[960, 244, 0.6], [1170, 250, 0.6]],
  3: [[922, 240, 0.41], [1066, 246, 0.41], [1208, 252, 0.41]],
};

export function placeRivals(count) {
  const left = Math.min(2, Math.floor(count / 2));
  return [...(LEFT[left] || []), ...(RIGHT[count - left] || [])];
}

// The street before the market opens. Your price board and your pile of stock change as you decide.
export default function MorningScene({ product, price, stock, rivals, weather }) {
  const spots = placeRivals(rivals.length);
  const sellers = rivals.map((r, i) => ({ ...r, spot: spots[i] })).filter((r) => r.spot).sort((a, b) => a.spot[1] - b.spot[1]);
  return (
    <svg
      className="md-scene md-scene-morning" viewBox="0 0 1280 470" preserveAspectRatio="xMidYMid slice" role="img"
      aria-label={`Your stall, selling at ${naira(price)}. ${rivals.map((r) => `${r.name} sells at ${naira(r.price)}`).join('. ')}.`}
    >
      <Street width={1280} height={470} feet={330} look={620} weather={weather} />
      {sellers.map(({ id, name, price: p, spot: [x, y, s] }) => (
        <g key={id} transform={`translate(${x} ${y}) scale(${s})`}>
          <Stall who={id} name={name.replace(' Deluxe', '')} price={naira(p)} product={product.id} rows={3} nameSize={32} />
        </g>
      ))}
      <g transform="translate(626 246) scale(1.26)">
        <Stall who="you" name="Your stall" price={naira(price)} product={product.id} rows={rowsFor(stock, product.shoppers * 0.4)} nameSize={24} />
      </g>
      {weather === 'rainy' && <Rain width={1280} height={470} />}
    </svg>
  );
}
