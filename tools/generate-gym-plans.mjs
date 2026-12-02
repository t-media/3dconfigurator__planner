// Generator planów siłowni (public/data/gym-medium.json, gym-large.json) z kontrolą kolizji urządzeń:
// każde urządzenie musi leżeć w swojej strefie (wnętrze pomieszczenia) i nie nachodzić na inne (dywany pomijane).
// Uruchomienie: node tools/generate-gym-plans.mjs  (uuid generowane od nowa przy każdym uruchomieniu)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID as uuid } from 'crypto';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SIZES = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/gym-equipment.json'))).map((s) => [s.type, s]));
const BASE = { wardrobe: [1.2, 2.1, 0.6], shower: [0.9, 2.0, 0.9], 'vanity-cabinet': [0.8, 0.85, 0.5], plant: [0.5, 1.2, 0.5],
  sofa: [2.0, 0.85, 0.9], armchair: [0.85, 0.9, 0.85], 'coffee-table': [1.0, 0.45, 0.55], 'kitchen-cabinet': [0.6, 0.9, 0.6], 'rug-medium': [2.0, 0.015, 1.4] };
const NAMES = { wardrobe: 'Szafka na ubrania', shower: 'Prysznic', 'vanity-cabinet': 'Umywalka', plant: 'Kwiat', sofa: 'Sofa',
  armchair: 'Fotel', 'coffee-table': 'Stolik', 'kitchen-cabinet': 'Lada recepcji', 'rug-medium': 'Wycieraczka' };

function plan(name, { points, walls, rooms, openings, wallItems = [], objects, zones }) {
  const P = Object.fromEntries(points.map(([id, x, z]) => [id, { id, x, z }]));
  const W = {};
  const data = {
    name,
    points: points.map(([id, x, z]) => ({ id, x, z })),
    walls: walls.map(([key, a, b, t, label]) => {
      const w = { uuid: uuid(), name: label, points: [a, b], thickness: t, height: 3.2, side: 'internal' };
      W[key] = w;
      return w;
    }),
    rooms: rooms.map(([label, pts, floor]) => ({ uuid: uuid(), name: label, points: pts, floor })),
    dimensions: [],
    objects: [],
    openings: openings.map(([wall, type, offset, width, height, sill, label]) => ({
      uuid: uuid(), type, name: label, wall: W[wall].uuid, offset, width, height, depth: type.startsWith('door') ? 0.1 : 0.09, sill,
    })),
    wallItems: wallItems.map(([wall, type, offset, side, elevation, width, height, depth, label]) => ({
      uuid: uuid(), type, name: label, wall: W[wall].uuid, offset, side, elevation, width, height, depth,
    })),
  };
  // obiekty: [typ, x, z, obrót, strefa]
  const boxes = [];
  const counts = {};
  for (const [type, x, z, rot = 0, zone] of objects) {
    const s = SIZES[type] ? [SIZES[type].width, SIZES[type].height, SIZES[type].depth] : BASE[type];
    if (!s) throw new Error(type);
    const nm = SIZES[type]?.name ?? NAMES[type];
    counts[nm] = (counts[nm] ?? 0) + 1;
    data.objects.push({ uuid: uuid(), type, name: `${nm} ${counts[nm]}`, x, z, rotation: rot, width: s[0], height: s[1], depth: s[2] });
    const swap = rot % 180 !== 0;
    const w = swap ? s[2] : s[0], d = swap ? s[0] : s[2];
    boxes.push({ type, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, zone, flat: s[1] < 0.05 });
  }
  // kontrola: w strefie (wnętrze pomieszczenia) i bez nachodzenia
  let bad = 0;
  for (const b of boxes) {
    const zn = zones[b.zone];
    if (b.x0 < zn[0] || b.x1 > zn[1] || b.z0 < zn[2] || b.z1 > zn[3]) { bad++; console.log(name, 'POZA', b.type, b, zn); }
  }
  for (let i = 0; i < boxes.length; i++) for (let k = i + 1; k < boxes.length; k++) {
    const a = boxes[i], b = boxes[k];
    if (a.flat || b.flat) continue;
    if (a.x0 < b.x1 - 0.01 && b.x0 < a.x1 - 0.01 && a.z0 < b.z1 - 0.01 && b.z0 < a.z1 - 0.01) { bad++; console.log(name, 'KOLIZJA', a.type, b.type); }
  }
  console.log(name, 'obiekty', data.objects.length, 'problemy', bad);
  return data;
}

