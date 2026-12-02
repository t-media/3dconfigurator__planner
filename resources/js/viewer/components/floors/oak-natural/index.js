// Panele: dąb naturalny, lakierowany. defaults: deska width × depth (szerokość × długość), height – grubość [m].
export default {
  name: 'Dąb naturalny',
  group: 'Panele',
  order: 10,
  defaults: { width: 0.2, height: 0.008, depth: 1.38 },
  texture: { kind: 'panels', hue: 31, sat: 36, light: 54, seed: 11 },
  finish: { roughness: 1, clearcoat: 0.35, clearcoatRoughness: 0.28, bumpScale: 0.8 },
};
