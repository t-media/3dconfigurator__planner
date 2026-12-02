import { placeholder } from '../helpers';
import model from './model.glb';

// Ławka skośna dodatnia – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (8 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Ławka skośna dodatnia',
  group: 'Siłownia',
  order: 350,
  defaults: { width: 2.148, height: 1.498, depth: 1.761 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
