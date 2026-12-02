import { table } from '../helpers';

export default {
  name: 'Stół',
  group: 'Mieszkalne',
  order: 80,
  defaults: { width: 1.6, height: 0.75, depth: 0.9 },
  build: (g, size) => table(g, size, 0.06),
};
