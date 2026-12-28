// Plays many seeded games with simple strategies to check the game is fair:
// sensible play should win, extreme pricing or careless stock should lose.
//   npm run balance

import { newGame, startDay, runDay, finalGrade, finalTotal } from '../src/engine/market.js';
import { PRODUCTS, usualDemand } from '../src/engine/products.js';

const N = Number(process.argv[2] || 200);
import { conditionsFor } from '../src/engine/events.js';
const conditionsMult = (s, day) => conditionsFor(s.schedule, day, PRODUCTS[s.productId]).shopperMult;

const strategies = {
  smart: (s, p) => {
    const last = s.history.at(-1);
    let stock = last ? (last.stats.missedSoldOut > 1 ? last.sold * 1.3 : last.sold * 1.05) : usualDemand(p) * 0.3;
    stock *= s.today.conditions.shopperMult / (last ? 1 : 1);
    const price = s.today.wholesale * 1.9 * (s.today.conditions.wtpMult);
    return { price, buy: Math.max(0, Math.round(stock) - s.stock), upgrades: [] };
  },
  smartInvestor: (s, p) => {
    const d = strategies.smart(s, p);
    if (s.day === 2) d.upgrades = ['signboard'];
    if (s.day === 3) d.upgrades = ['quality'];
    return d;
  },
  adaptive: (s, p) => {
    // A thinking student: price just under the rivals, stock from yesterday's sales.
    const prices = Object.values(s.today.plans).map((x) => x.price);
    const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
    const last = s.history.at(-1);
    let stock = last ? (last.stats.missedSoldOut > 1 ? last.sold * 1.3 : last.spoiled > last.stockStart * 0.1 ? last.sold * 0.95 : last.sold * 1.05) : usualDemand(p) * 0.22;
    if (last) stock *= s.today.conditions.shopperMult / Math.max(0.3, conditionsMult(s, last.day));
    return { price: Math.max(s.today.wholesale * 1.25, avg * 0.97), buy: Math.max(0, Math.round(stock) - s.stock), upgrades: [] };
  },
  adaptiveInvestor: (s, p) => {
    const d = strategies.adaptive(s, p);
    if (s.day === 2) d.upgrades = ['signboard'];
    if (s.day === 4) d.upgrades = ['quality'];
    return d;
  },
  copyMarket: (s, p) => {
    const prices = Object.values(s.today.plans).map((x) => x.price);
    const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
    return { price: avg, buy: Math.max(0, Math.round(usualDemand(p) * 0.28) - s.stock), upgrades: [] };
  },
  greedyHighPrice: (s, p) => ({ price: s.today.wholesale * 3.5, buy: Math.max(0, Math.round(usualDemand(p) * 0.25) - s.stock), upgrades: [] }),
  cheapPrice: (s, p) => ({ price: s.today.wholesale * 1.1, buy: Math.max(0, Math.round(usualDemand(p) * 0.45) - s.stock), upgrades: [] }),
  overbuy: (s, p) => ({ price: s.today.wholesale * 1.9, buy: 99999, upgrades: [] }),
  belowCost: (s, p) => ({ price: s.today.wholesale * 0.9, buy: Math.max(0, Math.round(usualDemand(p) * 0.3) - s.stock), upgrades: [] }),
};

for (const productId of Object.keys(PRODUCTS)) {
  const p = PRODUCTS[productId];
  console.log(`\n== ${p.name} ==`);
  for (const [name, strat] of Object.entries(strategies)) {
    let total = 0, busts = 0, entries = 0, exits = 0;
    const grades = {};
    for (let seed = 1; seed <= N; seed++) {
      let s = newGame(productId, seed * 7919);
      while (!s.over) {
        s = startDay(s);
        s = runDay(s, strat(s, p)).state;
      }
      total += finalTotal(s);
      if (s.bust) busts++;
      entries += s.rivals.length - 3;
      exits += s.rivals.filter((r) => !r.active).length;
      const g = finalGrade(s).grade;
      grades[g] = (grades[g] || 0) + 1;
    }
    const gradeStr = ['A', 'B', 'C', 'D', 'E', 'F'].map((g) => `${g}:${grades[g] || 0}`).join(' ');
    console.log(
      `${name.padEnd(16)} avg ₦${Math.round(total / N).toLocaleString().padStart(8)}  bust ${String(busts).padStart(3)}  entries/game ${(entries / N).toFixed(2)}  exits/game ${(exits / N).toFixed(2)}  ${gradeStr}`,
    );
  }
}
