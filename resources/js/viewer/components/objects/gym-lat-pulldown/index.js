import { placeholder } from '../helpers';
import model from './model.glb';

// Wyciąg górny – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (21 części).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Wyciąg górny',
  group: 'Siłownia',
  order: 370,
  defaults: { width: 1.503, height: 2.804, depth: 1.223 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
