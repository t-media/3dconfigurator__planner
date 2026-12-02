import { placeholder } from '../helpers';
import model from './model.glb';

// Maszyna do prostowania nóg – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (19 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Maszyna do prostowania nóg',
  group: 'Siłownia',
  order: 450,
  defaults: { width: 0.971, height: 2.463, depth: 1.538 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
