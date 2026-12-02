import { buildDoor } from '../shared';

// depth – głębokość ościeżnicy [m] (i tak obejmuje całą grubość ściany).
export default {
  name: 'Drzwi wewnętrzne',
  order: 10,
  defaults: { width: 0.9, height: 2.05, depth: 0.1, sill: 0 },
  build: (g, ctx) => buildDoor(g, ctx),
};
