import { rug } from '../helpers';

export default {
  name: 'Dywan mały',
  group: 'Mieszkalne',
  order: 100,
  defaults: { width: 1.2, height: 0.012, depth: 0.8 },
  build: (g, size) => rug(g, size, { field: '#b9a38a', border: '#6b4f3a', accent: '#f1e7d6', pattern: 'border', seed: 3 }),
};
