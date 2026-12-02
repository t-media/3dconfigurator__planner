// Wykrywanie pomieszczeń: każdy obszar zamknięty ścianami (ściana graniczna grafu ścian) = pomieszczenie.
// Czysta matematyka na {x, z} – bez Three.js.
import { uuid } from './uuid';

const MIN_AREA = 0.05;   // [m²] mniejsze "pomieszczenia" to artefakty (np. dwie ściany w tym samym miejscu)

/** Pole ze znakiem: > 0, gdy obrys idzie w stronę rosnącego atan2(z, x) (wnętrze po lewej). */
export function signedArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    a += p.x * q.z - q.x * p.z;
  }
  return a / 2;
}

export function pointInPolygon(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.z > p.z) !== (b.z > p.z) && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

/** Punkt na pewno wewnątrz wielokąta o dodatnim polu: środek krawędzi przesunięty lekko w lewo. */
function interiorPoint(poly) {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1e-6) continue;
    const e = Math.min(0.05, len / 4);
    const p = { x: (a.x + b.x) / 2 - ((b.z - a.z) / len) * e, z: (a.z + b.z) / 2 + ((b.x - a.x) / len) * e };
    if (pointInPolygon(p, poly)) return p;
  }
  return poly[0];
}

/** Usuwa "kolce" – ściany wolnostojące wchodzące do pomieszczenia (… a, b, a … -> … a …). */
function removeSpikes(ids) {
  let changed = true;
  while (changed && ids.length >= 3) {
    changed = false;
    for (let i = 0; i < ids.length; i++) {
      const prev = ids[(i - 1 + ids.length) % ids.length];
      const next = ids[(i + 1) % ids.length];
      if (prev === next || ids[i] === next) {
        // usuwamy wierzchołek i (czubek kolca) oraz powtórzony po nim punkt
        const drop = new Set([i, (i + 1) % ids.length]);
        ids = ids.filter((_, k) => !drop.has(k));
        changed = true;
        break;
      }
    }
  }
  return ids;
}

/**
 * Ściany grafu planarnego: krawędzie = odcinki ścian, węzły = punkty.
 * Dla każdej skierowanej krawędzi u→v idziemy dalej krawędzią v→w, która w v jest pierwsza
 * zgodnie z ruchem wskazówek zegara od v→u. Każda pętla to jedna ściana grafu; pętle o dodatnim
 * polu to pomieszczenia, o ujemnym – obrys zewnętrzny fragmentu planu.
 */
function faces(points, walls) {
  const adj = new Map();                                // id -> [{ to, angle }]
  const link = (a, b) => {
    if (a.id === b.id) return;
    const list = adj.get(a.id) ?? [];
    if (list.some((e) => e.to === b.id)) return;        // ta sama krawędź z dwóch ścian
    list.push({ to: b.id, angle: Math.atan2(b.z - a.z, b.x - a.x) });
    adj.set(a.id, list);
  };
  for (const w of walls) {
    for (let i = 0; i < w.points.length - 1; i++) {
      link(w.points[i], w.points[i + 1]);
      link(w.points[i + 1], w.points[i]);
    }
  }
  for (const list of adj.values()) list.sort((a, b) => a.angle - b.angle);

  const visited = new Set();
  const out = [];
  for (const [from, list] of adj) {
    for (const e of list) {
      const start = `${from}>${e.to}`;
      if (visited.has(start)) continue;
      const loop = [];
      let u = from, v = e.to, guard = 0;
      while (!visited.has(`${u}>${v}`) && guard++ < 10000) {
        visited.add(`${u}>${v}`);
        loop.push(u);
        const nbrs = adj.get(v);
        const back = Math.atan2(points.get(u).z - points.get(v).z, points.get(u).x - points.get(v).x);
        // największy kąt mniejszy od kierunku powrotu (z zawinięciem)
        let next = null;
        for (const c of nbrs) if (c.angle < back - 1e-9) next = c;
        next ??= nbrs[nbrs.length - 1];
        u = v;
        v = next.to;
      }
      out.push(loop);
    }
  }
  return out;
}

/**
 * Pomieszczenia z obrysu ścian. Dane z data.rooms (uuid, nazwa) przypisujemy po zbiorze punktów,
 * a gdy pomieszczenie zostało podzielone/zmienione – po położeniu (zawiera punkt wnętrza).
 * Zwraca [{ data: { uuid, name, points }, polygon, holes: [polygon] }].
 */
export function detectRooms(points, walls, stored = []) {
  const loops = faces(points, walls).map((ids) => {
    ids = removeSpikes(ids);
    const polygon = ids.map((id) => points.get(id));
    return { ids, polygon, area: ids.length >= 3 ? signedArea(polygon) : 0 };
  });

  const rooms = loops.filter((l) => l.area > MIN_AREA);
  const outlines = loops.filter((l) => l.area < -MIN_AREA);

  // Obrys zewnętrzny osobnego fragmentu planu leżący wewnątrz pomieszczenia -> otwór w jego podłodze
  for (const r of rooms) r.holes = [];
  for (const o of outlines) {
    const p = interiorPoint([...o.polygon].reverse());
    const host = rooms
      .filter((r) => !r.ids.some((id) => o.ids.includes(id)) && pointInPolygon(p, r.polygon))
      .sort((a, b) => a.area - b.area)[0];
    host?.holes.push(o.polygon);
  }

  // dopasowanie do zapisanych pomieszczeń
  const storedPolys = stored.map((r) => ({
    r, key: [...new Set((r.points ?? []).map(String))].sort().join('|'),
    polygon: (r.points ?? []).map((id) => points.get(String(id))).filter(Boolean),
  }));
  const used = new Set();
  const names = new Set(stored.map((r) => r.name));
  let n = 1;
  const freshName = () => { while (names.has(`Pomieszczenie ${n}`)) n++; names.add(`Pomieszczenie ${n}`); return `Pomieszczenie ${n}`; };

  const result = rooms.map((room) => ({ ...room, match: null }));
  for (const room of result) {                          // 1) ten sam obrys
    const key = [...new Set(room.ids)].sort().join('|');
    const s = storedPolys.find((s) => !used.has(s) && s.key === key);
    if (s) { room.match = s.r; used.add(s); }
  }
  for (const room of result) {                          // 2) pomieszczenie podzielone / przebudowane
    if (room.match) continue;
    const p = interiorPoint(room.polygon);
    const s = storedPolys.find((s) => !used.has(s) && s.polygon.length >= 3 && pointInPolygon(p, s.polygon));
    if (s) { room.match = s.r; used.add(s); }
  }

  return result.map((room) => ({
    data: {
      ...(room.match ?? {}),
      uuid: room.match?.uuid ?? uuid(),
      name: room.match?.name ?? freshName(),
      points: room.ids,
    },
    polygon: room.polygon,
    holes: room.holes,
  }));
}
