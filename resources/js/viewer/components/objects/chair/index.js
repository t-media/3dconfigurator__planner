import { box, legs, mat, WOOD } from '../helpers';

export default {
  name: 'Krzesło',
  group: 'Mieszkalne',
  order: 20,
  defaults: { width: 0.45, height: 0.9, depth: 0.5 },
  build(g, { width: w, depth: d, height: h }) {
    const wood = mat(WOOD), seatH = Math.min(0.46, h * 0.5);
    legs(g, w, d, seatH - 0.04, 0.04, 0.01, wood);
    box(g, w, 0.04, d, 0, seatH - 0.04, 0, wood);                         // siedzisko
    for (const s of [-1, 1]) box(g, 0.04, h - seatH, 0.04, s * (w / 2 - 0.03), seatH, -d / 2 + 0.03, wood);
    box(g, w - 0.04, (h - seatH) * 0.45, 0.03, 0, seatH + (h - seatH) * 0.5, -d / 2 + 0.03, wood);   // oparcie
  },
};
