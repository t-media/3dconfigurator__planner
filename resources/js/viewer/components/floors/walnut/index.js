export default {
  name: 'Orzech amerykański',
  group: 'Panele',
  order: 30,
  defaults: { width: 0.19, height: 0.01, depth: 1.86 },
  texture: {
    kind: 'panels', hue: 22, sat: 34, light: 31, hueVar: 8, satVar: 10, lightVar: 9,
    cathedral: 0.75, knots: 0.1, rays: false, poreColor: [25, 14, 8], edgeColor: '18,10,5', gloss: 80, seed: 31,
  },
  finish: { roughness: 1, clearcoat: 0.45, clearcoatRoughness: 0.2, bumpScale: 0.8 },
};
