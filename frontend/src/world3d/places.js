// Where the stalls stand and how the camera frames them. Plain numbers, so it can be tested.

// Phones get two stalls in front (yours is one of them) and the rest behind;
// wide screens get one gentle arc. Each place is { x, z, turn, back }.
export function stallPlaces(count, tall) {
  if (!tall) {
    return Array.from({ length: count }, (_, i) => {
      const x = (i - (count - 1) / 2) * 3.35;
      return { x, z: 0.5 * Math.min(1.6, (Math.abs(x) / 5) ** 2) - 0.2, turn: -x * 0.055, back: false };
    });
  }
  const behind = count - 2;
  return Array.from({ length: count }, (_, i) => {
    if (i < 2) return { x: i ? 1.5 : -1.5, z: 3, turn: i ? -0.12 : 0.12, back: false };
    const x = (i - 2 - (behind - 1) / 2) * 3;
    return { x, z: -3.2, turn: -x * 0.06, back: true };
  });
}

// The akara seller and the generator, { x, z, turn } each. They stay behind the
// stalls, at the sides on phones, so they never hide a shopper.
export function cornerPlaces(count, tall) {
  if (tall) return { akara: { x: 4.5, z: count > 4 ? -5.6 : -4.4, turn: -0.35 }, generator: { x: -4.7, z: count > 4 ? -5.6 : -4.6, turn: 0.35 } };
  const middle = count % 2 ? 1.675 : 0;
  return { akara: { x: middle, z: -4.2, turn: 0 }, generator: { x: middle - 3.35, z: -3.8, turn: 0.3 } };
}

// aspect: width / height of the picture. view: 'market', or 'morning', which is
// about your own stall.
// `small`: a phone, where the morning picture is a low strip.
export function cameraFor(count, aspect, view, own, small = false) {
  if (view === 'morning') {
    // Your stall and whatever fits beside it.
    const all = aspect > 2.3 && !small;
    const far = all ? Math.max(11, (count * 3.35 * 1.78) / aspect) : Math.max(8.2, 12.4 / aspect);
    if (small && aspect > 1.7) return { fov: 30, position: [own.x + 1.2, 2.3, 7.4], look: [own.x + 1.2, 1.5, 0], swing: 0.3 };
    const x = all ? 0 : own.x + 0.75;
    return { fov: 30, position: [x, 1.4 + far * 0.17, far], look: [x, 1.42, 0], swing: 0.3 };
  }
  if (isTall(aspect)) {
    const far = Math.max(12.2, 7.3 / aspect + 2.6);
    return { fov: 36, position: [0, far * 0.56, far + 1.5], look: [0, 0.5, 0.8], swing: 0.3 };
  }
  const far = Math.max(10.5, (count * 3.35 * 1.76) / aspect);
  return { fov: 32, position: [0, 1.3 + far * 0.23, far], look: [0, 1.35, 0], swing: 0.4 };
}

export const isTall = (aspect) => aspect < 1.15;
