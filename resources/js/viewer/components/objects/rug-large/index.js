import { rug } from '../helpers';

export default {
  name: 'Dywan duży',
  group: 'Mieszkalne',
  order: 120,
  defaults: { width: 3.0, height: 0.018, depth: 2.0 },
  build: (g, size) => rug(g, size, { field: '#9c3b32', border: '#3b2420', accent: '#e3c48f', pattern: 'diamond', seed: 11 }),
};
