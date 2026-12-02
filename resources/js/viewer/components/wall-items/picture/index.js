import * as THREE from 'three';
import { mat, slab } from '../shared';

/** Abstrakcyjny obraz (canvas): tło, plamy i linie w ciepło-chłodnej palecie. */
function painting(seed, aspect) {
  const W = 512, H = Math.max(64, Math.round(512 / aspect));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  let s = seed;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  x.fillStyle = '#efe6d6'; x.fillRect(0, 0, W, H);
  const palette = ['#d9774b', '#2f4b6e', '#e2b65a', '#7f9c8a', '#b24a3a', '#1f2b38'];
  for (let i = 0; i < 9; i++) {
    x.globalAlpha = 0.55 + r() * 0.4;
    x.fillStyle = palette[Math.floor(r() * palette.length)];
    x.beginPath();
    x.ellipse(r() * W, r() * H, 30 + r() * W * 0.3, 20 + r() * H * 0.3, r() * 3, 0, Math.PI * 2);
    x.fill();
  }
  x.globalAlpha = 0.85;
  x.lineWidth = 6;
  for (let i = 0; i < 4; i++) {
    x.strokeStyle = palette[Math.floor(r() * palette.length)];
    x.beginPath(); x.moveTo(r() * W, r() * H);
    x.bezierCurveTo(r() * W, r() * H, r() * W, r() * H, r() * W, r() * H);
    x.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.owned = true;
  return tex;
}

// Obraz w ramie z passe-partout.
export default {
  name: 'Obraz',
  order: 20,
  defaults: { width: 0.7, height: 0.5, depth: 0.03, elevation: 1.25 },
  build(g, { width: w, height: h, depth: d }) {
    const frame = mat(0x2a2420, { roughness: 0.5 }), f = Math.min(0.035, w * 0.08, h * 0.08);
    slab(g, frame, w, f, d, 0, h - f / 2, 0);
    slab(g, frame, w, f, d, 0, f / 2, 0);
    slab(g, frame, f, h - 2 * f, d, -w / 2 + f / 2, h / 2, 0);
    slab(g, frame, f, h - 2 * f, d, w / 2 - f / 2, h / 2, 0);
    slab(g, mat(0xf7f5f0, { roughness: 0.9 }), w - 2 * f, h - 2 * f, d * 0.5, 0, h / 2, 0);   // passe-partout
    const m = Math.min(w, h) * 0.08;
    const pw = w - 2 * f - 2 * m, ph = h - 2 * f - 2 * m;
    const art = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph),
      new THREE.MeshStandardMaterial({ map: painting(Math.round(w * 1000 + h * 7), pw / ph), roughness: 0.85 }));
    art.position.set(0, h / 2, d * 0.5 + 0.001);
    g.add(art);
  },
};
