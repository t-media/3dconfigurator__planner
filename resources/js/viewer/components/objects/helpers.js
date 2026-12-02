import * as THREE from 'three';

// Pomocnicze funkcje do budowy domyślnych modeli obiektów (z prostopadłościanów).
// Układ modelu: x – szerokość, z – głębokość (przód = +z), y – wysokość (0 = podłoga), środek w (0, 0).

export const WOOD = 0x9b6b43;
export const WOOD_LIGHT = 0xc9a77c;
export const DARK = 0x3b3b3b;

export const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra });

/** Prostopadłościan o podstawie na wysokości y (a nie środku). */
export function box(group, w, h, d, x, y, z, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

/** Cztery nogi w narożnikach (z wcięciem). */
export function legs(group, w, d, h, size, inset, material) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(group, size, h, size, sx * (w / 2 - inset - size / 2), 0, sz * (d / 2 - inset - size / 2), material);
  }
}

export function bed(g, { width: w, depth: d, height: h }, pillows) {
  const wood = mat(WOOD_LIGHT), sheet = mat(0xf4f1ea), duvet = mat(0x9fb8c9), pillow = mat(0xffffff);
  const frameH = 0.3;
  box(g, w, frameH, d, 0, 0, 0, wood);
  box(g, w, h, 0.06, 0, 0, -d / 2 + 0.03, wood);                          // wezgłowie
  box(g, w - 0.06, 0.2, d - 0.1, 0, frameH, 0.02, sheet);                 // materac
  box(g, w - 0.02, 0.06, d * 0.62, 0, frameH + 0.2, d / 2 - d * 0.31 - 0.02, duvet);
  const pw = (w - 0.2) / pillows;
  for (let i = 0; i < pillows; i++) {
    box(g, pw - 0.06, 0.1, 0.38, -(w - 0.2) / 2 + pw * (i + 0.5), frameH + 0.2, -d / 2 + 0.3, pillow);
  }
}

export function table(g, { width: w, depth: d, height: h }, legSize) {
  const wood = mat(WOOD), top = 0.04;
  box(g, w, top, d, 0, h - top, 0, wood);
  legs(g, w, d, h - top, legSize, 0.04, wood);
}

/**
 * Dywan: cienka płyta z teksturą (obwódka, tło, wzór) – canvas, bez plików.
 * colors: { field, border, accent }, pattern: 'border' | 'stripes' | 'diamond'
 */
