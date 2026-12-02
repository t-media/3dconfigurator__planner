import * as THREE from 'three';
import { uuid } from './uuid';
import { getComponent } from './components/registry';
import { componentModel } from './components/models';

// Otwory w ścianach: drzwi, okna, przejścia. Rodzaje otworów to komponenty: components/openings/<type>/index.js.
//
// Format danych:
//   openings: [{ uuid, type, name, wall, offset, width, height, depth, sill }]
//     wall   – uuid ściany, w której jest otwór,
//     offset – [m] odległość środka otworu od pierwszego punktu ściany, mierzona wzdłuż ściany
//              (przy ścianie łamanej – wzdłuż kolejnych odcinków); otwór leży zawsze w jednym odcinku,
//     width / height – [m] szerokość i wysokość otworu, depth – [m] głębokość ramy / ościeżnicy,
//     sill – [m] wysokość dolnej krawędzi nad podłogą (parapet). Brakujące – z komponentu (defaults).
// Otwór dopasowuje się do ściany: nie wychodzi poza odcinek ani ponad ścianę (resolveOpenings).

export const OPENING_MARGIN = 0.05;   // [m] min. odstęp otworu od końca odcinka ściany
const MIN_WIDTH = 0.2;                // [m] węższy odcinek nie zmieści otworu
const TOP_GAP = 0.05;                 // [m] min. nadproże nad otworem
const r4 = (v) => +v.toFixed(4);

const FALLBACK = { width: 1, height: 2.1, depth: 0, sill: 0 };
const num = (v) => v !== null && v !== '' && v !== undefined && Number.isFinite(+v);

/** Wymiary otworu (z danych albo domyślne z komponentu). */
export function openingSize(op) {
  const d = { ...FALLBACK, ...getComponent('opening', op.type)?.defaults };
  return {
    width: +op.width || d.width,
    height: +op.height || d.height,
    depth: num(op.depth) ? Math.max(0, +op.depth) : d.depth,
    sill: num(op.sill) ? Math.max(0, +op.sill) : d.sill,
  };
}

/** Odcinki ściany z danych planu: [{ index, a, b, u, len, start }] (start = odległość od początku ściany). */
export function wallPath(data, wall) {
  const pts = new Map((data.points ?? []).map((p) => [String(p.id), { x: +p.x, z: +p.z }]));
  const out = [];
  let start = 0;
  const ids = wall?.points ?? [];
  for (let i = 0; i < ids.length - 1; i++) {
    const a = pts.get(String(ids[i])), b = pts.get(String(ids[i + 1]));
    if (!a || !b) continue;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1e-6) continue;
    out.push({ index: i, a, b, u: { x: (b.x - a.x) / len, z: (b.z - a.z) / len }, len, start });
    start += len;
  }
  return out;
}

/** Odcinek ścieżki, w którym leży punkt o odległości `offset` od początku ściany. */
export function segmentAt(path, offset) {
  return path.find((s) => offset <= s.start + s.len + 1e-9) ?? path.at(-1);
}

/**
 * Środek otworu tak, żeby cały zmieścił się w zakresie [lo, hi] odcinka (z marginesem);
 * bez zakresu – cały odcinek [0, len]. Za wąski zakres -> null.
 */
function clampCenter(seg, c, width, range = { lo: 0, hi: seg.len }) {
  const w = Math.min(width, range.hi - range.lo - 2 * OPENING_MARGIN);
  if (w < MIN_WIDTH) return null;
  return { c: THREE.MathUtils.clamp(c, range.lo + w / 2 + OPENING_MARGIN, range.hi - w / 2 - OPENING_MARGIN), w };
}

/**
 * Zakresy odcinków, w których mieszczą się otwory: część wspólna obu lic (bez narożników i styków ze ścianami),
 * Map('uuid ściany|index odcinka' -> { lo, hi }) – t mierzone wzdłuż odcinka od jego pierwszego punktu.
 */
