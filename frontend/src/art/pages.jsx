// The pictures used by the Flask pages (see scripts/art.mjs).
import { renderToStaticMarkup } from 'react-dom/server';
import MorningScene from './MorningScene.jsx';
import { ArtDefs, Stall, Street } from './market.jsx';
import { Walker } from './people.jsx';
import { Icon, ProductArt } from './icons.jsx';
import { AvatarContext } from '../avatar.js';
import { PRODUCTS } from '../engine/products.js';

const STREET = [['you', 'Your stall', '₦150', 0], ['tunde', 'Mama Tunde', '₦120', 1], ['chidi', 'Chidi Deluxe', '₦210', 3], ['bola', 'Bola', '₦160', 2]];
// look, x, y, facing us, has a bag
const PEOPLE = [[1, 96, 592], [2, 226, 600, true, true], [4, 482, 592, true, true], [3, 640, 612], [5, 800, 594], [0, 968, 610, true, true], [6, 1090, 592], [2, 1206, 604]];

function OpenMarket() {
  return (
    <svg className="mk-art" viewBox="0 0 1280 640" role="img" aria-label="Four market stalls with their prices and shoppers in front. Your stall has sold out.">
      <ArtDefs />
      <Street ground={160} height={640} vans={[330, 940]} />
      {STREET.map(([who, name, price, rows], i) => (
        <g key={who} transform={`translate(${320 * i + 160} 296) scale(.76)`}><Stall who={who} name={name} price={price} product="puffpuff" rows={rows} soldOut={!rows} /></g>
      ))}
      {PEOPLE.map(([look, x, y, front, bag]) => <g key={x} transform={`translate(${x} ${y}) scale(.84)`}><Walker look={look} front={front} bag={bag} happy={bag} /></g>)}
    </svg>
  );
}

const rivals = [{ id: 'tunde', name: 'Mama Tunde', price: 85 }, { id: 'chidi', name: 'Chidi Deluxe', price: 140 }, { id: 'bola', name: 'Bola', price: 115 }];

export function render() {
  const art = {
    open_market: <OpenMarket />,
    morning: <AvatarContext.Provider value="male"><MorningScene product={PRODUCTS.puffpuff} price={110} stock={110} weather="sunny" rivals={rivals} /></AvatarContext.Provider>,
    puffpuff: <ProductArt product="puffpuff" size={190} rows={3} />,
    zobo: <ProductArt product="zobo" size={190} rows={3} />,
    chargers: <ProductArt product="chargers" size={190} rows={3} />,
    stall: <Icon name="calm" size={96} />,
    calendar: <Icon name="survivor" size={96} />,
    board: <Icon name="coach" size={96} />,
    ideas: <Icon name="idea" size={96} />,
  };
  return Object.fromEntries(Object.entries(art).map(([k, v]) => [k, renderToStaticMarkup(v)]));
}
