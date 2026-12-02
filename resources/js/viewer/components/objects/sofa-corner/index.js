import { box, legs, mat, DARK } from '../helpers';

// Sofa narożna (L): część główna z oparciem z tyłu, szezlong po prawej stronie (w stronę +z).
export default {
  name: 'Sofa narożna',
  group: 'Mieszkalne',
  order: 15,
  defaults: { width: 2.6, height: 0.85, depth: 1.7 },
  build(g, { width: w, depth: d, height: h }) {
    const fabric = mat(0x8a8f96), cushion = mat(0x9ca1a8), leg = mat(DARK);
    const legH = 0.08, seatD = Math.min(0.95, d * 0.6), back = 0.22, arm = 0.18, chaiseW = Math.min(0.95, w * 0.4);
    const zMain = -d / 2 + seatD / 2;
    // część główna
    legs(g, w, seatD, legH, 0.05, 0.04, leg);
    box(g, w, 0.27, seatD, 0, legH, zMain, fabric);
    box(g, w, h - legH, back, 0, legH, -d / 2 + back / 2, fabric);
    box(g, arm, 0.62 - legH, seatD, -w / 2 + arm / 2, legH, zMain, fabric);           // lewy podłokietnik
    // szezlong
    const cx = w / 2 - chaiseW / 2, cd = d - seatD, cz = d / 2 - cd / 2;
    box(g, chaiseW, 0.27, cd, cx, legH, cz, fabric);
    box(g, chaiseW, 0.08, 0.08, cx, 0, d / 2 - 0.06, leg);
    box(g, arm, 0.62 - legH, d, w / 2 - arm / 2, legH, 0, fabric);                   // prawy podłokietnik
    // poduchy
    const inner = w - 2 * arm, n = 3, cw = inner / n;
    for (let i = 0; i < n; i++) {
      box(g, cw - 0.02, 0.12, seatD - back - 0.02, -w / 2 + arm + cw * (i + 0.5), legH + 0.27, zMain + back / 2, cushion);
    }
    box(g, chaiseW - arm - 0.02, 0.12, cd - 0.02, cx - arm / 2, legH + 0.27, cz, cushion);
  },
};
