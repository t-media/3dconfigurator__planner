import { box, steel, carton } from '../helpers';

// Regał półkowy ocynkowany: 4 słupki, 5 półek, kartony i pojemniki.
export default {
  name: 'Regał półkowy',
  group: 'Warsztat',
  order: 510,
  defaults: { width: 1.0, height: 2.0, depth: 0.5 },
  build(g, { width: w, depth: d, height: h }) {
    const zinc = steel(0xb7bcc0), post = 0.035;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, post, h, post, sx * (w / 2 - post / 2), 0, sz * (d / 2 - post / 2), zinc);
    const n = 5;
    for (let i = 0; i < n; i++) {
      const y = 0.08 + (i * (h - 0.12)) / (n - 1);
      box(g, w, 0.025, d, 0, y, 0, zinc);
      if (i === n - 1) continue;
      const free = (h - 0.12) / (n - 1) - 0.05;
      if (i % 2 === 0) {
        carton(g, w * 0.42, Math.min(0.3, free), d * 0.8, -w * 0.24, y + 0.025, 0);
        carton(g, w * 0.36, Math.min(0.22, free), d * 0.75, w * 0.26, y + 0.025, 0, 0xa97a48);
      } else {
        for (let k = 0; k < 3; k++) box(g, w * 0.28, Math.min(0.18, free), d * 0.85, -w / 3 + k * (w / 3), y + 0.025, 0, steel([0x2f5e9e, 0xd9a21b, 0xb8322a][k]));
      }
    }
  },
};
