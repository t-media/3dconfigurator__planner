import { box, steel, caster, STEEL_RED } from '../helpers';

// Wózek narzędziowy: czerwony korpus z 5 szufladami, blat gumowy, rączka boczna, 4 kółka.
export default {
  name: 'Wózek narzędziowy',
  group: 'Warsztat',
  order: 540,
  defaults: { width: 0.75, height: 0.95, depth: 0.47 },
  build(g, { width: w, depth: d, height: h }) {
    const red = steel(STEEL_RED), dark = steel(0x2f3134), handle = steel(0xb9bdc1);
    const wheels = 0.11, top = 0.025;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) caster(g, sx * (w / 2 - 0.06), sz * (d / 2 - 0.06));
    const bw = w - 0.08, bh = h - wheels - top;
    box(g, bw, bh, d, -0.02, wheels, 0, red);
    box(g, bw + 0.01, top, d + 0.01, -0.02, h - top, 0, dark);                          // blat
    const n = 5, fz = d / 2;
    for (let i = 0; i < n; i++) {
      const dh = (bh - 0.02) / n, y = wheels + 0.01 + i * dh;
      box(g, bw - 0.03, dh - 0.008, 0.01, -0.02, y + 0.004, fz, red);
      box(g, bw * 0.75, 0.012, 0.02, -0.02, y + dh - 0.035, fz + 0.012, handle);
    }
    // rączka z prawej strony
    box(g, 0.02, 0.02, d * 0.7, w / 2 - 0.01, h - 0.15, 0, handle);
    for (const sz of [-1, 1]) box(g, 0.06, 0.02, 0.02, w / 2 - 0.04, h - 0.15, sz * d * 0.33, handle);
  },
};
