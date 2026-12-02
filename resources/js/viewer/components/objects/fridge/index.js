import { box, mat } from '../helpers';

// Lodówka wolnostojąca z zamrażarką na dole.
export default {
  name: 'Lodówka',
  group: 'Mieszkalne',
  order: 230,
  defaults: { width: 0.6, height: 1.85, depth: 0.65 },
  build(g, { width: w, depth: d, height: h }) {
    const inox = mat(0xc9ccd0, { metalness: 0.6, roughness: 0.35 }), dark = mat(0x2c2c2c), handle = mat(0x9ea3a8, { metalness: 0.8, roughness: 0.25 });
    box(g, w, 0.03, d - 0.05, 0, 0, -0.025, dark);
    box(g, w, h - 0.03, d - 0.06, 0, 0.03, -0.03, inox);
    const split = 0.03 + (h - 0.03) * 0.36, gap = 0.006, fz = d / 2 - 0.03;
    box(g, w - 0.004, split - 0.03 - gap, 0.05, 0, 0.03, fz, inox);                      // drzwi zamrażarki
    box(g, w - 0.004, h - split - gap, 0.05, 0, split + gap, fz, inox);                  // drzwi chłodziarki
    box(g, 0.02, 0.35, 0.03, w / 2 - 0.05, split - 0.45, fz + 0.04, handle);
    box(g, 0.02, 0.5, 0.03, w / 2 - 0.05, split + 0.1, fz + 0.04, handle);
  },
};
