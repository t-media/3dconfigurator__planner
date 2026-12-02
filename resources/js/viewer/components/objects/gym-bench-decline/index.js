import { placeholder } from '../helpers';
import model from './model.glb';

// Ławka skośna ujemna – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (6 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Ławka skośna ujemna',
  group: 'Siłownia',
  order: 360,
  defaults: { width: 2.148, height: 1.5, depth: 1.863 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
