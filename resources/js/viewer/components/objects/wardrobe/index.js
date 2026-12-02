import { box, mat } from '../helpers';

export default {
  name: 'Szafa',
  group: 'Mieszkalne',
  order: 30,
  defaults: { width: 1.2, height: 2.1, depth: 0.6 },
  build(g, { width: w, depth: d, height: h }) {
    const body = mat(0xe2d6c2), line = mat(0x8c7f6d), handle = mat(0x777777, { metalness: 0.6, roughness: 0.3 });
    box(g, w, 0.08, d - 0.04, 0, 0, -0.02, line);                         // cokół
    box(g, w, h - 0.08, d, 0, 0.08, 0, body);
    const doors = Math.max(1, Math.round(w / 0.5));
    const dw = w / doors;
    for (let i = 1; i < doors; i++) box(g, 0.008, h - 0.14, 0.006, -w / 2 + dw * i, 0.11, d / 2, line);
    for (let i = 0; i < doors; i++) {
      const right = i % 2 === 0;                                          // uchwyty przy styku par drzwi
      const x = -w / 2 + dw * i + (right ? dw - 0.06 : 0.06);
      box(g, 0.02, 0.25, 0.025, x, h * 0.48, d / 2 + 0.012, handle);
    }
  },
};
