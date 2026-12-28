import { describe, it, expect } from 'vitest';
import { newGame, startDay, runDay, isIllegal, fineFor, maxAffordable } from './market.js';
import { PRODUCTS, usualDemand } from './products.js';
import { questionFor, playDay } from './predict.js';
import { quizFor } from './quiz.js';
import { decisionsOf, replayGame } from './replay.js';

const NEW_IDEAS = ['elasticity', 'price_ceiling', 'price_floor', 'black_market', 'tax', 'subsidy'];

// Plays Week 2 at a legal price, unless `priceFor` says otherwise.
function play(product, seed, each = () => {}, priceFor = null) {
  let s = newGame(product, seed, 2);
  while (!s.over) {
    s = startDay(s);
    const { cap, floor } = s.today.conditions.rules;
    const usual = Math.max(floor || 0, Math.min(cap || Infinity, s.today.wholesale * 1.8));
    const decision = { price: priceFor ? priceFor(s, usual) : usual, buy: Math.min(maxAffordable(s), Math.round(usualDemand(PRODUCTS[product]) * 0.2)), upgrades: [] };
    const q = questionFor(s, decision);
    const played = playDay(s, decision, q.options[(seed + s.day) % q.options.length].id);
    each(s, played.report, q);
    s = played.state;
  }
  return s;
}
const games = (each) => Object.keys(PRODUCTS).flatMap((p) => Array.from({ length: 20 }, (_, i) => play(p, i + 1, each)));

describe('Week 2', () => {
  it('shows every student all six new ideas', () => {
    for (const game of games()) {
      if (game.bust) continue;
      const result = replayGame(decisionsOf(game));
      expect(result.week).toBe(2);
      expect(result.days.flatMap((d) => d.concepts)).toEqual(expect.arrayContaining(NEW_IDEAS));
    }
  });

  it('keeps rivals inside the law, except the one who breaks the price limit', () => {
    games((s) => {
      const { rules } = s.today.conditions;
      const breaking = Object.values(s.today.plans).filter((p) => isIllegal(p.price, rules));
      const secondDayOfLimit = rules.cap && !s.today.news[0].startsToday;
      expect(breaking).toHaveLength(secondDayOfLimit ? 1 : 0);
    });
  });

  it('takes the tax from every sale', () => {
    let taxed = 0;
    games((_s, r) => {
      const { tax } = r.rules;
      expect(r.taxPaid).toBe(r.sold * tax);
      expect(r.profit).toBe(r.revenue - r.cogs - r.spoiledLoss - r.stallFee - r.taxPaid - r.fine);
      if (r.taxPaid) taxed += 1;
    });
    expect(taxed).toBeGreaterThan(40);
  });

  it('fines a student who breaks the limit only when an inspector comes', () => {
    const seen = { caught: 0, missed: 0 };
    for (let seed = 1; seed <= 40; seed++) {
      play('puffpuff', seed, (s, r) => {
        if (!r.rules.cap || !r.sold) return;
        expect(r.illegal).toBe(true);
        expect(r.fine).toBe(r.inspected ? fineFor(PRODUCTS.puffpuff) : 0);
        seen[r.inspected ? 'caught' : 'missed'] += 1;
      }, (s, usual) => (s.today.conditions.rules.cap ? s.today.conditions.rules.cap + 10 : usual));
    }
    expect(seen.caught).toBeGreaterThan(20);
    expect(seen.missed).toBeGreaterThan(20);
  });

  it('price limits leave shoppers with nothing, and lowest prices leave stock unsold', () => {
    const total = { cap: 0, floor: 0 };
    games((_s, r) => {
      if (r.rules.cap) total.cap += r.stats.emptyHanded;
      if (r.rules.floor) total.floor += r.marketUnsold;
    });
    expect(total.cap).toBeGreaterThan(400);
    expect(total.floor).toBeGreaterThan(400);
  });

  it('demand is elastic when there is something similar nearby, and inelastic when shops are closed', () => {
    const answers = { SUBSTITUTE: [], FEW_CHOICES: [] };
    games((s, r) => answers[s.today.news[0].id]?.push(r.guess.answer.includes('more than')));
    const share = (list) => list.filter(Boolean).length / list.length;
    expect(share(answers.SUBSTITUTE)).toBe(1);
    expect(share(answers.FEW_CHOICES)).toBeLessThan(0.2);
  });

  it('asks about the new ideas at the end, and the server marks them the same way', () => {
    for (const game of games()) {
      const quiz = quizFor(game);
      expect(quiz).toHaveLength(5);
      if (!game.bust) expect(quiz.filter((q) => NEW_IDEAS.includes(q.concept)).length).toBeGreaterThanOrEqual(2);
      const result = replayGame(JSON.parse(JSON.stringify(decisionsOf({ ...game, quiz: quiz.map((q) => q.right) }))));
      expect(result.quiz.every((q) => q.right)).toBe(true);
      expect(result.final_cash).toBe(game.cash);
    }
  });
});

it('a Week 1 day begun before Week 2 existed can still be finished', () => {
  const s = startDay(newGame('zobo', 4));
  const before = runDay(s, { price: 700, buy: 8 }).report;
  delete s.week;
  delete s.today.conditions.rules;
  delete s.today.conditions.spreadMult;
  expect(runDay(s, { price: 700, buy: 8 }).report).toEqual(before);
});
