import { placeholder } from '../helpers';
import model from './model.glb';

// Ławka regulowana – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (7 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Ławka regulowana',
  group: 'Siłownia',
  order: 330,
  defaults: { width: 0.621, height: 1.182, depth: 1.283 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
