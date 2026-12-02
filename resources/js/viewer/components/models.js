import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

// Pliki 3D komponentów.
//
// W komponencie:  model: modelUrl                                  (import modelUrl from './model.glb')
//           albo: model: { url, fit: 'stretch' | 'contain', rotation: 90, format: 'glb' }
//   fit      – 'stretch' (domyślnie): model rozciągnięty dokładnie do width × height × depth,
//              'contain': skala jednakowa we wszystkich osiach, model mieści się w tych wymiarach,
//   rotation – [°] obrót modelu wokół osi pionowej przed dopasowaniem (gdy przód pliku nie patrzy w +z),
//   format   – gdy nie wynika z rozszerzenia adresu.
// Model jest wyśrodkowany w x i z, a jego spód leży na y = 0.
// Plik wczytuje się raz (pamięć podręczna); każde wystąpienie to kopia z własnymi materiałami
// (podświetlenie jednego obiektu nie zmienia innych), geometria jest współdzielona.

const cache = new Map();   // url -> { promise, template, failed }

const spec = (model) => (typeof model === 'string' ? { url: model } : model ?? null);

function formatOf(s) {
  return String(s.format ?? s.url.split(/[?#]/)[0].split('.').pop()).toLowerCase();
}

function load(s) {
  switch (formatOf(s)) {
    case 'glb':
    case 'gltf': return new GLTFLoader().loadAsync(s.url).then((g) => g.scene);
    case 'obj': return new OBJLoader().loadAsync(s.url);
    case 'fbx': return new FBXLoader().loadAsync(s.url);
    default: return Promise.reject(new Error(`nieobsługiwany format pliku 3D: ${s.url}`));
  }
}

/** Stan wczytywania pliku: { promise, template (gdy gotowy), failed }. */
export function loadModel(model) {
  const s = spec(model);
  let entry = cache.get(s.url);
  if (!entry) {
    entry = { template: null, failed: false };
    entry.promise = load(s)
      .then((obj) => { entry.template = obj; return obj; })
      .catch((err) => {
        entry.failed = true;
        console.warn(`[planner] nie udało się wczytać modelu ${s.url} – używam modelu domyślnego`, err);
        return null;
      });
    cache.set(s.url, entry);
  }
  return entry;
}

/** Kopia wczytanego modelu dopasowana do size = { width, height, depth }. */
function instantiate(template, s, size) {
  const root = template.clone(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
    o.userData.sharedGeometry = true;
  });
  root.rotation.y = THREE.MathUtils.degToRad(s.rotation ?? 0);

  const fit = new THREE.Group();
  fit.add(root);
  fit.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root, true);   // dokładnie, po wierzchołkach
  const sz = box.getSize(new THREE.Vector3()).max(new THREE.Vector3(1e-6, 1e-6, 1e-6));
  const c = box.getCenter(new THREE.Vector3());
  let k = new THREE.Vector3(size.width / sz.x, size.height / sz.y, size.depth / sz.z);
  if (s.fit === 'contain') k = new THREE.Vector3().setScalar(Math.min(k.x, k.y, k.z));
  fit.scale.copy(k);
  fit.position.set(-c.x * k.x, -box.min.y * k.y, -c.z * k.z);
  const out = new THREE.Group();
  out.add(fit);
  out.userData.fromFile = true;
  return out;
}

/**
 * Model komponentu o wymiarach size: plik 3D (gdy komponent go ma i jest już wczytany) albo domyślna
 * grupa brył (buildDefault(group)). Gdy plik dopiero się wczytuje, zwracany jest model domyślny,
 * a po wczytaniu wywoływane jest onLoad() – wtedy wystarczy zbudować model jeszcze raz.
 */
export function componentModel(component, size, buildDefault, onLoad) {
  if (component?.model) {
    const s = spec(component.model);
    const entry = loadModel(s);
    if (entry.template) return instantiate(entry.template, s, size);
    if (!entry.failed) entry.promise.then((t) => t && onLoad?.());
  }
  const group = new THREE.Group();
  buildDefault(group);
  return group;
}

/**
 * Zwalnia geometrie i materiały drzewa obiektów (bez współdzielonych geometrii wczytanych modeli).
 * Tekstury zwalniane tylko, gdy mają userData.owned (współdzielone – np. podłóg – zostają).
 */
export function disposeObject(root) {
  root.traverse((o) => {
    if (!o.userData.sharedGeometry) o.geometry?.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (m.map?.userData.owned) m.map.dispose();      // tekstury utworzone dla tego modelu (dywan, obraz)
      m.dispose();
    }
  });
}
