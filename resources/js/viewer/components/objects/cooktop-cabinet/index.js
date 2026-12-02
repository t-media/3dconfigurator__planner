import * as THREE from 'three';
import { box, mat, cabinetBody } from '../helpers';

// Szafka z płytą grzewczą (indukcja, 4 pola) i szufladami.
export default {
  name: 'Szafka z płytą',
  group: 'Mieszkalne',
  order: 220,
  defaults: { width: 0.6, height: 0.9, depth: 0.6 },
  build(g, size) {
    const { width: w, depth: d } = size;
    const top = 0.04;
    const y = cabinetBody(g, size, { top, drawers: 3 });
    box(g, w, top, d, 0, y, 0, mat(0x8d8a84, { roughness: 0.35 }));                   // blat
    const pw = Math.min(w - 0.04, 0.58), pd = Math.min(d - 0.06, 0.51);
    box(g, pw, 0.006, pd, 0, y + top, 0, mat(0x111214, { roughness: 0.08, metalness: 0.2 }));
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x555a60 });
    for (const [sx, sz, rr] of [[-1, -1, 0.09], [1, -1, 0.07], [-1, 1, 0.07], [1, 1, 0.1]]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(rr - 0.004, rr, 40), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(sx * pw * 0.25, y + top + 0.0065, sz * pd * 0.24);
      g.add(ring);
    }
  },
};
