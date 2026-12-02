import * as THREE from 'three';
import { signedArea } from './rooms';

const toShapePts = (poly) => poly.map((p) => new THREE.Vector2(p.x, -p.z));

/** Pole podłogi pomieszczenia [m²] (bez otworów). */
export function roomArea({ polygon, holes = [] }) {
  return Math.abs(signedArea(polygon)) - holes.reduce((s, h) => s + Math.abs(signedArea(h)), 0);
}

/**
 * Podłoga dla każdego pomieszczenia (plan.rooms z resolvePlan – obszary zamknięte ścianami).
 * Fragment planu stojący wewnątrz pomieszczenia jest w jego podłodze otworem (holes),
 * żeby podłogi się nie nakładały. materialFor(roomData, index) – materiał podłogi pomieszczenia.
 */
export function buildFloors(rooms, group, materialFor) {
  rooms.forEach((room, i) => {
    const { data, polygon, holes = [] } = room;
    const shape = new THREE.Shape(toShapePts(polygon));
    for (const h of holes) shape.holes.push(new THREE.Path(toShapePts(h)));
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);

    // deski / płytki układane wzdłuż dłuższego boku pomieszczenia (UV = metry; zamiana u↔v obraca o 90°)
    const xs = polygon.map((p) => p.x), zs = polygon.map((p) => p.z);
    if (Math.max(...zs) - Math.min(...zs) > Math.max(...xs) - Math.min(...xs)) {
      const uv = geo.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getY(k), uv.getX(k));
    }

    const mesh = new THREE.Mesh(geo, materialFor(data, i));
    mesh.position.y = 0.005;
    mesh.receiveShadow = true;
    mesh.userData.room = data;
    mesh.userData.area = roomArea(room);
    group.add(mesh);
  });
}

/**
 * Materiał podłogi z komponentu (components/floors). detail – pełna faktura: height map, szorstkość
 * i lakier / połysk wg component.finish; bez niej – sam kolor tekstury (szybciej).
 */
export function floorMaterial(component, textures, detail) {
  const f = component.finish ?? {};
  if (!detail) return new THREE.MeshStandardMaterial({ map: textures.map, roughness: 0.85, side: THREE.DoubleSide });
  return new THREE.MeshPhysicalMaterial({
    map: textures.map,
    bumpMap: textures.bumpMap ?? null, bumpScale: f.bumpScale ?? 0.8,
    normalMap: textures.normalMap ?? null,
    roughnessMap: textures.roughnessMap ?? null, roughness: f.roughness ?? 1,
    clearcoat: f.clearcoat ?? 0, clearcoatRoughness: f.clearcoatRoughness ?? 0.3,
    side: THREE.DoubleSide,
  });
}

/** Podłoga bez materiału: lekko różne odcienie – sąsiednie pomieszczenia są rozróżnialne. */
export function tintMaterial(i) {
  const color = new THREE.Color().setHSL(0.08 + (i % 5) * 0.012, 0.42, 0.62 + (i % 3) * 0.03);
  return new THREE.MeshStandardMaterial({ color, roughness: 0.8, side: THREE.DoubleSide });
}
