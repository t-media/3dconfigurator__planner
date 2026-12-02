// Generator planów demo: hala magazynowa, warsztat, garaż podwójny (public/data/*.json).
// Kontrole: każdy obiekt leży w swojej strefie (wnętrze pomieszczenia), obiekty nie nachodzą na siebie
// (dywany pomijane), a przed drzwiami, bramami i przejściami jest wolne pole (po obu stronach ściany).
// Obrót: przód obiektu to +z – przy ścianie północnej 0°, południowej 180°, zachodniej 90°, wschodniej 270°.
// Wymiary obiektów – z komponentów (defaults w components/objects/<typ>/index.js), chyba że plan je nadpisuje.
// Uruchomienie: node tools/generate-demo-plans.mjs  (uuid generowane od nowa przy każdym uruchomieniu)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID as uuid } from 'crypto';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLEAR = 0.8;          // [m] wolne pole przed drzwiami / bramą

// ---------- wymiary komponentów ----------
const SIZES = {};
const objDir = path.join(ROOT, 'resources/js/viewer/components/objects');
for (const type of fs.readdirSync(objDir)) {
  const f = path.join(objDir, type, 'index.js');
  if (!fs.existsSync(f)) continue;
  const src = fs.readFileSync(f, 'utf8');
  const name = src.match(/name:\s*'([^']+)'/)?.[1];
  const d = src.match(/defaults:\s*\{\s*width:\s*([\d.]+),\s*height:\s*([\d.]+),\s*depth:\s*([\d.]+)/);
  if (name && d) SIZES[type] = { name, width: +d[1], height: +d[2], depth: +d[3] };
}
const OPENING_NAMES = {
  'door-interior': 'Drzwi', 'door-entrance': 'Drzwi wejściowe', 'garage-door': 'Brama', 'window-single': 'Okno',
  'window-double': 'Okno', 'window-panoramic': 'Okno', passage: 'Przejście',
};

function plan(name, { points, walls, rooms, openings, wallItems = [], objects, zones }) {
  const P = Object.fromEntries(points.map(([id, x, z]) => [id, { x, z }]));
  const W = {};
  const data = {
    name,
    points: points.map(([id, x, z]) => ({ id, x, z })),
    walls: walls.map(([key, a, b, t, h, label]) => {
      const w = { uuid: uuid(), name: label, points: [a, b], thickness: t, height: h, side: 'internal' };
      W[key] = { data: w, a: P[a], b: P[b], t };
      return w;
    }),
    rooms: rooms.map(([label, pts, floor]) => ({ uuid: uuid(), name: label, points: pts, floor })),
    dimensions: [],
    objects: [],
    openings: [],
    wallItems: wallItems.map(([wall, type, offset, side, elevation, width, height, depth, label]) => ({
      uuid: uuid(), type, name: label, wall: W[wall].data.uuid, offset, side, elevation, width, height, depth,
    })),
  };
  const counts = {};
  const label = (base) => { counts[base] = (counts[base] ?? 0) + 1; return `${base} ${counts[base]}`; };
  for (const [wall, type, offset, width, height, sill, lbl] of openings) {
    data.openings.push({
      uuid: uuid(), type, name: lbl ?? label(OPENING_NAMES[type]), wall: W[wall].data.uuid, offset, width, height,
      depth: type.startsWith('window') ? 0.09 : 0.1, sill,
    });
  }
  const boxes = [];
  for (const [type, x, z, rot = 0, zone, extra = {}] of objects) {
    const s = { ...SIZES[type], ...extra };
    if (!SIZES[type]) throw new Error(`nieznany typ ${type}`);
    data.objects.push({ uuid: uuid(), type, name: label(s.name), x, z, rotation: rot, width: s.width, height: s.height, depth: s.depth });
    const swap = rot % 180 !== 0;
    const w = swap ? s.depth : s.width, d = swap ? s.width : s.depth;
    boxes.push({ type, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, zone, flat: s.height < 0.05 });
  }
  // ---- kontrole
  let bad = 0;
  const overlap = (a, b, e = 0.01) => a.x0 < b.x1 - e && b.x0 < a.x1 - e && a.z0 < b.z1 - e && b.z0 < a.z1 - e;
  for (const b of boxes) {
    const zn = zones[b.zone];
    if (b.x0 < zn[0] || b.x1 > zn[1] || b.z0 < zn[2] || b.z1 > zn[3]) { bad++; console.log(name, 'POZA STREFĄ', b.type, b, zn); }
  }
  for (let i = 0; i < boxes.length; i++) for (let k = i + 1; k < boxes.length; k++) {
    if (!boxes[i].flat && !boxes[k].flat && overlap(boxes[i], boxes[k])) { bad++; console.log(name, 'KOLIZJA', boxes[i].type, boxes[k].type); }
  }
  for (const [wall, type, offset, width, height, sill] of openings) {
    if (sill > 0.05) continue;                                   // okna – bez wolnego pola
    const { a, b, t } = W[wall];
    const len = Math.hypot(b.x - a.x, b.z - a.z), u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
    const c = { x: a.x + u.x * offset, z: a.z + u.z * offset };
    const ax = Math.abs(u.x) > 0.5;                                 // ściana wzdłuż x (plany są prostokątne)
    const free = ax
      ? { x0: c.x - width / 2, x1: c.x + width / 2, z0: c.z - t - CLEAR, z1: c.z + t + CLEAR }
      : { x0: c.x - t - CLEAR, x1: c.x + t + CLEAR, z0: c.z - width / 2, z1: c.z + width / 2 };
    for (const bx of boxes) if (!bx.flat && overlap(free, bx)) { bad++; console.log(name, 'ZASTAWIONE PRZEJŚCIE', type, 'przez', bx.type); }
  }
  console.log(`${name}: ścian ${data.walls.length}, otworów ${data.openings.length}, obiektów ${data.objects.length}, problemy: ${bad}`);
  return data;
}

