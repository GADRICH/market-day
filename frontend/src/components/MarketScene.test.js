import { describe, expect, it } from 'vitest';
import { layoutStalls, sampleCrowd, stockAndCash } from './MarketScene.jsx';
import { newGame, startDay, runDay } from '../engine/market.js';

const crowd = (counts) => {
  const list = [];
  for (const [key, n] of Object.entries(counts)) {
    const [stall, outcome] = key.split(':');
    for (let k = 0; k < n; k += 1) list.push({ stall, outcome, units: outcome === 'bought' ? 1 + (k % 4) : 0 });
  }
  return list.map((s, i) => ({ ...s, i }));
};

describe('sampleCrowd', () => {
  it('draws everyone on a quiet day', () => {
    const all = crowd({ 'you:bought': 10 });
    expect(sampleCrowd(all, 20)).toHaveLength(10);
  });

  it('counts every shopper once', () => {
    const drawn = sampleCrowd(crowd({ 'you:bought': 97, 'mama:bought': 41, 'you:too_expensive': 33, 'you:sold_out': 1 }), 30);
    const total = (stall, outcome) => drawn.filter((s) => s.stall === stall && s.outcome === outcome).reduce((n, s) => n + s.stands, 0);
    expect(total('you', 'bought')).toBe(97);
    expect(total('mama', 'bought')).toBe(41);
    expect(total('you', 'too_expensive')).toBe(33);
    expect(total('you', 'sold_out')).toBe(1);
  });

  it('draws every one of your buyers on a busy day, and groups the others', () => {
    const all = crowd({ 'you:bought': 20, 'mama:bought': 30, 'you:sold_out': 1 });
    const drawn = sampleCrowd(all, 30);
    const count = (stall, outcome) => drawn.filter((s) => s.stall === stall && s.outcome === outcome).length;
    expect(count('you', 'bought')).toBe(20);
    expect(count('mama', 'bought')).toBe(10);
    const units = (list, stall) => list.filter((s) => s.stall === stall).reduce((n, s) => n + s.units, 0);
    for (const stall of ['you', 'mama']) expect(units(drawn, stall)).toBe(units(all, stall));
    expect(count('you', 'sold_out')).toBe(1); // rare things still show
    expect(new Set(drawn.map((s) => s.i)).size).toBe(drawn.length);
  });
});

describe('layoutStalls', () => {
  it.each([[2, true], [3, true], [4, true], [5, true], [2, false], [4, false], [5, false]])('gives %i stalls a place inside the scene (phone: %s)', (n, narrow) => {
    const ids = ['you', 'a', 'b', 'c', 'd'].slice(0, n);
    const { spots, width, height } = layoutStalls(ids, narrow);
    expect(spots.map((s) => s.id)).toEqual(ids);
    for (const s of spots) {
      expect(s.x).toBeGreaterThan(0);
      expect(s.x).toBeLessThan(width);
      expect(s.stand).toBeLessThan(height);
    }
  });
});

describe('stockAndCash', () => {
  it('starts after buying stock and ends at the evening report, before the stall fee', () => {
    const game = startDay(newGame('puffpuff', 7));
    const { report } = runDay(game, { price: 350, buy: 17, upgrades: [] });
    expect(stockAndCash(report, 0)).toEqual({ stock: report.stockStart, cash: game.cash - 17 * report.wholesale });
    expect(stockAndCash(report, report.sold)).toEqual({ stock: report.unsold, cash: report.cashEnd + report.stallFee });
  });
});
