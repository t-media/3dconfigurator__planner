import { placeholder } from '../helpers';
import model from './model.glb';

// Maszyna do wyciskania – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (7 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Maszyna do wyciskania',
  group: 'Siłownia',
  order: 410,
  defaults: { width: 1.733, height: 2.118, depth: 1.891 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
