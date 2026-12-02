import { placeholder } from '../helpers';
import model from './model.glb';

// Stojak z hantlami – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (11 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Stojak z hantlami',
  group: 'Siłownia',
  order: 470,
  defaults: { width: 0.879, height: 1.064, depth: 0.34 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
