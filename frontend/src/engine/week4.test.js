import { describe, it, expect } from 'vitest';
import { newGame, startDay, runDay, maxAffordable } from './market.js';
import { EVENTS } from './events.js';
import { PRODUCTS } from './products.js';
import { cashToSpend } from './business.js';
import { questionFor, playDay } from './predict.js';
import { quizFor } from './quiz.js';
import { decisionsOf, replayGame } from './replay.js';

const NEW_IDEAS = ['growth', 'inflation', 'exchange_rate', 'interest_rates', 'unemployment', 'fiscal_policy', 'trade'];

function play(product, seed, each = () => {}, save = seed % 2 === 0) {
  let s = newGame(product, seed, 4);
  while (!s.over) {
    s = startDay(s);
    const deal = save && !!s.today.business.offer && cashToSpend(s, true) >= 0;
    const decision = { price: s.today.wholesale * 1.5, buy: Math.min(maxAffordable(s, [], deal), Math.round(PRODUCTS[product].shoppers * 0.22)), upgrades: [], deal };
    const q = questionFor(s, decision);
    const played = playDay(s, decision, q.options[(seed + s.day) % q.options.length].id);
    each(s, played.report, played.state);
    s = played.state;
  }
  return s;
}
const games = (each, save) => Object.keys(PRODUCTS).flatMap((p) => Array.from({ length: 20 }, (_, i) => play(p, i + 1, each, save)));

describe('Week 4', () => {
  it('shows every student all seven new ideas', () => {
    for (const game of games()) {
      if (game.bust) continue;
      expect(replayGame(decisionsOf(game)).days.flatMap((d) => d.concepts)).toEqual(expect.arrayContaining(NEW_IDEAS));
    }
  });

  it('tells a story in an order that makes sense', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const order = newGame('zobo', seed, 4).schedule.slice(1).map((d) => d.events[0]);
      expect(order.indexOf('INFLATION')).toBeLessThan(order.indexOf('RATE_RISE'));
      expect(order.indexOf('RATE_RISE')).toBeLessThan(order.indexOf('LAYOFFS'));
      expect(order.indexOf('LAYOFFS')).toBeLessThan(order.indexOf('PUBLIC_WORKS'));
    }
  });

  it('keeps each change for the rest of the week', () => {
    games((s) => {
      const lasting = s.schedule.slice(1, s.day + 1).map((d) => EVENTS[d.events[0]].lasting);
      const cost = lasting.reduce((m, l) => m * (l.wholesaleMult ?? 1), 1);
      expect(s.today.conditions.wholesaleMult).toBeCloseTo(cost, 10);
    });
  });

  it('the crowd always moves the way the news says', () => {
    const rises = { RATE_RISE: false, PUBLIC_WORKS: true };
    games((s, r) => {
      const up = rises[r.events[0]];
      const before = s.history[s.history.length - 1];
      if (up === undefined || !before || s.productId === 'chargers') return; // too few shoppers to be sure
      expect(r.shoppers > before.shoppers).toBe(up);
    });
  });

  it('savings leave your cash, come back with interest, and only the interest is profit', () => {
    let saved = 0;
    games((s, r, next) => {
      const b = r.business;
      const put = b.deal ? b.offer.save : 0;
      expect(r.cashEnd).toBe(s.cash - r.purchases - put + r.revenue - r.stallFee + b.savingsBack);
      expect(r.profit).toBe(r.revenue - r.cogs - r.spoiledLoss - r.stallFee + b.earned);
      if (put) expect(next.savings).toEqual({ amount: 10000, pays: 11000, dueDay: 7 });
      if (b.savingsBack) { saved += 1; expect([s.day, b.earned]).toEqual([7, 1000]); }
    }, true);
    expect(saved).toBeGreaterThan(20);
  });

  it('nobody can save money they do not have', () => {
    let s = startDay(newGame('puffpuff', 1, 4));
    while (!s.today.business.offer) s = startDay(runDay(s, { price: 100, buy: 10 }).state);
    const { report, state } = runDay({ ...s, cash: 9999 }, { price: 100, buy: 0, deal: true });
    expect(report.business.deal).toBe(false);
    expect(state.savings).toBeNull();
  });

  it('the server replays every game and answer the same way', () => {
    for (const game of games()) {
      const quiz = quizFor(game);
      expect(quiz).toHaveLength(5);
      for (const q of quiz) expect(new Set(q.options).size).toBe(3);
      if (!game.bust) expect(quiz.filter((q) => NEW_IDEAS.includes(q.concept)).length).toBeGreaterThanOrEqual(2);
      const result = replayGame(JSON.parse(JSON.stringify(decisionsOf({ ...game, quiz: quiz.map((q) => q.right) }))));
      expect(result.final_cash).toBe(game.cash);
      expect(result.quiz.every((q) => q.right)).toBe(true);
    }
  });
});
