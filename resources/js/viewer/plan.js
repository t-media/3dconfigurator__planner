// Geometria planu: z punktów i ścian liczy obrysy (footprinty) ścian w rzucie z góry.
// Czysta matematyka na {x, z} – bez Three.js, więc łatwo ją testować i przenieść.
//
// Format danych:
//   points: [{ id, x, z }]                                   [m]
//   walls:  [{ uuid, name, points: [id, id, ...], thickness, height, side }]
//   rooms:  [{ uuid, name, points: [id, id, id, ...] }]      (wyliczane z obrysu ścian – patrz rooms.js;
//                                                             zapisane służą tylko do zachowania uuid i nazw)
//
// Linia przez punkty ściany to jej linia odniesienia (lico). Grubość odkładana jest:
//   side: "internal" – do wnętrza pomieszczenia (domyślnie)
//         "external" – na zewnątrz

import { detectRooms, pointInPolygon } from './rooms';

export const SIDE_INTERNAL = 'internal';
export const SIDE_EXTERNAL = 'external';
export const SIDES = [SIDE_INTERNAL, SIDE_EXTERNAL];

export const DEFAULTS = { thickness: 0.2, height: 2.7, side: SIDE_INTERNAL };
const MITER_LIMIT = 6;          // maks. odległość narożnika od punktu, w grubościach ściany
const ANGLE_EPS = 0.02;         // [rad] tolerancja "ściany w jednej linii"
const DIST_EPS = 1e-6;

// ---------- wektory 2D (x, z) ----------
const add = (a, b) => ({ x: a.x + b.x, z: a.z + b.z });
const sub = (a, b) => ({ x: a.x - b.x, z: a.z - b.z });
const mul = (a, s) => ({ x: a.x * s, z: a.z * s });
const cross = (a, b) => a.x * b.z - a.z * b.x;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const normal = (u) => ({ x: -u.z, z: u.x });   // obrót o +90° (w stronę rosnącego atan2(z, x))

/** Przecięcie prostych p1 + u1·s oraz p2 + u2·t; null, gdy równoległe. */
function intersect(p1, u1, p2, u2) {
  const c = cross(u1, u2);
  if (Math.abs(c) < 1e-9) return null;
  return add(p1, mul(u1, cross(sub(p2, p1), u2) / c));
}

// ---------- odczyt danych ----------
/** Zamienia identyfikatory punktów na współrzędne; błędne elementy pomija z ostrzeżeniem. */
export function resolvePlan(data) {
  const points = new Map();
  for (const p of data.points ?? []) points.set(String(p.id), { id: String(p.id), x: +p.x, z: +p.z });

  const lookup = (ids, label) => {
    if (!Array.isArray(ids)) { console.warn(`[planner] ${label}: brak tablicy points`); return null; }
    const out = [];
    for (const id of ids) {
      const p = points.get(String(id));
      if (!p) { console.warn(`[planner] ${label}: nieznany punkt "${id}"`); return null; }
      out.push(p);
    }
    return out;
  };

  const walls = [];
  for (const w of data.walls ?? []) {
    const pts = lookup(w.points, `ściana ${w.name ?? w.uuid}`);
    if (!pts || pts.length < 2) continue;
    walls.push({
      data: w,
      points: pts,
      thickness: w.thickness ?? DEFAULTS.thickness,
      height: w.height ?? DEFAULTS.height,
      side: SIDES.includes(w.side) ? w.side : DEFAULTS.side,
    });
  }
  // pomieszczenia = obszary zamknięte ścianami (każdy ma własną podłogę)
  const rooms = detectRooms(points, walls, data.rooms ?? []);
  return { points, rooms, walls };
}

// ---------- strona "wewnętrzna" ściany ----------
/**
 * +1, gdy wnętrze leży po lewej stronie kierunku a→b (wzdłuż normal(u)), −1 gdy po prawej.
 * Wnętrze = strona, po której jest pomieszczenie. Gdy pomieszczenia są po obu stronach
 * (ścianka działowa) albo po żadnej – strona zwrócona do środka całego planu.
 */
