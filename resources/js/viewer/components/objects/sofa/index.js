import { box, legs, mat, DARK } from '../helpers';

// Sofa. Plik 3D: wrzuć model do tego katalogu i dopisz
//   import model from './model.glb';   oraz   model,   w obiekcie poniżej.
export default {
  name: 'Sofa',
  group: 'Mieszkalne',
  order: 10,
  defaults: { width: 2.0, height: 0.85, depth: 0.9 },
  build(g, { width: w, depth: d, height: h }) {
    const fabric = mat(0x6f86a0), cushion = mat(0x8299b3), leg = mat(DARK);
    const arm = Math.min(0.2, w * 0.12), back = Math.min(0.22, d * 0.25), legH = 0.08;
    legs(g, w, d, legH, 0.05, 0.04, leg);
    box(g, w, 0.27, d, 0, legH, 0, fabric);                                // podstawa siedziska
    box(g, w, h - legH, back, 0, legH, -d / 2 + back / 2, fabric);        // oparcie
    for (const s of [-1, 1]) box(g, arm, Math.min(0.62, h) - legH, d, s * (w / 2 - arm / 2), legH, 0, fabric);
    const inner = w - 2 * arm, n = inner > 1.4 ? 3 : 2, cw = inner / n;   // poduchy siedziska
    for (let i = 0; i < n; i++) {
      box(g, cw - 0.02, 0.12, d - back - 0.02, -inner / 2 + cw * (i + 0.5), legH + 0.27, back / 2, cushion);
    }
  },
};
