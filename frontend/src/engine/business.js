// Choices beyond price and stock: Week 3's helpers and offers, and Week 4's savings
// account.
//
// Week 3: growing a business. You start small and alone, so the number of
// shoppers you can serve holds you back. Every number here is worked out from
// the product, so all three products pose the same choices.

import { roundPrice, usualDemand } from './products.js';

export const MAX_HELPERS = 3;

const ALONE = 0.17; // of a normal day's shoppers
const EACH_HELPER_ADDS = [0.1, 0.065, 0.03]; // less each time: diminishing returns

const tidy = (n, step) => Math.max(step, Math.round(n / step) * step);
const money = (n) => tidy(n, 50);

// How many shoppers you can serve in a day with 0, 1, 2 and 3 helpers.
export function capacities(product) {
  let share = ALONE;
  return [share, ...EACH_HELPER_ADDS.map((more) => (share += more))].map((s) => tidy(product.shoppers * s, 1));
}

// A share of the goods wanted on a normal day, as a number people would say.
const goods = (product, share) => tidy(usualDemand(product) * share, usualDemand(product) > 60 ? 5 : 1);

// What this morning offers. Kept in state.today, so the screens and the market agree.
export function businessToday(state, product, wholesale) {
  const events = state.schedule[state.day].events;
  if (state.week === 4) return { wage: 0, capacities: null, bulk: null, offer: offerFor(events[0], state, product, wholesale), owed: 0 };
  const bulkOpen = state.schedule.slice(1, state.day + 1).some((d) => d.events.includes('BULK_PRICE'));
  return {
    wage: money(product.stallFee * 0.55),
    capacities: capacities(product),
    bulk: bulkOpen ? { min: goods(product, 0.27), price: Math.round(wholesale * 0.8) } : null,
    offer: offerFor(events[0], state, product, wholesale),
    owed: state.loan?.owed || 0,
  };
}

// The yes-or-no choice of the day, if there is one. `cost` is paid this morning.
function offerFor(event, state, product, wholesale) {
  switch (event) {
    case 'LOAN':
      return { id: event, cost: 0, amount: state.startCash, owed: Math.round(state.startCash * 1.1), dueDay: state.days };
    case 'BIG_ORDER':
      return { id: event, cost: 0, units: goods(product, 0.1), price: roundPrice(wholesale * 1.5, product) };
    case 'THIEVES':
      return { id: event, cost: money(product.stallFee * 0.7), chance: 0.25, share: 0.5 };
    case 'ADVERT':
      return { id: event, cost: money(product.stallFee * 0.6) };
    case 'RATE_RISE':
      return { id: event, cost: 0, save: state.startCash / 2, pays: Math.round(state.startCash * 0.55), dueDay: state.days };
    default:
      return null;
  }
}

// Stock costs less for each one when you buy enough at once.
export const unitCostOf = (today, buy) => (today.business?.bulk && buy >= today.business.bulk.min ? today.business.bulk.price : today.wholesale);

// Cash you can spend this morning, once today's offer is settled.
export function cashToSpend(state, deal) {
  const offer = state.today.business?.offer;
  return state.cash + (deal && offer ? (offer.amount || 0) - (offer.save || 0) - offer.cost : 0);
}
