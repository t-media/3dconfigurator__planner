// Dzieli resources/models/Rigged_Gym_Equipment.glb na osobne urządzenia – po jednym model.glb na komponent
// w resources/js/viewer/components/objects/gym-<typ>/ (część wspólna: przypisanie części, środek, tekstury JPEG 1024 px).
//
// Uruchomienie (narzędzia nie są w package.json – potrzebne tylko do ponownego podziału):
//   npm i --no-save @gltf-transform/core @gltf-transform/functions sharp
//   node tools/split-gym-equipment.mjs [--dry]      (--dry – tylko wypisuje przypisanie części)
// Wymiary urządzeń trafiają do tools/gym-equipment.json (z niego korzysta tools/generate-gym-plans.mjs).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { NodeIO } from '@gltf-transform/core';
import { prune, dedup, textureCompress, cloneDocument } from '@gltf-transform/functions';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'resources/models/Rigged_Gym_Equipment.glb');
const OUT = path.join(ROOT, 'resources/js/viewer/components/objects');
const DRY = process.argv.includes('--dry');

export const GROUPS = [
  ['gym-treadmill', 'Bieżnia', ['running_machine']],
  ['gym-elliptical', 'Orbitrek', ['elliptical*']],
  ['gym-exercise-bike', 'Rower stacjonarny', ['exercise_bike*', 'exercise_handlebars', 'exercise_seat']],
  ['gym-bench', 'Ławka regulowana', ['bench', 'bench_back', 'bench_seat', 'bench_piston', 'bench_piston_01', 'bench_piston_support', 'bench_piston_support_01']],
  ['gym-bench-press', 'Ławka do wyciskania', ['bench_press', 'bench_press_back']],
  ['gym-bench-incline', 'Ławka skośna dodatnia', ['inclined_bench_press*', 'bench_piston_support_base', 'bench_piston_up']],
  ['gym-bench-decline', 'Ławka skośna ujemna', ['declined_bench_press*']],
  ['gym-lat-pulldown', 'Wyciąg górny', ['pulldown_machine*']],
  ['gym-leg-curl', 'Maszyna do uginania nóg', ['leg_curl_machine*']],
  ['gym-pec-deck', 'Butterfly', ['peck_deck*']],
  ['gym-squat-rack', 'Klatka do przysiadów', ['squat_cage']],
  ['gym-chest-press', 'Maszyna do wyciskania', ['chest_press_machine*']],
  ['gym-leg-press', 'Suwnica do nóg', ['leg_press_machine*']],
  ['gym-hack-squat', 'Hack przysiad', ['hack_squat_machine*']],
  ['gym-cable-crossover', 'Brama (crossover)', ['crossover*']],
  ['gym-leg-extension', 'Maszyna do prostowania nóg', ['leg_extension_machine*']],
  ['gym-calf-raise', 'Maszyna do łydek', ['calf_machine*']],
  ['gym-dumbbell-rack', 'Stojak z hantlami', ['weight_rack', 'dumbbell*']],
  ['gym-plate-rack', 'Stojak na talerze', ['circular_weight_rack']],
  ['gym-preacher-curl', 'Modlitewnik z gryfem', ['easel_stand', 'curl_rod']],
  ['gym-mats', 'Maty do ćwiczeń', ['mat', 'mat_0*']],
];

const match = (name, pats) => pats.some((p) => (p.endsWith('*') ? name.startsWith(p.slice(0, -1)) : name === p));

// ---------- macierze (column-major, jak w glTF) ----------
const mul = (a, b) => {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
const apply = (m, [x, y, z]) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

/** Dokładny obrys (po wierzchołkach) węzła z potomkami w układzie świata. */
function bounds(node) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const visit = (n) => {
    const mesh = n.getMesh();
    if (mesh) {
      const W = n.getWorldMatrix();
      for (const prim of mesh.listPrimitives()) {
        const pos = prim.getAttribute('POSITION');
        const el = [0, 0, 0];
        for (let i = 0; i < pos.getCount(); i++) {
          const p = apply(W, pos.getElement(i, el));
          for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]); }
        }
      }
    }
    n.listChildren().forEach(visit);
  };
  visit(node);
  return { min, max };
}
const center = (b) => b.min.map((v, k) => (v + b.max[k]) / 2);

