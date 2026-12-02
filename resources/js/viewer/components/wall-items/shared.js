import * as THREE from 'three';

// Wspólne bryły obiektów na ścianie.
// Układ modelu: x wzdłuż ściany (środek = 0), y w górę od dolnej krawędzi obiektu (0 = elevation nad podłogą),
// z od lica ściany (0) na zewnątrz ściany (depth).

export const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });

/** Prostopadłościan: x, y – środek; z0 – odległość tylnej ściany bryły od lica. */
export function slab(g, material, w, h, d, x, y, z0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z0 + d / 2);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  return m;
}

/**
 * Tkanina w fałdach zwisająca z karnisza: pas o szerokości w i wysokości h, fałdy wzdłuż x (amplituda amp).
 * Zwraca mesh (fałdy liczone w geometrii, normalne przeliczone).
 */
export function drape(w, h, amp, material, folds = Math.max(4, Math.round(w / 0.12))) {
  const geo = new THREE.PlaneGeometry(w, h, Math.max(16, folds * 8), 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const t = (x / w + 0.5) * folds * Math.PI * 2;
    const k = 0.75 + 0.25 * ((y / h) + 0.5);                // u góry fałdy trochę głębsze (marszczenie)
    pos.setZ(i, amp * (0.5 + 0.5 * Math.sin(t)) * k);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Karnisz: drążek z zakończeniami i dwoma wspornikami, nad tkaniną (y – oś drążka, z – odsunięcie od ściany). */
export function rod(g, w, y, z) {
  const metal = mat(0x2f2f2f, { metalness: 0.7, roughness: 0.35 });
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, w + 0.16, 12), metal);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, y, z);
  g.add(bar);
  for (const s of [-1, 1]) {
    const end = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), metal);
    end.position.set(s * (w / 2 + 0.08), y, z);
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.015, z), metal);
    bracket.position.set(s * (w / 2 - 0.02), y, z / 2);
    g.add(end, bracket);
  }
}
