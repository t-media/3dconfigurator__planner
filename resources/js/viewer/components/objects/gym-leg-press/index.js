import { placeholder } from '../helpers';
import model from './model.glb';

// Suwnica do nóg – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (7 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Suwnica do nóg',
  group: 'Siłownia',
  order: 420,
  defaults: { width: 1.441, height: 1.671, depth: 2.803 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
