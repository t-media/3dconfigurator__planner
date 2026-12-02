import * as THREE from 'three';
import { mat } from '../helpers';
import model from './model.glb';

// Przykład komponentu z plikiem 3D: model.glb leży w tym katalogu i jest podpięty polem `model`.
// Model jest dopasowywany do wymiarów obiektu (width × height × depth); do czasu wczytania pliku
// (albo gdy się nie wczyta) widać domyślną bryłę z build().
export default {
  name: 'Pufa (model 3D)',
  group: 'Mieszkalne',
  order: 90,
  defaults: { width: 0.5, height: 0.42, depth: 0.5 },
  model: { url: model, fit: 'stretch' },
  build(g, { width: w, depth: d, height: h }) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 32), mat(0xb88c38));
    m.scale.set(w, h, d);
    m.position.y = h / 2;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  },
};