function interiorSign(a, b, u, rooms, centroid) {
  const n = normal(u);
  const mid = mul(add(a, b), 0.5);
  const e = 0.02;
  const left = add(mid, mul(n, e));
  const right = add(mid, mul(n, -e));
  const inRoom = (p) => rooms.some((r) => pointInPolygon(p, r.polygon) && !r.holes.some((h) => pointInPolygon(p, h)));
  const inL = inRoom(left);
  const inR = inRoom(right);
  if (inL !== inR) return inL ? 1 : -1;
  const toCenter = sub(centroid, mid);
  return toCenter.x * n.x + toCenter.z * n.z >= 0 ? 1 : -1;
}

/** Zasięg ściany w poprzek: od R do L wzdłuż normal(a→b). Jedno z nich to 0 (linia odniesienia). */
function offsets(side, t, inner) {
  const dir = side === SIDE_EXTERNAL ? -inner : inner;
  return dir > 0 ? { L: t, R: 0 } : { L: 0, R: -t };
}

// ---------- obrysy ścian ----------
/**
 * Zwraca [{ wall, height, polygons: [[{x,z}, ...], ...], segments: [{ index, a, b, u, n, L, R }] }]
 * (index – numer odcinka w wall.points: od points[index] do points[index + 1])
 * – po jednym wielokącie i odcinku na każdy odcinek ściany.
 *
 * W każdym punkcie zbiegają się końce odcinków. Sortujemy je po kącie i dla każdej pary
 * sąsiadów liczymy przecięcie lica jednego z licem drugiego (miter join).
 *  - 1 ściana:  koniec prostopadły,
 *  - 2 ściany:  dwa narożniki z przecięć – ściany stykają się bez szczeliny,
 *  - 3 i więcej: jeśli dwie ściany biegną w jednej linii (z takimi samymi licami), ta para przechodzi
 *    przez węzeł z prostopadłym cięciem, a pozostałe dochodzą do jej lica (T, krzyżówka);
 *    w przeciwnym razie końce schodzą się wachlarzem do samego punktu.
 */
export function computeWallFootprints(plan) {
  const { points, rooms, walls } = plan;

  const all = [...points.values()];
  const centroid = all.length
    ? mul(all.reduce((s, p) => add(s, p), { x: 0, z: 0 }), 1 / all.length)
    : { x: 0, z: 0 };

  // odcinki ścian
  const segments = [];
  for (const wall of walls) {
    for (let i = 0; i < wall.points.length - 1; i++) {
      const a = wall.points[i], b = wall.points[i + 1];
      const len = dist(a, b);
      if (len < DIST_EPS) continue;
      const u = mul(sub(b, a), 1 / len);
      const { L, R } = offsets(wall.side, wall.thickness, interiorSign(a, b, u, rooms, centroid));
      segments.push({ wall, index: i, a, b, u, L, R, ends: {} });
    }
  }

  // końce odcinków zgrupowane po punktach; kierunek "wychodzący" z węzła
  const nodes = new Map();
  for (const seg of segments) {
    for (const end of ['a', 'b']) {
      const P = seg[end];
      const out = end === 'a'
        ? { u: seg.u, L: seg.L, R: seg.R }
        : { u: mul(seg.u, -1), L: -seg.R, R: -seg.L };   // odwrócony kierunek: lewo↔prawo
      out.seg = seg;
      out.end = end;
      out.n = normal(out.u);
      out.angle = Math.atan2(out.u.z, out.u.x);
      if (!nodes.has(P.id)) nodes.set(P.id, { P, items: [] });
      nodes.get(P.id).items.push(out);
    }
  }

  for (const { P, items } of nodes.values()) solveNode(P, items);

  // wielokąt odcinka: prawy bok a→b, koniec b, lewy bok, koniec a
  const byWall = new Map();
  for (const seg of segments) {
    const A = seg.ends.a, B = seg.ends.b;
    const poly = clean([A.right, B.left, B.x, B.right, A.left, A.x]);
    if (poly.length < 3) continue;
    if (!byWall.has(seg.wall)) byWall.set(seg.wall, { polygons: [], segments: [] });
    const entry = byWall.get(seg.wall);
    entry.polygons.push(poly);
    // odcinek dla wymiarowania: linia odniesienia a→b i zasięg grubości [R, L] wzdłuż normal(u)
    entry.segments.push({ index: seg.index, a: seg.a, b: seg.b, u: seg.u, n: normal(seg.u), L: seg.L, R: seg.R });
  }
  return walls
    .filter((w) => byWall.has(w))
    .map((wall) => ({ wall, height: wall.height, ...byWall.get(wall) }));
}

