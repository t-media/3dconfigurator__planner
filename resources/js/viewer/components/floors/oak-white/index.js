export default {
  name: 'Dąb bielony',
  group: 'Panele',
  order: 20,
  defaults: { width: 0.19, height: 0.008, depth: 1.29 },
  texture: {
    kind: 'panels', hue: 38, sat: 16, light: 78, hueVar: 4, satVar: 5, lightVar: 5,
    knots: 0.08, poreColor: [125, 110, 92], edgeColor: '95,82,66', gloss: 120, seed: 21,
  },
  finish: { roughness: 1, clearcoat: 0.2, clearcoatRoughness: 0.4, bumpScale: 0.7 },
};
