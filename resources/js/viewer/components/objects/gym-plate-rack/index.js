import { placeholder } from '../helpers';
import model from './model.glb';

// Stojak na talerze – model wydzielony z resources/models/Rigged_Gym_Equipment.glb (1 część).
// defaults = rzeczywiste wymiary modelu [m], więc bez zmiany wymiarów model nie jest zniekształcony.
export default {
  name: 'Stojak na talerze',
  group: 'Siłownia',
  order: 480,
  defaults: { width: 0.474, height: 0.977, depth: 0.564 },
  model: { url: model, fit: 'stretch' },
  build: (g, size) => placeholder(g, size),
};