// ---------- siłownia średnia: sala 11 × 9 m + dwie szatnie ----------
const medium = plan('Siłownia średnia', {
  points: [['p1', 0, 0], ['p2', 11, 0], ['p3', 14, 0], ['p4', 14, 4.5], ['p5', 14, 9], ['p6', 11, 9], ['p7', 0, 9], ['p8', 11, 4.5]],
  walls: [
    ['n1', 'p1', 'p2', 0.3, 'Północna – sala'], ['n2', 'p2', 'p3', 0.3, 'Północna – szatnia'],
    ['e1', 'p3', 'p4', 0.3, 'Wschodnia (1)'], ['e2', 'p4', 'p5', 0.3, 'Wschodnia (2)'],
    ['s2', 'p5', 'p6', 0.3, 'Południowa – szatnia'], ['s1', 'p6', 'p7', 0.3, 'Południowa – sala'], ['w', 'p7', 'p1', 0.3, 'Zachodnia'],
    ['i1', 'p2', 'p8', 0.12, 'Sala | szatnia 1'], ['i2', 'p8', 'p6', 0.12, 'Sala | szatnia 2'], ['i3', 'p8', 'p4', 0.12, 'Szatnia 1 | szatnia 2'],
  ],
  rooms: [
    ['Sala treningowa', ['p1', 'p2', 'p8', 'p6', 'p7'], 'rubber-gym'],
    ['Szatnia 1', ['p2', 'p3', 'p4', 'p8'], 'tile-white-gres'],
    ['Szatnia 2', ['p8', 'p4', 'p5', 'p6'], 'tile-white-gres'],
  ],
  openings: [
    ['n1', 'window-panoramic', 3.0, 2.4, 2.2, 0.4, 'Okno panoramiczne 1'], ['n1', 'window-panoramic', 6.0, 2.4, 2.2, 0.4, 'Okno panoramiczne 2'],
    ['n1', 'window-panoramic', 9.0, 2.4, 2.2, 0.4, 'Okno panoramiczne 3'],
    ['s1', 'door-entrance', 7.0, 1.2, 2.1, 0, 'Wejście'], ['s1', 'window-double', 2.0, 1.5, 1.4, 1.1, 'Okno'],
    ['i1', 'door-interior', 3.4, 0.9, 2.05, 0, 'Drzwi do szatni 1'], ['i2', 'door-interior', 1.2, 0.9, 2.05, 0, 'Drzwi do szatni 2'],
    ['e1', 'window-single', 2.25, 0.9, 1.0, 1.4, 'Okno szatni 1'], ['e2', 'window-single', 2.25, 0.9, 1.0, 1.4, 'Okno szatni 2'],
  ],
  wallItems: [
    ['s1', 'tv', 4.0, 'left', 1.8, 1.4, 0.8, 0.06, 'Telewizor'],
    ['w', 'picture', 2.0, 'left', 1.6, 1.2, 0.8, 0.03, 'Plakat'],
  ],
  zones: { hall: [0.3, 10.94, 0.3, 8.7], c1: [11.06, 13.7, 0.3, 4.44], c2: [11.06, 13.7, 4.56, 8.7] },
  objects: [
    // cardio pod oknami
    ['gym-treadmill', 1.0, 1.5, 0, 'hall'], ['gym-treadmill', 2.1, 1.5, 0, 'hall'], ['gym-treadmill', 3.2, 1.5, 0, 'hall'],
    ['gym-elliptical', 4.4, 1.1, 0, 'hall'], ['gym-exercise-bike', 5.5, 1.1, 0, 'hall'], ['gym-exercise-bike', 6.5, 1.1, 0, 'hall'],
    // maszyny wzdłuż ścianki szatni
    ['gym-lat-pulldown', 10.25, 1.2, 270, 'hall'], ['gym-pec-deck', 10.15, 3.0, 270, 'hall'], ['gym-leg-press', 9.45, 5.8, 0, 'hall'],
    ['gym-chest-press', 8.0, 1.4, 0, 'hall'],
    // wolne ciężary
    ['gym-bench-press', 3.0, 4.6, 0, 'hall'], ['gym-bench-incline', 6.0, 4.6, 0, 'hall'], ['gym-squat-rack', 1.6, 8.2, 0, 'hall'],
    ['gym-dumbbell-rack', 0.55, 5.6, 90, 'hall'], ['gym-plate-rack', 0.65, 4.2, 90, 'hall'], ['gym-bench', 2.0, 6.8, 90, 'hall'],
    ['gym-mats', 6.8, 7.6, 90, 'hall'], ['gym-mats', 6.8, 8.2, 90, 'hall'], ['plant', 10.6, 8.4, 0, 'hall'],
    // szatnie
    ['wardrobe', 11.7, 0.65, 0, 'c1'], ['wardrobe', 12.9, 0.65, 0, 'c1'], ['vanity-cabinet', 13.4, 3.6, 270, 'c1'],
    ['wardrobe', 12.0, 8.35, 180, 'c2'], ['shower', 13.2, 8.2, 180, 'c2'], ['vanity-cabinet', 13.4, 5.4, 270, 'c2'],
  ],
});

