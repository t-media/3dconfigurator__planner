import { buildWindow } from '../shared';

export default {
  name: 'Okno panoramiczne',
  order: 60,
  defaults: { width: 2.4, height: 2.2, depth: 0.09, sill: 0.1 },
  build: (g, ctx) => buildWindow(g, ctx, { panes: 3, slim: true }),
};
