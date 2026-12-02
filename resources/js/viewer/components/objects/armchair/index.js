import { box, legs, mat, WOOD } from '../helpers';

export default {
  name: 'Fotel',
  group: 'Mieszkalne',
  order: 18,
  defaults: { width: 0.85, height: 0.9, depth: 0.85 },
  build(g, { width: w, depth: d, height: h }) {
    const fabric = mat(0xb07a4f), cushion = mat(0xc28a5d), leg = mat(WOOD);
    const legH = 0.12, arm = Math.min(0.14, w * 0.17), back = Math.min(0.18, d * 0.22);
    legs(g, w, d, legH, 0.04, 0.05, leg);
    box(g, w, 0.22, d, 0, legH, 0, fabric);
    box(g, w, h - legH, back, 0, legH, -d / 2 + back / 2, fabric);
    for (const s of [-1, 1]) box(g, arm, Math.min(0.64, h) - legH, d, s * (w / 2 - arm / 2), legH, 0, fabric);
    box(g, w - 2 * arm - 0.02, 0.12, d - back - 0.02, 0, legH + 0.22, back / 2, cushion);
  },
};
