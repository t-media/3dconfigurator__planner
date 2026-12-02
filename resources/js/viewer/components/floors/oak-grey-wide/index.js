export default {
  name: 'Dąb szary, szeroka deska',
  group: 'Panele',
  order: 40,
  defaults: { width: 0.24, height: 0.012, depth: 2.2 },
  texture: {
    kind: 'panels', hue: 35, sat: 7, light: 58, hueVar: 6, satVar: 4, lightVar: 10,
    knots: 0.4, cathedral: 0.6, pores: 1.3, poreColor: [62, 58, 52], edgeColor: '40,38,35', gloss: 150, seed: 41,
  },
  finish: { roughness: 1, clearcoat: 0.1, clearcoatRoughness: 0.6, bumpScale: 1.1 },
};
