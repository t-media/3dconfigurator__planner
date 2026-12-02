import { buildDoor } from '../shared';

export default {
  name: 'Drzwi wejściowe',
  order: 20,
  defaults: { width: 1.0, height: 2.1, depth: 0.12, sill: 0 },
  build: (g, ctx) => buildDoor(g, ctx, { entrance: true }),
};
