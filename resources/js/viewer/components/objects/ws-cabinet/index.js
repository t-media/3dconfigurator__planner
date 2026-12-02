import { box, steel, vents, STEEL_GREY, STEEL_BLUE } from '../helpers';

// Szafka warsztatowa (narzędziowa): korpus szary, dwoje drzwi niebieskich, uchwyt z zamkiem, szczeliny.
export default {
  name: 'Szafka warsztatowa',
  group: 'Warsztat',
  order: 530,
  defaults: { width: 0.9, height: 1.95, depth: 0.5 },
  build(g, { width: w, depth: d, height: h }) {
    const body = steel(STEEL_GREY), door = steel(STEEL_BLUE), handle = steel(0x9ea3a8);
    box(g, w, 0.05, d - 0.04, 0, 0, -0.02, steel(0x5a5e62));
    box(g, w, h - 0.05, d - 0.02, 0, 0.05, -0.01, body);
    const dw = w / 2 - 0.006, fz = d / 2 - 0.01;
    for (const sx of [-1, 1]) {
      box(g, dw, h - 0.11, 0.018, sx * (w / 4), 0.08, fz, door);
      vents(g, sx * (w / 4), h - 0.32, fz + 0.012, 5, dw * 0.55);
      vents(g, sx * (w / 4), 0.18, fz + 0.012, 5, dw * 0.55);
    }
    box(g, 0.025, 0.22, 0.03, w * 0.04, h * 0.5, fz + 0.02, handle);
  },
};
