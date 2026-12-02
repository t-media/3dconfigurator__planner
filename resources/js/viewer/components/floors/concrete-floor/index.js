// Posadzka betonowa (zatarta, malowana) z dylatacjami co 3 m – hale, warsztaty, garaże.
export default {
  name: 'Posadzka betonowa',
  group: 'Płytki',
  order: 95,
  defaults: { width: 3.0, height: 0.1, depth: 3.0 },
  texture: {
    kind: 'tiles', pattern: 'concrete', hue: 35, sat: 3, light: 62, lightVar: 3,
    grout: 0.006, groutColor: '#7d7a75', gloss: 150, seed: 101,
  },
  finish: { roughness: 1, clearcoat: 0.15, clearcoatRoughness: 0.5, bumpScale: 0.6 },
};
