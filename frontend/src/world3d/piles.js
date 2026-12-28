// Where each thing for sale stands on a seller's tray. Plain numbers, so it can be
// tested, and so the flat market can draw the same tray as the 3D one.
// One thing on the tray is one the seller has left: a pack, a bottle or a charger.

// The picture of one thing is centred this far above where it stands.
export const LIFT = 0.15;
// The tray is an oval, in metres. rx and rz: how far from its middle things may stand.
export const TRAY = { x: 0.5, y: 0.885, wide: 1.3, rx: 0.52, rz: 0.42 };

const ACROSS = 0.145; // between neighbours
const DEEP = 0.155; // between rows
const RISE = 0.055; // each row stands higher than the one in front, so it can be seen

// [x, y, z] of every place, from the middle of the tray. They fill from the middle of
// the front row, so the last few left are always in plain sight.
export const SPOTS = [2, 1, 0, -1, -2].flatMap((row) => {
  const z = row * DEEP - 0.02;
  const most = Math.floor((2 * TRAY.rx * Math.sqrt(1 - (z / TRAY.rz) ** 2)) / ACROSS) + 1;
  const n = most - ((most + row) % 2); // even rows, then odd ones, so each row shows through the gaps in front
  return Array.from({ length: n }, (_, k) => [(k - (n - 1) / 2) * ACROSS, 0.02 + (2 - row) * RISE, z])
    .sort((a, b) => Math.abs(a[0]) - Math.abs(b[0]));
});

// How many things to put on the tray. A very big stock fills it, and the tray stays
// full until what is left fits.
export const onTray = (left) => Math.max(0, Math.min(SPOTS.length, Math.round(left)));
