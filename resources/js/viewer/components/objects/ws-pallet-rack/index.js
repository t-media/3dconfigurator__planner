import { box, steel, mat, carton, STEEL_BLUE } from '../helpers';

// Regał paletowy: dwie ramy (słupy + stężenia), belki pomarańczowe na 3 poziomach, palety z ładunkiem.
export default {
  name: 'Regał paletowy',
  group: 'Warsztat',
  order: 500,
  defaults: { width: 2.7, height: 3.0, depth: 1.1 },
  build(g, { width: w, depth: d, height: h }) {
    const blue = steel(STEEL_BLUE), orange = steel(0xe0751c), wood = mat(0xc9a46a, { roughness: 0.95 });
    const post = 0.09, beam = 0.11;
    for (const sx of [-1, 1]) {
      const x = sx * (w / 2 - post / 2);
      for (const sz of [-1, 1]) box(g, post, h, post * 0.8, x, 0, sz * (d / 2 - post * 0.4), blue);
      // stężenia ramy (poziome, co ok. 60 cm)
      for (let y = 0.25; y < h - 0.1; y += 0.6) box(g, 0.03, 0.03, d - post, x, y, 0, blue);
    }
    const levels = [0.0, h * 0.36, h * 0.72];
    levels.forEach((y0, li) => {
      if (li > 0) for (const sz of [-1, 1]) box(g, w - 2 * post, beam, 0.05, 0, y0 - beam, sz * (d / 2 - post * 0.4), orange);
      // dwie palety na poziomie, na nich kartony
      const pw = Math.min(1.2, (w - 2 * post) / 2 - 0.08), pd = Math.min(0.8 * 1.25, d - 0.05);
      for (const sx of [-1, 1]) {
        if (li === 2 && sx > 0) continue;                 // jedno miejsce wolne
        const cx = sx * (w / 4 - post / 4);
        box(g, pw, 0.144, pd, cx, y0 + 0.002, 0, wood);
        const ch = Math.min(0.55, h * 0.36 - beam - 0.25);
        carton(g, pw * 0.95, ch, pd * 0.95, cx, y0 + 0.146, 0, li % 2 ? 0xa97a48 : 0xb98b55);
      }
    });
  },
};
