// Operacje na danych planu (bez Three.js): dodawanie punktów, ścian, pomieszczeń, dociąganie.
import { DEFAULTS } from './plan';
import { uuid } from './uuid';

export { uuid } from './uuid';

const nextName = (list, prefix) => {
  let i = list.length + 1;
  const used = new Set(list.map((x) => x.name));
  while (used.has(`${prefix} ${i}`)) i++;
  return `${prefix} ${i}`;
};

/** Zaokrąglenie do kroku (siatka) albo do 1 cm; toFixed usuwa błędy typu 0.30000000000000004. */
export function snap(v, step) {
  return +(Math.round(v / step) * step).toFixed(4);
}

export function findPoint(data, id) {
  return (data.points ?? []).find((p) => String(p.id) === String(id)) ?? null;
}

export function addPoint(data, x, z) {
  data.points ??= [];
  const ids = new Set(data.points.map((p) => String(p.id)));
  let i = data.points.length + 1;
  while (ids.has(`p${i}`)) i++;
  const point = { id: `p${i}`, x, z };
  data.points.push(point);
  return point;
}

export function removePoint(data, id) {
  data.points = (data.points ?? []).filter((p) => String(p.id) !== String(id));
}

export function isPointUsed(data, id) {
  const has = (list) => (list ?? []).some((o) => (o.points ?? []).map(String).includes(String(id)));
  return has(data.walls) || has(data.rooms);
}

export function addWall(data, a, b, props = {}) {
  data.walls ??= [];
  const wall = {
    uuid: uuid(),
    name: nextName(data.walls, 'Ściana'),
    points: [String(a), String(b)],
    thickness: DEFAULTS.thickness,
    height: DEFAULTS.height,
    side: DEFAULTS.side,
    ...props,
  };
  data.walls.push(wall);
  return wall;
}

/**
 * Wstawia punkt w odcinek ściany (np. gdy nowa ściana zaczyna się/kończy na licu istniejącej).
 * Ściana z 2 punktów dzieli się na dwie ściany o tych samych parametrach, łamana dostaje nowy wierzchołek.
 */
export function splitWall(data, wallId, segIndex, x, z) {
  const wall = (data.walls ?? []).find((w) => w.uuid === wallId);
  if (!wall) return null;
  const p = addPoint(data, x, z);
  if (wall.points.length === 2) {
    const [a, b] = wall.points.map(String);
    const A = findPoint(data, a);
    const d = A ? Math.hypot(x - A.x, z - A.z) : 0;      // odległość punktu podziału od początku ściany
    wall.points = [a, p.id];
    const copy = { ...structuredClone(wall), uuid: uuid(), name: `${wall.name ?? 'Ściana'} (cz. 2)`, points: [p.id, b] };
    data.walls.splice(data.walls.indexOf(wall) + 1, 0, copy);
    // otwory i obiekty na ścianie za punktem podziału przechodzą do drugiej części (offset od jej początku)
    for (const op of [...(data.openings ?? []), ...(data.wallItems ?? [])]) {
      if (op.wall === wall.uuid && +op.offset > d) { op.wall = copy.uuid; op.offset = +(op.offset - d).toFixed(4); }
    }
  } else {
    wall.points.splice(segIndex + 1, 0, p.id);
  }
  return p.id;
}

/** Najwyższa ściana w każdym punkcie (na tej wysokości rysujemy uchwyty). */
export function pointHeights(data) {
  const h = new Map();
  for (const w of data.walls ?? []) {
    for (const id of w.points ?? []) {
      h.set(String(id), Math.max(h.get(String(id)) ?? 0, w.height ?? DEFAULTS.height));
    }
  }
  return h;
}

/**
 * Usuwa ścianę razem z jej otworami i obiektami na ścianie oraz punktami, których nie używa już żadna ściana.
 * Pomieszczenia i wymiary uzgadniają się przy przebudowie (rooms.js, syncDimensions).
 */
export function removeWall(data, wallId) {
  const wall = (data.walls ?? []).find((w) => w.uuid === wallId);
  if (!wall) return false;
  data.walls = data.walls.filter((w) => w !== wall);
  data.openings = (data.openings ?? []).filter((o) => o.wall !== wallId);
  data.wallItems = (data.wallItems ?? []).filter((o) => o.wall !== wallId);
  const used = new Set(data.walls.flatMap((w) => (w.points ?? []).map(String)));
  for (const id of wall.points.map(String)) if (!used.has(id)) removePoint(data, id);
  return true;
}
