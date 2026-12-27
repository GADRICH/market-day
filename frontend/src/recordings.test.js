import { describe, expect, it } from 'vitest';
import { mix } from './recordings.js';

const day = (more) => mix({ level: 0.55, weather: 'sunny', product: 'puffpuff', ...more });

describe('market recordings', () => {
  it('has a louder crowd on busier days, and only a murmur at closing time', () => {
    expect(day({ level: 1 }).crowd).toBeGreaterThan(day().crowd);
    expect(day().crowd).toBeGreaterThan(day({ level: 0.3 }).crowd);
    expect(day({ level: 0 }).crowd).toBeLessThan(day({ level: 0.05 }).crowd);
  });
  it('plays rain only when it rains, over a thinner crowd', () => {
    expect(day().rain).toBe(0);
    expect(day({ weather: 'rainy' }).rain).toBeGreaterThan(0);
    expect(day({ weather: 'rainy' }).crowd).toBeLessThan(day().crowd);
  });
  it('fries only when puff-puff is sold', () => {
    expect(day().frying).toBeGreaterThan(0);
    expect(day({ product: 'zobo' }).frying).toBe(0);
  });
});
