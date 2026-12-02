// Rejestr komponentów: obiekty (meble), otwory w ścianach (drzwi, okna, przejścia), rodzaje podłóg
// i obiekty na ścianie (telewizor, obraz, zasłony) – katalog wall-items, kategoria 'wallItem'.
//
// Każdy komponent to osobny katalog z plikiem index.js (np. components/objects/sofa/index.js),
// który eksportuje opis komponentu (export default { type, name, defaults, ... }).
// Katalogi są wykrywane automatycznie przy buildzie (require.context) – nowy komponent = nowy katalog,
// bez zmian w innych plikach. Przyciski w GUI tworzone są z tej listy.
//
// Wspólne pola:
//   type      – identyfikator (zapisywany w JSON), domyślnie nazwa katalogu
//   name      – nazwa w GUI
//   order     – kolejność w GUI (rosnąco)
//   defaults  – domyślne wymiary [m]: { width, height, depth } (+ otwory: sill, obiekty na ścianie: elevation)
//   model     – opcjonalnie plik 3D (.glb / .gltf / .obj / .fbx): adres albo { url, fit, rotation } (patrz models.js);
//               bez pliku (albo gdy się nie wczyta) używana jest domyślna grupa z build()
//   build     – domyślna grupa brył (obiekty, otwory)

export const CATEGORIES = ['object', 'opening', 'floor', 'wallItem'];

const registry = { object: new Map(), opening: new Map(), floor: new Map(), wallItem: new Map() };

const sources = {
  object: require.context('./objects', true, /^\.\/[^/]+\/index\.js$/),
  opening: require.context('./openings', true, /^\.\/[^/]+\/index\.js$/),
  floor: require.context('./floors', true, /^\.\/[^/]+\/index\.js$/),
  wallItem: require.context('./wall-items', true, /^\.\/[^/]+\/index\.js$/),
};

/** Dodaje komponent (także w czasie działania, np. z innego modułu Laravela). */
export function registerComponent(category, component) {
  if (!registry[category]) throw new Error(`[planner] nieznana kategoria komponentu "${category}"`);
  if (!component?.type) throw new Error('[planner] komponent bez "type"');
  registry[category].set(component.type, { category, order: 100, ...component });
}

for (const [category, ctx] of Object.entries(sources)) {
  for (const key of ctx.keys()) {
    const mod = ctx(key);
    const component = mod.default ?? mod;
    const dir = key.split('/')[1];
    registerComponent(category, { type: dir, ...component });
  }
}

/** Komponent danej kategorii i typu albo null. */
export function getComponent(category, type) {
  return registry[category]?.get(type) ?? null;
}

/** Komponenty kategorii w kolejności order, potem nazwy. */
export function listComponents(category) {
  return [...(registry[category]?.values() ?? [])]
    .sort((a, b) => a.order - b.order || String(a.name).localeCompare(String(b.name), 'pl'));
}
