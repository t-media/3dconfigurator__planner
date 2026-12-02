import { placeholder } from '../helpers';
import model from './model.glb';

// Maszyna do uginania nóg – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (16 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Maszyna do uginania nóg',
  group: 'Siłownia',
  order: 380,
  defaults: { width: 0.934, height: 2.463, depth: 1.901 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
