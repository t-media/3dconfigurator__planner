import { bed } from '../helpers';

export default {
  name: 'Łóżko małe',
  group: 'Mieszkalne',
  order: 40,
  defaults: { width: 0.9, height: 0.9, depth: 2.0 },
  build: (g, size) => bed(g, size, 1),
};
