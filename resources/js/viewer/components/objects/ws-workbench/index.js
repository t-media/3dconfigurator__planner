import { box, steel, mat, STEEL_GREY, STEEL_BLUE } from '../helpers';

// Stół warsztatowy: blat bukowy, rama stalowa, kontener z szufladami po prawej, półka dolna.
export default {
  name: 'Stół warsztatowy',
  group: 'Warsztat',
  order: 520,
  defaults: { width: 1.8, height: 0.9, depth: 0.8 },
  build(g, { width: w, depth: d, height: h }) {
    const frame = steel(STEEL_GREY), blue = steel(STEEL_BLUE), handle = steel(0x8a8f94);
    const top = 0.04, leg = 0.05;
    box(g, w, top, d, 0, h - top, 0, mat(0xd2a679, { roughness: 0.7 }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, leg, h - top, leg, sx * (w / 2 - leg / 2 - 0.02), 0, sz * (d / 2 - leg / 2 - 0.02), frame);
    box(g, w - 0.1, 0.02, d - 0.1, 0, 0.15, 0, frame);                                   // półka dolna
    box(g, w - 0.1, 0.05, 0.03, 0, h - top - 0.08, d / 2 - 0.04, frame);                 // listwa przednia
    // kontener z szufladami
    const cw = Math.min(0.55, w * 0.32), ch = h - top - 0.14, cx = w / 2 - cw / 2 - 0.06;
    box(g, cw, ch, d - 0.12, cx, h - top - ch - 0.02, 0, frame);
    const n = 4;
    for (let i = 0; i < n; i++) {
      const y = h - top - 0.02 - ((i + 1) * ch) / n;
      box(g, cw - 0.02, ch / n - 0.01, 0.015, cx, y + 0.005, d / 2 - 0.06, blue);
      box(g, cw * 0.6, 0.015, 0.02, cx, y + ch / n - 0.04, d / 2 - 0.045, handle);
    }
  },
};
