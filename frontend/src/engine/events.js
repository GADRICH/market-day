// News that moves the market. Every event shifts either DEMAND (how many
// shoppers come, how much they will pay) or SUPPLY (what stock costs you).
// Each game gets the same story arc so every student meets every big idea:
//   a weather swing, a supply shock, salary day, and a festival crowd.

import { rngFor, pick } from './rng.js';
import { roundPrice } from './products.js';

export const EVENTS = {
  FUEL_SPIKE: {
    id: 'FUEL_SPIKE',
    title: 'Fuel price jumps',
    headline: 'Petrol price up! Transport costs rise for every trader.',
    effect: 'Stock costs about 30% more for everyone.',
    duration: 2,
    wholesaleMult: 1.3,
    kind: 'supply',
    concept: 'costpush',
  },
  SUPPLIER_DISCOUNT: {
    id: 'SUPPLIER_DISCOUNT',
    title: 'Supplier sale',
    headline: 'Your supplier has too much stock and is selling cheap today.',
    effect: 'Stock costs 20% less today.',
    duration: 1,
    wholesaleMult: 0.8,
    kind: 'supply',
  },
  SALARY_DAY: {
    id: 'SALARY_DAY',
    title: 'Salary day',
    headline: 'Workers got paid today. Shoppers have money in their pockets!',
    effect: 'More shoppers, and they will pay more.',
    duration: 1,
    shopperMult: 1.2,
    wtpMult: 1.22,
    kind: 'demand',
    concept: 'income',
    announce: 2,
  },
  FESTIVAL: {
    id: 'FESTIVAL',
    title: 'Festival in town',
    headline: 'A big festival brings huge crowds to the market today!',
    effect: 'About 60% more shoppers.',
    duration: 1,
    shopperMult: 1.6,
    kind: 'demand',
    concept: 'demand_shift',
    announce: 1,
  },
  ROAD_WORKS: {
    id: 'ROAD_WORKS',
    title: 'Road works',
    headline: 'The main road to the market is blocked by construction.',
    effect: 'About 25% fewer shoppers.',
    duration: 1,
    shopperMult: 0.75,
    kind: 'demand',
    concept: 'demand_shift',
  },
  RUMOUR: {
    id: 'RUMOUR',
    title: 'Bad rumour online',
    headline: 'A WhatsApp rumour says street snacks are making people sick.',
    effect: 'Fewer shoppers, and they will pay less.',
    duration: 1,
    shopperMult: 0.8,
    wtpMult: 0.88,
    kind: 'demand',
    concept: 'demand_shift',
    products: ['puffpuff', 'zobo'],
  },
  NEW_PHONE: {
    id: 'NEW_PHONE',
    title: 'New phone launch',
    headline: 'A popular new phone just launched. Everyone needs a charger!',
    effect: 'About 40% more shoppers.',
    duration: 1,
    shopperMult: 1.4,
    kind: 'demand',
    concept: 'demand_shift',
    products: ['chargers'],
  },

  // Week 2: prices and the government. For a price limit or a tax, the morning news
  // gives today's amount instead of an `effect`.
  SUBSTITUTE: {
    id: 'SUBSTITUTE',
    title: 'Something similar nearby',
    headline: 'A shop down the road is selling something very like yours.',
    effect: 'If prices go up, shoppers can easily go there instead.',
    duration: 1,
    wtpMult: 0.92,
    spreadMult: 0.4,
    kind: 'demand',
    concept: 'elasticity',
  },
  FEW_CHOICES: {
    id: 'FEW_CHOICES',
    title: 'Nearby shops are closed',
    headline: 'The shops around the market are shut today.',
    effect: 'Shoppers have nowhere else to go, so they will pay more.',
    duration: 1,
    wtpMult: 1.45,
    kind: 'demand',
    concept: 'elasticity',
  },
  PRICE_CAP: {
    id: 'PRICE_CAP',
    title: 'Government price limit',
    headline: 'Families say prices are too high, so the government sets a highest price.',
    duration: 2,
    cap: 1.4, // times the usual stock cost
    kind: 'rule',
    concept: 'price_ceiling',
  },
  PRICE_FLOOR: {
    id: 'PRICE_FLOOR',
    title: 'Government lowest price',
    headline: 'Traders say they earn too little, so the government sets a lowest price.',
    duration: 1,
    floor: 2.3,
    kind: 'rule',
    concept: 'price_floor',
  },
  TAX: {
    id: 'TAX',
    title: 'New sales tax',
    headline: 'Every seller must now pay the government a tax on each sale.',
    duration: 1,
    tax: 0.25,
    kind: 'supply',
    concept: 'tax',
  },
  SUBSIDY: {
    id: 'SUBSIDY',
    title: 'Government subsidy',
    headline: 'The government is paying part of the cost of stock for every seller.',
    effect: 'Stock costs you about 30% less today.',
    duration: 1,
    wholesaleMult: 0.7,
    kind: 'supply',
    concept: 'subsidy',
  },
};

