// News that moves the market. Every event shifts either DEMAND (how many
// shoppers come, how much they will pay) or SUPPLY (what stock costs you).
// Each game gets the same story arc so every student meets every big idea:
//   a weather swing, a supply shock, salary day, and a festival crowd.

import { rngFor, pick } from './rng.js';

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
    concept: 'costpush',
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

// Build the whole week's news at the start, from the seed.
export function buildSchedule(seed, productId) {
  const rng = rngFor(seed, 0, 99);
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
  for (const id of entry.events) {
    const ev = EVENTS[id];
    shopperMult *= ev.shopperMult ?? 1;
    wtpMult *= ev.wtpMult ?? 1;
    wholesaleMult *= ev.wholesaleMult ?? 1;
  }
  return { weather: entry.weather, events: entry.events, shopperMult, wtpMult, wholesaleMult };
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
