import { describe, expect, it } from 'vitest';
import { cameraFor, cornerPlaces, isTall, stallPlaces } from './places.js';

describe('stallPlaces', () => {
  it.each([
    [2, true],
    [3, true],
    [4, true],
    [5, true],
    [2, false],
    [4, false],
    [5, false],
  ])('keeps %i stalls apart (phone: %s)', (count, tall) => {
    const places = stallPlaces(count, tall);
    expect(places).toHaveLength(count);
    places.forEach((a, i) =>
      places.slice(i + 1).forEach((b) => {
        expect(Math.abs(a.x - b.x) > 2.4 || Math.abs(a.z - b.z) > 3).toBe(true); // a table is 2.3 wide
      }),
    );
  });

  it('puts your stall in front on a phone', () => {
    expect(stallPlaces(4, true)[0].back).toBe(false);
  });
});

describe('cornerPlaces', () => {
  it.each([
    [4, true],
    [5, true],
    [4, false],
    [5, false],
  ])('keeps the akara seller and the generator clear of %i stalls (phone: %s)', (count, tall) => {
    const { akara, generator } = cornerPlaces(count, tall);
    for (const p of [akara, generator])
      for (const s of stallPlaces(count, tall)) expect(Math.abs(p.x - s.x) > 1.5 || Math.abs(p.z - s.z) > 1.2).toBe(true);
    expect(Math.abs(akara.x - generator.x)).toBeGreaterThan(2);
    // behind the front stalls, so they never hide a shopper from the player
    for (const p of [akara, generator]) expect(p.z).toBeLessThan(Math.min(...stallPlaces(count, tall).map((s) => s.z)));
  });
});

describe('cameraFor', () => {
  it.each([
    [2, 1.3],
    [4, 1.6],
    [5, 2.4],
  ])('fits all %i stalls across a wide picture (%d)', (count, aspect) => {
    const { fov, position } = cameraFor(count, aspect, 'market');
    expect(isTall(aspect)).toBe(false);
    const half = Math.tan((fov * Math.PI) / 360) * aspect * position[2];
    const outer = stallPlaces(count, false)[count - 1].x + 1.15;
    expect(half).toBeGreaterThan(outer);
  });
});
