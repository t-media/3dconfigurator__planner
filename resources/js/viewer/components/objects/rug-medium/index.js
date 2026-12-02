import { rug } from '../helpers';

export default {
  name: 'Dywan średni',
  group: 'Mieszkalne',
  order: 110,
  defaults: { width: 2.0, height: 0.015, depth: 1.4 },
  build: (g, size) => rug(g, size, { field: '#7d8fa3', border: '#3e4c5c', accent: '#e8e2d4', pattern: 'stripes', seed: 7 }),
};
