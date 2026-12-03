import * as THREE from 'three';

// ViewCube: sześcian z HTML (CSS 3D) obracany razem z kamerą – pokazuje, z której strony patrzymy,
// a kliknięcie ścianki ustawia kamerę w tej płaszczyźnie (onSelect('front' | 'back' | 'left' | 'right' | 'top')).
// Strony świata planu: przód = +z, prawo = +x, góra = +y. Dół – tylko do podglądu (nieaktywny).
// Pochylenie sześcianu jest ograniczone do CUBE_PITCH (obrót wokół pionu – dokładnie jak kamera), żeby górna
// i boczna ścianka zawsze były klikalne; strzałki pod sześcianem obracają widok o 90° (onSelect('rotate-left' | 'rotate-right')).
// Narożniki są ścięte: ścianki to ośmiokąty, a w narożnikach siedzą trójkąty prostopadłe do przekątnych sześcianu.
// Klik w górny narożnik – widok pod kątem (onSelect('top-front-right') itd.); dolne narożniki – nieaktywne.

export const VIEW_SIDES = {
  front: { label: 'Przód', dir: [0, 0, 1] },
  back: { label: 'Tył', dir: [0, 0, -1] },
  right: { label: 'Prawo', dir: [1, 0, 0] },
  left: { label: 'Lewo', dir: [-1, 0, 0] },
  top: { label: 'Góra', dir: [0, 1, 0] },
  bottom: { label: 'Dół', dir: [0, -1, 0], disabled: true },
};

const NAMES = { x: ['left', 'right'], y: ['bottom', 'top'], z: ['back', 'front'] };
const LABELS = { left: 'lewo', right: 'prawo', bottom: 'dół', top: 'góra', back: 'tył', front: 'przód' };

/** Narożniki: klucz 'top-front-right' itd., dir – przekątna (x, y, z) ∈ {±1}; dolne nieaktywne. */
export const VIEW_CORNERS = {};
for (const sy of [1, -1]) for (const sz of [1, -1]) for (const sx of [1, -1]) {
  const parts = [NAMES.y[(sy + 1) / 2], NAMES.z[(sz + 1) / 2], NAMES.x[(sx + 1) / 2]];
  VIEW_CORNERS[parts.join('-')] = {
    label: parts.map((p) => LABELS[p]).join(', '), dir: [sx, sy, sz], disabled: sy < 0,
  };
}

const CHAMFER = 0.2;                 // ścięcie narożnika – ułamek krawędzi sześcianu

// położenie ścianki w CSS (oś y w dół): normalna ścianki po obrocie = kierunek strony w świecie
const CUBE_PITCH = [0.35, 1.13];    // [rad] pokazywane pochylenie: min. ok. 20°, maks. ok. 65° od poziomu

const FACE_TRANSFORMS = {
  front: '',
  back: 'rotateY(180deg)',
  right: 'rotateY(90deg)',
  left: 'rotateY(-90deg)',
  top: 'rotateX(90deg)',
  bottom: 'rotateX(-90deg)',
};

/**
 * Tworzy ViewCube w kontenerze. Zwraca { element, update(camera), setVisible(on), dispose() }.
 * update – co klatkę: obrót sześcianu = obrót świata względem kamery (zmieniany tylko, gdy kamera się obróciła).
 */