export function faceRanges(footprints) {
  const out = new Map();
  for (const { wall, polygons, segments } of footprints) {
    segments.forEach((seg, k) => {
      const poly = polygons[k];
      const tOf = (p) => (p.x - seg.a.x) * seg.u.x + (p.z - seg.a.z) * seg.u.z;
      const offOf = (p) => (p.x - seg.a.x) * seg.n.x + (p.z - seg.a.z) * seg.n.z;
      const faces = { R: null, L: null };
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i], q = poly[(i + 1) % poly.length];
        for (const side of ['R', 'L']) {
          if (Math.abs(offOf(p) - seg[side]) > 1e-5 || Math.abs(offOf(q) - seg[side]) > 1e-5) continue;
          const f = faces[side] ?? { lo: Infinity, hi: -Infinity };
          faces[side] = { lo: Math.min(f.lo, tOf(p), tOf(q)), hi: Math.max(f.hi, tOf(p), tOf(q)) };
        }
      }
      const len = Math.hypot(seg.b.x - seg.a.x, seg.b.z - seg.a.z);
      const lo = Math.max(0, faces.R?.lo ?? 0, faces.L?.lo ?? 0);
      const hi = Math.min(len, faces.R?.hi ?? len, faces.L?.hi ?? len);
      out.set(`${wall.data.uuid}|${seg.index}`, { lo, hi });
    });
  }
  return out;
}

/**
 * Dopasowuje otwory do ścian. Usuwa otwory ścian, których nie ma; offset poprawia tak, żeby otwór
 * mieścił się w licach odcinka (np. po skróceniu ściany; nie wchodzi w narożnik). Zwraca listę otworów do zbudowania:
 * [{ data, wall, index, s, e, c, y0, y1 }] – s..e wzdłuż odcinka od jego pierwszego punktu, y0..y1 – wysokość.
 * footprints – obrysy ścian (computeWallFootprints).
 */
export function resolveOpenings(data, walls, footprints) {
  const byUuid = new Map(walls.map((w) => [w.data.uuid, w]));
  const ranges = faceRanges(footprints);
  data.openings = (data.openings ?? []).filter((op) => op && byUuid.has(op.wall));
  const out = [];
  for (const op of data.openings) {
    op.uuid ??= uuid();
    const wall = byUuid.get(op.wall);
    const path = wallPath(data, wall.data);
    if (!path.length) continue;
    const off = Number.isFinite(+op.offset) ? +op.offset : path[0].len / 2;
    const seg = segmentAt(path, off);
    const { width, height, sill } = openingSize(op);
    const fit = clampCenter(seg, off - seg.start, width, ranges.get(`${wall.data.uuid}|${seg.index}`));
    if (!fit) continue;
    op.offset = r4(seg.start + fit.c);
    const y0 = Math.min(sill, Math.max(0, wall.height - TOP_GAP - 0.1));
    const y1 = Math.min(y0 + height, wall.height - TOP_GAP);
    if (y1 - y0 < 0.1) continue;
    out.push({ data: op, wall, index: seg.index, c: fit.c, s: fit.c - fit.w / 2, e: fit.c + fit.w / 2, y0, y1 });
  }
  return out;
}

/** Otwory pogrupowane do wycięcia w ścianach: Map(uuid ściany -> Map(index odcinka -> [{ s, e, y0, y1 }])). */
export function openingCuts(resolved) {
  const cuts = new Map();
  for (const r of resolved) {
    const key = r.wall.data.uuid;
    if (!cuts.has(key)) cuts.set(key, new Map());
    const bySeg = cuts.get(key);
    if (!bySeg.has(r.index)) bySeg.set(r.index, []);
    bySeg.get(r.index).push({ s: r.s, e: r.e, y0: r.y0, y1: r.y1 });
  }
  return cuts;
}

/**
 * Położenie otworu na ścianie najbliżej punktu p (x, z): najbliższy odcinek, środek przesunięty o `grab`
 * (gdzie chwycono otwór względem jego środka), dociągnięty do kroku `step` i zmieszczony w odcinku.
 * Zwraca { offset } albo null (ściana bez odcinka, który zmieściłby otwór).
 */
export function placeOnWall(data, wall, p, width, step, grab = 0) {
  const path = wallPath(data, wall);
  let best = null;
  for (const seg of path) {
    const t = THREE.MathUtils.clamp((p.x - seg.a.x) * seg.u.x + (p.z - seg.a.z) * seg.u.z, 0, seg.len);
    const d = Math.hypot(p.x - (seg.a.x + seg.u.x * t), p.z - (seg.a.z + seg.u.z * t));
    if (clampCenter(seg, t, width) && (!best || d < best.d)) best = { seg, t, d };
  }
  if (!best) return null;
  const c = Math.round((best.t - grab) / step) * step;
  return { offset: r4(best.seg.start + clampCenter(best.seg, c, width).c) };
}

