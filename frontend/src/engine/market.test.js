import { describe, it, expect } from 'vitest';
import { newGame, startDay, runDay, finalGrade, finalTotal, stockValue, maxAffordable } from './market.js';
import { PRODUCTS, GAME_DAYS, upgradeCost } from './products.js';
import { buildSchedule } from './events.js';
import { morningTip } from './insights.js';

const play = (state, decision) => runDay(startDay(state), decision);

describe('market engine', () => {
  it('is deterministic for the same seed', () => {
    const a = play(newGame('puffpuff', 42), { price: 380, buy: 17 });
    const b = play(newGame('puffpuff', 42), { price: 380, buy: 17 });
    expect(a.report.sold).toBe(b.report.sold);
    expect(a.report.timeline).toEqual(b.report.timeline);
  });

  it('keeps the money adding up', () => {
    let s = newGame('zobo', 7);
    for (let d = 0; d < 5; d++) {
      s = startDay(s);
      const before = s.cash;
      const { state, report: r } = runDay(s, { price: 800, buy: 12, upgrades: d === 1 ? ['signboard'] : [] });
      expect(r.cashEnd).toBe(before - r.upgradeCost - r.purchases + r.revenue - r.stallFee);
      expect(r.profit).toBe(r.revenue - r.cogs - r.spoiledLoss - r.stallFee);
      expect(r.sold + r.unsold).toBe(r.stockStart);
      expect(r.spoiled + r.carried).toBe(r.unsold);
      s = state;
    }
  });

  it('follows the law of demand: higher price, fewer sales (on average)', () => {
    const soldAt = (price) => {
      let total = 0;
      for (let seed = 1; seed <= 30; seed++) total += play(newGame('puffpuff', seed), { price, buy: 90 }).report.sold;
      return total;
    };
    const cheap = soldAt(300);
    const mid = soldAt(440);
    const dear = soldAt(680);
    expect(cheap).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(dear);
  });

  it('never lets the player buy more stock than they can afford', () => {
    const s = startDay(newGame('chargers', 3));
    const { report } = runDay(s, { price: 2000, buy: 100000 });
    expect(report.purchases).toBeLessThanOrEqual(s.cash);
    expect(report.bought).toBe(maxAffordable(s));
  });

  it('skips upgrades the player cannot afford', () => {
    const s = startDay(newGame('chargers', 3));
    s.cash = upgradeCost('signboard', PRODUCTS.chargers) + 10;
    const { report } = runDay(s, { price: 2000, buy: 0, upgrades: ['signboard', 'quality'] });
    expect(report.newUpgrades).toEqual(['signboard']);
  });

  it('spots a shortage when you bring too little', () => {
    const { report } = play(newGame('puffpuff', 11), { price: 350, buy: 2 });
    expect(report.sold).toBe(2);
    expect(report.stats.missedSoldOut).toBeGreaterThan(0);
    expect(report.insights.map((i) => i.concept)).toContain('shortage');
  });

  it('spots a surplus when you bring too much perishable stock', () => {
    const { report } = play(newGame('puffpuff', 11), { price: 420, buy: 85 });
    expect(report.spoiled).toBeGreaterThan(0);
    expect(report.carried).toBe(0);
    expect(report.insights.map((i) => i.concept)).toContain('surplus');
  });

  it('keeps unsold chargers (not perishable)', () => {
    const { state, report } = play(newGame('chargers', 5), { price: 2500, buy: 15 });
    expect(report.spoiled).toBe(0);
    expect(state.stock).toBe(report.unsold);
  });

  it('counts chargers left at the end at the price paid, but nothing that spoils', () => {
    const end = (over) => ({ ...newGame('chargers', 1), cash: 20000, stock: 10, stockAvgCost: 1100.4, over: true, ...over });
    expect(stockValue(end())).toBe(11004);
    expect(finalTotal(end())).toBe(31004);
    expect(finalGrade(end()).grade).toBe('B'); // on cash alone it would be a D
    expect(stockValue(end({ productId: 'puffpuff' }))).toBe(0);
    expect(finalGrade(end({ cash: -100, bust: true }))).toMatchObject({ grade: 'F', ratio: -100 / 20000 });
  });

  it('buying chargers on the last day and not selling them costs only the stall fee', () => {
    let s = newGame('chargers', 5);
    while (s.day < GAME_DAYS) s = play(s, { price: 8000, buy: 0 }).state;
    const before = finalTotal(s);
    s = play(s, { price: 8000, buy: 2 }).state;
    expect(s.stock).toBe(2);
    expect(finalTotal(s)).toBe(before - PRODUCTS.chargers.stallFee);
  });

  it('cool storage saves two thirds of leftover stock', () => {
    const { report } = play(newGame('puffpuff', 5), { price: 420, buy: 70, upgrades: ['cooler'] });
    expect(report.spoiled).toBe(Math.ceil(report.unsold / 3));
  });

  it('every week has the full story, one thing at a time, after a calm first day', () => {
    for (const product of Object.keys(PRODUCTS)) {
      for (let seed = 1; seed <= 200; seed++) {
        const days = buildSchedule(seed, product).slice(1);
        expect(days).toHaveLength(GAME_DAYS);
        expect(days[0]).toEqual({ weather: 'sunny', events: [] });
        const news = days.slice(1).map((d) => d.events);
        expect(news.every((e) => e.length === 1)).toBe(true);
        const crowd = product === 'chargers' ? 'NEW_PHONE' : 'FESTIVAL';
        const bad = news.flat().filter((e) => e === 'ROAD_WORKS' || e === 'RUMOUR');
        expect(bad).toHaveLength(1);
        expect(news.flat().filter((e) => !bad.includes(e)).sort()).toEqual([crowd, 'FUEL_SPIKE', 'FUEL_SPIKE', 'SALARY_DAY', 'SUPPLIER_DISCOUNT'].sort());
        expect(days.some((d) => d.weather !== 'sunny')).toBe(true);
      }
    }
  });

  it('pricing well below cost while overstocking goes bust', () => {
    let s = newGame('puffpuff', 9);
    while (!s.over) {
      s = startDay(s);
      s = runDay(s, { price: s.today.wholesale * 0.8, buy: 90 }).state;
    }
    expect(s.bust).toBe(true);
    expect(finalGrade(s).grade).toBe('F');
  });

  it('a sensible strategy finishes with more money than it started', () => {
    let wins = 0;
    for (let seed = 1; seed <= 200; seed++) {
      let s = newGame('puffpuff', seed * 31);
      while (!s.over) {
        s = startDay(s);
        const prices = Object.values(s.today.plans).map((p) => p.price);
        const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
        const last = s.history.at(-1);
        const stock = last ? (last.stats.missedSoldOut > 1 ? last.sold * 1.3 : last.sold * 1.02) : 17;
        s = runDay(s, { price: avg * 0.97, buy: Math.round(stock) }).state;
      }
      if (s.cash > s.startCash) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(140); // about 3 in 4, as in the 12-day game
  });

  it('new sellers join a profitable market and losing sellers leave', () => {
    let entries = 0;
    let exits = 0;
    for (let seed = 1; seed <= 30; seed++) {
      let s = newGame('zobo', seed);
      while (!s.over) {
        s = startDay(s);
        s = runDay(s, { price: s.today.wholesale * 2, buy: 11, upgrades: s.day === 2 ? ['signboard'] : [] }).state;
      }
      entries += s.rivals.length - 3;
      exits += s.rivals.filter((r) => !r.active).length;
    }
    expect(entries).toBeGreaterThan(0);
    expect(exits).toBeGreaterThan(0);
  });

  it('gives a morning tip every day', () => {
    let s = newGame('zobo', 1);
    for (let d = 0; d < GAME_DAYS; d++) {
      s = startDay(s);
      expect(morningTip(s, PRODUCTS.zobo)).toMatch(/\w/);
      s = runDay(s, { price: 840, buy: 11 }).state;
    }
    expect(s.over).toBe(true);
  });
});

describe('what shoppers say about stock', () => {
  it('only sends a shopper away empty-handed from a stall with nothing left', () => {
    let seen = 0;
    for (const product of ['puffpuff', 'zobo', 'chargers']) {
      for (let seed = 1; seed <= 20; seed++) {
        let s = newGame(product, seed, (seed % 4) + 1);
        while (!s.over) {
          s = startDay(s);
          const { state, report } = runDay(s, { price: s.today.wholesale * (1.4 + (seed % 5) * 0.3), buy: product === 'puffpuff' ? 6 + (seed % 4) * 6 : 4 + (seed % 4) * 3, upgrades: [] });
          const left = { you: report.stockOpen, ...Object.fromEntries(report.rivals.map((r) => [r.id, r.stock])) };
          let wrong = 0;
          for (const t of report.timeline) {
            if (t.outcome === 'bought') left[t.stall] -= t.units;
            if (t.outcome === 'sold_out') {
              seen += 1;
              if (left[t.stall] > 0) wrong += 1;
            }
          }
          expect(wrong).toBe(0);
          s = state;
        }
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe('how much one shopper buys', () => {
  it('is at most 4 packs of puff-puff, 2 bottles of zobo or 1 charger, at every stall', () => {
    for (const [product, most] of [['puffpuff', 4], ['zobo', 2], ['chargers', 1]]) {
      const seen = new Set();
      for (let seed = 1; seed <= 20; seed++) {
        let s = newGame(product, seed, (seed % 4) + 1);
        while (!s.over) {
          s = startDay(s);
          const { state, report } = runDay(s, { price: s.today.wholesale * 1.6, buy: 12, helpers: 1 });
          const units = (stall) => report.timeline.filter((t) => t.stall === stall).reduce((n, t) => n + t.units, 0);
          expect(units('you')).toBe(report.sold);
          for (const r of report.rivals) expect(units(r.id)).toBe(r.sold);
          for (const t of report.timeline) {
            expect(t.units > 0).toBe(t.outcome === 'bought');
            if (t.units) seen.add(t.units);
          }
          s = state;
        }
      }
      expect([...seen].sort()).toEqual(Array.from({ length: most }, (_, i) => i + 1));
    }
  });
});
