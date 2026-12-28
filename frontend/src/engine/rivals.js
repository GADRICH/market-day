// Computer-controlled sellers. Each has a simple, recognisable personality
// so students can learn to read and react to competition:
//   discount  — always tries to be the cheapest
//   premium   — better product, high price
//   follower  — copies the market average, and adjusts to how fast it sells
//
// Rivals respond to the market like real traders: they raise prices when they
// sell out, cut them when stock is left over, pass on cost increases, and quit
// after several losing days. New sellers arrive when the market is profitable.

import { roundPrice } from './products.js';

export const STARTING_RIVALS = [
  { id: 'tunde', name: 'Mama Tunde', style: 'discount', quality: 0.9, markup: 1.45, color: '#f97316' },
  { id: 'chidi', name: 'Chidi Deluxe', style: 'premium', quality: 1.18, markup: 2.2, color: '#a855f7' },
  { id: 'bola', name: 'Bola', style: 'follower', quality: 1.0, markup: 1.75, color: '#14b8a6' },
];

export const NEWCOMERS = [
  { id: 'emeka', name: 'Emeka', style: 'discount', quality: 0.95, markup: 1.5, color: '#eab308' },
  { id: 'aisha', name: 'Aisha', style: 'follower', quality: 1.05, markup: 1.7, color: '#ec4899' },
];

export const NO_RULES = { cap: null, floor: null, tax: 0 };

export const STYLE_LABEL = {
  discount: 'Always cheapest',
  premium: 'Fancy and pricey',
  follower: 'Copies the market',
};

export function newRival(def, product) {
  return {
    ...def,
    active: true,
    price: roundPrice(product.wholesale * def.markup, product),
    stock: 0,
    carried: 0,
    lastStock: 0,
    lastSold: 0,
    lossStreak: 0,
    profits: [],
    joinedDay: 1,
  };
}

// Morning: each rival sets today's price and stock.
// othersYesterday: list of prices other sellers (including the player) charged yesterday.
// rules: the government's highest price, lowest price and tax today.
// expectedDemand: how many the whole crowd is likely to want.
// sellsAbove: this rival is quietly breaking the highest price.
export function planRival(rival, { product, wholesale: stockCost, othersYesterday, expectedDemand, sellerCount, rng, rules = NO_RULES, sellsAbove = false }) {
  const wholesale = stockCost + rules.tax; // a tax on each sale works like a higher cost
  const sellThrough = rival.lastStock > 0 ? rival.lastSold / rival.lastStock : 1;
  const floor = wholesale * 1.08;
  let price;

  if (rival.style === 'discount') {
    const cheapestOther = othersYesterday.length ? Math.min(...othersYesterday) : wholesale * rival.markup;
    // Undercuts the cheapest seller, but won't go below a 30% markup: a price war has limits.
    price = Math.max(wholesale * 1.3, Math.min(wholesale * rival.markup, cheapestOther * 0.97));
    if (sellThrough >= 0.98) price *= 1.05;
  } else if (rival.style === 'premium') {
    price = Math.max(rival.price, wholesale * rival.markup * 0.85);
    if (sellThrough >= 0.98) price *= 1.07;
    else if (sellThrough < 0.6) price *= 0.93;
    price = Math.max(price, wholesale * rival.markup * 0.85);
  } else {
    const avg = othersYesterday.length
      ? othersYesterday.reduce((a, b) => a + b, 0) / othersYesterday.length
      : wholesale * rival.markup;
    price = 0.5 * avg + 0.5 * rival.price;
    if (sellThrough >= 0.98) price *= 1.07;
    else if (sellThrough < 0.6) price *= 0.92;
    // Pass on cost changes
    price = Math.max(price, wholesale * 1.35);
  }

  price = roundPrice(Math.max(floor, price * (0.98 + rng() * 0.04)), product);
  if (rules.cap) price = sellsAbove ? roundPrice(rules.cap * 1.5, product) : Math.min(price, rules.cap);
  if (rules.floor) price = Math.max(price, rules.floor);

  // Stock: aim a little above what sold yesterday (more if they sold out).
  const fairShare = (expectedDemand * 0.55) / Math.max(1, sellerCount);
  const target = rival.lastStock === 0
    ? fairShare
    : rival.lastSold * (sellThrough >= 0.98 ? 1.25 : 1.05);
  let want = Math.max(Math.round(fairShare * 0.4), Math.round(target));
  // The law of supply: sellers bring less when the price is held down, and more when it is held up.
  if (rules.cap) want = Math.round(fairShare * 0.55);
  if (rules.floor) want = Math.max(want, Math.round(fairShare * 1.1));
  const buy = Math.max(0, want - rival.carried);

  return { price, buy, stock: rival.carried + buy };
}
