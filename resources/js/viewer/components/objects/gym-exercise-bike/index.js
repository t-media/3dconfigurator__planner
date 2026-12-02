import { placeholder } from '../helpers';
import model from './model.glb';

// Rower stacjonarny – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (8 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Rower stacjonarny',
  group: 'Siłownia',
  order: 320,
  defaults: { width: 0.675, height: 1.514, depth: 1.188 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
