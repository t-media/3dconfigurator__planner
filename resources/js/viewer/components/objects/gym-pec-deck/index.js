import { placeholder } from '../helpers';
import model from './model.glb';

// Butterfly – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (22 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Butterfly',
  group: 'Siłownia',
  order: 390,
  defaults: { width: 1.63, height: 2.433, depth: 1.473 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
