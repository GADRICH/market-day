import { describe, it, expect } from 'vitest';
import { newGame, startDay, runDay, finalGrade, finalTotal, stockValue } from './market.js';
import { decisionsOf, liveScore, replayGame } from './replay.js';

function playGame(product, seed, buy = 8) {
  let s = newGame(product, seed);
  while (!s.over) {
    s = startDay(s);
    s = runDay(s, { price: s.today.wholesale * 1.8, buy, upgrades: s.day === 2 ? ['signboard', 'quality'] : [] }).state;
  }
  return s;
}

describe('replaying a finished game', () => {
  it('gives the same result as the game the student played', () => {
    for (const product of ['puffpuff', 'zobo', 'chargers']) {
      for (let seed = 1; seed <= 20; seed++) {
        const game = JSON.parse(JSON.stringify(playGame(product, seed, product === 'chargers' ? 5 : 11)));
        const result = replayGame(decisionsOf(game));
        expect(result.final_cash).toBe(game.cash);
        expect(result.stock_value).toBe(stockValue(game));
        expect(result.grade).toBe(finalGrade(game).grade);
        expect(result.badges).toEqual(game.badges);
        expect(result.days.map((d) => d.cash)).toEqual(game.history.map((d) => d.cashEnd));
      }
    }
  });

  it('refuses unfinished, over-long and impossible games', () => {
    const d = decisionsOf(playGame('zobo', 5));
    expect(() => replayGame({ ...d, days: d.days.slice(0, -1) })).toThrow('not finished');
    expect(() => replayGame({ ...d, days: [...d.days, d.days[0]] })).toThrow('too many days');
    expect(() => replayGame({ ...d, days: [{ ...d.days[0], bought: 1e6 }, ...d.days.slice(1)] })).toThrow('impossible');
  });
});

describe('the score of a game still being played', () => {
  it('follows every sale, and ends on the final score', () => {
    for (const product of ['puffpuff', 'chargers']) {
      const finished = playGame(product, 3, product === 'chargers' ? 5 : 11);
      const d = { product, seed: 3, days: decisionsOf(finished).days };
      const today = { ...d, days: d.days.slice(0, 4) };
      const { sold, price } = finished.history[3];
      const unitCost = product === 'chargers' ? liveScore({ ...today, sold: 0 }).score + sold * price - liveScore({ ...today, sold }).score : 0;
      expect(sold).toBeGreaterThan(1);
      // Each sale brings in its price. A charger sold no longer counts as stock.
      expect(liveScore({ ...today, sold: 1 }).score - liveScore({ ...today, sold: 0 }).score).toBeCloseTo(price - unitCost / sold, -1);
      expect(liveScore({ ...today, sold: 999 }).score).toBe(liveScore({ ...today, sold }).score); // can't claim extra sales
      expect(liveScore({ ...today, sold: 1 })).toMatchObject({ day: 4, finished: false, closes: finished.history.slice(0, 3).map((h) => h.cashEnd) });
      expect(liveScore(today)).toMatchObject({ day: 5, finished: false, grade: null });
      expect(liveScore(d)).toMatchObject({ score: finalTotal(finished), day: 7, finished: true, went_bust: false, grade: finalGrade(finished).grade });
      expect(liveScore({ ...d, sold: 0 }).finished).toBe(false); // the last market is still open
    }
  });

  it('starts with the starting cash, and refuses impossible games', () => {
    expect(liveScore({ product: 'zobo', seed: 1, days: [] })).toMatchObject({ score: 20000, day: 1, closes: [], finished: false });
    expect(() => liveScore({ product: 'zobo', seed: 1, days: [], sold: 3 })).toThrow('not opened');
    expect(() => liveScore({ product: 'zobo', seed: 1, days: [{ price: 800, bought: 1e6, upgrades: [] }] })).toThrow('impossible');
  });
});
