import * as THREE from 'three';
import { mat, slab } from '../shared';

// Telewizor na uchwycie ściennym. defaults.elevation – wysokość dolnej krawędzi nad podłogą [m].
export default {
  name: 'Telewizor',
  order: 10,
  defaults: { width: 1.25, height: 0.72, depth: 0.06, elevation: 0.95 },
  build(g, { width: w, height: h, depth: d }) {
    const mount = 0.025;
    slab(g, mat(0x333333, { metalness: 0.5 }), Math.min(0.3, w * 0.3), Math.min(0.2, h * 0.3), mount, 0, h / 2, 0);
    slab(g, mat(0x151515, { roughness: 0.4 }), w, h, Math.max(0.01, d - mount), 0, h / 2, mount);
    // ekran: ciemny, z lekkim refleksem (gradient)
    const c = document.createElement('canvas');
    c.width = 256; c.height = 144;
    const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 256, 144);
    gr.addColorStop(0, '#1b2330'); gr.addColorStop(0.55, '#0b0e13'); gr.addColorStop(1, '#151b24');
    x.fillStyle = gr; x.fillRect(0, 0, 256, 144);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.owned = true;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, h - 0.02),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.15, metalness: 0.3 }));
    screen.position.set(0, h / 2, d + 0.001);
    g.add(screen);
  },
};
