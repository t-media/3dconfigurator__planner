import * as THREE from 'three';
import { mat } from '../helpers';

// Kwiat doniczkowy: doniczka, ziemia, łodygi i liście (spłaszczone elipsoidy).
export default {
  name: 'Kwiat',
  group: 'Mieszkalne',
  order: 130,
  defaults: { width: 0.5, height: 1.2, depth: 0.5 },
  build(g, { width: w, depth: d, height: h }) {
    const pot = mat(0xd9d4cc, { roughness: 0.6 }), soil = mat(0x3b2a1e), stem = mat(0x4f7a32);
    const leafMats = [0x2f6b2a, 0x3d8034, 0x285c24].map((c) => mat(c, { roughness: 0.55, side: THREE.DoubleSide }));
    const r = Math.min(w, d) * 0.32, ph = Math.min(0.35, h * 0.3);
    const potMesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.75, ph, 28), pot);
    potMesh.position.y = ph / 2;
    const soilMesh = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.93, r * 0.93, 0.01, 28), soil);
    soilMesh.position.y = ph - 0.02;
    g.add(potMesh, soilMesh);
    let s = 5;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const leaf = new THREE.SphereGeometry(1, 12, 8);
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.5;
      const top = ph + (h - ph) * (0.45 + rnd() * 0.5);
      const spread = Math.min(w, d) * (0.15 + rnd() * 0.3);
      const end = new THREE.Vector3(Math.cos(a) * spread, top, Math.sin(a) * spread);
      const start = new THREE.Vector3(0, ph - 0.02, 0);
      const len = start.distanceTo(end);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, len, 6), stem);
      st.position.copy(start).add(end).multiplyScalar(0.5);
      st.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
      g.add(st);
      const L = (h - ph) * (0.22 + rnd() * 0.12);
      const lf = new THREE.Mesh(leaf, leafMats[i % 3]);
      lf.scale.set(L * 0.42, 0.012, L * 0.75);
      lf.position.copy(end).add(new THREE.Vector3(Math.cos(a) * L * 0.5, 0.02, Math.sin(a) * L * 0.5));
      lf.rotation.set(-0.35 + rnd() * 0.3, -a + Math.PI / 2, 0, 'YXZ');
      g.add(lf);
    }
    g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  },
};
