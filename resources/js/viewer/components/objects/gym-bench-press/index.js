import { placeholder } from '../helpers';
import model from './model.glb';

// Ławka do wyciskania – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (3 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Ławka do wyciskania',
  group: 'Siłownia',
  order: 340,
  defaults: { width: 2.148, height: 1.505, depth: 1.769 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
