import { placeholder } from '../helpers';
import model from './model.glb';

// Brama (crossover) – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (55 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Brama (crossover)',
  group: 'Siłownia',
  order: 440,
  defaults: { width: 5.072, height: 2.705, depth: 0.798 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