// ======================= HALA MAGAZYNOWA 30 × 20 m (wys. 7 m) + biuro i socjal =======================
const warehouse = plan('Hala magazynowa', {
  points: [['p1', 0, 0], ['p2', 30, 0], ['p3', 30, 15], ['p4', 30, 20], ['p5', 26, 20], ['p6', 22, 20], ['p7', 0, 20],
    ['p8', 22, 15], ['p9', 26, 15]],
  walls: [
    ['n', 'p1', 'p2', 0.3, 7.0, 'Północna (bramy)'], ['e1', 'p2', 'p3', 0.3, 7.0, 'Wschodnia – hala'],
    ['e2', 'p3', 'p4', 0.3, 7.0, 'Wschodnia – socjal'], ['s1', 'p4', 'p5', 0.3, 7.0, 'Południowa – socjal'],
    ['s2', 'p5', 'p6', 0.3, 7.0, 'Południowa – biuro'], ['s3', 'p6', 'p7', 0.3, 7.0, 'Południowa – hala'],
    ['w', 'p7', 'p1', 0.3, 7.0, 'Zachodnia'],
    ['i1', 'p8', 'p9', 0.12, 3.0, 'Hala | biuro'], ['i2', 'p9', 'p3', 0.12, 3.0, 'Hala | socjal'],
    ['i3', 'p8', 'p6', 0.12, 3.0, 'Biuro – ściana zachodnia'], ['i4', 'p9', 'p5', 0.12, 3.0, 'Biuro | socjal'],
  ],
  rooms: [
    ['Hala magazynowa', ['p1', 'p2', 'p3', 'p9', 'p8', 'p6', 'p7'], 'concrete-floor'],
    ['Biuro', ['p8', 'p9', 'p5', 'p6'], 'oak-grey-wide'],
    ['Socjal', ['p9', 'p3', 'p4', 'p5'], 'tile-white-gres'],
  ],
  openings: [
    ['n', 'garage-door', 21, 4.0, 4.5, 0, 'Brama załadunkowa 1'], ['n', 'garage-door', 26, 4.0, 4.5, 0, 'Brama załadunkowa 2'],
    ['s3', 'door-entrance', 10, 1.1, 2.1, 0, 'Wejście'],
    ['i1', 'door-interior', 2.0, 0.9, 2.05, 0, 'Drzwi do biura'], ['i2', 'door-interior', 2.0, 0.9, 2.05, 0, 'Drzwi do socjalu'],
    ['s2', 'window-double', 2.0, 1.5, 1.4, 0.9, 'Okno biura'], ['s1', 'window-double', 2.0, 1.5, 1.4, 0.9, 'Okno socjalu'],
    ...[4, 9, 14].map((o) => ['n', 'window-panoramic', o, 2.4, 1.2, 4.6]),
    ...[3.5, 7.5, 11.5].map((o) => ['e1', 'window-panoramic', o, 2.4, 1.2, 4.6]),
    ...[3, 8, 13, 17].map((o) => ['w', 'window-panoramic', o, 2.4, 1.2, 4.6]),
  ],
  wallItems: [
    // lico: 'left' / 'right' patrząc od pierwszego punktu ściany do drugiego (socjal leży na +z od i2, biuro na +x od i3)
    ['i2', 'tv', 2.0, 'left', 1.4, 1.0, 0.58, 0.06, 'Telewizor'],
    ['i3', 'picture', 2.5, 'right', 1.6, 0.8, 0.5, 0.03, 'Plan magazynu'],
  ],
  zones: { hall: [0.3, 29.7, 0.3, 19.7], office: [22.06, 25.94, 15.06, 19.7], social: [26.06, 29.7, 15.06, 19.7] },
  objects: [
    // regały paletowe 6 m: rząd przy ścianie północnej i dwa rzędy podwójne (plecami do siebie)
    ...[2.85, 5.55, 8.25, 10.95, 13.65, 16.35].flatMap((x) => [0.9, 4.9, 6.0, 10.0, 11.1].map((z, i) =>
      ['ws-pallet-rack', x, z, i % 2 ? 180 : 0, 'hall', { height: 6.0 }])),   // przód do alejki
    // regały przy ścianie wschodniej (obok bram)
    ...[4.0, 6.7, 9.4].map((z) => ['ws-pallet-rack', 29.1, z, 270, 'hall', { height: 6.0 }]),
    // strefa kompletacji i pakowania
    ...[3, 5, 7].map((x) => ['ws-workbench', x, 19.25, 180, 'hall']),
    ['ws-tool-trolley', 9.0, 18.4, 0, 'hall'],
    ...[13.5, 14.6, 15.7].map((z) => ['ws-shelf-rack', 0.6, z, 90, 'hall']),
    ['ws-cabinet', 0.6, 17.2, 90, 'hall'],
    // biuro
    ['table', 24.0, 18.9, 180, 'office'], ['chair', 24.0, 18.05, 0, 'office'], ['chair', 23.2, 18.05, 0, 'office'],
    ['ws-cabinet', 22.37, 16.6, 90, 'office'], ['ws-shelf-rack', 22.37, 18.6, 90, 'office'], ['plant', 25.5, 16.0, 0, 'office'],
    // socjal
    ['table', 27.9, 17.45, 0, 'social'], ['chair', 27.5, 16.7, 0, 'social'], ['chair', 28.3, 16.7, 0, 'social'],
    ['chair', 27.5, 18.2, 180, 'social'], ['chair', 28.3, 18.2, 180, 'social'],
    ['fridge', 29.35, 15.55, 270, 'social'], ['kitchen-cabinet', 29.4, 16.2, 270, 'social'],
    ['ws-clothing-locker', 26.33, 17.6, 90, 'social'], ['ws-clothing-locker', 26.33, 18.4, 90, 'social'],
    ['ws-compartment-locker', 26.33, 19.25, 90, 'social'],
  ],
});