export function createViewCube(container, onSelect, size = 74) {
  const root = document.createElement('div');
  root.className = 'planner-viewcube';
  root.style.setProperty('--cube', `${size}px`);
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'Widok kamery');
  const cube = document.createElement('div');
  cube.className = 'planner-viewcube-cube';
  root.append(cube);

  // ścianki: ośmiokąty (ścięte rogi)
  const cut = `${CHAMFER * 100}%`, rest = `${(1 - CHAMFER) * 100}%`;
  const octagon = `polygon(${cut} 0, ${rest} 0, 100% ${cut}, 100% ${rest}, ${rest} 100%, ${cut} 100%, 0 ${rest}, 0 ${cut})`;
  for (const [side, def] of Object.entries(VIEW_SIDES)) {
    const face = document.createElement(def.disabled ? 'div' : 'button');
    face.className = `planner-viewcube-face planner-viewcube-${side}`;
    face.textContent = def.label;
    face.style.transform = `${FACE_TRANSFORMS[side]} translateZ(calc(var(--cube) / 2))`;
    face.style.clipPath = octagon;
    if (def.disabled) {
      face.setAttribute('aria-hidden', 'true');
    } else {
      face.type = 'button';
      face.title = `Widok: ${def.label.toLowerCase()}`;
      face.addEventListener('click', () => onSelect(side));
      face.addEventListener('pointerdown', (e) => e.stopPropagation());
    }
    cube.append(face);
  }
  // narożniki: trójkąty o wierzchołkach w miejscach ścięć trzech schodzących się ścianek
  const h = size / 2, c = CHAMFER * size;
  const w = c * Math.SQRT2, th = (w * Math.sqrt(3)) / 2;            // trójkąt równoboczny: bok i wysokość [px]
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const [key, def] of Object.entries(VIEW_CORNERS)) {
    const [sx, sy, sz] = def.dir;
    // układ CSS sześcianu: środek w (0, 0, 0), y w dół – stąd −sy
    const k = v(sx * h, -sy * h, sz * h);
    let A = k.clone().add(v(-sx * c, 0, 0)), B = k.clone().add(v(0, sy * c, 0));
    const C = k.clone().add(v(0, 0, -sz * c));
    const n = v(sx, -sy, sz).normalize();
    // element: A = (0, th), B = (w, th), C = (w/2, 0); kolejność A/B tak, żeby przód elementu patrzył na zewnątrz
    if (B.clone().sub(A).cross(C.clone().sub(A.clone().add(B).multiplyScalar(0.5)).negate()).dot(n) < 0) [A, B] = [B, A];
    const ex = B.clone().sub(A).divideScalar(w);
    const ey = A.clone().add(B).multiplyScalar(0.5).sub(C).divideScalar(th);
    const P0 = A.clone().addScaledVector(ey, -th).add(v(h, h, 0));  // (0, 0) elementu; początek kontenera = lewy górny róg
    const mtx = [ex.x, ex.y, ex.z, 0, ey.x, ey.y, ey.z, 0, n.x, n.y, n.z, 0, P0.x, P0.y, P0.z, 1];
    const tri = document.createElement(def.disabled ? 'div' : 'button');
    tri.className = `planner-viewcube-corner${def.disabled ? ' is-disabled' : ''}`;
    Object.assign(tri.style, {
      width: `${w}px`, height: `${th}px`, transform: `matrix3d(${mtx.map((x) => +x.toFixed(5)).join(',')})`,
    });
    if (def.disabled) {
      tri.setAttribute('aria-hidden', 'true');
    } else {
      tri.type = 'button';
      tri.title = `Widok pod kątem: ${def.label}`;
      tri.setAttribute('aria-label', tri.title);
      tri.addEventListener('click', () => onSelect(key));
      tri.addEventListener('pointerdown', (e) => e.stopPropagation());
    }
    cube.append(tri);
  }

  const arrows = document.createElement('div');
  arrows.className = 'planner-viewcube-arrows';
  for (const [action, title, path] of [
    ['rotate-left', 'Obróć widok o 90° w lewo', 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3'],
    ['rotate-right', 'Obróć widok o 90° w prawo', 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3'],
  ]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
    b.addEventListener('click', () => onSelect(action));
    arrows.append(b);
  }
  root.append(arrows);
  container.append(root);

  const m = new THREE.Matrix4();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const q = new THREE.Quaternion();
  let last = '';
  return {
    element: root,
    update(camera) {
      // obrót kamery: kierunek (wokół pionu) bez zmian, pochylenie ograniczone do CUBE_PITCH
      euler.setFromQuaternion(camera.quaternion, 'YXZ');
      euler.x = -THREE.MathUtils.clamp(-euler.x, CUBE_PITCH[0], CUBE_PITCH[1]);
      euler.z = 0;
      // rotacja widoku (świat -> kamera = odwrotność obrotu kamery) w układzie CSS (y w dół): F·R·F, F = diag(1, −1, 1)
      m.makeRotationFromQuaternion(q.setFromEuler(euler)).invert();
      const e = m.elements;
      const out = new Array(16);
      for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++) {
        const flip = row < 3 && col < 3 && (row === 1) !== (col === 1);
        out[col * 4 + row] = flip ? -e[col * 4 + row] : e[col * 4 + row];
      }
      const t = `translateZ(calc(var(--cube) * -1.2)) matrix3d(${out.map((v) => +v.toFixed(5)).join(',')})`;
      if (t !== last) { cube.style.transform = t; last = t; }
    },
    setVisible(on) { root.hidden = !on; },
    dispose() { root.remove(); },
  };
}
