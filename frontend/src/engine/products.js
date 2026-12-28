// What a student can sell. Each product teaches the same ideas but feels
// different: perishable snacks spoil overnight, drinks depend on the weather,
// chargers keep but have few, picky customers.

export const START_CASH = 20000;
export const GAME_DAYS = 7;
// Goes up when the rules change so much that a game saved in the browser can't carry on.
export const GAME_VERSION = 3; // 1 was the 12-day game, 2 had shoppers who all bought one each

// Each week is a game of its own, with a fresh start and new ideas.
export const WEEKS = {
  1: { title: 'The market', startCash: START_CASH, blurb: 'Prices, stock, profit and other sellers.' },
  2: { title: 'Prices and the government', startCash: START_CASH, blurb: 'Price limits, taxes, subsidies and a black market.' },
  3: { title: 'Growing a business', startCash: START_CASH / 2, blurb: 'Helpers, a bank loan, bulk buying, insurance and adverts.' },
  4: { title: 'The wider economy', startCash: START_CASH, blurb: 'Growth, inflation, interest rates, jobs and trade.' },
};

export const PRODUCTS = {
  puffpuff: {
    id: 'puffpuff',
    name: 'Puff-puff',
    unit: 'pack',
    units: 'packs',
    packOf: 4, // puff-puffs in a pack
    blurb: 'Cheap and popular. You sell packs of 4 puff-puffs, and one shopper may buy up to 4 packs. Unsold packs go stale overnight.',
    difficulty: 'Easy',
    perishable: true,
    wholesale: 200, // what one pack costs you to make
    wtpMean: 440, // what a typical shopper is willing to pay for each pack
    wtpSd: 140,
    shoppers: 34,
    mostEach: 4, // each shopper wants between one and this many
    stallFee: 1200, // paid every day, sales or no sales
    priceStep: 10,
    maxPrice: 1400,
    weather: { sunny: 1, hot: 0.9, rainy: 0.6 },
    upgradeCostMult: 1,
  },
  zobo: {
    id: 'zobo',
    name: 'Zobo drink',
    unit: 'bottle',
    units: 'bottles',
    blurb: 'Sells like crazy on hot days, badly in the rain. A shopper buys 1 or 2 bottles, and unsold ones go sour.',
    difficulty: 'Medium',
    perishable: true,
    wholesale: 400,
    wtpMean: 875,
    wtpSd: 255,
    shoppers: 34,
    mostEach: 2,
    stallFee: 1600,
    priceStep: 20,
    maxPrice: 2900,
    weather: { sunny: 1, hot: 1.55, rainy: 0.5 },
    upgradeCostMult: 1.4,
  },
  chargers: {
    id: 'chargers',
    name: 'Phone chargers',
    unit: 'charger',
    units: 'chargers',
    blurb: 'Each shopper buys only one, but you earn more on it. Chargers never spoil, so unsold ones wait for tomorrow.',
    difficulty: 'Hard',
    perishable: false,
    wholesale: 1100,
    wtpMean: 2150,
    wtpSd: 650,
    shoppers: 34,
    mostEach: 1,
    stallFee: 2500,
    priceStep: 50,
    maxPrice: 8000,
    weather: { sunny: 1, hot: 1, rainy: 0.7 },
    upgradeCostMult: 3,
  },
};

// How many are wanted on a normal day, by everyone in the market.
export const usualDemand = (product) => (product.shoppers * (1 + product.mostEach)) / 2;

// Things a student can invest in. Each costs money now and helps every day after:
// a lesson in investment and payback.
export const UPGRADES = [
  {
    id: 'signboard',
    name: 'Bright signboard',
    cost: 1800,
    effect: 'More shoppers notice your stall.',
  },
  {
    id: 'quality',
    name: 'Better recipe',
    cost: 2400,
    effect: 'Shoppers will pay about 8% more for your product.',
    chargersName: 'Branded packaging',
  },
  {
    id: 'cooler',
    name: 'Cool storage box',
    cost: 1500,
    effect: 'Only a third of unsold stock spoils overnight; the rest keeps.',
    perishableOnly: true,
  },
];

export function upgradesFor(product) {
  return UPGRADES.filter((u) => !u.perishableOnly || product.perishable).map((u) => ({
    ...u,
    cost: upgradeCost(u.id, product),
    name: product.id === 'chargers' && u.chargersName ? u.chargersName : u.name,
  }));
}

// Upgrades cost more in markets where each sale earns more.
export function upgradeCost(id, product) {
  const u = UPGRADES.find((x) => x.id === id);
  return u ? Math.round((u.cost * (product.upgradeCostMult || 1)) / 100) * 100 : 0;
}

export function roundPrice(price, product) {
  const step = product.priceStep;
  return Math.max(step, Math.round(price / step) * step);
}
