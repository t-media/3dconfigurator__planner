import { box, steel, lockPlate, mat, STEEL_GREY } from '../helpers';

// Szafka skrytkowa: siatka małych skrytek (kolumny × rzędy), każda z zamkiem i tabliczką numeru.
export default {
  name: 'Szafka skrytkowa',
  group: 'Warsztat',
  order: 560,
  defaults: { width: 0.9, height: 1.8, depth: 0.5 },
  build(g, { width: w, depth: d, height: h }) {
    const body = steel(STEEL_GREY), door = steel(0x3f6fb0), plate = mat(0xf2f2f0, { roughness: 0.6 });
    const base = 0.08;
    box(g, w, base, d - 0.04, 0, 0, -0.02, steel(0x4a4d50));
    box(g, w, h - base, d - 0.02, 0, base, -0.01, body);
    const cols = Math.max(1, Math.round(w / 0.3)), rows = Math.max(1, Math.round((h - base) / 0.42));
    const cw = w / cols, rh = (h - base) / rows, fz = d / 2 - 0.01;
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const x = -w / 2 + cw * (c + 0.5), y = base + r * rh;
      box(g, cw - 0.01, rh - 0.01, 0.015, x, y + 0.005, fz, door);
      lockPlate(g, x + cw / 2 - 0.045, y + rh * 0.5, fz + 0.012);
      box(g, 0.05, 0.025, 0.004, x - cw / 2 + 0.06, y + rh - 0.06, fz + 0.01, plate);      // numerek
    }
  },
};