// ---------- siłownia duża: sala 24 × 16 m + szatnie i recepcja ----------
const large = plan('Siłownia duża', {
  points: [['p1', 0, 0], ['p2', 24, 0], ['p3', 30, 0], ['p4', 30, 5.5], ['p5', 30, 11], ['p6', 30, 16], ['p7', 24, 16], ['p8', 0, 16],
    ['p9', 24, 5.5], ['p10', 24, 11]],
  walls: [
    ['n1', 'p1', 'p2', 0.3, 'Północna – sala'], ['n2', 'p2', 'p3', 0.3, 'Północna – szatnia'],
    ['e1', 'p3', 'p4', 0.3, 'Wschodnia (1)'], ['e2', 'p4', 'p5', 0.3, 'Wschodnia (2)'], ['e3', 'p5', 'p6', 0.3, 'Wschodnia (3)'],
    ['s2', 'p6', 'p7', 0.3, 'Południowa – recepcja'], ['s1', 'p7', 'p8', 0.3, 'Południowa – sala'], ['w', 'p8', 'p1', 0.3, 'Zachodnia'],
    ['i1', 'p2', 'p9', 0.15, 'Sala | szatnia męska'], ['i2', 'p9', 'p10', 0.15, 'Sala | szatnia damska'], ['i3', 'p10', 'p7', 0.15, 'Sala | recepcja'],
    ['i4', 'p9', 'p4', 0.12, 'Szatnia męska | damska'], ['i5', 'p10', 'p5', 0.12, 'Szatnia damska | recepcja'],
  ],
  rooms: [
    ['Sala treningowa', ['p1', 'p2', 'p9', 'p10', 'p7', 'p8'], 'rubber-gym'],
    ['Szatnia męska', ['p2', 'p3', 'p4', 'p9'], 'tile-white-gres'],
    ['Szatnia damska', ['p9', 'p4', 'p5', 'p10'], 'tile-white-gres'],
    ['Recepcja', ['p10', 'p5', 'p6', 'p7'], 'tile-concrete'],
  ],
  openings: [
    ...[3, 7, 11, 15, 19].map((o, i) => ['n1', 'window-panoramic', o, 2.4, 2.4, 0.4, `Okno panoramiczne ${i + 1}`]),
    ['s1', 'window-double', 4.0, 1.5, 1.4, 1.2, 'Okno 1'], ['s1', 'window-double', 20.0, 1.5, 1.4, 1.2, 'Okno 2'],
    ['s2', 'door-entrance', 3.0, 1.4, 2.2, 0, 'Wejście główne'], ['e3', 'window-double', 2.5, 1.5, 1.4, 1.0, 'Okno recepcji'],
    ['i3', 'passage', 2.5, 1.6, 2.3, 0, 'Przejście z recepcji'],
    ['i1', 'door-interior', 4.2, 0.9, 2.05, 0, 'Drzwi do szatni męskiej'], ['i2', 'door-interior', 1.3, 0.9, 2.05, 0, 'Drzwi do szatni damskiej'],
    ['e1', 'window-single', 2.75, 0.9, 1.0, 1.5, 'Okno szatni męskiej'], ['e2', 'window-single', 2.75, 0.9, 1.0, 1.5, 'Okno szatni damskiej'],
  ],
  wallItems: [
    ['s1', 'tv', 8.0, 'left', 2.0, 1.6, 0.9, 0.06, 'Telewizor 1'], ['s1', 'tv', 16.0, 'left', 2.0, 1.6, 0.9, 0.06, 'Telewizor 2'],
    ['s2', 'picture', 4.5, 'left', 1.5, 1.0, 0.7, 0.03, 'Obraz'], ['w', 'picture', 8.0, 'left', 1.7, 1.6, 1.0, 0.03, 'Plakat'],
  ],
  zones: { hall: [0.3, 23.92, 0.3, 15.7], m: [24.08, 29.7, 0.3, 5.44], f: [24.08, 29.7, 5.56, 10.94], rec: [24.08, 29.7, 11.06, 15.7] },
  objects: [
    // cardio pod oknami (rząd przodem do okien)
    ...[1.0, 2.1, 3.2, 4.3, 5.4].map((x) => ['gym-treadmill', x, 1.5, 0, 'hall']),
    ['gym-elliptical', 6.6, 1.1, 0, 'hall'], ['gym-elliptical', 7.6, 1.1, 0, 'hall'],
    ['gym-exercise-bike', 8.6, 1.1, 0, 'hall'], ['gym-exercise-bike', 9.5, 1.1, 0, 'hall'], ['gym-exercise-bike', 10.4, 1.1, 0, 'hall'],
    // strefa maszyn
    ['gym-lat-pulldown', 12.5, 1.0, 0, 'hall'], ['gym-leg-curl', 14.2, 1.3, 0, 'hall'], ['gym-leg-extension', 15.6, 1.1, 0, 'hall'],
    ['gym-pec-deck', 17.4, 1.1, 0, 'hall'], ['gym-chest-press', 19.6, 1.3, 0, 'hall'], ['gym-calf-raise', 21.4, 1.2, 0, 'hall'],
    ['gym-leg-press', 19.0, 4.6, 0, 'hall'], ['gym-hack-squat', 21.0, 4.6, 0, 'hall'],
    ['gym-cable-crossover', 0.75, 8.0, 90, 'hall'],
    // wolne ciężary
    ['gym-bench-press', 5.0, 6.0, 0, 'hall'], ['gym-bench-press', 8.0, 6.0, 0, 'hall'],
    ['gym-bench-incline', 11.0, 6.0, 0, 'hall'], ['gym-bench-decline', 14.0, 6.0, 0, 'hall'],
    ['gym-squat-rack', 2.5, 15.2, 0, 'hall'], ['gym-squat-rack', 5.4, 15.2, 0, 'hall'],
    ...[9.0, 10.0, 12.0, 13.0].map((x) => ['gym-dumbbell-rack', x, 15.45, 0, 'hall']),
    ['gym-plate-rack', 7.5, 15.35, 0, 'hall'], ['gym-plate-rack', 14.5, 15.35, 0, 'hall'],
    ['gym-bench', 9.5, 13.4, 0, 'hall'], ['gym-bench', 12.5, 13.4, 0, 'hall'],
    ['gym-preacher-curl', 17.5, 9.0, 0, 'hall'],
    // strefa rozciągania
    ...[16.5, 17.2, 17.9, 18.6].map((x) => ['gym-mats', x, 13.5, 0, 'hall']),
    ['plant', 23.4, 15.2, 0, 'hall'], ['plant', 0.7, 15.2, 0, 'hall'],
    // szatnie
    ...[24.8, 26.0, 27.2].map((x) => ['wardrobe', x, 0.65, 0, 'm']), ['shower', 29.2, 0.8, 0, 'm'], ['vanity-cabinet', 29.4, 3.5, 270, 'm'],
    ...[24.8, 26.0, 27.2].map((x) => ['wardrobe', x, 10.6, 180, 'f']), ['shower', 29.2, 10.45, 180, 'f'], ['vanity-cabinet', 29.4, 7.0, 270, 'f'],
    // recepcja
    ['kitchen-cabinet', 26.5, 13.0, 180, 'rec'], ['kitchen-cabinet', 27.1, 13.0, 180, 'rec'], ['kitchen-cabinet', 27.7, 13.0, 180, 'rec'],
    ['sofa', 29.2, 13.6, 270, 'rec'], ['armchair', 25.2, 15.1, 180, 'rec'], ['plant', 24.5, 11.5, 0, 'rec'], ['rug-medium', 27.0, 14.8, 0, 'rec'],
  ],
});

fs.writeFileSync(path.join(ROOT, 'public/data/gym-medium.json'), JSON.stringify(medium, null, 2) + '\n');
fs.writeFileSync(path.join(ROOT, 'public/data/gym-large.json'), JSON.stringify(large, null, 2) + '\n');
