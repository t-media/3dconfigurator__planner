import { buildWindow } from '../shared';

export default {
  name: 'Okno balkonowe',
  order: 50,
  defaults: { width: 0.9, height: 2.2, depth: 0.09, sill: 0 },
  build: (g, ctx) => buildWindow(g, ctx, { panes: 1, kick: 0.3 }),
};
