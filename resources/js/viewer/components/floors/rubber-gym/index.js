// Płytki gumowe (siłownia): ciemne, matowe, z jasnymi drobinkami, 100 × 100 cm.
export default {
  name: 'Wykładzina gumowa (siłownia)',
  group: 'Płytki',
  order: 90,
  defaults: { width: 1.0, height: 0.015, depth: 1.0 },
  texture: {
    kind: 'tiles', pattern: 'speckle', hue: 220, sat: 4, light: 19, lightVar: 2,
    grout: 0.0015, groutColor: '#121315', gloss: 225, seed: 91,
  },
  finish: { roughness: 1, clearcoat: 0, clearcoatRoughness: 1, bumpScale: 0.8 },
};
