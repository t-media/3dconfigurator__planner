import * as THREE from 'three';

// Wspólne bryły drzwi i okien (domyślne modele otworów).
// Układ modelu otworu: x wzdłuż ściany (środek otworu = 0), y w górę (0 = podłoga),
// z w poprzek ściany (środek grubości ściany = ctx.zc).
// ctx = { width, height, depth, y0, y1, zc, wallDepth } – width × (y1 − y0) to światło otworu,
// depth – głębokość ramy / ościeżnicy z komponentu, wallDepth – grubość ściany.

export const materials = () => ({
  frame: new THREE.MeshStandardMaterial({ color: 0xf2f2ef, roughness: 0.45 }),
  glass: new THREE.MeshStandardMaterial({
    color: 0xcfe4ef, roughness: 0.05, metalness: 0.25, transparent: true, opacity: 0.28, depthWrite: false,
  }),
  leaf: new THREE.MeshStandardMaterial({ color: 0xece6db, roughness: 0.55 }),
  entrance: new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.5, metalness: 0.1 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xc4c8cc, roughness: 0.3, metalness: 0.85 }),
});

/** Prostopadłościan wg środka. */
export function box(group, material, w, h, d, x, y, z, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

/** Prostokątna rama z profilu f w płaszczyźnie XY (x: −w/2..w/2, y: y0..y1), głębokość d w z. */
export function frameRing(g, mat, w, y0, y1, f, d, z, bottom = true) {
  const h = y1 - y0;
  box(g, mat, f, h, d, -w / 2 + f / 2, y0 + h / 2, z);
  box(g, mat, f, h, d, w / 2 - f / 2, y0 + h / 2, z);
  box(g, mat, w - 2 * f, f, d, 0, y1 - f / 2, z);
  if (bottom) box(g, mat, w - 2 * f, f, d, 0, y0 + f / 2, z);
}

/**
 * Drzwi: ościeżnica na całą grubość ściany (co najmniej depth), skrzydło, klamki z obu stron.
 * opts: { entrance – drzwi wejściowe (grubsze, ciemne skrzydło, pochwyt), leafColor }
 */
export function buildDoor(g, ctx, { entrance = false, leafColor = null } = {}) {
  const m = materials();
  if (leafColor != null) (entrance ? m.entrance : m.leaf).color.set(leafColor);
  const { width: w, y0, y1, zc } = ctx;
  const h = y1 - y0, f = 0.05;
  frameRing(g, m.frame, w, y0, y1, f, Math.max(ctx.depth, ctx.wallDepth + 0.02), zc, false);
  const t = entrance ? 0.07 : 0.04;
  const lw = w - 2 * f - 0.006, lh = h - f - 0.008;
  box(g, entrance ? m.entrance : m.leaf, lw, lh, t, 0, y0 + lh / 2, zc);
  const hx = lw / 2 - 0.08;
  for (const s of [1, -1]) {
    if (entrance) {
      box(g, m.metal, 0.025, 0.6, 0.025, hx, y0 + 1.05, zc + s * (t / 2 + 0.035));
      box(g, m.metal, 0.02, 0.02, 0.035, hx, y0 + 0.8, zc + s * (t / 2 + 0.018));
      box(g, m.metal, 0.02, 0.02, 0.035, hx, y0 + 1.3, zc + s * (t / 2 + 0.018));
    } else {
      box(g, m.metal, 0.035, 0.07, 0.01, hx, y0 + 1.0, zc + s * (t / 2 + 0.005));
      box(g, m.metal, 0.12, 0.018, 0.018, hx - 0.05, y0 + 1.02, zc + s * (t / 2 + 0.022));
    }
  }
}

/**
 * Okno: rama (głębokość depth, nie więcej niż grubość ściany), skrzydła z szybami i klamkami.
 * opts: { panes – liczba skrzydeł, slim – smukłe profile, kick – [m] wysokość dolnej, pełnej płyty }
 */
export function buildWindow(g, ctx, { panes = 1, slim = false, kick = 0 } = {}) {
  const m = materials();
  const { width: w, y0, y1, zc } = ctx;
  const f = slim ? 0.05 : 0.07;                       // profil ramy
  const sash = slim ? 0.035 : 0.05;                   // profil skrzydła
  const d = Math.min(ctx.depth, ctx.wallDepth);
  frameRing(g, m.frame, w, y0, y1, f, d, zc);
  let gy0 = y0 + f;
  if (kick) {
    box(g, m.frame, w - 2 * f, kick, d * 0.7, 0, y0 + f + kick / 2, zc);
    gy0 = y0 + f + kick;
  }
  const gy1 = y1 - f;
  const inner = w - 2 * f;
  const mull = panes > 1 ? f : 0;
  const pw = (inner - mull * (panes - 1)) / panes;
  for (let i = 0; i < panes; i++) {
    const x0 = -inner / 2 + i * (pw + mull);
    if (i > 0) box(g, m.frame, mull, gy1 - gy0, d, x0 - mull / 2, (gy0 + gy1) / 2, zc);   // słupek
    const sg = new THREE.Group();
    sg.position.x = x0 + pw / 2;
    frameRing(sg, m.frame, pw, gy0, gy1, sash, d * 0.8, zc);
    const glass = box(sg, m.glass, pw - 2 * sash, gy1 - gy0 - 2 * sash, 0.012, 0, (gy0 + gy1) / 2, zc, false);
    glass.renderOrder = 1;
    if (!slim || i === panes - 1) {
      const hx = (i % 2 ? -1 : 1) * (pw / 2 - sash / 2);
      const hy = Math.min(gy0 + (gy1 - gy0) * 0.5, y0 + 1.1);
      for (const s of [1, -1]) box(sg, m.metal, 0.018, 0.11, 0.02, hx, hy, zc + s * (d * 0.4 + 0.012));
    }
    g.add(sg);
  }
}
