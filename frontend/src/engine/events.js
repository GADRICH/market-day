// News that moves the market. Every event shifts either DEMAND (how many
// shoppers come, how much they will pay) or SUPPLY (what stock costs you).
// Each game gets the same story arc so every student meets every big idea:
//   a weather swing, a supply shock, salary day, and a festival crowd.

import { rngFor, randInt, pick } from './rng.js';

export const EVENTS = {
  FUEL_SPIKE: {
    id: 'FUEL_SPIKE',
    icon: '⛽',
    title: 'Fuel price jumps',
    headline: 'Petrol price up! Transport costs rise for every trader.',
    effect: 'Stock costs about 30% more for everyone.',
    duration: 3,
    wholesaleMult: 1.3,
    kind: 'supply',
    concept: 'costpush',
  },
  SUPPLIER_DISCOUNT: {
    id: 'SUPPLIER_DISCOUNT',
    icon: '🏷️',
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
    icon: '💰',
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
    icon: '🎉',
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
    icon: '🚧',
    title: 'Road works',
    headline: 'The main road to the market is blocked by construction.',
    effect: 'About 25% fewer shoppers.',
    duration: 2,
    shopperMult: 0.75,
    kind: 'demand',
    concept: 'demand_shift',
  },
  RUMOUR: {
    id: 'RUMOUR',
    icon: '📱',
    title: 'Bad rumour online',
    headline: 'A WhatsApp rumour says street snacks are making people sick.',
    effect: 'Fewer shoppers, and they will pay less.',
    duration: 2,
    shopperMult: 0.8,
    wtpMult: 0.88,
    kind: 'demand',
    concept: 'demand_shift',
    products: ['puffpuff', 'zobo'],
  },
  NEW_PHONE: {
    id: 'NEW_PHONE',
    icon: '📲',
    title: 'New phone launch',
    headline: 'A popular new phone just launched. Everyone needs a charger!',
    effect: 'About 40% more shoppers.',
    duration: 2,
    shopperMult: 1.4,
    kind: 'demand',
    concept: 'demand_shift',
    products: ['chargers'],
  },
};

export const WEATHER = {
  sunny: { id: 'sunny', icon: '☀️', label: 'Sunny' },
  hot: { id: 'hot', icon: '🥵', label: 'Very hot' },
  rainy: { id: 'rainy', icon: '🌧️', label: 'Rainy' },
};

// Build the whole season's news at the start, from the seed.
export function buildSchedule(seed, days, productId) {
  const rng = rngFor(seed, 0, 99);
  const schedule = Array.from({ length: days + 1 }, () => ({ weather: 'sunny', events: [] }));

  for (let d = 2; d <= days; d++) {
    const r = rng();
    schedule[d].weather = r < 0.2 ? 'rainy' : r < 0.45 ? 'hot' : 'sunny';
  }
  schedule[1].weather = 'sunny'; // a calm first day

  const place = (eventId, day) => {
    const ev = EVENTS[eventId];
    for (let d = day; d < day + ev.duration && d <= days; d++) schedule[d].events.push(eventId);
  };

  // The story arc
  const negative = pick(rng, ['ROAD_WORKS', productId === 'chargers' ? 'ROAD_WORKS' : 'RUMOUR']);
  place(negative, randInt(rng, 3, 4));
  place('FUEL_SPIKE', randInt(rng, 5, 6));
  place('SALARY_DAY', 8);
  place(productId === 'chargers' ? 'NEW_PHONE' : 'FESTIVAL', randInt(rng, 10, 11));
  const discountDay = pick(rng, [2, 9, 12].filter((d) => d <= days));
  if (!schedule[discountDay].events.length) place('SUPPLIER_DISCOUNT', discountDay);

  return schedule;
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
