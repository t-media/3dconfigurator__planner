import * as THREE from 'three';
import { drape, rod, mat } from '../shared';

// Zasłona: dwa pasy grubej tkaniny po bokach (rozsunięte), na karniszu. width – szerokość karnisza.
export default {
  name: 'Zasłona',
  order: 30,
  defaults: { width: 2.0, height: 2.45, depth: 0.14, elevation: 0.05 },
  build(g, { width: w, height: h, depth: d }) {
    const fabric = mat(0x5d6b5a, { roughness: 0.95, side: THREE.DoubleSide });
    const rodY = h - 0.03, z = Math.max(0.06, d * 0.75);
    rod(g, w, rodY, z);
    const pw = w * 0.3, amp = d * 0.55;
    for (const s of [-1, 1]) {
      const panel = drape(pw, h - 0.06, amp, fabric);
      panel.position.set(s * (w / 2 - pw / 2), (h - 0.06) / 2, z - amp / 2);
      g.add(panel);
    }
  },
};
