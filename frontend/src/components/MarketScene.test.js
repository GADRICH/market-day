import { describe, expect, it } from 'vitest';
import { layoutStalls, sampleCrowd } from './MarketScene.jsx';

const crowd = (counts) => {
  const list = [];
  for (const [key, n] of Object.entries(counts)) {
    const [stall, outcome] = key.split(':');
    for (let k = 0; k < n; k += 1) list.push({ stall, outcome });
  }
  return list.map((s, i) => ({ ...s, i }));
};

describe('sampleCrowd', () => {
  it('draws everyone on a quiet day', () => {
    const all = crowd({ 'you:bought': 10 });
    expect(sampleCrowd(all, 20)).toHaveLength(10);
  });

  it('keeps the same mix of shoppers on a busy day', () => {
    const drawn = sampleCrowd(crowd({ 'you:bought': 100, 'mama:bought': 50, 'you:sold_out': 1 }), 30);
    const count = (stall, outcome) => drawn.filter((s) => s.stall === stall && s.outcome === outcome).length;
    expect(count('you', 'bought')).toBe(20);
    expect(count('mama', 'bought')).toBe(10);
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
