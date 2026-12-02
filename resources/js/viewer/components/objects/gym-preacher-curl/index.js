import { placeholder } from '../helpers';
import model from './model.glb';

// Modlitewnik z gryfem – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (2 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Modlitewnik z gryfem',
  group: 'Siłownia',
  order: 490,
  defaults: { width: 1.682, height: 1.056, depth: 0.621 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