export function rug(g, { width: w, depth: d, height: h }, { field, border, accent, pattern = 'border', seed = 1 }) {
  const px = 512, py = Math.max(64, Math.round(512 * d / w));
  const c = document.createElement('canvas');
  c.width = px; c.height = py;
  const x = c.getContext('2d');
  let s = seed;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  x.fillStyle = border; x.fillRect(0, 0, px, py);
  const b = Math.round(Math.min(px, py) * 0.07);
  x.fillStyle = field; x.fillRect(b, b, px - 2 * b, py - 2 * b);
  x.strokeStyle = accent; x.lineWidth = Math.max(2, b * 0.25);
  x.strokeRect(b * 0.5, b * 0.5, px - b, py - b);
  x.fillStyle = accent; x.strokeStyle = accent;
  if (pattern === 'stripes') {
    for (let i = 0; i < 9; i++) {
      x.globalAlpha = 0.35 + r() * 0.4;
      x.fillRect(b, b + (py - 2 * b) * (i + 0.3) / 9, px - 2 * b, (py - 2 * b) / 30 * (1 + r() * 2));
    }
  } else if (pattern === 'diamond') {
    const cx = px / 2, cy = py / 2, rx = (px - 2 * b) * 0.32, ry = (py - 2 * b) * 0.32;
    for (const k of [1, 0.7, 0.4]) {
      x.globalAlpha = 0.9;
      x.lineWidth = Math.max(2, b * 0.3);
      x.beginPath(); x.moveTo(cx - rx * k, cy); x.lineTo(cx, cy - ry * k); x.lineTo(cx + rx * k, cy); x.lineTo(cx, cy + ry * k);
      x.closePath(); x.stroke();
    }
  } else {
    x.globalAlpha = 0.8; x.lineWidth = Math.max(2, b * 0.35);
    x.strokeRect(b * 2, b * 2, px - 4 * b, py - 4 * b);
  }
  x.globalAlpha = 1;
  // włókna: drobny szum jasności
  for (let i = 0; i < 9000; i++) {
    x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.05)';
    x.fillRect(r() * px, r() * py, 1.5, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.userData.owned = true;
  const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
  const side = mat(new THREE.Color(border).getHex(), { roughness: 1 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [side, side, top, side, side, side]);
  m.position.y = h / 2 + 0.004;           // tuż nad podłogą (podłoga leży na y = 0.005)
  m.receiveShadow = true;
  g.add(m);
}

/** Korpus szafki kuchennej: cokół, korpus, front(y) z uchwytami. Zwraca wysokość korpusu (bez blatu). */
export function cabinetBody(g, { width: w, depth: d, height: h }, { top = 0.04, fronts = 1, drawers = 0, color = 0xf3f1ec } = {}) {
  const body = mat(color, { roughness: 0.5 }), plinth = mat(0x3d3d3d), handle = mat(0xb9bdc1, { metalness: 0.8, roughness: 0.3 });
  const ph = 0.1, bh = h - ph - top;
  box(g, w - 0.02, ph, d - 0.08, 0, 0, -0.04, plinth);
  box(g, w, bh, d - 0.02, 0, ph, -0.01, body);
  const fz = d / 2 - 0.01;
  const gap = 0.004;
  if (drawers) {
    const dh = bh / drawers;
    for (let i = 0; i < drawers; i++) {
      box(g, w - 2 * gap, dh - 2 * gap, 0.018, 0, ph + i * dh + gap, fz, body);
      box(g, Math.min(0.3, w * 0.5), 0.014, 0.02, 0, ph + (i + 1) * dh - 0.06, fz + 0.019, handle);
    }
  } else {
    const fw = w / fronts;
    for (let i = 0; i < fronts; i++) {
      box(g, fw - 2 * gap, bh - 2 * gap, 0.018, -w / 2 + fw * (i + 0.5), ph + gap, fz, body);
      const hx = -w / 2 + fw * (i + 0.5) + (i % 2 ? -1 : 1) * (fw / 2 - 0.05);
      box(g, 0.014, 0.16, 0.02, hx, ph + bh - 0.22, fz + 0.019, handle);
    }
  }
  return ph + bh;
}

/** Zastępcza bryła modelu z pliku 3D (widoczna, dopóki plik się wczytuje albo gdy się nie wczyta). */
export function placeholder(g, { width: w, depth: d, height: h }, color = 0x6b7078) {
  const m = mat(color, { transparent: true, opacity: 0.35, depthWrite: false });
  box(g, w, h, d, 0, 0, 0, m).castShadow = false;
}

// ---------- warsztat ----------
export const STEEL_GREY = 0xc9ccce;     // RAL 7035
export const STEEL_BLUE = 0x2f5e9e;     // RAL 5010
export const STEEL_RED = 0xb8322a;
export const steel = (color) => mat(color, { roughness: 0.45, metalness: 0.35 });

/** Szczeliny wentylacyjne (ciemne paski) na froncie drzwiczek: x – środek, y0 – dół pierwszej, z – lico frontu. */
export function vents(g, x, y0, z, n = 4, w = 0.12) {
  const dark = mat(0x2b2d30, { roughness: 0.8 });
  for (let i = 0; i < n; i++) box(g, w, 0.008, 0.004, x, y0 + i * 0.022, z, dark);
}

/** Zamek / numerek na drzwiczkach. */
export function lockPlate(g, x, y, z) {
  box(g, 0.022, 0.022, 0.008, x, y, z, mat(0xd8dadc, { metalness: 0.8, roughness: 0.25 }));
}

/** Kółko wózka: obudowa + koło. */
export function caster(g, x, z, r = 0.04) {
  const dark = mat(0x222222, { roughness: 0.6 });
  box(g, 0.05, 0.03, 0.05, x, 2 * r, z, steel(0x888c90));
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.03, 16), dark);
  wheel.rotation.z = Math.PI / 2;
  wheel.position.set(x, r, z);
  wheel.castShadow = true;
  g.add(wheel);
}

/** Karton (pudełko) na półce. */
export function carton(g, w, h, d, x, y, z, color = 0xb98b55) {
  box(g, w, h, d, x, y, z, mat(color, { roughness: 0.95 }));
  box(g, w * 1.002, 0.012, d * 0.2, x, y + h - 0.006, z, mat(0xd8c7a5, { roughness: 0.9 }));    // taśma
}
