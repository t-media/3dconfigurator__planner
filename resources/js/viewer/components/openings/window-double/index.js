import { buildWindow } from '../shared';

export default {
  name: 'Okno podwójne',
  order: 40,
  defaults: { width: 1.5, height: 1.4, depth: 0.09, sill: 0.9 },
  build: (g, ctx) => buildWindow(g, ctx, { panes: 2 }),
};
