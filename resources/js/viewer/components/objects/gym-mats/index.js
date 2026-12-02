import { placeholder } from '../helpers';
import model from './model.glb';

// Maty do ćwiczeń – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (4 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Maty do ćwiczeń',
  group: 'Siłownia',
  order: 500,
  defaults: { width: 0.568, height: 0.107, depth: 1.028 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
