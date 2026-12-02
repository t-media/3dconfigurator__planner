import * as THREE from 'three';
import { drape, rod, mat } from '../shared';

// Firana: półprzezroczysta, biała tkanina na całą szerokość karnisza.
export default {
  name: 'Firana',
  order: 40,
  defaults: { width: 2.0, height: 2.45, depth: 0.1, elevation: 0.05 },
  build(g, { width: w, height: h, depth: d }) {
    const fabric = mat(0xffffff, {
      roughness: 0.9, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide,
    });
    const rodY = h - 0.03, z = Math.max(0.04, d * 0.6);
    rod(g, w, rodY, z);
    const amp = d * 0.4;
    const panel = drape(w, h - 0.06, amp, fabric, Math.max(6, Math.round(w / 0.08)));
    panel.castShadow = false;
    panel.renderOrder = 1;
    panel.position.set(0, (h - 0.06) / 2, z - amp / 2);
    g.add(panel);
  },
};
