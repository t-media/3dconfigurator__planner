import * as THREE from 'three';
import { uuid } from './uuid';
import { getComponent } from './components/registry';
import { componentModel } from './components/models';
import { box, mat } from './components/objects/helpers';

// Obiekty (meble) na planie. Rodzaje obiektów to komponenty: components/objects/<type>/index.js.
//
// Format danych:
//   objects: [{ uuid, type, name, x, z, rotation, width, depth, height }]
//     x, z      [m]  – środek obiektu w rzucie (na gruncie)
//     rotation  [°]  – obrót wokół osi pionowej, przeciwnie do ruchu wskazówek zegara patrząc z góry
//     width     [m]  – wymiar wzdłuż lokalnej osi X, depth – wzdłuż lokalnej osi Z (przód = +Z), height – wysokość
// Wymiary są opcjonalne – brakujące biorą się z komponentu (defaults).
//
// Model: plik 3D komponentu (gdy jest zdefiniowany) albo domyślna grupa brył z build(), skalowane do wymiarów.

/** Wymiary obiektu: z danych albo domyślne z komponentu. */
export function objectSize(obj) {
  const d = getComponent('object', obj.type)?.defaults ?? {};
  return { width: +obj.width || d.width || 1, depth: +obj.depth || d.depth || 1, height: +obj.height || d.height || 1 };
}

/** Nowy obiekt danego typu (dane, bez Three.js). */
export function createObject(data, type, x, z) {
  const c = getComponent('object', type);
  if (!c) throw new Error(`[planner] nieznany typ obiektu "${type}"`);
  data.objects ??= [];
  const used = new Set(data.objects.map((o) => o.name));
  let i = data.objects.filter((o) => o.type === type).length + 1;
  while (used.has(`${c.name} ${i}`)) i++;
  const { width, height, depth } = c.defaults;
  const obj = { uuid: uuid(), type, name: `${c.name} ${i}`, x, z, rotation: 0, width, depth, height };
  data.objects.push(obj);
  return obj;
}

/** Ustawia położenie i obrót grupy według danych. */
export function placeObject(group, obj) {
  group.position.set(+obj.x || 0, 0, +obj.z || 0);
  group.rotation.set(0, THREE.MathUtils.degToRad(+obj.rotation || 0), 0);
}

/**
 * Buduje model obiektu (THREE.Group, userData.object = dane).
 * onModelLoad – wywoływane, gdy plik 3D komponentu wczytał się po zbudowaniu (trzeba zbudować model jeszcze raz).
 */
export function buildObject(obj, onModelLoad) {
  const size = objectSize(obj);
  const c = getComponent('object', obj.type);
  const model = componentModel(c, size, (g) => {
    if (c?.build) c.build(g, size);
    else box(g, size.width, size.height, size.depth, 0, 0, 0, mat(0xbbbbbb));   // nieznany typ – zwykły blok
  }, onModelLoad);
  const group = new THREE.Group();
  group.add(model);
  group.userData.object = obj;
  placeObject(group, obj);
  return group;
}
