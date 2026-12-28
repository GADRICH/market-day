import { describe, it, expect } from 'vitest';
import { newGame, startDay, runDay, maxAffordable } from './market.js';
import { PRODUCTS } from './products.js';
import { morningTip } from './insights.js';
import { questionFor, playDay } from './predict.js';
import { quizFor } from './quiz.js';
import { decisionsOf, replayGame } from './replay.js';
import { CONCEPTS } from './concepts.js';

// Plays with a guess every day; `each` sees every day before and after.
function play(product, seed, each = () => {}) {
  let s = newGame(product, seed);
  while (!s.over) {
    s = startDay(s);
    const decision = { price: s.today.wholesale * (1.5 + (seed % 5) * 0.2), buy: Math.min(maxAffordable(s), Math.round(PRODUCTS[product].shoppers * 0.2)), upgrades: [] };
    const q = questionFor(s, decision);
    const choice = q.options[(seed + s.day) % q.options.length].id;
    const played = playDay(s, decision, choice);
    each(s, decision, q, choice, played);
    s = played.state;
  }
  return s;
}
const games = (each) => ['puffpuff', 'zobo', 'chargers'].flatMap((p) => Array.from({ length: 30 }, (_, i) => play(p, i + 1, each)));

describe('the question before the market opens', () => {
  it('never changes the result of the day', () => {
    games((s, decision, _q, _c, { state, report }) => {
      const plain = runDay(s, decision);
      expect(report.profit).toBe(plain.report.profit);
      expect(state.cash).toBe(plain.state.cash);
    });
  });

  it('is marked against what the same shoppers would have done', () => {
    let checked = 0;
    games((s, decision, q, choice, { report }) => {
      expect(CONCEPTS[q.concept]).toBeTruthy();
      if (!q.alt) return;
      checked += 1;
      const gap = runDay(s, { ...decision, ...q.alt }).report.profit - report.profit;
      const near = Math.abs(gap) < report.stallFee * 0.1;
      expect(report.guess.right).toBe(choice === (near ? 'same' : gap > 0 ? 'more' : 'less'));
    });
    expect(checked).toBeGreaterThan(200);
  });

  it('names the idea the result shows: a shortage is never called a surplus', () => {
    const met = { shortage: 0, surplus: 0, neither: 0 };
    for (const p of ['puffpuff', 'zobo', 'chargers']) for (let seed = 1; seed <= 40; seed++) for (const share of [0.1, 0.2, 0.4]) {
      let s = newGame(p, seed);
      while (!s.over) {
        s = startDay(s);
        const decision = { price: s.today.wholesale * 1.6, buy: Math.min(maxAffordable(s), Math.round(PRODUCTS[p].shoppers * share)) };
        const q = questionFor(s, decision);
        const { report, state } = playDay(s, decision, q.options[0].id);
        s = state;
        if (q.kind !== 'sellout') continue;
        const { concept, why } = report.guess;
        const result = report.unsold ? 'surplus' : report.stats.missedSoldOut ? 'shortage' : 'neither';
        met[result] += 1;
        expect(concept).toBe(result === 'shortage' ? 'shortage' : 'surplus');
        expect(why).toContain(result === 'neither' ? 'so there was no surplus' : `That is a ${result}`);
        expect(why).not.toMatch(/\b1 more shoppers/);
      }
    }
    for (const n of Object.values(met)) expect(n).toBeGreaterThan(0);
  });

  it('can be skipped, but not answered with something else', () => {
    const s = startDay(newGame('zobo', 2));
    expect(playDay(s, { price: 200, buy: 30 }, null).report.guess).toBeUndefined();
    expect(() => playDay(s, { price: 200, buy: 30 }, 'banana')).toThrow('not one of the answers');
  });
});

describe('the questions at the end', () => {
  it('asks five different ideas, with one right answer each', () => {
    for (const game of games()) {
      const quiz = quizFor(game);
      expect(quiz).toHaveLength(5);
      expect(new Set(quiz.map((q) => q.concept)).size).toBe(5);
      for (const q of quiz) {
        expect(CONCEPTS[q.concept]).toBeTruthy();
        expect(new Set(q.options).size).toBe(3);
        expect(q.right).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('gives the server the same questions, so it can mark the answers', () => {
    for (const game of games()) {
      const quiz = quizFor(game).map((q, i) => (i === 0 ? (q.right + 1) % 3 : q.right));
      const result = replayGame(JSON.parse(JSON.stringify(decisionsOf({ ...game, quiz }))));
      expect(result.quiz.map((q) => q.right)).toEqual([false, true, true, true, true]);
      expect(result.days.map((d) => d.guess)).toEqual(game.history.map((d) => ({ concept: d.guess.concept, right: d.guess.right })));
    }
    const d = decisionsOf(play('zobo', 1));
    expect(replayGame(d).quiz).toBeNull();
    expect(() => replayGame({ ...d, quiz: [0, 0] })).toThrow('do not fit');
    expect(() => replayGame({ ...d, quiz: [0, 0, 0, 0, 9] })).toThrow('do not fit');
  });

  it('copes with a game where nothing was sold', () => {
    let s = newGame('puffpuff', 3);
    while (!s.over) s = runDay(startDay(s), { price: 5, buy: 0 }).state;
    expect(Array.isArray(quizFor(s))).toBe(true);
  });
});

it('news teaches ideas too: income, demand shifts and sellers closing down', () => {
  const met = new Set(games().flatMap((g) => replayGame(decisionsOf(g)).days.flatMap((d) => d.concepts)));
  for (const idea of ['income', 'demand_shift', 'entry', 'exit']) expect(met).toContain(idea);
});

it('never tells a charger seller that stock goes to waste', () => {
  const spoils = /waste|spoil(s|ed|t)|thrown away/i;
  let asked = 0;
  for (let seed = 1; seed <= 60; seed++) {
    for (const markup of [0.8, 1.5, 2.2]) {
      let s = newGame('chargers', seed);
      while (!s.over) {
        s = startDay(s);
        const decision = { price: s.today.wholesale * markup, buy: 3 + (seed % 9) };
        expect(morningTip(s, PRODUCTS.chargers)).not.toMatch(spoils);
        const { report, state } = playDay(s, decision, questionFor(s, decision).options[0].id);
        expect(report.guess.why).not.toMatch(spoils);
        asked += 1;
        s = state;
      }
    }
  }
  expect(asked).toBeGreaterThan(500);
});