export const WEATHER = {
  sunny: { id: 'sunny', label: 'Sunny' },
  hot: { id: 'hot', label: 'Very hot' },
  rainy: { id: 'rainy', label: 'Rainy' },
};

// What happens on days 2 to 7. Every week has the same news in a slightly
// different order, so playing again (or copying a neighbour) isn't a repeat.
//   bad: road works or a rumour   free: nothing planned, so the supplier has a sale
// Day 1 is always calm, and the fuel price rise lasts two days.
const WEEKS = [
  ['bad', 'free', 'fuel', 'fuel', 'salary', 'crowd'],
  ['free', 'bad', 'fuel', 'fuel', 'salary', 'crowd'],
  ['bad', 'fuel', 'fuel', 'free', 'salary', 'crowd'],
  ['bad', 'fuel', 'fuel', 'salary', 'free', 'crowd'],
  ['bad', 'fuel', 'fuel', 'salary', 'crowd', 'free'],
];

// Week 2, days 1 to 7. The price limit always lasts two days, because sellers
// only start to break it once they have seen the queues.
const POLICY_WEEKS = [
  ['SUBSTITUTE', 'PRICE_CAP', 'PRICE_CAP', 'TAX', 'FEW_CHOICES', 'PRICE_FLOOR', 'SUBSIDY'],
  ['SUBSTITUTE', 'TAX', 'PRICE_CAP', 'PRICE_CAP', 'SUBSIDY', 'FEW_CHOICES', 'PRICE_FLOOR'],
  ['FEW_CHOICES', 'TAX', 'SUBSTITUTE', 'PRICE_CAP', 'PRICE_CAP', 'PRICE_FLOOR', 'SUBSIDY'],
  ['FEW_CHOICES', 'PRICE_CAP', 'PRICE_CAP', 'SUBSIDY', 'SUBSTITUTE', 'TAX', 'PRICE_FLOOR'],
  ['SUBSTITUTE', 'SUBSIDY', 'PRICE_FLOOR', 'TAX', 'PRICE_CAP', 'PRICE_CAP', 'FEW_CHOICES'],
];

// Build the whole week's news at the start, from the seed.
export function buildSchedule(seed, productId, week = 1) {
  const rng = rngFor(seed, 0, 99);
  if (week === 2) {
    // Mostly sunny, so that what changes from day to day is the government's doing.
    return [{ weather: 'sunny', events: [] }, ...pick(rng, POLICY_WEEKS).map((id) => ({ weather: rng() < 0.2 ? 'hot' : 'sunny', events: [id] }))];
  }
  const chargers = productId === 'chargers';
  const news = {
    bad: pick(rng, ['ROAD_WORKS', chargers ? 'ROAD_WORKS' : 'RUMOUR']),
    free: 'SUPPLIER_DISCOUNT',
    fuel: 'FUEL_SPIKE',
    salary: 'SALARY_DAY',
    crowd: chargers ? 'NEW_PHONE' : 'FESTIVAL',
  };
  const later = pick(rng, WEEKS).map((slot) => {
    const r = rng();
    return { weather: r < 0.2 ? 'rainy' : r < 0.45 ? 'hot' : 'sunny', events: [news[slot]] };
  });
  // The weather always changes at least once.
  if (later.every((d) => d.weather === 'sunny')) pick(rng, later).weather = pick(rng, ['hot', 'rainy']);

  // Index 0 is unused, so that schedule[day] is that day.
  return [{ weather: 'sunny', events: [] }, { weather: 'sunny', events: [] }, ...later];
}

// Multipliers for one day.
export function conditionsFor(schedule, day, product) {
  const entry = schedule[day] || { weather: 'sunny', events: [] };
  let shopperMult = product.weather[entry.weather] ?? 1;
  let wtpMult = 1;
  let wholesaleMult = 1;
  let spreadMult = 1; // below 1, shoppers' budgets are close together, so a small price rise loses many
  const rules = { cap: null, floor: null, tax: 0 };
  const naira = (share) => roundPrice(product.wholesale * share, product);
  for (const id of entry.events) {
    const ev = EVENTS[id];
    shopperMult *= ev.shopperMult ?? 1;
    wtpMult *= ev.wtpMult ?? 1;
    wholesaleMult *= ev.wholesaleMult ?? 1;
    spreadMult *= ev.spreadMult ?? 1;
    if (ev.cap) rules.cap = naira(ev.cap);
    if (ev.floor) rules.floor = naira(ev.floor);
    if (ev.tax) rules.tax = naira(ev.tax);
  }
  return { weather: entry.weather, events: entry.events, shopperMult, wtpMult, wholesaleMult, spreadMult, rules };
}

// News about tomorrow and beyond (so good players can plan ahead).
export function upcomingNews(schedule, day, days) {
  const news = [];
  for (let d = day + 1; d <= Math.min(days, day + 2); d++) {
    for (const id of schedule[d].events) {
      const ev = EVENTS[id];
      const startsThatDay = !schedule[d - 1].events.includes(id);
      if (ev.announce && startsThatDay && d - day <= ev.announce) {
        news.push({ day: d, inDays: d - day, ...ev });
      }
    }
  }
  return news;
}
