import { naira } from '../format.js';
import { ArtDefs, Rain, Stall, Street, rowsFor } from './market.jsx';
import { Walker } from './people.jsx';

// Your stall in front, everyone else's around it: [x, y, scale]
const LEFT = { 1: [[205, 330, 0.66]], 2: [[232, 318, 0.56], [92, 392, 0.56]] };
const RIGHT = {
  1: [[1050, 340, 0.66]],
  2: [[950, 316, 0.62], [1136, 376, 0.62]],
  3: [[915, 300, 0.5], [1196, 318, 0.52], [1050, 388, 0.56]],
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
      <ArtDefs />
      <Street ground={210} height={470} weather={weather} vans={[20]} />
      {sellers.map(({ id, name, price: p, spot: [x, y, s] }) => (
        <g key={id} transform={`translate(${x} ${y}) scale(${s})`}>
          <Stall who={id} name={name.replace(' Deluxe', '')} price={naira(p)} product={product.id} rows={3} nameSize={30} />
        </g>
      ))}
      <g transform="translate(392 360) scale(.62)"><Walker look={1} /></g>
      <g transform="translate(620 352) scale(.98)">
        <Stall who="you" name="Your stall" price={naira(price)} product={product.id} rows={rowsFor(stock, product.shoppers * 0.4)} w={185} />
      </g>
      {weather === 'rainy' && <Rain width={1280} height={470} />}
    </svg>
  );
}
