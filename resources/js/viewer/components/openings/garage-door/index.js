import { box, materials } from '../shared';

// Brama segmentowa (garażowa / przemysłowa): ościeżnica i poziome segmenty z przetłoczeniami, uchwyt na dole.
// Wymiary dowolne: garaż 250 × 212 cm, hala np. 400 × 450 cm (data: width / height).
export default {
  name: 'Brama segmentowa',
  order: 25,
  defaults: { width: 2.5, height: 2.125, depth: 0.1, sill: 0 },
  build(g, ctx) {
    const m = materials();
    m.leaf.color.set(0x3c4045);
    m.leaf.roughness = 0.45;
    m.leaf.metalness = 0.3;
    const groove = m.entrance;
    groove.color.set(0x24272b);
    const { width: w, y0, y1, zc } = ctx;
    const h = y1 - y0, f = 0.06, d = Math.min(Math.max(ctx.depth, 0.08), ctx.wallDepth);
    // ościeżnica (boki i nadproże)
    box(g, m.frame, f, h, d, -w / 2 + f / 2, y0 + h / 2, zc);
    box(g, m.frame, f, h, d, w / 2 - f / 2, y0 + h / 2, zc);
    box(g, m.frame, w, f, d, 0, y1 - f / 2, zc);
    // segmenty ok. 50 cm, każdy z przetłoczeniem w połowie
    const n = Math.max(3, Math.round((h - f) / 0.5)), sh = (h - f) / n, pw = w - 2 * f;
    for (let i = 0; i < n; i++) {
      const y = y0 + i * sh;
      box(g, m.leaf, pw, sh - 0.006, 0.045, 0, y + sh / 2, zc);
      for (const s of [1, -1]) box(g, groove, pw, 0.012, 0.004, 0, y + sh / 2, zc + s * 0.0245, false);
    }
    // uchwyt
    for (const s of [1, -1]) box(g, m.metal, 0.18, 0.03, 0.03, 0, y0 + 0.35, zc + s * 0.04);
  },
};
