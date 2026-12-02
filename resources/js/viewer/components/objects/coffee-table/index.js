import { box, mat, table, WOOD_LIGHT } from '../helpers';

export default {
  name: 'Stolik',
  group: 'Mieszkalne',
  order: 70,
  defaults: { width: 1.0, height: 0.45, depth: 0.55 },
  build(g, size) {
    table(g, size, 0.045);
    box(g, size.width - 0.14, 0.02, size.depth - 0.14, 0, 0.12, 0, mat(WOOD_LIGHT));   // półka
  },
};
