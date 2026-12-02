import { placeholder } from '../helpers';
import model from './model.glb';

// Klatka do przysiadów – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (2 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Klatka do przysiadów',
  group: 'Siłownia',
  order: 400,
  defaults: { width: 2.403, height: 2.019, depth: 0.894 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
