import { box, mat, cabinetBody } from '../helpers';

// Szafka kuchenna dolna z blatem.
export default {
  name: 'Szafka kuchenna',
  group: 'Mieszkalne',
  order: 200,
  defaults: { width: 0.6, height: 0.9, depth: 0.6 },
  build(g, size) {
    const top = 0.04;
    const y = cabinetBody(g, size, { top, fronts: size.width > 0.7 ? 2 : 1 });
    box(g, size.width, top, size.depth, 0, y, 0, mat(0x8d8a84, { roughness: 0.35 }));   // blat
  },
};
