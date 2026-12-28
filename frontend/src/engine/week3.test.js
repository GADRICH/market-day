import { describe, it, expect } from 'vitest';
import { newGame, startDay, runDay, maxAffordable } from './market.js';
import { PRODUCTS, usualDemand } from './products.js';
import { cashToSpend } from './business.js';
import { questionFor, playDay } from './predict.js';
import { quizFor } from './quiz.js';
import { decisionsOf, replayGame } from './replay.js';
import { stockAndCash } from '../components/MarketScene.jsx';

const NEW_IDEAS = ['diminishing_returns', 'credit', 'scale', 'opportunity_cost', 'insurance', 'advertising'];

// Plays Week 3 with a mix of helpers and answers to the offers.
function play(product, seed, each = () => {}, choose = {}) {
  let s = newGame(product, seed, 3);
  while (!s.over) {
    s = startDay(s);
    const { business } = s.today;
    const helpers = choose.helpers ?? (seed + s.day) % 3;
    const deal = !!business.offer && cashToSpend(s, true) >= 0 && (choose.deal ?? (seed + s.day) % 2 === 0);
    const decision = { price: s.today.wholesale * 1.7, buy: Math.min(maxAffordable(s, [], deal), Math.round((business.capacities[helpers] * usualDemand(PRODUCTS[product])) / PRODUCTS[product].shoppers)), upgrades: [], helpers, deal };
    const q = questionFor(s, decision);
    const played = playDay(s, decision, q.options[(seed + s.day) % q.options.length].id);
    each(s, played.report, decision, played.state);
    s = played.state;
  }
  return s;
}
const games = (each, choose) => Object.keys(PRODUCTS).flatMap((p) => Array.from({ length: 20 }, (_, i) => play(p, i + 1, each, choose)));

describe('Week 3', () => {
  it('shows every student who lasts the week all six new ideas', () => {
    for (const game of games()) {
      if (game.bust) continue;
      expect(replayGame(decisionsOf(game)).days.flatMap((d) => d.concepts)).toEqual(expect.arrayContaining(NEW_IDEAS));
    }
  });

  it('keeps the money and the stock adding up', () => {
    games((s, r) => {
      const b = r.business;
      const borrowed = b.deal && b.offer.id === 'LOAN' ? b.offer.amount : 0;
      expect(r.cashEnd).toBe(s.cash + borrowed - b.offerCost - r.purchases + b.orderRevenue + r.revenue - r.stallFee - b.wages - b.stolen - b.repaid);
      expect(r.profit).toBe(r.revenue + b.orderRevenue - r.cogs - r.spoiledLoss - r.stallFee - b.wages - b.stolen - b.offerCost - b.interest);
      expect(r.sold + b.ordered + r.unsold).toBe(r.stockStart);
      expect(stockAndCash(r, r.sold)).toEqual({ stock: r.unsold, cash: r.cashEnd + r.stallFee + b.wages + b.stolen + b.repaid });
    });
  });

  it('never serves more shoppers than you have hands for, and each helper adds less', () => {
    games((s, r) => {
      expect(r.stats.boughtYou).toBeLessThanOrEqual(r.business.canServe);
      const c = s.today.business.capacities;
      const adds = c.slice(1).map((n, i) => n - c[i]);
      expect(adds[0]).toBeGreaterThan(adds[1]);
      expect(adds[1]).toBeGreaterThan(adds[2]);
      expect(adds[2]).toBeGreaterThan(0);
    });
  });

  it('pays the loan back with interest on the last day', () => {
    let paid = 0;
    games((s, r) => {
      if (!r.business.repaid) return;
      paid += 1;
      expect(s.day).toBe(7);
      expect(r.business.repaid).toBe(11000);
      expect(r.business.interest).toBe(1000);
    }, { deal: true, helpers: 0 });
    expect(paid).toBeGreaterThan(20);
    games((_s, r) => expect(r.business.repaid).toBe(0), { deal: false });
  });

  it('thieves take half the sales about one day in four, but not from the insured', () => {
    const count = { robbed: 0, days: 0 };
    for (const deal of [true, false]) {
      games((_s, r) => {
        const b = r.business;
        if (b.offer?.id !== 'THIEVES') return;
        count.days += 1;
        count.robbed += b.robbed;
        expect(b.stolen).toBe(b.robbed && !b.deal ? Math.round(r.revenue / 2) : 0);
      }, { deal, helpers: 0 });
    }
    expect(count.robbed / count.days).toBeGreaterThan(0.1);
    expect(count.robbed / count.days).toBeLessThan(0.4);
  });

  it('buying in bulk costs less for each one, and never more than you can afford', () => {
    games((s, _r, d) => {
      const most = maxAffordable(s, [], d.deal);
      const { report } = runDay(s, { ...d, buy: most });
      expect(report.bought).toBe(most);
      expect(report.cashOpen).toBeGreaterThanOrEqual(0);
      const { bulk } = s.today.business;
      expect(report.unitCost).toBe(bulk && most >= bulk.min ? bulk.price : s.today.wholesale);
    });
  });

  it('the server replays every game and answer the same way', () => {
    for (const game of games()) {
      const quiz = quizFor(game);
      if (!game.bust) expect(quiz.filter((q) => NEW_IDEAS.includes(q.concept)).length).toBeGreaterThanOrEqual(2);
      const result = replayGame(JSON.parse(JSON.stringify(decisionsOf({ ...game, quiz: quiz.map((q) => q.right) }))));
      expect(result.final_cash).toBe(game.cash);
      expect(result.quiz.every((q) => q.right)).toBe(true);
    }
  });
});
