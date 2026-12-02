// Płytki: defaults: płytka width × depth, height – grubość [m]; texture.grout – szerokość fugi [m].
export default {
  name: 'Gres biały 60×60',
  group: 'Płytki',
  order: 50,
  defaults: { width: 0.6, height: 0.01, depth: 0.6 },
  texture: {
    kind: 'tiles', pattern: 'speckle', hue: 40, sat: 8, light: 89, lightVar: 2,
    grout: 0.003, groutColor: '#c4bfb6', gloss: 70, seed: 51,
  },
  finish: { roughness: 1, clearcoat: 0.3, clearcoatRoughness: 0.15, bumpScale: 0.6 },
};