const io = new NodeIO();
const doc = await io.read(SRC);
// Sketchfab_model (obrót −90° X) -> .fbx (obrót +90° X, skala 0,01) -> RootNode -> części
const rootNodeOf = (d) => d.getRoot().listScenes()[0].listChildren()[0].listChildren()[0].listChildren()[0];
const top = rootNodeOf(doc).listChildren();
const parts = top.map((n) => ({ node: n, name: n.getName(), b: bounds(n) })).filter((p) => isFinite(p.b.min[0]));

// 1) części kotwiczące (z nazwy)
const groups = GROUPS.map(([type, name, pats]) => ({ type, name, pats, parts: [] }));
const generic = [];
for (const p of parts) {
  const g = groups.find((g) => match(p.name, g.pats));
  if (g) g.parts.push(p); else generic.push(p);
}
for (const g of groups) {
  g.box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (const p of g.parts) for (let k = 0; k < 3; k++) {
    g.box.min[k] = Math.min(g.box.min[k], p.b.min[k]); g.box.max[k] = Math.max(g.box.max[k], p.b.max[k]);
  }
}
// 2) pozostałe (ciężarki, rolki, sworznie, gryfy…) – do urządzenia, w którego obrysie leży ich środek
const vol = (b) => (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2]);
for (const p of generic) {
  const c = center(p.b), e = 0.12;
  const inside = groups.filter((g) => g.parts.length && c.every((v, k) => v >= g.box.min[k] - e && v <= g.box.max[k] + e));
  let g = inside.sort((a, b) => vol(a.box) - vol(b.box))[0];
  if (!g) g = groups.filter((g) => g.parts.length).sort((a, b) => {
    const d = (x) => Math.hypot(...center(x.box).map((v, k) => v - c[k]));
    return d(a) - d(b);
  })[0];
  g.parts.push(p);
  p.assigned = true;
}
for (const g of groups) {
  console.log(g.type.padEnd(22), g.parts.length.toString().padStart(3), g.parts.filter((p) => !match(p.name, g.pats)).map((p) => p.name).join(' '));
}
if (DRY) process.exit(0);

// ---------- tekstury: JPEG / 1024 px ----------
await doc.transform(dedup(), textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [1024, 1024], quality: 82 }));

const summary = [];
for (const g of groups) {
  const names = new Set(g.parts.map((p) => p.name));
  const d = cloneDocument(doc);
  const scene = d.getRoot().listScenes()[0];
  const r0 = scene.listChildren()[0];
  const kept = rootNodeOf(d).listChildren().filter((n) => names.has(n.getName()));
  const worlds = kept.map((n) => n.getWorldMatrix());
  const holder = d.createNode(g.type);
  kept.forEach((n, i) => { holder.addChild(n); n.setMatrix(worlds[i]); });
  scene.removeChild(r0);
  scene.addChild(holder);
  // reszta oryginalnego drzewa (inne urządzenia) – usuwamy, żeby prune wyrzucił ich siatki i tekstury
  const drop = [];
  r0.traverse((n) => drop.push(n));
  drop.forEach((n) => n.dispose());
  const b = bounds(holder);
  const c = center(b);
  holder.setTranslation([-c[0], -b.min[1], -c[2]]);       // środek w x, z; spód na y = 0
  await d.transform(prune(), dedup());
  const size = b.max.map((v, k) => +(v - b.min[k]).toFixed(3));
  const dir = path.join(OUT, g.type);
  fs.mkdirSync(dir, { recursive: true });
  await io.write(path.join(dir, 'model.glb'), d);
  const bytes = fs.statSync(path.join(dir, 'model.glb')).size;
  summary.push({ type: g.type, name: g.name, width: size[0], height: size[1], depth: size[2], parts: g.parts.length, kb: Math.round(bytes / 1024) });
}
fs.writeFileSync(path.join(ROOT, 'tools/gym-equipment.json'), JSON.stringify(summary, null, 2) + '\n');
console.table(summary);
