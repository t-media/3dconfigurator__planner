import { buildWindow } from '../shared';

// depth – głębokość ramy okna [m] (nie więcej niż grubość ściany), sill – wysokość parapetu [m].
export default {
  name: 'Okno pojedyncze',
  order: 30,
  defaults: { width: 0.9, height: 1.4, depth: 0.09, sill: 0.9 },
  build: (g, ctx) => buildWindow(g, ctx, { panes: 1 }),
};
