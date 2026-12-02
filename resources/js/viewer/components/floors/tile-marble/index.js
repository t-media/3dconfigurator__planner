export default {
  name: 'Marmur Carrara 60×120',
  group: 'Płytki',
  order: 70,
  defaults: { width: 0.6, height: 0.01, depth: 1.2 },
  texture: {
    kind: 'tiles', pattern: 'marble', hue: 210, sat: 6, light: 91, lightVar: 2,
    grout: 0.002, groutColor: '#d6d4cf', gloss: 35, veinHue: 215, veinLight: 60, veinAngle: 0.9, seed: 71,
  },
  finish: { roughness: 1, clearcoat: 0.7, clearcoatRoughness: 0.08, bumpScale: 0.5 },
};
