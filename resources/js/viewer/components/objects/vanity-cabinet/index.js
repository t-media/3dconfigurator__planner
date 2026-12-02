import * as THREE from 'three';
import { box, mat, cabinetBody } from '../helpers';

// Szafka łazienkowa z umywalką nablatową i baterią.
export default {
  name: 'Szafka z umywalką',
  group: 'Mieszkalne',
  order: 210,
  defaults: { width: 0.8, height: 0.85, depth: 0.5 },
  build(g, size) {
    const { width: w, depth: d, height: h } = size;
    const top = 0.03;
    const y = cabinetBody(g, { width: w, depth: d, height: h - 0.12 }, { top, drawers: 2, color: 0x7b6650 });
    box(g, w, top, d, 0, y, 0, mat(0xece9e3, { roughness: 0.3 }));                     // blat
    const ceramic = mat(0xffffff, { roughness: 0.15 });
    const bw = Math.min(w - 0.1, 0.6), bd = Math.min(d - 0.08, 0.4);
    box(g, bw, 0.12, bd, 0, y + top, 0.02, ceramic);                                   // misa
    const sink = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.05, 0.01, bd - 0.05), mat(0xdfe3e6, { roughness: 0.1 }));
    sink.position.set(0, y + top + 0.12, 0.02);
    g.add(sink);
    const chrome = mat(0xd0d4d8, { metalness: 0.9, roughness: 0.2 });
    box(g, 0.03, 0.2, 0.03, 0, y + top, -d / 2 + 0.05, chrome);                        // bateria
    box(g, 0.025, 0.025, 0.12, 0, y + top + 0.18, -d / 2 + 0.1, chrome);
  },
};
