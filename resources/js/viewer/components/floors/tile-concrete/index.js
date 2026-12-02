export default {
  name: 'Gres betonowy antracyt 60×60',
  group: 'Płytki',
  order: 60,
  defaults: { width: 0.6, height: 0.01, depth: 0.6 },
  texture: {
    kind: 'tiles', pattern: 'concrete', hue: 30, sat: 4, light: 40, lightVar: 5,
    grout: 0.003, groutColor: '#4d4a46', gloss: 175, seed: 61,
  },
  finish: { roughness: 1, clearcoat: 0, clearcoatRoughness: 1, bumpScale: 1 },
};
