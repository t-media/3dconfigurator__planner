export default {
  name: 'Terakota 30×30',
  group: 'Płytki',
  order: 80,
  defaults: { width: 0.3, height: 0.012, depth: 0.3 },
  texture: {
    kind: 'tiles', pattern: 'terracotta', hue: 17, sat: 52, light: 50, hueVar: 5, satVar: 10, lightVar: 8,
    grout: 0.008, groutColor: '#bcb09f', gloss: 205, seed: 81,
  },
  finish: { roughness: 1, clearcoat: 0, clearcoatRoughness: 1, bumpScale: 1.2 },
};
