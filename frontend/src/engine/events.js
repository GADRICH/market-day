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
    headline: 'Every seller must now pay the government a tax on everything they sell.',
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

  // Week 3: growing a business. Today's amounts are in business.js.
  HELPERS: {
    id: 'HELPERS',
    title: 'You need more hands',
    headline: 'You can only serve so many shoppers alone. The rest get tired of waiting and leave.',
    effect: 'You can pay helpers by the day.',
    duration: 1,
    kind: 'business',
    concept: 'diminishing_returns',
  },
  LOAN: {
    id: 'LOAN',
    title: 'The bank offers a loan',
    headline: 'A bank wants to help small traders grow.',
    duration: 1,
    kind: 'business',
    concept: 'credit',
  },
  BULK_PRICE: {
    id: 'BULK_PRICE',
    title: 'Bulk price from your supplier',
    headline: 'Your supplier now gives big buyers a lower price, for the rest of the week.',
    duration: 1,
    kind: 'business',
    concept: 'scale',
  },
  BIG_ORDER: {
    id: 'BIG_ORDER',
    title: 'A wedding order',
    headline: 'A family is getting ready for a wedding this morning.',
    duration: 1,
    kind: 'business',
    concept: 'opportunity_cost',
  },
  THIEVES: {
    id: 'THIEVES',
    title: 'Thieves in the area',
    headline: 'Traders have been robbed on the way home.',
    duration: 1,
    kind: 'business',
    concept: 'insurance',
  },
  ADVERT: {
    id: 'ADVERT',
    title: 'Radio advert',
    headline: 'The local radio station will talk about your stall today, if you pay.',
    duration: 1,
    kind: 'business',
    concept: 'advertising',
  },

  // Week 4: the wider economy. `lasting` changes stay for the rest of the week and
  // build on each other, because the economy doesn't reset overnight.
  GROWTH: {
    id: 'GROWTH',
    title: 'The economy is growing',
    headline: 'Factories, farms and shops are producing more, and hiring.',
    effect: 'More shoppers will come, with more money to spend.',
    duration: 1,
    lasting: { shopperMult: 1.1, wtpMult: 1.08 },
    kind: 'economy',
    concept: 'growth',
  },
  INFLATION: {
    id: 'INFLATION',
    title: 'Prices are rising everywhere',
    headline: 'People have more money, but there are not enough goods to buy with it.',
    effect: 'Your stock costs more, and shoppers expect to pay more.',
    duration: 1,
    lasting: { wholesaleMult: 1.15, wtpMult: 1.15 },
    kind: 'economy',
    concept: 'inflation',
  },
  WEAK_NAIRA: {
    id: 'WEAK_NAIRA',
    title: 'The naira loses value',
    headline: 'It now takes more naira to buy one dollar, so everything from abroad costs more.',
    effect: 'Your stock costs about 15% more.',
    duration: 1,
    lasting: { wholesaleMult: 1.15 },
    kind: 'economy',
    concept: 'exchange_rate',
  },
  RATE_RISE: {
    id: 'RATE_RISE',
    title: 'Interest rates go up',
    headline: 'To slow inflation, the central bank raises interest rates.',
    duration: 1,
    lasting: { shopperMult: 0.92, wtpMult: 0.97 },
    kind: 'economy',
    concept: 'interest_rates',
  },
  LAYOFFS: {
    id: 'LAYOFFS',
    title: 'A big factory closes',
    headline: 'Hundreds of workers near the market have lost their jobs.',
    effect: 'Shoppers have less to spend.',
    duration: 1,
    lasting: { shopperMult: 0.95, wtpMult: 0.87 },
    kind: 'economy',
    concept: 'unemployment',
  },
  PUBLIC_WORKS: {
    id: 'PUBLIC_WORKS',
    title: 'The government builds a road',
    headline: 'The government is spending on a new road and hiring local workers.',
    effect: 'People have wages again, and they are spending them.',
    duration: 1,
    lasting: { shopperMult: 1.1, wtpMult: 1.15 },
    kind: 'economy',
    concept: 'fiscal_policy',
  },
  IMPORTS: {
    id: 'IMPORTS',
    title: 'Trade with a neighbour',
    headline: 'A trade deal lets in supplies from a country that makes them more cheaply.',
    effect: 'Your stock costs about 20% less.',
    duration: 1,
    lasting: { wholesaleMult: 0.8 },
    kind: 'economy',
    concept: 'trade',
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

// Week 3, days 1 to 7. Helpers can be hired every day, and the bulk price stays
// once it starts. The loan comes early, while there is still time to use it.
const BUSINESS_WEEKS = [
  ['HELPERS', 'LOAN', 'BULK_PRICE', 'BIG_ORDER', 'THIEVES', 'crowd', 'ADVERT'],
  ['HELPERS', 'LOAN', 'BULK_PRICE', 'ADVERT', 'BIG_ORDER', 'THIEVES', 'crowd'],
  ['HELPERS', 'BIG_ORDER', 'LOAN', 'BULK_PRICE', 'ADVERT', 'crowd', 'THIEVES'],
  ['HELPERS', 'ADVERT', 'LOAN', 'BULK_PRICE', 'THIEVES', 'BIG_ORDER', 'crowd'],
];

// Week 4, days 1 to 7. Each order tells a story that makes sense: rates only go up
// after inflation, jobs are lost after spending slows, and the government answers that.
const ECONOMY_WEEKS = [
  ['GROWTH', 'INFLATION', 'RATE_RISE', 'LAYOFFS', 'PUBLIC_WORKS', 'WEAK_NAIRA', 'IMPORTS'],
  ['GROWTH', 'INFLATION', 'WEAK_NAIRA', 'RATE_RISE', 'LAYOFFS', 'PUBLIC_WORKS', 'IMPORTS'],
  ['GROWTH', 'WEAK_NAIRA', 'INFLATION', 'RATE_RISE', 'IMPORTS', 'LAYOFFS', 'PUBLIC_WORKS'],
  ['WEAK_NAIRA', 'INFLATION', 'RATE_RISE', 'LAYOFFS', 'PUBLIC_WORKS', 'IMPORTS', 'GROWTH'],
];

// Build the whole week's news at the start, from the seed.
export function buildSchedule(seed, productId, week = 1) {
  const rng = rngFor(seed, 0, 99);
  if (week === 2) {
    // Mostly sunny, so that what changes from day to day is the government's doing.
    return [{ weather: 'sunny', events: [] }, ...pick(rng, POLICY_WEEKS).map((id) => ({ weather: rng() < 0.2 ? 'hot' : 'sunny', events: [id] }))];
  }
  if (week === 4) {
    // Always sunny, so that changes in the crowd come from the economy.
    return [{ weather: 'sunny', events: [] }, ...pick(rng, ECONOMY_WEEKS).map((id) => ({ weather: 'sunny', events: [id] }))];
  }
  const chargers = productId === 'chargers';
  if (week === 3) {
    const crowd = chargers ? 'NEW_PHONE' : 'FESTIVAL';
    return [{ weather: 'sunny', events: [] }, ...pick(rng, BUSINESS_WEEKS).map((id) => ({ weather: rng() < 0.2 ? 'hot' : 'sunny', events: [id === 'crowd' ? crowd : id] }))];
  }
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
  for (const id of schedule.slice(1, day + 1).flatMap((d) => d.events)) {
    const { lasting } = EVENTS[id];
    if (!lasting) continue;
    shopperMult *= lasting.shopperMult ?? 1;
    wtpMult *= lasting.wtpMult ?? 1;
    wholesaleMult *= lasting.wholesaleMult ?? 1;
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
