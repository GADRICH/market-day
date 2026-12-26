// The photos the game is built from. They live in frontend/public/photos and
// are served by Flask from app/static/game/photos.
const BASE = '/static/game/photos/';
export const photo = (name) => `${BASE}${name}.webp`;

const SHOPPERS = ['back', 'front', 'bag'].flatMap((view) => [1, 2, 3, 4, 5, 6].map((n) => `shopper-${n}-${view}`));

// Fetches what the open market needs while the student is still planning.
export function preloadMarket(product) {
  if (typeof Image === 'undefined') return;
  const trays = ['tray-empty', ...[1, 2, 3, 4].map((n) => `tray-${product}-${n}`)];
  for (const name of [...SHOPPERS, ...trays]) new Image().src = photo(name);
}
