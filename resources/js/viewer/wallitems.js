import * as THREE from 'three';
import { uuid } from './uuid';
import { getComponent } from './components/registry';
import { componentModel } from './components/models';
import { wallPath, segmentAt, faceRanges } from './openings';

// Obiekty na ścianie: telewizor, obraz, zasłona, firana… Rodzaje to komponenty: components/wall-items/<type>/index.js.
//
// Format danych:
//   wallItems: [{ uuid, type, name, wall, offset, side, elevation, width, height, depth }]
//     wall      – uuid ściany,
//     offset    – [m] odległość środka obiektu od pierwszego punktu ściany, wzdłuż ściany (jak w openings),
//     side      – lico ściany: 'left' / 'right' – po lewej / prawej patrząc od pierwszego punktu ściany do kolejnego,
//     elevation – [m] wysokość dolnej krawędzi obiektu nad podłogą,
//     width / height – [m] wymiary na ścianie, depth – [m] odsunięcie od lica (grubość obiektu).
// Brakujące wymiary – z komponentu (defaults). Obiekt mieści się w odcinku ściany i nie wystaje ponad ścianę.

const FALLBACK = { width: 1, height: 1, depth: 0.05, elevation: 1 };
const r4 = (v) => +v.toFixed(4);
const num = (v) => v !== null && v !== '' && v !== undefined && Number.isFinite(+v);

/** Wymiary i wysokość zawieszenia obiektu (z danych albo domyślne z komponentu). */
export function wallItemSize(item) {
  const d = { ...FALLBACK, ...getComponent('wallItem', item.type)?.defaults };
  return {
    width: +item.width || d.width,
    height: +item.height || d.height,
    depth: +item.depth || d.depth,
    elevation: num(item.elevation) ? Math.max(0, +item.elevation) : d.elevation,
  };
}

/** Rzut punktu p (x, z) na najbliższy odcinek ściany: { seg, t (wzdłuż odcinka), along (od początku ściany), n }. */
export function projectOnWall(data, wall, p) {
  let best = null;
  for (const seg of wallPath(data, wall)) {
    const t = THREE.MathUtils.clamp((p.x - seg.a.x) * seg.u.x + (p.z - seg.a.z) * seg.u.z, 0, seg.len);
    const d = Math.hypot(p.x - (seg.a.x + seg.u.x * t), p.z - (seg.a.z + seg.u.z * t));
    if (!best || d < best.d) best = { seg, t, d, along: seg.start + t, n: { x: -seg.u.z, z: seg.u.x } };
  }
  return best;
}

/** Nowy obiekt na ścianie `wall`, po stronie `side` (dodawany do data.wallItems): środek najdłuższego odcinka. */
export function createWallItem(data, type, wall, side = 'left', props = {}) {
  const c = getComponent('wallItem', type);
  if (!c) throw new Error(`[planner] nieznany typ obiektu na ścianie "${type}"`);
  const { width, height, depth, elevation } = { ...FALLBACK, ...c.defaults };
  const longest = wallPath(data, wall).sort((a, b) => b.len - a.len)[0];
  const item = {
    uuid: uuid(), type, name: c.name, wall: wall.uuid, offset: longest ? r4(longest.start + longest.len / 2) : 0,
    side, elevation, width, height, depth, ...props,
  };
  data.wallItems ??= [];
  data.wallItems.push(item);
  return item;
}

/**
 * Dopasowuje obiekty do ścian (usuwa obiekty ścian, których nie ma; poprawia offset i elevation, żeby obiekt
 * mieścił się na licu). Zwraca [{ data, wall, index, c, w, h, y0, depth }] – c wzdłuż odcinka od jego początku.
 */
export function resolveWallItems(data, walls, footprints) {
  const byUuid = new Map(walls.map((w) => [w.data.uuid, w]));
  const ranges = faceRanges(footprints);
  data.wallItems = (data.wallItems ?? []).filter((it) => it && byUuid.has(it.wall));
  const out = [];
  for (const item of data.wallItems) {
    item.uuid ??= uuid();
    if (item.side !== 'right') item.side = 'left';
    const wall = byUuid.get(item.wall);
    const path = wallPath(data, wall.data);
    if (!path.length) continue;
    const off = num(item.offset) ? +item.offset : path[0].len / 2;
    const seg = segmentAt(path, off);
    const range = ranges.get(`${wall.data.uuid}|${seg.index}`) ?? { lo: 0, hi: seg.len };
    const size = wallItemSize(item);
    const w = Math.min(size.width, range.hi - range.lo);
    if (w < 0.05) continue;
    const c = THREE.MathUtils.clamp(off - seg.start, range.lo + w / 2, range.hi - w / 2);
    item.offset = r4(seg.start + c);
    const h = Math.min(size.height, wall.height);
    const y0 = THREE.MathUtils.clamp(size.elevation, 0, wall.height - h);
    item.elevation = r4(y0);
    out.push({ data: item, wall, index: seg.index, c, w, h, y0, depth: size.depth });
  }
  return out;
}

/**
 * Modele obiektów na licach ścian. Układ modelu: x wzdłuż ściany, y od dolnej krawędzi, z od lica na zewnątrz.
 * Plik 3D komponentu jest dopasowany do width × height × depth i dosunięty tyłem do lica.
 */
export function buildWallItems(resolved, footprints, group, onModelLoad) {
  const segs = new Map();
  for (const f of footprints) for (const s of f.segments) segs.set(`${f.wall.data.uuid}|${s.index}`, s);
  const out = [];
  for (const r of resolved) {
    const seg = segs.get(`${r.wall.data.uuid}|${r.index}`);
    if (!seg) continue;
    const c = getComponent('wallItem', r.data.type);
    const size = { width: r.w, height: r.h, depth: r.depth };
    const model = componentModel(c, size, (g) => c?.build?.(g, size), onModelLoad);
    if (model.userData.fromFile) model.position.z = r.depth / 2;
    const g = new THREE.Group();
    g.add(model);
    const left = r.data.side !== 'right';
    const face = left ? seg.L : seg.R;                  // lico: lewe = L wzdłuż normal(u), prawe = R
    g.position.set(seg.a.x + seg.u.x * r.c + seg.n.x * face, r.y0, seg.a.z + seg.u.z * r.c + seg.n.z * face);
    // lokalne z (przód obiektu) -> na zewnątrz lica: +n po lewej, −n po prawej
    g.rotation.y = -Math.atan2(seg.u.z, seg.u.x) + (left ? 0 : Math.PI);
    g.userData.wallItem = r.data;
    g.userData.box = { width: r.w, height: r.h, depth: r.depth };
    group.add(g);
    out.push({ data: r.data, group: g });
  }
  return out;
}
