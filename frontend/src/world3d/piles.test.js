import { describe, expect, it } from 'vitest';
import { onTray, SPOTS, TRAY } from './piles.js';
import { newGame, startDay, runDay } from '../engine/market.js';

describe('the tray', () => {
  it('shows exactly as many as the seller has left', () => {
    for (const left of [0, 1, 6, 9, 20, 32]) expect(onTray(left)).toBe(left);
    expect(onTray(500)).toBe(SPOTS.length);
  });

  it('has a separate place for each one, all on the tray', () => {
    for (const [i, a] of SPOTS.entries()) {
      expect((a[0] / (TRAY.rx)) ** 2 + (a[2] / (TRAY.rz)) ** 2).toBeLessThanOrEqual(1);
      for (const b of SPOTS.slice(i + 1)) expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeGreaterThan(0.14);
    }
  });

  it('keeps the last few in the front row', () => {
    const front = Math.max(...SPOTS.map((s) => s[2]));
    for (const s of SPOTS.slice(0, 6)) expect(s[2]).toBe(front);
  });

  it.each(['puffpuff', 'zobo', 'chargers'])('has room for what the other sellers bring in a normal game of %s', (product) => {
    let state = newGame(product, 5);
    while (!state.over) {
      state = startDay(state);
      const { report, state: next } = runDay(state, { price: state.today.wholesale * 1.8, buy: 12, upgrades: [] });
      for (const r of report.rivals) expect(r.stock).toBeLessThanOrEqual(SPOTS.length);
      state = next;
    }
  });
});
