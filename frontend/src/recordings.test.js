import { describe, expect, it } from 'vitest';
import { mix, nextCall } from './recordings.js';

const day = (more) => mix({ level: 0.55, weather: 'sunny', ...more });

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
  it('keeps the akara seller frying all day, quieter at closing time', () => {
    expect(day().frying).toBeGreaterThan(day({ level: 0 }).frying);
    expect(day({ level: 0 }).frying).toBeGreaterThan(0);
  });
  it('keeps the calls inside the crowd, and none at closing time', () => {
    expect(day().calls).toBeLessThan(day().crowd);
    expect(day({ level: 0 }).calls).toBe(0);
  });
  it('has calls to customers more often on busy days, but never without a pause', () => {
    expect(nextCall(1, 0.5)).toBeLessThan(nextCall(0.3, 0.5));
    expect(nextCall(1, 0)).toBeGreaterThan(4);
    expect(nextCall(0.55, 1)).toBeLessThan(13); // at least twice in a 25-second day
  });
});
