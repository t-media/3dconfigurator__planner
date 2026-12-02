import { box, steel, vents, lockPlate, STEEL_GREY } from '../helpers';

// Szafka ubraniowa (BHP): 2 komory na całą wysokość, drzwi z wentylacją i zamkiem, nóżki.
export default {
  name: 'Szafka ubraniowa',
  group: 'Warsztat',
  order: 550,
  defaults: { width: 0.8, height: 1.8, depth: 0.5 },
  build(g, { width: w, depth: d, height: h }) {
    const body = steel(STEEL_GREY), door = steel(0x5c8f6a), foot = steel(0x4a4d50);
    const legH = 0.1;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.03, legH, 0.03, sx * (w / 2 - 0.04), 0, sz * (d / 2 - 0.05), foot);
    box(g, w, h - legH, d - 0.02, 0, legH, -0.01, body);
    const n = Math.max(1, Math.round(w / 0.4)), dw = w / n, fz = d / 2 - 0.01;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + dw * (i + 0.5);
      box(g, dw - 0.012, h - legH - 0.03, 0.015, x, legH + 0.015, fz, door);
      vents(g, x, h - 0.25, fz + 0.01, 4, dw * 0.45);
      vents(g, x, legH + 0.1, fz + 0.01, 4, dw * 0.45);
      lockPlate(g, x + dw / 2 - 0.05, legH + (h - legH) * 0.55, fz + 0.012);
    }
  },
};
