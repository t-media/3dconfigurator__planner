import { placeholder } from '../helpers';
import model from './model.glb';

// Bieżnia – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (1 część).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Bieżnia',
  group: 'Siłownia',
  order: 300,
  defaults: { width: 0.846, height: 1.682, depth: 2.155 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
