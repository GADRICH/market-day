import { describe, it, expect } from 'vitest';
import { newGame, startDay, runDay, finalGrade, stockValue } from './market.js';
import { decisionsOf, replayGame } from './replay.js';

function playGame(product, seed, buy = 30) {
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
        const game = JSON.parse(JSON.stringify(playGame(product, seed, product === 'chargers' ? 5 : 40)));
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