/** Narożniki końców ścian zbiegających się w punkcie P (wynik w item.seg.ends[item.end]). */
function solveNode(P, items) {
  const face = (it, off) => add(P, mul(it.n, off));
  const square = (it) => ({ left: face(it, it.L), right: face(it, it.R), x: null });

  if (items.length === 1) {
    items[0].seg.ends[items[0].end] = square(items[0]);
    return;
  }

  items.sort((a, b) => a.angle - b.angle);
  const res = items.map(() => ({ left: null, right: null, x: null }));

  // lewe lico ściany i spotyka prawe lico kolejnej (przeciwnie do ruchu wskazówek) ściany j
  for (let k = 0; k < items.length; k++) {
    const i = items[k], j = items[(k + 1) % items.length];
    const c = intersect(face(i, i.L), i.u, face(j, j.R), j.u);
    const limit = MITER_LIMIT * Math.max(i.L - i.R, j.L - j.R);
    if (c && dist(c, P) <= limit) {
      res[k].left = c;
      res[(k + 1) % items.length].right = c;
    } else {
      // równoległe (przedłużenie) albo zbyt ostry kąt – cięcie prostopadłe
      res[k].left = face(i, i.L);
      res[(k + 1) % items.length].right = face(j, j.R);
    }
  }

  if (items.length >= 3) {
    const through = findThroughPair(items);
    if (through) {
      const [ti, tk] = through;
      const main = items[ti];
      for (let k = 0; k < items.length; k++) {
        if (k === ti || k === tk) { res[k] = square(items[k]); continue; }
        // pozostałe ściany dochodzą do lica ściany przechodzącej – po swojej stronie
        res[k].x = cross(main.u, items[k].u) > 0 ? face(main, main.L) : face(main, main.R);
      }
    } else {
      for (const r of res) r.x = P;
    }
  }

  items.forEach((it, k) => { it.seg.ends[it.end] = res[k]; });
}

/** Para ścian w jednej linii, o zgodnych licach (najgrubsza, jeśli jest ich kilka). */
function findThroughPair(items) {
  let best = null, bestT = -1;
  for (let i = 0; i < items.length; i++) {
    for (let k = i + 1; k < items.length; k++) {
      const a = items[i], b = items[k];
      const opposite = Math.abs(Math.abs(a.angle - b.angle) - Math.PI) < ANGLE_EPS;
      // kierunki przeciwne -> normalne też, więc lewe lico a = prawe lico b z minusem
      const sameFaces = Math.abs(a.L + b.R) < 1e-4 && Math.abs(a.R + b.L) < 1e-4;
      const t = a.L - a.R + b.L - b.R;
      if (opposite && sameFaces && t > bestT) { best = [i, k]; bestT = t; }
    }
  }
  return best;
}

/** Usuwa puste i powtórzone wierzchołki (także pierwszy = ostatni). */
function clean(pts) {
  const out = [];
  for (const p of pts) {
    if (!p) continue;
    if (out.length && dist(out[out.length - 1], p) < DIST_EPS) continue;
    out.push(p);
  }
  while (out.length > 1 && dist(out[0], out[out.length - 1]) < DIST_EPS) out.pop();
  return out;
}