// ======================= WARSZTAT 14 × 10 m (wys. 4 m) + magazynek i szatnia =======================
const workshop = plan('Warsztat', {
  points: [['p1', 0, 0], ['p2', 10, 0], ['p3', 14, 0], ['p4', 14, 5], ['p5', 14, 10], ['p6', 10, 10], ['p7', 0, 10], ['p8', 10, 5]],
  walls: [
    ['n1', 'p1', 'p2', 0.3, 4.0, 'Północna – warsztat'], ['n2', 'p2', 'p3', 0.3, 4.0, 'Północna – magazynek'],
    ['e1', 'p3', 'p4', 0.3, 4.0, 'Wschodnia – magazynek'], ['e2', 'p4', 'p5', 0.3, 4.0, 'Wschodnia – szatnia'],
    ['s2', 'p5', 'p6', 0.3, 4.0, 'Południowa – szatnia'], ['s1', 'p6', 'p7', 0.3, 4.0, 'Południowa (brama)'],
    ['w', 'p7', 'p1', 0.3, 4.0, 'Zachodnia'],
    ['i1', 'p2', 'p8', 0.12, 4.0, 'Warsztat | magazynek'], ['i2', 'p8', 'p6', 0.12, 4.0, 'Warsztat | szatnia'],
    ['i3', 'p8', 'p4', 0.12, 4.0, 'Magazynek | szatnia'],
  ],
  rooms: [
    ['Warsztat', ['p1', 'p2', 'p8', 'p6', 'p7'], 'concrete-floor'],
    ['Magazynek', ['p2', 'p3', 'p4', 'p8'], 'concrete-floor'],
    ['Szatnia', ['p8', 'p4', 'p5', 'p6'], 'tile-white-gres'],
  ],
  openings: [
    ['s1', 'garage-door', 5.0, 3.5, 3.2, 0, 'Brama wjazdowa'], ['s1', 'door-entrance', 8.6, 1.0, 2.1, 0, 'Wejście'],
    ['n1', 'window-double', 2.5, 1.5, 1.2, 1.4], ['n1', 'window-double', 7.5, 1.5, 1.2, 1.4],
    ['w', 'window-double', 8.5, 1.5, 1.2, 1.4],
    ['n2', 'window-single', 2.0, 0.9, 1.0, 1.6, 'Okno magazynku'],
    ['i1', 'door-interior', 3.5, 1.0, 2.05, 0, 'Drzwi do magazynku'], ['i2', 'door-interior', 1.2, 0.9, 2.05, 0, 'Drzwi do szatni'],
  ],
  wallItems: [['w', 'picture', 7.0, 'left', 1.6, 0.9, 0.6, 0.03, 'Tablica narzędziowa']],
  zones: { hall: [0.3, 9.94, 0.3, 9.7], store: [10.06, 13.7, 0.3, 4.94], locker: [10.06, 13.7, 5.06, 9.7] },
  objects: [
    // przy ścianie północnej przód (+z) do wnętrza – obrót 0°
    ['ws-workbench', 2.0, 0.72, 0, 'hall'], ['ws-workbench', 4.0, 0.72, 0, 'hall'],
    ['ws-cabinet', 6.0, 0.57, 0, 'hall'], ['ws-cabinet', 7.0, 0.57, 0, 'hall'],
    ['ws-tool-trolley', 2.2, 2.1, 0, 'hall'], ['ws-tool-trolley', 7.4, 4.4, 270, 'hall'],
    ['ws-pallet-rack', 0.9, 6.0, 90, 'hall', { height: 3.0 }], ['ws-shelf-rack', 0.6, 8.3, 90, 'hall'],
    ['ws-shelf-rack', 9.0, 9.4, 180, 'hall'],
    // magazynek
    ...[1.0, 2.1, 3.2].map((z) => ['ws-shelf-rack', 13.43, z, 270, 'store']),
    ['ws-pallet-rack', 11.6, 0.9, 0, 'store', { width: 2.4, height: 2.6 }],
    ['ws-cabinet', 10.37, 2.0, 90, 'store'],
    // szatnia
    ['ws-clothing-locker', 13.43, 5.8, 270, 'locker'], ['ws-clothing-locker', 13.43, 6.6, 270, 'locker'],
    ['ws-compartment-locker', 13.43, 7.45, 270, 'locker'],
    ['shower', 13.2, 9.2, 180, 'locker'], ['vanity-cabinet', 11.4, 9.43, 180, 'locker'],
  ],
});

