import { bed } from '../helpers';

export default {
  name: 'Łóżko podwójne',
  group: 'Mieszkalne',
  order: 50,
  defaults: { width: 1.6, height: 1.0, depth: 2.0 },
  build: (g, size) => bed(g, size, 2),
};
