import { placeholder } from '../helpers';
import model from './model.glb';

// Hack przysiad – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (7 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Hack przysiad',
  group: 'Siłownia',
  order: 430,
  defaults: { width: 1.474, height: 1.671, depth: 3.041 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