// ======================= GARAŻ PODWÓJNY 7 × 7 m (wys. 2,8 m) =======================
const garage = plan('Garaż podwójny', {
  points: [['p1', 0, 0], ['p2', 7, 0], ['p3', 7, 7], ['p4', 0, 7]],
  walls: [
    ['n', 'p1', 'p2', 0.3, 2.8, 'Północna'], ['e', 'p2', 'p3', 0.3, 2.8, 'Wschodnia'],
    ['s', 'p3', 'p4', 0.3, 2.8, 'Południowa (bramy)'], ['w', 'p4', 'p1', 0.3, 2.8, 'Zachodnia'],
  ],
  rooms: [['Garaż', ['p1', 'p2', 'p3', 'p4'], 'concrete-floor']],
  openings: [
    ['s', 'garage-door', 1.75, 2.5, 2.125, 0, 'Brama 1'], ['s', 'garage-door', 5.25, 2.5, 2.125, 0, 'Brama 2'],
    ['w', 'door-interior', 6.0, 0.9, 2.05, 0, 'Drzwi do ogrodu'],
    ['w', 'window-double', 3.5, 1.2, 0.9, 1.3, 'Okno zachodnie'], ['e', 'window-double', 3.5, 1.2, 0.9, 1.3, 'Okno wschodnie'],
  ],
  wallItems: [['n', 'picture', 6.2, 'left', 1.5, 0.6, 0.45, 0.03, 'Kalendarz']],
  zones: { garage: [0.3, 6.7, 0.3, 6.7] },
  objects: [
    ['ws-workbench', 2.2, 0.72, 0, 'garage'], ['ws-shelf-rack', 3.8, 0.57, 0, 'garage'],
    ['ws-cabinet', 4.9, 0.57, 0, 'garage'], ['ws-tool-trolley', 6.0, 0.56, 0, 'garage'],
  ],
});

for (const [file, data] of [['warehouse.json', warehouse], ['workshop.json', workshop], ['garage-double.json', garage]]) {
  fs.writeFileSync(path.join(ROOT, 'public/data', file), JSON.stringify(data, null, 2) + '\n');
}