/**
 * Miejsce na nowy otwór w ścianie: najdłuższy odcinek, jak najbliżej jego środka,
 * bez nachodzenia na otwory, które już są w tym odcinku.
 */
export function freeOffset(data, wall, width) {
  const path = wallPath(data, wall).sort((a, b) => b.len - a.len);
  const taken = (data.openings ?? []).filter((o) => o.wall === wall.uuid).map((o) => {
    const w = openingSize(o).width;
    return [+o.offset - w / 2, +o.offset + w / 2];
  });
  for (const seg of path) {
    if (!clampCenter(seg, 0, width)) continue;
    for (let k = 0; k <= 40; k++) {
      const shift = Math.ceil(k / 2) * 0.1 * (k % 2 ? 1 : -1);   // 0, +0.1, −0.1, +0.2, ...
      const fit = clampCenter(seg, seg.len / 2 + shift, width);
      const s = seg.start + fit.c - fit.w / 2, e = seg.start + fit.c + fit.w / 2;
      if (!taken.some(([ts, te]) => s < te + 0.05 && e > ts - 0.05)) return r4(seg.start + fit.c);
    }
  }
  return path.length ? r4(path[0].start + path[0].len / 2) : null;
}

/** Nowy otwór z katalogu w ścianie `wall` (dodawany do data.openings). */
export function createOpening(data, type, wall, props = {}) {
  const c = getComponent('opening', type);
  if (!c) throw new Error(`[planner] nieznany typ otworu "${type}"`);
  const { width, height, depth, sill } = { ...FALLBACK, ...c.defaults };
  const op = {
    uuid: uuid(), type, name: c.name, wall: wall.uuid, offset: 0,
    width, height, depth, sill, ...props,
  };
  if (!('offset' in props)) op.offset = freeOffset(data, wall, op.width) ?? 0;
  data.openings ??= [];
  data.openings.push(op);
  return op;
}

/**
 * Model otworu w lokalnym układzie odcinka ściany: x wzdłuż ściany (środek otworu = 0),
 * y w górę (0 = podłoga), z wzdłuż normalnej odcinka (grubość ściany: z od R do L).
 * Model: plik 3D komponentu (dopasowany do szerokość × wysokość × głębokość, środek w grubości ściany)
 * albo domyślne bryły z build(). Dodatkowo niewidoczny prostopadłościan otworu do zaznaczania (działa też dla przejścia).
 */
export function buildOpeningModel(r, seg, onModelLoad) {
  const op = r.data;
  const c = getComponent('opening', op.type);
  const w = r.e - r.s, D = seg.L - seg.R, zc = (seg.L + seg.R) / 2;
  const { depth } = openingSize(op);
  const ctx = { width: w, height: r.y1 - r.y0, depth, y0: r.y0, y1: r.y1, zc, wallDepth: D };
  const g = new THREE.Group();
  const model = componentModel(c, { width: w, height: r.y1 - r.y0, depth: depth || D }, (m) => c?.build?.(m, ctx), onModelLoad);
  if (model.userData.fromFile) model.position.set(0, r.y0, zc);   // plik 3D: od parapetu, w środku grubości ściany
  g.add(model);

  const pick = new THREE.Mesh(new THREE.BoxGeometry(w, r.y1 - r.y0, D + 0.03),
    new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
  pick.position.set(0, (r.y0 + r.y1) / 2, zc);
  pick.userData.pick = true;
  g.add(pick);

  const A = seg.a;
  g.position.set(A.x + seg.u.x * r.c, 0, A.z + seg.u.z * r.c);
  g.rotation.y = -Math.atan2(seg.u.z, seg.u.x);       // lokalne x -> u, lokalne z -> normal(u)
  g.userData.opening = op;
  g.userData.box = { width: w, y0: r.y0, y1: r.y1, depth: D, zc };
  return g;
}

/** Buduje modele otworów (resolveOpenings) w grupie; footprints – do kierunku i grubości odcinków. */
export function buildOpenings(resolved, footprints, group, onModelLoad) {
  const segs = new Map();
  for (const f of footprints) for (const s of f.segments) segs.set(`${f.wall.data.uuid}|${s.index}`, s);
  const out = [];
  for (const r of resolved) {
    const seg = segs.get(`${r.wall.data.uuid}|${r.index}`);
    if (!seg) continue;
    const g = buildOpeningModel(r, seg, onModelLoad);
    group.add(g);
    out.push({ data: r.data, group: g });
  }
  return out;
}
