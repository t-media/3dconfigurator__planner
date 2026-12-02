import { placeholder } from '../helpers';
import model from './model.glb';

// Maszyna do łydek – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (6 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Maszyna do łydek',
  group: 'Siłownia',
  order: 460,
  defaults: { width: 0.591, height: 1.024, depth: 1.568 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
