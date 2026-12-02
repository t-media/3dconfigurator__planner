import { placeholder } from '../helpers';
import model from './model.glb';

// Orbitrek – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (8 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Orbitrek',
  group: 'Siłownia',
  order: 310,
  defaults: { width: 0.73, height: 1.515, depth: 1.282 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
