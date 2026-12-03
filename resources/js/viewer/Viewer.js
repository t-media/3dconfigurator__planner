import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { resolvePlan, computeWallFootprints, DEFAULTS } from './plan';
import { buildWalls } from './walls';
import { buildFloors, floorMaterial, tintMaterial } from './floors';
import { buildDimensions, clearDimensions, syncDimensions, dimensionLine, orientDimensionLabels, DIM_Y } from './dimensions';
import {
  resolveOpenings, openingCuts, buildOpenings, createOpening, placeOnWall, openingSize,
} from './openings';
import { resolveWallItems, buildWallItems, createWallItem, projectOnWall, wallItemSize } from './wallitems';
import { getComponent } from './components/registry';
import { disposeObject } from './components/models';
import { createFloorTextures } from './components/floors/textures';
import { buildObject, placeObject, createObject, objectSize } from './furniture';
import { createGround } from './ground';
import { createViewCube, VIEW_SIDES, VIEW_CORNERS } from './viewcube';
import { createEffects } from './effects';
import { pointInPolygon, signedArea } from './rooms';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  snap, findPoint, addPoint, removePoint, isPointUsed, addWall, splitWall, pointHeights, removeWall,
} from './editor';

const COLOR_WALL = new THREE.Color(0xf5f5f0);
const COLOR_WALL_REAL = new THREE.Color(0xe4e0d8);
const BG_SIMPLE = new THREE.Color(0xe9edf2);
const BG_REAL = new THREE.Color(0xdfe3e8);
const SUN_DIR = new THREE.Vector3(-7, 8, 5).normalize();   // z boku względem domyślnej kamery – cienie są widoczne
const COLOR_HOVER = new THREE.Color(0xff8a3d);
const COLOR_SELECTED = new THREE.Color(0x4a90d9);
const COLOR_HANDLE = new THREE.Color(0x2b5c8a);
const CLICK_TOLERANCE = 5;   // [px] większy ruch między down i up = przeciąganie/obracanie, nie kliknięcie
const PICK_RADIUS = 12;      // [px] jak blisko punktu trzeba kliknąć, żeby go chwycić / dociągnąć
const HANDLE_SIZE = 0.009;   // promień uchwytu jako ułamek odległości od kamery (stała wielkość na ekranie)
const FINE_STEP = 0.01;      // [m] krok bez dociągania do siatki
const ROTATE_PER_PX = 0.75;  // [°/px] obrót obiektu przy przeciąganiu przycisku obrotu w poziomie
const ROTATE_SNAP = 15;      // [°] krok obrotu przy włączonym dociąganiu
const ROTATE_CLICK = 45;     // [°] obrót po kliknięciu przycisku obrotu
const FOCUS_DURATION = 700;  // [ms] dojazd kamery do obiektu po dwukliku
const VIEW_DURATION = 650;   // [ms] obrót kamery po kliknięciu ścianki ViewCube
const VIEW_ELEVATION = 0.08; // [rad] widoki z boku lekko z góry (orbita nie schodzi do samego poziomu)
const OBJECT_HOVER = 0x3a1c00;
const FLOOR_SELECTED = 0x0e2c52;
export const DEFAULT_FLOOR = 'oak-natural';   // podłoga pomieszczeń bez wybranego materiału (efekt floorPanels)

const WALK_EYE = 1.62;        // [m] wysokość oczu w trybie spaceru
const WALK_SPEED = 1.5;      // [m/s] krok; z Shift – WALK_RUN
const WALK_RUN = 3.2;
const WALK_RADIUS = 0.25;    // [m] promień "ciała" przy kolizjach ze ścianami i meblami
const WALK_LOOK = 0.0025;    // [rad/px] czułość myszy
const WALK_KEYS = {
  KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r',
  ShiftLeft: 'run', ShiftRight: 'run',
};

const normAngle = (a) => +(((a % 360) + 360) % 360).toFixed(2);

export const TOOL_SELECT = 'select';
export const TOOL_DRAW = 'draw';

/** Efekty specjalne widoku – każdy włączany osobno (setEffect / opcja effects). Domyślnie wszystkie wyłączone. */
export const EFFECTS = {
  shadows: false,       // cienie od słońca (mapa 4096 px dopasowana do planu)
  ao: false,            // ambient occlusion (GTAO) + wygładzanie krawędzi (MSAA)
  wallAO: false,        // tekstura AO ścian: delikatny cień u podstawy
  roomLights: false,    // ciepłe światło w każdym pomieszczeniu
  floorPanels: false,   // faktura i połysk podłóg; pomieszczenia bez materiału dostają panele (DEFAULT_FLOOR)
  environment: false,   // oświetlenie i odbicia z mapy otoczenia
  toneMapping: false,   // tone mapping ACES (filmowa ekspozycja)
  fog: false,           // mgła na horyzoncie
  mirror: false,        // delikatne odbicie lustrzane podłoża
};

/**
 * Samodzielny komponent: dostaje kontener i opcje, nic nie szuka globalnie w DOM.
 * Dzięki temu można go zamontować w dowolnym widoku Blade (także kilka razy na stronie).
 *
 * Zdarzenia na kontenerze:
 *   planner:hover   – detail: dane ściany / obiektu / wymiaru (+ length) pod kursorem albo null
 *   planner:select  – detail: dane zaznaczonej ściany albo null
 *   planner:select-object – detail: dane zaznaczonego obiektu albo null (także po jego zmianie)
 *   planner:select-opening – detail: dane zaznaczonego otworu (drzwi, okna, przejścia) albo null
 *   planner:select-wall-item – detail: dane zaznaczonego obiektu na ścianie (telewizor, obraz, zasłona) albo null
 *   planner:walk    – detail: { active, locked } – tryb spaceru (pierwsza osoba)
 *   planner:edit    – detail: { kind: 'object' | 'opening' | 'wallItem', uuid } – przycisk "edytuj" nad zaznaczonym;
 *                     viewer.selectionSlot to element obok przycisków (np. na okno edycji – przesuwa się z obiektem)
 *   planner:select-floor – detail: { uuid, name, area, floor, floorName } zaznaczonej podłogi albo null
 *   planner:change  – detail: { data } cały plan po zmianie
 *   planner:tool    – detail: { tool: 'select' | 'draw', drawing: bool, dimensionEdit: bool, floorEdit: bool }
 *
 * Narzędzie "select": klik w ścianę = zaznaczenie (pokazują się uchwyty jej punktów),
 *   przeciągnięcie ściany = przesunięcie ściany, przeciągnięcie uchwytu = przesunięcie jednego punktu,
 *   przeciągnięcie wymiaru = zmiana jego odsunięcia (offset) – tylko w trybie edycji wymiarów (setDimensionEdit).
 *   Obiekty (meble): klik = zaznaczenie (ramka + przyciski przesuwania i obrotu), przeciąganie = przesuwanie po XZ.
 *   Otwory (drzwi, okna, przejścia): klik = zaznaczenie, przeciąganie = przesuwanie wzdłuż ściany; gdy kursor
 *   przejdzie na inną ścianę, otwór przenosi się do niej.
 *   Tryb edycji podłogi (setFloorEdit): klik w podłogę zaznacza pomieszczenie, materiał – setRoomFloor.
 * Obiekty, otwory i podłogi to komponenty (components/): domyślne bryły albo wczytane pliki 3D / tekstury.
 * Narzędzie "draw": kolejne kliknięcia wstawiają punkty i ściany; klik w istniejący punkt zaczyna od niego
 *   albo do niego dociąga; klik w lico ściany wstawia w nią punkt. Każdy obszar zamknięty ścianami
 *   jest pomieszczeniem z własną podłogą (wykrywane automatycznie – rooms.js).
 * W obu: przeciąganie tła = obrót kamery, kółko = zoom do kursora.
 */
export class Viewer {
  constructor(container, options = {}) {
    this.container = container;
    this.opts = {
      zoomSpeed: 0.0015,               // czułość kółka
      minDistance: 0.3,                // najbliżej punktu pod kursorem [m]
      maxDistance: 80,                 // najdalej od celu orbity [m]
      zoomStep: 1.4,                   // krok przycisków +/-
      animDuration: 350,               // czas animacji kamery z przycisków [ms]
      dimensions: true,                // wymiary ścian
      dimensionLabels: 'plane',        // wartości wymiarów: 'plane' – tekst na płaszczyźnie XZ, 'html' – etykiety DIV
      dimensionEdit: false,            // edycja wymiarów (przeciąganie zmienia offset)
      floorEdit: false,                // edycja podłóg (zaznaczanie pomieszczeń, wybór materiału)
      snap: true,                      // dociąganie do siatki
      gridStep: 0.25,                  // [m] rozstaw siatki (kropek) i krok dociągania
      wallEdges: true,                 // ciemne linie na krawędziach ścian
      wallEditing: true,               // przesuwanie ścian i ich punktów (wyłączone: ścianę można tylko zaznaczyć)
      viewCube: true,                  // ViewCube w prawym dolnym rogu (kierunek kamery, szybkie widoki)
      ...options,
      effects: { ...EFFECTS, ...options.effects },  // efekty specjalne (patrz EFFECTS)
    };

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe9edf2);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    // etykiety wymiarów jako HTML nad canvasem (ostry tekst w każdej skali)
    this.labelRenderer = new CSS2DRenderer();
    Object.assign(this.labelRenderer.domElement.style, { position: 'absolute', top: '0', left: '0', pointerEvents: 'none' });
    container.appendChild(this.labelRenderer.domElement);

    this.#setupCamera();
    this.#setupEnvironment();

    this.data = null;
    this.walls = [];
    this.wallGroup = new THREE.Group();
    this.floorGroup = new THREE.Group();
    this.dimGroup = new THREE.Group();
    this.handleGroup = new THREE.Group();
    this.objectGroup = new THREE.Group();
    this.objects = [];           // [{ data, group }]
    this.openingGroup = new THREE.Group();
    this.openings = [];          // [{ data, group }] – drzwi, okna, przejścia
    this.wallItemGroup = new THREE.Group();
    this.wallItems = [];         // [{ data, group }] – telewizor, obraz, zasłony na licach ścian
    this.scene.add(this.wallGroup, this.floorGroup, this.dimGroup, this.handleGroup, this.objectGroup, this.openingGroup,
      this.wallItemGroup);
    this.#setupPreview();
    this.#setupGizmo();
    this.homeCenter = new THREE.Vector3();
    this.homeDistance = 10;
    this.camAnim = null;

    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.pointer = new THREE.Vector2();
    this.pointerInside = false;

    this.tool = TOOL_SELECT;
    this.pickKinds = null;       // co można zaznaczać (setPickKinds); null = wszystko
    this.hover = { kind: null, uuid: null };   // ściana / obiekt / wymiar pod kursorem
    this.hoveredUuid = null;     // ściana pod kursorem
    this.selectedObjectUuid = null;
    this.selectedOpeningUuid = null;
    this.selectedWallItemUuid = null;
    this.selectedRoomUuid = null;
    this.needsWallItems = false;      // przesuwanie obiektu na ścianie: przebudowa samych obiektów na ścianie
    this.walk = null;                 // tryb spaceru (pierwsza osoba) – stan, gdy aktywny
    this.floorTextures = new Map();   // typ podłogi -> tekstury (tworzone przy pierwszym użyciu)
    this.needsModels = false;         // wczytał się plik 3D komponentu -> przebudowa modeli w najbliższej klatce
    this.hoverPointId = null;    // punkt (uchwyt) pod kursorem
    this.selectedUuid = null;
    this.press = null;           // stan od pointerdown do pointerup (klik / przeciąganie)
    this.needsRebuild = false;   // przebudowa w najbliższej klatce (przeciąganie)
    this.draw = { chain: [], createdStart: false, cursor: null, targetId: null, targetWall: null };
    this.#setupPointer();
    // post-processing dla efektu AO (bez obiektów pomocniczych)
    this.post = createEffects(this.renderer, this.scene, this.camera, [this.handleGroup, this.gizmo, this.previewGroup]);
    this.#applyEffects();

    // Rozmiar wg kontenera, nie okna -> działa w dowolnym layoucie
    this.resizeObserver = new ResizeObserver(() => this.#resize());
    this.resizeObserver.observe(container);
    this.#resize();

    // ViewCube: obraca się razem z kamerą, klik w ściankę – widok z tej strony
    if (this.opts.viewCube) this.viewCube = createViewCube(container, (side) => this.viewFrom(side));

    this.renderer.setAnimationLoop(() => this.#tick());
  }

  // ---------- API publiczne ----------
  /** Wczytuje plan { points, walls, rooms } i kadruje kamerę. */
  load(data) {
    this.press = null;
    this.controls.enabled = true;
    this.draw = { chain: [], createdStart: false, cursor: null, targetId: null, targetWall: null };
    this.data = structuredClone(data);
    this.data.points ??= [];
    this.data.walls ??= [];
    this.data.rooms ??= [];
    this.data.dimensions ??= [];
    this.data.objects ??= [];
    this.data.openings ??= [];
    this.data.wallItems ??= [];
    this.setWalkMode(false);
    this.select(null);
    this.selectObject(null);
    this.selectOpening(null);
    this.selectWallItem(null);
    this.selectFloor(null);
    this.#buildObjects();
    this.#rebuild();
    this.#frame();
    this.#emitTool();
  }

  /** Aktualny plan (np. do zapisania przez API). */
  getData() { return structuredClone(this.data); }

  /** Zaznacza ścianę o danym uuid (null = odznacz). */
  select(uuid) {
    uuid = uuid ?? null;
    if (uuid === this.selectedUuid) return;
    this.selectedUuid = uuid;
    if (uuid) { this.selectObject(null); this.selectOpening(null); this.selectWallItem(null); }
    this.#applyColors();
    this.#updateHandles();
    this.container.dispatchEvent(new CustomEvent('planner:select', { detail: this.#wallData(uuid) }));
  }

  /** Zaznacza obiekt o danym uuid (null = odznacz): ramka + przyciski przesuwania i obrotu. */
  selectObject(uuid) {
    uuid = uuid ?? null;
    if (uuid === this.selectedObjectUuid) return;
    this.selectedObjectUuid = uuid;
    if (uuid) { this.select(null); this.selectOpening(null); this.selectWallItem(null); }
    this.#updateGizmo();
    this.#emitObject();
  }

  /** Zaznacza otwór (drzwi / okno / przejście) o danym uuid (null = odznacz): ramka + przycisk przesuwania. */
  selectOpening(uuid) {
    uuid = uuid ?? null;
    if (uuid === this.selectedOpeningUuid) return;
    this.selectedOpeningUuid = uuid;
    if (uuid) { this.select(null); this.selectObject(null); this.selectWallItem(null); }
    this.#updateGizmo();
    this.#emitOpening();
  }

  /** Zaznacza obiekt na ścianie o danym uuid (null = odznacz): ramka + przycisk przesuwania. */
  selectWallItem(uuid) {
    uuid = uuid ?? null;
    if (uuid === this.selectedWallItemUuid) return;
    this.selectedWallItemUuid = uuid;
    if (uuid) { this.select(null); this.selectObject(null); this.selectOpening(null); }
    this.#updateGizmo();
    this.#emitWallItem();
  }

  /**
   * Dodaje obiekt na ścianę (tv, picture, curtain, sheer…): wallUuid albo zaznaczona ściana / ściana zaznaczonego
   * otworu lub obiektu na ścianie. Lico – to zwrócone do kamery. Obiekt zostaje zaznaczony.
   */
  addWallItem(type, wallUuid = null, props = {}) {
    if (!this.data || !getComponent('wallItem', type)) return null;
    const wall = this.#wallData(wallUuid ?? this.selectedUuid ?? this.#openingData(this.selectedOpeningUuid)?.wall
      ?? this.#wallItemData(this.selectedWallItemUuid)?.wall);
    if (!wall) return null;
    if (this.tool !== TOOL_SELECT) this.setTool(TOOL_SELECT);
    this.setFloorEdit(false);
    const item = createWallItem(this.data, type, wall, 'left', props);
    if (!('side' in props)) {
      // lico zwrócone do kamery
      const hit = projectOnWall(this.data, wall, this.camera.position);
      if (hit) {
        const mid = { x: hit.seg.a.x + hit.seg.u.x * hit.seg.len / 2, z: hit.seg.a.z + hit.seg.u.z * hit.seg.len / 2 };
        const toCam = (this.camera.position.x - mid.x) * hit.n.x + (this.camera.position.z - mid.z) * hit.n.z;
        item.side = toCam >= 0 ? 'left' : 'right';
      }
    }
    this.#rebuild();
    this.selectWallItem(item.uuid);
    this.#emitChange();
    return this.#wallItemData(item.uuid);
  }

  /** Zmienia obiekt na ścianie: { name, width, height, depth, elevation, offset, side, wall }. */
  updateWallItem(uuid, props) {
    const item = this.#wallItemData(uuid);
    if (!item) return null;
    Object.assign(item, props);
    this.#rebuild();
    this.#emitWallItem();
    this.#emitChange();
    return item;
  }

  /** Przenosi obiekt na drugie lico ściany. */
  flipWallItem(uuid) {
    const item = this.#wallItemData(uuid);
    return item ? this.updateWallItem(uuid, { side: item.side === 'right' ? 'left' : 'right' }) : null;
  }

  removeWallItem(uuid) {
    const item = this.#wallItemData(uuid);
    if (!item) return;
    if (this.selectedWallItemUuid === uuid) this.selectWallItem(null);
    this.data.wallItems = this.data.wallItems.filter((o) => o !== item);
    this.#setHovered(null, null);
    this.#rebuild();
    this.#emitChange();
  }

  /** Zmienia ścianę: { thickness, height, side, name } – grubość 2–100 cm, wysokość 0,5–12 m. */
  updateWall(uuid, props) {
    const wall = this.#wallData(uuid);
    if (!wall) return null;
    const p = { ...props };
    if ('thickness' in p) p.thickness = +THREE.MathUtils.clamp(+p.thickness || wall.thickness || DEFAULTS.thickness, 0.02, 1).toFixed(4);
    if ('height' in p) p.height = +THREE.MathUtils.clamp(+p.height || wall.height || DEFAULTS.height, 0.5, 12).toFixed(4);
    Object.assign(wall, p);
    this.#rebuild();
    this.#emitSelect();
    this.#emitChange();
    return wall;
  }

  /** Usuwa ścianę (z jej otworami, obiektami na ścianie i nieużywanymi punktami). */
  removeWall(uuid) {
    if (!this.#wallData(uuid)) return;
    if (this.selectedUuid === uuid) this.select(null);
    removeWall(this.data, uuid);
    this.#setHovered(null, null);
    this.#rebuild();
    this.#emitChange();
  }

  /**
   * Dodaje otwór z katalogu (door-interior, door-entrance, window-single, window-double, window-balcony,
   * window-panoramic, passage) do ściany: wallUuid albo zaznaczonej ściany / ściany zaznaczonego otworu.
   * Otwór trafia w wolne miejsce najdłuższego odcinka ściany i zostaje zaznaczony.
   */
  addOpening(type, wallUuid = null, props = {}) {
    if (!this.data || !getComponent('opening', type)) return null;
    const wall = this.#wallData(wallUuid ?? this.selectedUuid ?? this.#openingData(this.selectedOpeningUuid)?.wall);
    if (!wall) return null;
    if (this.tool !== TOOL_SELECT) this.setTool(TOOL_SELECT);
    this.setFloorEdit(false);
    const op = createOpening(this.data, type, wall, props);
    this.#rebuild();
    this.selectOpening(op.uuid);
    this.#emitChange();
    return this.#openingData(op.uuid);
  }

  /**
   * Tryb edycji podłogi: klik w podłogę zaznacza pomieszczenie (planner:select-floor), materiał zmienia setRoomFloor.
   * W tym trybie ściany, obiekty i otwory nie reagują na klik.
   */
  setFloorEdit(enabled) {
    enabled = !!enabled;
    if (enabled === this.opts.floorEdit) return;
    if (enabled) {
      if (this.tool !== TOOL_SELECT) this.setTool(TOOL_SELECT);
      this.opts.dimensionEdit = false;
      this.select(null);
      this.selectObject(null);
      this.selectOpening(null);
      this.selectWallItem(null);
    }
    this.opts.floorEdit = enabled;
    if (!enabled) this.selectFloor(null);
    this.#setHovered(null, null);
    this.#emitTool();
  }

  get floorEdit() { return this.opts.floorEdit; }

  /** Zaznacza podłogę pomieszczenia o danym uuid (null = odznacz). */
  selectFloor(uuid) {
    uuid = uuid ?? null;
    if (uuid === this.selectedRoomUuid) return;
    this.selectedRoomUuid = uuid;
    this.#applyColors();
    this.#emitFloor();
  }

  /** Materiał podłogi pomieszczenia: typ komponentu podłogi (components/floors) albo null = domyślny. */
  setRoomFloor(uuid, type) {
    const room = this.data?.rooms?.find((r) => r.uuid === uuid);
    if (!room) return null;
    if (type && getComponent('floor', type)) room.floor = type;
    else delete room.floor;
    this.#rebuild();
    this.#emitFloor();
    this.#emitChange();
    return room;
  }

  /** Zmienia otwór: { name, width, height, depth, sill, offset, wall }. */
  updateOpening(uuid, props) {
    const op = this.#openingData(uuid);
    if (!op) return null;
    Object.assign(op, props);
    this.#rebuild();
    this.#emitOpening();
    this.#emitChange();
    return op;
  }

  removeOpening(uuid) {
    const op = this.#openingData(uuid);
    if (!op) return;
    if (this.selectedOpeningUuid === uuid) this.selectOpening(null);
    this.data.openings = this.data.openings.filter((o) => o !== op);
    this.#setHovered(null, null);
    this.#rebuild();
    this.#emitChange();
  }

  /** Dodaje obiekt z katalogu (sofa, chair, ...) na środku widoku i go zaznacza. */
  addObject(type, props = {}) {
    if (!this.data || !getComponent('object', type)) return null;
    if (this.tool !== TOOL_SELECT) this.setTool(TOOL_SELECT);
    this.setFloorEdit(false);
    const t = this.controls.target, step = this.#step();
    const obj = Object.assign(createObject(this.data, type, snap(t.x, step), snap(t.z, step)), props);
    this.#buildObjects();
    this.selectObject(obj.uuid);
    this.#emitChange();
    return obj;
  }

  /** Zmienia obiekt: { name, x, z, rotation, width, depth, height }. */
  updateObject(uuid, props) {
    const obj = this.#objectData(uuid);
    if (!obj) return null;
    const sized = ['width', 'depth', 'height', 'type'].some((k) => k in props && props[k] !== obj[k]);
    Object.assign(obj, props);
    if ('rotation' in props) obj.rotation = normAngle(+obj.rotation || 0);
    if (sized) this.#buildObjects();
    else this.#placeObject(uuid);
    this.#updateGizmo();
    this.#emitObject();
    this.#emitChange();
    return obj;
  }

  /** Obraca obiekt o kąt [°] (dodatni = przeciwnie do ruchu wskazówek zegara patrząc z góry). */
  rotateObject(uuid, delta) {
    const obj = this.#objectData(uuid);
    return obj ? this.updateObject(uuid, { rotation: (+obj.rotation || 0) + delta }) : null;
  }

  removeObject(uuid) {
    const obj = this.#objectData(uuid);
    if (!obj) return;
    if (this.selectedObjectUuid === uuid) this.selectObject(null);
    this.data.objects = this.data.objects.filter((o) => o !== obj);
    this.#setHovered(null, null);
    this.#buildObjects();
    this.#emitChange();
  }

  /** Zmienia kierunek odkładania grubości ściany ('internal' | 'external'). Kamera zostaje. */
  setWallSide(uuid, side) {
    const wall = this.#wallData(uuid);
    if (!wall || wall.side === side) return wall;
    wall.side = side;
    this.#rebuild();
    this.#emitChange();
    return wall;
  }

  /** Dociąganie do siatki: włączone/wyłączone i krok [m] (= rozstaw kropek na gruncie). */
  setSnap(enabled, step = this.opts.gridStep) {
    this.opts.snap = !!enabled;
    this.opts.gridStep = step;
    this.ground.uniforms.uSpacing.value = step;
  }

  /** Włącza / wyłącza jeden efekt specjalny (klucz z EFFECTS). */
  setEffect(name, enabled) {
    if (!(name in EFFECTS)) return;
    this.setEffects({ [name]: enabled });
  }

  /** Ustawia kilka efektów naraz, np. { shadows: true, ao: true }. */
  setEffects(effects) {
    const next = { ...this.opts.effects };
    for (const [k, v] of Object.entries(effects)) if (k in EFFECTS) next[k] = !!v;
    if (Object.keys(next).every((k) => next[k] === this.opts.effects[k])) return;
    this.opts.effects = next;
    this.#applyEffects();
    if (this.data) this.#rebuild({ dimensions: !this.press?.dragging });
  }

  /**
   * Edycja ścian: przeciąganie ścian i ich punktów. Wyłączona – ściany da się tylko zaznaczyć
   * (np. żeby dodać do nich okno albo akcesorium), nie da się ich przesunąć ani ruszyć punktów.
   */
  setWallEditing(enabled) {
    enabled = !!enabled;
    if (enabled === this.opts.wallEditing) return;
    this.opts.wallEditing = enabled;
    if (!enabled && this.tool === TOOL_DRAW) this.setTool(TOOL_SELECT);
    this.hoverPointId = null;
    this.#updateHandles();
  }

  get wallEditing() { return this.opts.wallEditing; }

  /** Krawędzie ścian (ciemne linie na krawędziach brył) – włączone / wyłączone. */
  setWallEdges(enabled) {
    enabled = !!enabled;
    if (enabled === this.opts.wallEdges) return;
    this.opts.wallEdges = enabled;
    if (this.data) this.#rebuild({ dimensions: !this.press?.dragging });
  }

  get wallEdges() { return this.opts.wallEdges; }

  /** Wymiary widoczne / ukryte. */
  setShowDimensions(enabled) {
    this.opts.dimensions = !!enabled;
    if (!enabled) this.setDimensionEdit(false);
    this.#rebuildDimensions();
  }

  /** Wartości wymiarów: 'plane' – tekst na płaszczyźnie XZ, 'html' – etykiety DIV. */
  setDimensionLabels(mode) {
    mode = mode === 'html' ? 'html' : 'plane';
    if (mode === this.opts.dimensionLabels) return;
    this.opts.dimensionLabels = mode;
    this.#rebuildDimensions();
  }

  /** Tryb edycji wymiarów: przeciągnięcie wymiaru zmienia jego odsunięcie (offset). Poza nim wymiary są tylko do odczytu. */
  setDimensionEdit(enabled) {
    enabled = !!enabled && this.opts.dimensions;
    if (enabled === this.opts.dimensionEdit) return;
    this.opts.dimensionEdit = enabled;
    if (enabled && this.tool !== TOOL_SELECT) this.setTool(TOOL_SELECT);
    if (enabled) this.setFloorEdit(false);
    if (!enabled && this.hover.kind === 'dimension') this.#setHovered(null, null);
    this.#emitTool();
  }

  get dimensionEdit() { return this.opts.dimensionEdit; }

  /** Aktualne efekty (kopia). */
  get effects() { return { ...this.opts.effects }; }

  /** Narzędzie: 'select' (zaznaczanie i przesuwanie) albo 'draw' (rysowanie ścian). */
  setTool(tool) {
    if (tool === this.tool) return;
    if (this.tool === TOOL_DRAW) this.#endChain();
    this.tool = tool;
    if (tool === TOOL_DRAW) {
      this.opts.dimensionEdit = false;
      this.opts.floorEdit = false;
      this.selectFloor(null);
    }
    this.select(null);
    this.selectObject(null);
    this.selectOpening(null);
    this.selectWallItem(null);
    this.#setHovered(null, null);
    this.hoverPointId = null;
    this.#updateHandles();
    this.#updatePreview();
    this.#emitTool();
  }

  /** Esc: przerywa rysowany ciąg ścian, potem wychodzi z rysowania, w trybie zaznaczania – odznacza. */
  cancel() {
    if (this.walk) {                                    // spacer: najpierw zwolnij kursor, potem wyjdź
      if (this.walk.locked) document.exitPointerLock(); else this.setWalkMode(false);
      return;
    }
    if (this.tool === TOOL_DRAW) {
      if (this.draw.chain.length) {
        this.#endChain();
        this.#rebuild();
        this.#emitTool();
      } else {
        this.setTool(TOOL_SELECT);
      }
      return;
    }
    if (this.opts.floorEdit) {                          // edycja podłogi: odznacz, potem wyjdź z trybu
      if (this.selectedRoomUuid) this.selectFloor(null); else this.setFloorEdit(false);
      return;
    }
    this.select(null);
    this.selectObject(null);
    this.selectOpening(null);
    this.selectWallItem(null);
  }

  /** Przybliżenie do środka ekranu (przycisk +). */
  zoomIn() { if (!this.walk) this.#zoomStep(1 / this.opts.zoomStep); }

  /** Oddalenie od środka ekranu (przycisk -). */
  zoomOut() { if (!this.walk) this.#zoomStep(this.opts.zoomStep); }

  /**
   * Tryb spaceru (pierwsza osoba): kamera na wysokości oczu w pomieszczeniu, które było w środku widoku.
   * Mysz – rozglądanie (klik przechwytuje kursor, bez tego – przeciąganie), W/S/A/D lub strzałki – ruch,
   * Shift – bieg. Ściany i meble zatrzymują (przez otwory drzwiowe da się przejść). Wyjście przywraca widok.
   */
  setWalkMode(enabled) {
    enabled = !!enabled;
    if (enabled === !!this.walk) return;
    const dom = this.renderer.domElement;
    if (enabled) {
      if (!this.data) return;
      if (this.tool !== TOOL_SELECT) this.setTool(TOOL_SELECT);
      this.setFloorEdit(false);
      this.setDimensionEdit(false);
      this.select(null);
      this.selectObject(null);
      this.selectOpening(null);
      this.selectWallItem(null);
      this.#setHovered(null, null);
      this.camAnim = null;
      const dir = this.controls.target.clone().sub(this.camera.position);
      this.walk = {
        keys: new Set(), locked: false, down: null, last: performance.now(),
        yaw: Math.atan2(-dir.x, -dir.z), pitch: 0,
        saved: { position: this.camera.position.clone(), target: this.controls.target.clone() },
      };
      this.controls.enabled = false;
      const start = this.#walkStart();
      this.camera.position.set(start.x, WALK_EYE, start.z);
      this.camera.rotation.order = 'YXZ';
      this.#walkApplyRotation();
      this.onWalkKey = (e) => this.#onWalkKey(e);
      this.onWalkBlur = () => this.walk?.keys.clear();
      this.onLockChange = () => {
        if (!this.walk) return;
        this.walk.locked = document.pointerLockElement === dom;
        this.#emitWalk();
      };
      window.addEventListener('keydown', this.onWalkKey);
      window.addEventListener('keyup', this.onWalkKey);
      window.addEventListener('blur', this.onWalkBlur);
      document.addEventListener('pointerlockchange', this.onLockChange);
      dom.style.cursor = 'grab';
      this.viewCube?.setVisible(false);
    } else {
      const { saved } = this.walk;
      window.removeEventListener('keydown', this.onWalkKey);
      window.removeEventListener('keyup', this.onWalkKey);
      window.removeEventListener('blur', this.onWalkBlur);
      document.removeEventListener('pointerlockchange', this.onLockChange);
      if (document.pointerLockElement === dom) document.exitPointerLock();
      this.walk = null;
      this.camera.position.copy(saved.position);
      this.controls.target.copy(saved.target);
      this.controls.enabled = true;
      this.controls.update();
      dom.style.cursor = '';
      this.viewCube?.setVisible(true);
    }
    this.#emitWalk();
  }

  get walkMode() { return !!this.walk; }

  /**
   * Co można zaznaczać i przesuwać: zbiór rodzajów ('wall', 'opening', 'wallItem', 'object') albo null = wszystko.
   * Np. tryb mebli: ['object'] – ściany i okna nie reagują (promień przez nie przechodzi).
   */
  setPickKinds(kinds) {
    this.pickKinds = kinds ? new Set(kinds) : null;
    const allowed = (kind) => !this.pickKinds || this.pickKinds.has(kind);
    if (!allowed('wall')) this.select(null);
    if (!allowed('object')) this.selectObject(null);
    if (!allowed('opening')) this.selectOpening(null);
    if (!allowed('wallItem')) this.selectWallItem(null);
    this.#setHovered(null, null);
    this.#updateHandles();
  }

  /**
   * Płynny dojazd kamery do elementu (obiekt, otwór, obiekt na ścianie, ściana): cel = środek elementu,
   * odległość tak, żeby cały się mieścił w kadrze; elementy na ścianie oglądane od frontu.
   */
  focusOn(kind, uuid) {
    if (this.walk) return false;
    const list = { object: this.objects, opening: this.openings, wallItem: this.wallItems }[kind];
    const group = list?.find((o) => o.data.uuid === uuid)?.group ?? (kind === 'wall' ? this.walls.find((w) => w.data.uuid === uuid)?.mesh : null);
    if (!group) return false;
    const box = new THREE.Box3().setFromObject(group, true);
    if (box.isEmpty()) return false;
    const center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(0.3, box.getSize(new THREE.Vector3()).length() / 2);
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    const fit = Math.min(fov, 2 * Math.atan(Math.tan(fov / 2) * this.camera.aspect));
    const dist = THREE.MathUtils.clamp((radius / Math.sin(fit / 2)) * 1.1, 1.2, this.opts.maxDistance);
    const cam = this.camera.position;
    let dir;
    if (kind === 'wallItem' || kind === 'opening') {
      // od frontu: lokalna oś z (normalna lica); otwór – ze strony, po której jest kamera
      dir = new THREE.Vector3(0, 0, 1).applyQuaternion(group.getWorldQuaternion(new THREE.Quaternion()));
      if (kind === 'opening' && dir.dot(cam.clone().sub(center)) < 0) dir.negate();
      dir.y = 0;
      dir.normalize().multiplyScalar(Math.cos(0.25)).setY(Math.sin(0.25));
    } else {
      // z boku, z którego patrzy kamera, pod kątem ok. 35° z góry
      dir = cam.clone().sub(center).setY(0);
      if (dir.lengthSq() < 1e-6) dir.set(1, 0, 1);
      dir.normalize().multiplyScalar(Math.cos(0.6)).setY(Math.sin(0.6));
    }
    this.#animateTo({ target: center, position: center.clone().addScaledVector(dir, dist) }, FOCUS_DURATION);
    return true;
  }

  /**
   * Obraz aktualnego widoku kamery (data URL, PNG albo JPEG) – bez uchwytów, ramek i przycisków zaznaczenia.
   * Etykiety HTML (DIV) nie wchodzą do obrazu; napisy wymiarów na gruncie – tak.
   */
  snapshot(type = 'image/png', quality = 0.92) {
    const hidden = [this.handleGroup, this.gizmo, this.previewGroup].filter((o) => o.visible);
    hidden.forEach((o) => { o.visible = false; });
    try {
      this.ground.beginFrame();
      if (this.opts.effects.ao) this.post.render(); else this.renderer.render(this.scene, this.camera);
      return this.renderer.domElement.toDataURL(type, quality);   // zaraz po renderze – bufor jeszcze jest
    } finally {
      hidden.forEach((o) => { o.visible = true; });
    }
  }

  /**
   * Widok z jednej strony (ViewCube): 'front' (+z), 'back', 'left', 'right' (+x), 'top', albo z narożnika
   * pod kątem: 'top-front-right', 'top-front-left', 'top-back-right', 'top-back-left' (przekątna sześcianu). Kamera płynnie obraca się
   * po łuku wokół celu, odległość zostaje. Widoki z boku – lekko z góry (VIEW_ELEVATION).
   */
  viewFrom(side) {
    if (side === 'rotate-left' || side === 'rotate-right') return this.rotateView(side === 'rotate-right' ? 1 : -1);
    const def = VIEW_SIDES[side] ?? VIEW_CORNERS[side];
    if (!def || def.disabled || this.walk) return false;
    const goal = this.#goal();
    const dist = goal.position.distanceTo(goal.target);
    const dir = new THREE.Vector3(...def.dir);
    if (side === 'top') dir.set(0, 1, 0.0015);         // nie dokładnie w pionie – kamera wie, gdzie jest "góra" ekranu
    else if (VIEW_CORNERS[side]) dir.normalize();       // narożnik: wzdłuż przekątnej sześcianu (ok. 35° z góry)
    else dir.multiplyScalar(Math.cos(VIEW_ELEVATION)).setY(Math.sin(VIEW_ELEVATION));
    dir.normalize();
    this.#animateTo({ target: goal.target, position: goal.target.clone().addScaledVector(dir, dist) }, VIEW_DURATION, true);
    return true;
  }

  /**
   * Obrót widoku o 90° wokół pionu do sąsiedniej strony (ViewCube – strzałki): step = 1 – w prawo
   * (kamera obiega scenę w prawo: przód -> prawo -> tył -> lewo), −1 – w lewo. Z widoku z góry – na najbliższy bok.
   */
  rotateView(step = 1) {
    if (this.walk) return false;
    const order = ['front', 'right', 'back', 'left'];
    const goal = this.#goal();
    const off = goal.position.clone().sub(goal.target);
    const i = Math.round(Math.atan2(off.x, off.z) / (Math.PI / 2));       // przód = 0, prawo = 1, tył = ±2, lewo = −1
    return this.viewFrom(order[(((i + step) % 4) + 4) % 4]);
  }

  /** Stan kamery widoku (do zapisu konfiguracji): { position: [x, y, z], target: [x, y, z] }. */
  getCamera() {
    const r = (v) => v.toArray().map((n) => +n.toFixed(3));
    const saved = this.walk?.saved;                     // w spacerze – widok, do którego się wraca
    return { position: r(saved?.position ?? this.camera.position), target: r(saved?.target ?? this.controls.target) };
  }

  /** Ustawia kamerę widoku (np. z zapisanej konfiguracji). */
  setCamera({ position, target } = {}) {
    if (!Array.isArray(position) || !Array.isArray(target)) return;
    this.setWalkMode(false);
    this.camAnim = null;
    this.controls.target.fromArray(target);
    this.camera.position.fromArray(position);
    this.controls.update();
  }

  /** Kamera patrzy na środek obiektu (przycisk home): kierunek zostaje, odległość wraca do kadrowania. */
  resetView() {
    this.setWalkMode(false);
    const target = this.homeCenter.clone();
    const dir = this.camera.position.clone().sub(this.controls.target);
    if (dir.lengthSq() < 1e-8) dir.set(1, 1, 1);
    const position = target.clone().add(dir.setLength(this.homeDistance));
    this.#animateTo({ target, position });
  }

  dispose() {
    this.setWalkMode(false);
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    this.container.removeEventListener('pointerdown', this.onPressCapture, true);
    this.#clear();
    this.#clearObjects();
    this.post.dispose();
    this.ground.dispose();
    this.envMap?.dispose();
    for (const set of this.floorTextures.values()) for (const t of Object.values(set)) t.dispose();
    this.handleGeometry.dispose();
    this.gizmoBox.geometry.dispose();
    this.gizmoBar.element.remove();
    this.viewCube?.dispose();
    this.labelRenderer.domElement.remove();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ---------- kamera ----------
  #setupCamera() {
    const dom = this.renderer.domElement;

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 300);
    this.controls = new OrbitControls(this.camera, dom);
    this.controls.enableDamping = true;
    this.controls.enableZoom = false;              // zoom robimy sami (do kursora)
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;

    this.onWheel = (e) => this.#onWheel(e);
    dom.addEventListener('wheel', this.onWheel, { passive: false });

    // ręczna interakcja przerywa animację z przycisków
    this.controls.addEventListener('start', () => { this.camAnim = null; });
  }

  // ---------- animacja kamery (przyciski +/-/home) ----------
  /** Stan, do którego zmierza kamera: koniec trwającej animacji albo stan bieżący. */
  #goal() {
    const a = this.camAnim;
    return {
      target: (a?.to.target ?? this.controls.target).clone(),
      position: (a?.to.position ?? this.camera.position).clone(),
    };
  }

  /**
   * Animacja kamery do stanu `to`. orbit = true – kamera jedzie po łuku wokół celu (kierunek obracany, odległość
   * interpolowana), a nie po prostej – np. z przodu na tył nie przelatuje przez środek sceny.
   */
  #animateTo(to, duration = this.opts.animDuration, orbit = false) {
    const goal = this.#goal();
    const a = {
      start: performance.now(), duration,
      from: { target: this.controls.target.clone(), position: this.camera.position.clone() },
      to: { target: to.target ?? goal.target, position: to.position ?? goal.position },
    };
    if (orbit) {
      const f = a.from.position.clone().sub(a.from.target), t = a.to.position.clone().sub(a.to.target);
      const fd = f.clone().normalize(), td = t.clone().normalize();
      // kierunki przeciwne (przód <-> tył): obrót wokół pionu, nie "pod podłogą"
      const q = fd.dot(td) < -0.999
        ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)
        : new THREE.Quaternion().setFromUnitVectors(fd, td);
      a.orbit = { dir: fd, q, fromLen: f.length(), toLen: t.length() };
    }
    this.camAnim = a;
  }

  #updateCamAnim() {
    const a = this.camAnim;
    if (!a) return;
    const t = Math.min((performance.now() - a.start) / a.duration, 1);
    const k = 1 - Math.pow(1 - t, 3);                   // easeOutCubic
    this.controls.target.lerpVectors(a.from.target, a.to.target, k);
    if (a.orbit) {
      const o = a.orbit;
      const off = o.dir.clone().applyQuaternion(new THREE.Quaternion().slerp(o.q, k))
        .multiplyScalar(THREE.MathUtils.lerp(o.fromLen, o.toLen, k));
      this.camera.position.copy(this.controls.target).add(off);
    } else {
      this.camera.position.lerpVectors(a.from.position, a.to.position, k);
    }
    if (t >= 1) this.camAnim = null;
  }

  #zoomStep(scale) {
    const goal = this.#goal();
    // jednokładność względem celu orbity -> środek ekranu zostaje na miejscu
    const offset = goal.position.clone().sub(goal.target);
    const dist = THREE.MathUtils.clamp(offset.length() * scale, this.opts.minDistance, this.opts.maxDistance);
    this.#animateTo({ position: goal.target.clone().add(offset.setLength(dist)) });
  }

  // ---------- zoom do kursora ----------
  #onWheel(e) {
    e.preventDefault();
    if (this.walk) return;
    this.camAnim = null;
    this.#setPointerFromEvent(e);
    // deltaMode 1 = linie (Firefox) -> przeliczamy na piksele
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    let scale = Math.exp(dy * this.opts.zoomSpeed);     // < 1 przybliża, > 1 oddala

    const cam = this.camera.position;
    const target = this.controls.target;
    const p = this.#pickScenePoint() ?? target.clone();  // kursor w niebo -> zwykły zoom do celu

    // ograniczenia odległości
    const distToPoint = cam.distanceTo(p);
    const distToTarget = cam.distanceTo(target);
    if (scale < 1 && distToPoint * scale < this.opts.minDistance) scale = this.opts.minDistance / distToPoint;
    if (scale > 1 && distToTarget * scale > this.opts.maxDistance) scale = this.opts.maxDistance / distToTarget;
    if (Math.abs(scale - 1) < 1e-4) return;

    // Jednokładność względem P: kamera i cel orbity zbliżają się do P w tej samej proporcji.
    // Kierunek kamera->P się nie zmienia, więc punkt zostaje dokładnie pod kursorem,
    // a obrót odbywa się potem wokół miejsca, do którego przybliżono.
    cam.sub(p).multiplyScalar(scale).add(p);
    target.sub(p).multiplyScalar(scale).add(p);
    this.controls.update();
  }

  /** Punkt 3D pod kursorem: ściany/podłogi, a jeśli nic nie trafiono – płaszczyzna gruntu. */
  #pickScenePoint() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = [
      ...this.raycaster.intersectObjects([...this.wallGroup.children, ...this.floorGroup.children, this.ground.mesh], false),
      ...this.raycaster.intersectObjects([...this.objectGroup.children, ...this.openingGroup.children,
        ...this.wallItemGroup.children], true),
    ].sort((a, b) => a.distance - b.distance)[0];
    if (hit) return hit.point;
    return this.raycaster.ray.intersectPlane(this.groundPlane, new THREE.Vector3());
  }

  // ---------- otoczenie ----------
  #setupEnvironment() {
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.2);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.5);
    this.sun.position.copy(SUN_DIR).multiplyScalar(20);
    // cienie: duża mapa dopasowywana do planu (#fitShadow), miękkie krawędzie (PCF + radius)
    const sh = this.sun.shadow;
    sh.mapSize.set(4096, 4096);
    sh.radius = 3;
    sh.blurSamples = 16;
    sh.bias = -0.0004;
    sh.normalBias = 0.02;
    this.scene.add(this.hemi, this.sun, this.sun.target);

    this.roomLights = new THREE.Group();                // światła w pomieszczeniach (efekt roomLights)
    this.scene.add(this.roomLights);

    // grunt z kropkami w węzłach siatki – rozstaw = krok dociągania; delikatne odbicie lustrzane
    this.ground = createGround(80, this.opts.gridStep);
    this.scene.add(this.ground.group);
  }

  /** Ustawienia renderera, świateł i otoczenia dla bieżącego trybu widoku. */
  #applyEffects() {
    const fx = this.opts.effects;
    const r = this.renderer;
    r.toneMapping = fx.toneMapping ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    r.toneMappingExposure = fx.toneMapping ? 0.9 : 1;

    if (fx.environment && !this.envMap) {
      // oświetlenie i odbicia z otoczenia (wnętrze studia) – miękkie światło rozproszone, refleksy na chromie i szkle
      const pmrem = new THREE.PMREMGenerator(r);
      this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    }
    this.scene.environment = fx.environment ? this.envMap : null;
    this.scene.environmentIntensity = 0.22;
    this.scene.background = (fx.fog ? BG_REAL : BG_SIMPLE).clone();
    this.scene.fog = fx.fog ? new THREE.Fog(BG_REAL, 30, 75) : null;

    // Natężenia świateł: mapa otoczenia przejmuje rolę światła rozproszonego (półsfera prawie gaśnie),
    // tone mapping ACES przyciemnia obraz, więc słońce jest wtedy mocniejsze.
    this.hemi.intensity = fx.environment ? 0.12 : fx.toneMapping ? 1.5 : 1.2;
    this.sun.intensity = fx.toneMapping ? (fx.environment ? 3.2 : 2.6) : (fx.environment ? 2.0 : 1.5);
    this.sun.color.set(fx.environment || fx.toneMapping ? 0xfff1df : 0xffffff);
    this.sun.castShadow = fx.shadows;
    this.roomLights.visible = fx.roomLights;
    this.ground.setMirror(fx.mirror);
    this.wallColor = fx.environment ? COLOR_WALL_REAL : COLOR_WALL;
  }

  /** Kamera cienia obejmuje cały plan (ściany i obiekty) – im ciaśniej, tym ostrzejsze cienie. */
  #fitShadow() {
    const box = new THREE.Box3().setFromObject(this.wallGroup).union(new THREE.Box3().setFromObject(this.objectGroup));
    if (box.isEmpty()) box.set(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 3, 5));
    const c = box.getCenter(new THREE.Vector3());
    const radius = box.getSize(new THREE.Vector3()).length() / 2 + 1;
    this.sun.target.position.set(c.x, 0, c.z);
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN_DIR, radius + 10);
    const cam = this.sun.shadow.camera;
    Object.assign(cam, { left: -radius, right: radius, top: radius, bottom: -radius, near: 1, far: 2 * radius + 20 });
    cam.updateProjectionMatrix();
    this.sun.target.updateMatrixWorld();
  }

  /** Ciepłe światło pod "sufitem" każdego pomieszczenia (bez cieni – byłoby za drogo przy wielu pokojach). */
  #buildRoomLights(rooms, height) {
    this.roomLights.children.slice().forEach((l) => { l.dispose?.(); this.roomLights.remove(l); });
    if (!this.opts.effects.roomLights) return;
    for (const { polygon, holes } of rooms) {
      const area = Math.abs(signedArea(polygon));
      // środek ciężkości wielokąta; gdy wypada poza pomieszczeniem (np. kształt L) – środek ramki
      let cx = 0, cz = 0, a2 = 0;
      for (let i = 0; i < polygon.length; i++) {
        const p = polygon[i], q = polygon[(i + 1) % polygon.length];
        const cr = p.x * q.z - q.x * p.z;
        cx += (p.x + q.x) * cr; cz += (p.z + q.z) * cr; a2 += cr;
      }
      let c = a2 ? { x: cx / (3 * a2), z: cz / (3 * a2) } : polygon[0];
      const inside = (p) => pointInPolygon(p, polygon) && !holes.some((h) => pointInPolygon(p, h));
      if (!inside(c)) c = polygon.map((p) => ({ x: (p.x + c.x) / 2, z: (p.z + c.z) / 2 })).find(inside) ?? c;
      const light = new THREE.PointLight(0xffd6a6, Math.min(0.6 + area * 0.05, 2.2), 0, 2);
      light.position.set(c.x, height - 0.3, c.z);
      this.roomLights.add(light);
    }
  }

  // ---------- podgląd rysowanej ściany ----------
  #setupPreview() {
    this.handleGeometry = new THREE.SphereGeometry(1, 16, 12);
    const overlay = (color, opacity = 1) => new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, depthTest: false, depthWrite: false,
    });

    const box = new THREE.BoxGeometry(1, 1, 1);
    box.translate(0, 0.5, 0);
    this.previewWall = new THREE.Mesh(box, new THREE.MeshStandardMaterial({
      color: COLOR_HOVER, transparent: true, opacity: 0.45, depthWrite: false,
    }));
    this.previewCursor = new THREE.Mesh(this.handleGeometry, overlay(COLOR_HOVER));
    this.previewCursor.renderOrder = 11;

    const el = document.createElement('div');
    el.className = 'planner-dim planner-dim-live';
    this.previewLabel = new CSS2DObject(el);

    this.previewGroup = new THREE.Group();
    this.previewGroup.add(this.previewWall, this.previewCursor, this.previewLabel);
    this.previewGroup.visible = false;
    this.scene.add(this.previewGroup);
  }

  #updatePreview() {
    const d = this.draw;
    const active = this.tool === TOOL_DRAW && d.cursor && this.pointerInside && !this.press?.dragging;
    this.previewGroup.visible = !!active;
    this.previewLabel.visible = false;
    this.previewWall.visible = false;
    if (!active) return;

    this.previewCursor.position.set(d.cursor.x, d.cursor.y ?? 0, d.cursor.z);
    const last = d.chain.length ? findPoint(this.data, d.chain.at(-1)) : null;
    if (!last) return;

    const dx = d.cursor.x - last.x, dz = d.cursor.z - last.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) return;
    this.previewWall.visible = true;
    this.previewWall.position.set((last.x + d.cursor.x) / 2, 0, (last.z + d.cursor.z) / 2);
    this.previewWall.rotation.y = -Math.atan2(dz, dx);
    this.previewWall.scale.set(len, DEFAULTS.height, DEFAULTS.thickness);

    this.previewLabel.visible = true;
    this.previewLabel.element.textContent = `${len.toFixed(2).replace('.', ',')} m`;
    this.previewLabel.position.set(this.previewWall.position.x, DEFAULTS.height + 0.1, this.previewWall.position.z);
  }

  // ---------- uchwyty punktów ----------
  /** Punkty, które mają uchwyty: wszystkie (rysowanie) albo punkty zaznaczonej ściany. */
  #handleIds() {
    if (!this.data) return [];
    if (this.tool !== TOOL_DRAW && (!this.opts.wallEditing || (this.pickKinds && !this.pickKinds.has('wall')))) return [];
    if (this.tool === TOOL_DRAW) return this.data.points.map((p) => String(p.id));
    const wall = this.#wallData(this.selectedUuid);
    return wall ? [...new Set(wall.points.map(String))] : [];
  }

  #updateHandles() {
    this.handleGroup.children.slice().forEach((m) => { m.material.dispose(); this.handleGroup.remove(m); });
    if (!this.data) return;
    const heights = pointHeights(this.data);
    for (const id of this.#handleIds()) {
      const p = findPoint(this.data, id);
      if (!p) continue;
      const hot = id === this.hoverPointId || id === this.press?.pointId;
      const mesh = new THREE.Mesh(this.handleGeometry, new THREE.MeshBasicMaterial({
        color: hot ? COLOR_HOVER : this.tool === TOOL_DRAW ? COLOR_HANDLE : COLOR_SELECTED,
        depthTest: false, depthWrite: false, transparent: true,
      }));
      mesh.renderOrder = 10;                            // zawsze na wierzchu (także za ścianą)
      mesh.position.set(p.x, heights.get(id) ?? 0, p.z);
      mesh.userData.pointId = id;
      this.handleGroup.add(mesh);
    }
  }

  /** Stała wielkość uchwytów na ekranie niezależnie od odległości kamery. */
  #scaleHandles() {
    const cam = this.camera.position;
    for (const m of [...this.handleGroup.children, this.previewCursor]) {
      m.scale.setScalar(cam.distanceTo(m.position) * HANDLE_SIZE);
    }
  }

  // ---------- obiekty (meble) ----------
  #buildObjects() {
    this.#clearObjects();
    this.objects = (this.data?.objects ?? []).map((data) => {
      const group = buildObject(data, () => { this.needsModels = true; });
      this.objectGroup.add(group);
      return { data, group };
    });
    this.#applyColors();
    this.#updateGizmo();
  }

  #clearObjects() {
    this.objectGroup.children.slice().forEach((g) => {
      disposeObject(g);
      this.objectGroup.remove(g);
    });
    this.objects = [];
  }

  #placeObject(uuid) {
    const entry = this.objects.find((o) => o.data.uuid === uuid);
    if (entry) placeObject(entry.group, entry.data);
  }

  /** Zaznaczenie obiektu: ramka (wireframe box) + pasek z przyciskami przesuwania i obrotu nad obiektem. */
  #setupGizmo() {
    this.gizmo = new THREE.Group();
    this.gizmo.visible = false;
    this.gizmoBox = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({
      color: COLOR_SELECTED, depthTest: false, transparent: true,
    }));
    this.gizmoBox.renderOrder = 12;

    const bar = document.createElement('div');
    bar.className = 'planner-gizmo';
    bar.innerHTML = `<div class="planner-gizmo-bar">
      <button type="button" data-mode="move" title="Przesuń – przeciągnij" aria-label="Przesuń">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></svg>
      </button>
      <button type="button" data-mode="rotate" title="Obróć – klik = ${ROTATE_CLICK}°, przeciągnij w lewo/prawo – dowolny kąt" aria-label="Obróć">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>
      </button>
      <button type="button" data-action="edit" title="Edytuj – parametry, komentarz, link" aria-label="Edytuj">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>
      </button>
      <button type="button" data-action="delete" class="planner-gizmo-danger" title="Usuń (Delete)" aria-label="Usuń">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>
      </button>
    </div>
    <div class="planner-gizmo-slot"></div>`;
    // miejsce obok przycisków na okno edycji strony (CSS2D – przesuwa się razem z obiektem)
    this.selectionSlot = bar.querySelector('.planner-gizmo-slot');
    for (const btn of bar.querySelectorAll('button[data-action]')) {
      btn.addEventListener('pointerdown', (e) => e.stopPropagation());
      btn.addEventListener('click', () => this.#onGizmoAction(btn.dataset.action));
    }
    for (const btn of bar.querySelectorAll('button[data-mode]')) {
      btn.addEventListener('pointerdown', (e) => this.#onGizmoPress(e, btn));
      btn.addEventListener('pointermove', (e) => {
        if (this.press?.captureEl !== btn) return;
        this.#setPointerFromEvent(e);
        this.#onDragMove(e);
      });
      btn.addEventListener('pointerup', (e) => this.#onRelease(e));
      btn.addEventListener('pointercancel', (e) => this.#onRelease(e));
      btn.addEventListener('wheel', (e) => this.#onWheel(e), { passive: false });
    }
    this.gizmoBar = new CSS2DObject(bar);
    this.gizmo.add(this.gizmoBox, this.gizmoBar);
    this.scene.add(this.gizmo);
  }

  /** Przyciski "edytuj" (zdarzenie planner:edit dla strony) i "usuń" nad zaznaczonym elementem. */
  #onGizmoAction(action) {
    const t = this.#gizmoTarget();
    if (!t) return;
    const uuid = t.data.uuid;
    if (action === 'edit') {
      this.container.dispatchEvent(new CustomEvent('planner:edit', { detail: { kind: t.kind, uuid } }));
    } else if (action === 'delete') {
      if (t.kind === 'object') this.removeObject(uuid);
      else if (t.kind === 'opening') this.removeOpening(uuid);
      else this.removeWallItem(uuid);
    }
  }

  /** Zaznaczony element z ramką: obiekt ({ kind: 'object' }) albo otwór ({ kind: 'opening' }). */
  #gizmoTarget() {
    const obj = this.objects.find((o) => o.data.uuid === this.selectedObjectUuid);
    if (obj) return { kind: 'object', ...obj };
    const op = this.openings.find((o) => o.data.uuid === this.selectedOpeningUuid);
    if (op) return { kind: 'opening', ...op };
    const wi = this.wallItems.find((o) => o.data.uuid === this.selectedWallItemUuid);
    return wi ? { kind: 'wallItem', ...wi } : null;
  }

  #updateGizmo() {
    const target = this.#gizmoTarget();
    this.gizmo.visible = !!target;
    if (!target) return;
    const m = 0.03;
    let box, top;
    if (target.kind === 'object') {
      const { width, depth, height } = objectSize(target.data);
      box = new THREE.BoxGeometry(width + 2 * m, height + m, depth + 2 * m);
      box.translate(0, (height + m) / 2, 0);
      top = height + m;
    } else if (target.kind === 'wallItem') {
      // obiekt na ścianie: od lica (z = 0) na zewnątrz
      const { width, height, depth } = target.group.userData.box;
      box = new THREE.BoxGeometry(width + 2 * m, height + 2 * m, depth + m);
      box.translate(0, height / 2, (depth + m) / 2);
      top = height + m;
    } else {
      // otwór: światło otworu na całą grubość ściany
      const { width, y0, y1, depth, zc } = target.group.userData.box;
      box = new THREE.BoxGeometry(width + 2 * m, y1 - y0 + 2 * m, depth + 2 * m);
      box.translate(0, (y0 + y1) / 2, zc);
      top = y1 + m;
    }
    this.gizmoBox.geometry.dispose();
    this.gizmoBox.geometry = new THREE.EdgesGeometry(box);
    box.dispose();
    this.gizmoBar.position.set(0, top, 0);
    this.gizmoBar.element.dataset.target = target.kind;     // otwór i obiekt na ścianie: bez przycisku obrotu
    this.#syncGizmo();
  }

  /** Ramka podąża za obiektem / otworem (przesuwanie / obrót). */
  #syncGizmo() {
    const entry = this.gizmo.visible && this.#gizmoTarget();
    if (!entry) return;
    this.gizmo.position.copy(entry.group.position);
    this.gizmo.rotation.copy(entry.group.rotation);
  }

  // ---------- wymiary ----------
  /** Punkty planu jako Map(id -> {id, x, z}) – do wymiarów (bez wykrywania pomieszczeń). */
  #pointMap() {
    return new Map((this.data?.points ?? []).map((p) => [String(p.id), { id: String(p.id), x: +p.x, z: +p.z }]));
  }

  #hotDimension() {
    if (this.press?.kind === 'dimension') return this.press.uuid;
    return this.hover.kind === 'dimension' ? this.hover.uuid : null;
  }

  /** Przebudowa samych wymiarów (przeciąganie wymiaru, podświetlenie). */
  #rebuildDimensions() {
    clearDimensions(this.dimGroup);
    if (this.data && this.opts.dimensions) {
      buildDimensions(this.#pointMap(), this.data.dimensions, this.dimGroup, this.#hotDimension(),
        { labels: this.opts.dimensionLabels });
    }
  }

  /** Wymiar pod kursorem (tylko w trybie edycji wymiarów): napis na gruncie albo odległość (w pikselach) od linii. */
  #dimAt() {
    if (!this.opts.dimensions || !this.opts.dimensionEdit || !this.data?.dimensions?.length) return null;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const labels = this.dimGroup.children.filter((o) => o.userData.dimLabel);
    const onLabel = labels.length ? this.raycaster.intersectObjects(labels, false)[0] : null;
    if (onLabel) return onLabel.object.userData.dimension.uuid;
    const el = this.renderer.domElement;
    const w = el.clientWidth, h = el.clientHeight;
    const toPx = (p) => {
      const v = new THREE.Vector3(p.x, DIM_Y, p.z).project(this.camera);
      return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, ok: v.z < 1 };
    };
    const m = { x: (this.pointer.x + 1) / 2 * w, y: (1 - this.pointer.y) / 2 * h };
    const points = this.#pointMap();

    let best = null, bestD = PICK_RADIUS * 0.75;
    for (const dim of this.data.dimensions) {
      const g = dimensionLine(points, dim);
      if (!g) continue;
      const a = toPx(g.a), b = toPx(g.b);
      if (!a.ok || !b.ok) continue;
      const abx = b.x - a.x, aby = b.y - a.y;
      const t = THREE.MathUtils.clamp(((m.x - a.x) * abx + (m.y - a.y) * aby) / (abx * abx + aby * aby || 1), 0, 1);
      const d = Math.hypot(m.x - (a.x + abx * t), m.y - (a.y + aby * t));
      if (d < bestD) { bestD = d; best = dim.uuid; }
    }
    return best;
  }

  /**
   * Punkt pod kursorem (w pikselach ekranu). Punkt to pionowy odcinek od podłogi do korony
   * najwyższej ściany – da się go złapać zarówno przy ziemi, jak i na górze ściany.
   */
  #pointAt(ids) {
    if (!ids.length) return null;
    const el = this.renderer.domElement;
    const w = el.clientWidth, h = el.clientHeight;
    const toPx = (v) => { v.project(this.camera); return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, ok: v.z < 1 }; };
    const m = { x: (this.pointer.x + 1) / 2 * w, y: (1 - this.pointer.y) / 2 * h };
    const heights = pointHeights(this.data);

    let best = null, bestD = PICK_RADIUS;
    for (const id of ids) {
      const p = findPoint(this.data, id);
      if (!p) continue;
      const a = toPx(new THREE.Vector3(p.x, 0, p.z));
      const b = toPx(new THREE.Vector3(p.x, heights.get(id) ?? 0, p.z));
      if (!a.ok && !b.ok) continue;
      const abx = b.x - a.x, aby = b.y - a.y;
      const t = THREE.MathUtils.clamp(((m.x - a.x) * abx + (m.y - a.y) * aby) / (abx * abx + aby * aby || 1), 0, 1);
      const d = Math.hypot(m.x - (a.x + abx * t), m.y - (a.y + aby * t));
      if (d < bestD) { bestD = d; best = id; }
    }
    return best;
  }

  // ---------- wskaźnik ----------
  #setupPointer() {
    const el = this.renderer.domElement;
    el.addEventListener('pointermove', (e) => {
      if (this.walk) {                                  // spacer: rozglądanie (przechwycony kursor albo przeciąganie)
        if (this.walk.locked || (e.buttons & 1)) this.#walkLook(e.movementX, e.movementY);
        return;
      }
      this.#setPointerFromEvent(e);
      this.pointerInside = true;
      this.#onDragMove(e);
    });
    el.addEventListener('pointerleave', () => { this.pointerInside = false; });
    // dwuklik w element – kamera płynnie podjeżdża i patrzy na niego (bez filtra trybu: każdy obiekt)
    el.addEventListener('dblclick', (e) => {
      if (this.walk || this.tool === TOOL_DRAW) return;
      this.#setPointerFromEvent(e);
      const hit = this.#sceneHit(new Set(['object', 'opening', 'wallItem', 'wall']));
      if (hit) this.focusOn(hit.kind, hit.uuid);
    });
    // spacer: klik (bez przeciągania) przechwytuje kursor – rozglądanie samym ruchem myszy
    el.addEventListener('click', (e) => {
      const w = this.walk;
      if (!w || w.locked || !w.down || Math.hypot(e.clientX - w.down.x, e.clientY - w.down.y) > CLICK_TOLERANCE) return;
      try { el.requestPointerLock?.()?.catch?.(() => {}); } catch { /* brak pointer lock – zostaje przeciąganie */ }
    });
    el.addEventListener('pointerup', (e) => this.#onRelease(e));
    el.addEventListener('pointercancel', (e) => this.#onRelease(e));

    // Faza capture na kontenerze -> wykonuje się PRZED OrbitControls (nasłuchuje na canvasie).
    // Wciśnięcie na ścianie / uchwycie wyłącza obrót kamery, żeby ruch myszy przesuwał element.
    this.onPressCapture = (e) => this.#onPress(e);
    this.container.addEventListener('pointerdown', this.onPressCapture, true);
  }

  #setPointerFromEvent(e) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }

  // ---------- zaznaczanie i przesuwanie ----------
  #onPress(e) {
    if (this.walk) {
      if (e.target === this.renderer.domElement) this.walk.down = { x: e.clientX, y: e.clientY };
      return;
    }
    if (e.target !== this.renderer.domElement || e.button !== 0 || this.press) return;
    this.#setPointerFromEvent(e);
    this.press = { x: e.clientX, y: e.clientY, pointerId: e.pointerId, kind: 'background', dragging: false };
    if (this.tool !== TOOL_SELECT) return;              // rysowanie: klik obsługuje #onRelease, ruch = kamera
    if (this.opts.floorEdit) return;                    // edycja podłogi: klik obsługuje #onRelease, ruch = kamera

    // kolejność: uchwyty punktów zaznaczonej ściany, wymiary, a potem to, co pierwsze trafi promień (ściana / obiekt)
    const pointId = this.#pointAt(this.#handleIds());
    const dimId = pointId ? null : this.#dimAt();
    const hit = pointId || dimId ? null : this.#sceneHit();
    if (!pointId && !dimId && !hit) return;             // tło -> zwykła obsługa OrbitControls
    if (hit?.kind === 'wall' && !this.opts.wallEditing) {
      // edycja ścian wyłączona: ścianę można tylko zaznaczyć (klik), ruch myszy obraca kamerę
      Object.assign(this.press, { kind: 'wall', uuid: hit.uuid });
      return;
    }

    let moving = [], grabY, axis = null;
    if (pointId) {
      const p = findPoint(this.data, pointId);
      moving = [p];
      grabY = pointHeights(this.data).get(pointId) ?? 0;
      Object.assign(this.press, { kind: 'point', pointId });
    } else if (dimId) {
      const dim = this.#dimData(dimId);
      grabY = DIM_Y;
      Object.assign(this.press, { kind: 'dimension', uuid: dimId, orig: { offset: +dim.offset || 0 } });
    } else if (hit.kind === 'opening') {
      const op = this.#openingData(hit.uuid);
      const entry = this.openings.find((o) => o.data.uuid === hit.uuid);
      // gdzie chwycono otwór względem jego środka (wzdłuż ściany) – otwór nie "przeskakuje" środkiem pod kursor
      const local = entry ? entry.group.worldToLocal(hit.point.clone()) : { x: 0 };
      grabY = hit.point.y;
      Object.assign(this.press, { kind: 'opening', uuid: hit.uuid, grab: local.x, orig: { wall: op.wall, offset: op.offset } });
    } else if (hit.kind === 'wallItem') {
      const item = this.#wallItemData(hit.uuid);
      const wall = this.#wallData(item.wall);
      const pr = wall && projectOnWall(this.data, wall, hit.point);
      grabY = hit.point.y;
      Object.assign(this.press, {
        kind: 'wallItem', uuid: hit.uuid, orig: { ...item },
        grab: { t: pr ? pr.along - item.offset : 0, y: hit.point.y - item.elevation },
      });
    } else if (hit.kind === 'object') {
      const obj = this.#objectData(hit.uuid);
      grabY = hit.point.y;
      Object.assign(this.press, { kind: 'object', uuid: hit.uuid, orig: { x: +obj.x || 0, z: +obj.z || 0 } });
    } else {
      const wall = this.#wallData(hit.uuid);
      moving = [...new Set(wall.points.map(String))].map((id) => findPoint(this.data, id)).filter(Boolean);
      grabY = hit.point.y;
      // ściana z 2 punktów przesuwa się tylko prostopadle do siebie, łamana – swobodnie
      if (moving.length === 2) {
        const [a, b] = moving;
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len > 1e-6) axis = new THREE.Vector2(-(b.z - a.z) / len, (b.x - a.x) / len);
      }
      Object.assign(this.press, { kind: 'wall', uuid: hit.uuid });
    }

    this.renderer.domElement.setPointerCapture(e.pointerId);
    this.#startDrag(e, grabY, { axis, moving: moving.map((p) => ({ p, x: p.x, z: p.z })) });
    this.#updateHandles();
  }

  /** Wspólny początek przeciągania: blokada kamery i płaszczyzna ruchu na wysokości chwytu. */
  #startDrag(e, grabY, extra = {}) {
    this.controls.enabled = false;
    this.camAnim = null;
    // ruch liczony na poziomej płaszczyźnie na wysokości chwytu -> element "trzyma się" kursora
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -grabY);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const start = this.raycaster.ray.intersectPlane(plane, new THREE.Vector3());
    if (!start && this.press.kind !== 'rotate') { this.#abortPress(e); return; }
    Object.assign(this.press, { drag: true, plane, start, ...extra });
  }

  /** Przyciski nad zaznaczonym obiektem: przesuwanie (przeciągnij) i obrót (przeciągnij w poziomie / klik). */
  #onGizmoPress(e, btn) {
    const obj = this.#objectData(this.selectedObjectUuid);
    const op = this.#openingData(this.selectedOpeningUuid);
    const wi = this.#wallItemData(this.selectedWallItemUuid);
    if (e.button !== 0 || this.press || (!obj && !op && !wi)) return;
    e.preventDefault();
    e.stopPropagation();
    btn.setPointerCapture(e.pointerId);
    this.#setPointerFromEvent(e);
    if (op) {
      // otwór: przycisk przesuwania przesuwa wzdłuż ściany (środek otworu idzie za kursorem)
      this.press = {
        x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false, captureEl: btn,
        kind: 'opening', uuid: op.uuid, grab: 0, orig: { wall: op.wall, offset: op.offset },
      };
      this.#startDrag(e, 0);
      return;
    }
    if (wi) {
      // obiekt na ścianie: przycisk jest nad górną krawędzią – ta krawędź idzie za kursorem
      const { height } = wallItemSize(wi);
      this.press = {
        x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false, captureEl: btn,
        kind: 'wallItem', uuid: wi.uuid, grab: { t: 0, y: height }, orig: { ...wi },
      };
      this.#startDrag(e, 0);
      return;
    }
    const rotate = btn.dataset.mode === 'rotate';
    this.press = {
      x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false, captureEl: btn,
      kind: rotate ? 'rotate' : 'object', uuid: obj.uuid,
      orig: { x: +obj.x || 0, z: +obj.z || 0, rotation: +obj.rotation || 0 },
    };
    this.#startDrag(e, objectSize(obj).height);
  }

  #abortPress(e) {
    const el = this.press?.captureEl ?? this.renderer.domElement;
    this.press = null;
    this.controls.enabled = true;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
  }

  #step() { return this.opts.snap ? this.opts.gridStep : FINE_STEP; }

  #onDragMove(e) {
    const pr = this.press;
    if (!pr?.drag || e.pointerId !== pr.pointerId) return;
    if (!pr.dragging) {
      if (Math.hypot(e.clientX - pr.x, e.clientY - pr.y) <= CLICK_TOLERANCE) return;
      pr.dragging = true;
      if (pr.kind === 'wall') this.select(pr.uuid);
      if (pr.kind === 'object' || pr.kind === 'rotate') this.selectObject(pr.uuid);
      if (pr.kind === 'opening') this.selectOpening(pr.uuid);
      if (pr.kind === 'wallItem') this.selectWallItem(pr.uuid);
      // wymiary znikają na czas przeciągania ściany / punktu
      if (pr.kind === 'wall' || pr.kind === 'point') clearDimensions(this.dimGroup);
    }
    const step = this.#step();
    const toGrid = (v) => snap(v, step);

    if (pr.kind === 'rotate') {
      // przeciąganie w prawo = obrót zgodnie z ruchem wskazówek zegara (patrząc z góry)
      const obj = this.#objectData(pr.uuid);
      let r = pr.orig.rotation - (e.clientX - pr.x) * ROTATE_PER_PX;
      r = this.opts.snap ? Math.round(r / ROTATE_SNAP) * ROTATE_SNAP : Math.round(r);
      obj.rotation = normAngle(r);
      this.#placeObject(pr.uuid);
      this.#emitObject();
      return;
    }

    if (pr.kind === 'opening') {
      this.#dragOpening(pr);
      return;
    }
    if (pr.kind === 'wallItem') {
      this.#dragWallItem(pr);
      return;
    }

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const p = this.raycaster.ray.intersectPlane(pr.plane, new THREE.Vector3());
    if (!p) return;
    let dx = p.x - pr.start.x, dz = p.z - pr.start.z;

    if (pr.kind === 'dimension') {
      // offset = odległość linii wymiarowej od punktów, mierzona wzdłuż normalnej wymiaru
      const dim = this.#dimData(pr.uuid);
      const g = dim && dimensionLine(this.#pointMap(), { ...dim, offset: 0 });
      if (!g) return;
      dim.offset = toGrid(pr.orig.offset + dx * g.n.x + dz * g.n.z);
      this.#rebuildDimensions();
      this.hover = { kind: null, uuid: null };          // odśwież opis (planner:hover) z nowym offsetem
      this.#setHovered('dimension', pr.uuid);
      return;
    }

    if (pr.kind === 'object') {
      // obiekt: środek w węźle siatki
      const obj = this.#objectData(pr.uuid);
      obj.x = toGrid(pr.orig.x + dx);
      obj.z = toGrid(pr.orig.z + dz);
      this.#placeObject(pr.uuid);
      this.#emitObject();
      return;
    }

    const anchor = pr.moving[0];
    if (pr.kind === 'point') {
      // jeden punkt: pozycja bezwzględna w węźle siatki
      dx = toGrid(anchor.x + dx) - anchor.x;
      dz = toGrid(anchor.z + dz) - anchor.z;
    } else if (pr.axis) {
      // ściana prosta: tylko prostopadle; ściana w osi X/Z ląduje licem na siatce
      const d = dx * pr.axis.x + dz * pr.axis.y;
      if (Math.abs(pr.axis.x) > 0.999) { dx = toGrid(anchor.x + pr.axis.x * d) - anchor.x; dz = 0; }
      else if (Math.abs(pr.axis.y) > 0.999) { dz = toGrid(anchor.z + pr.axis.y * d) - anchor.z; dx = 0; }
      else { const s = toGrid(d); dx = pr.axis.x * s; dz = pr.axis.y * s; }
    } else {
      // ściana łamana: swobodnie, pierwszy punkt w węźle siatki
      dx = toGrid(anchor.x + dx) - anchor.x;
      dz = toGrid(anchor.z + dz) - anchor.z;
    }

    for (const m of pr.moving) {
      m.p.x = +(m.x + dx).toFixed(4);
      m.p.z = +(m.z + dz).toFixed(4);
    }
    this.needsRebuild = true;
  }

  /**
   * Przesuwanie otworu: promień spod kursora trafia w ścianę -> otwór przechodzi na nią (najbliższy odcinek),
   * trafia w sam otwór -> zostaje na swojej ścianie; poza ścianami – rzut punktu na gruncie na bieżącą ścianę.
   */
  #dragOpening(pr) {
    const op = this.#openingData(pr.uuid);
    if (!op) return;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const own = this.openings.find((o) => o.data.uuid === pr.uuid)?.group;
    const hit = [
      ...this.raycaster.intersectObjects(this.wallGroup.children, false),
      ...(own ? this.raycaster.intersectObject(own, true) : []),
    ].sort((a, b) => a.distance - b.distance)[0];
    let wallId = op.wall, point = hit?.point;
    if (hit?.object.userData.wall) wallId = hit.object.userData.wall.uuid;
    if (!point) point = this.raycaster.ray.intersectPlane(this.groundPlane, new THREE.Vector3());
    if (!point) return;
    const wall = this.#wallData(wallId);
    const placed = wall && placeOnWall(this.data, wall, point, openingSize(op).width, this.#step(), pr.grab);
    if (!placed || (wallId === op.wall && placed.offset === op.offset)) return;
    op.wall = wallId;
    op.offset = placed.offset;
    this.needsRebuild = true;
    this.#emitOpening();
  }

  /**
   * Przesuwanie obiektu na ścianie po licu (wzdłuż i w pionie). Trafienie w lico innej ściany (albo drugiej
   * strony tej samej) przenosi obiekt na to lico; trafienie w sam obiekt – zostaje na swoim licu.
   */
  #dragWallItem(pr) {
    const item = this.#wallItemData(pr.uuid);
    if (!item) return;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const own = this.wallItems.find((o) => o.data.uuid === pr.uuid)?.group;
    const hit = [
      ...this.raycaster.intersectObjects(this.wallGroup.children, false),
      ...(own ? this.raycaster.intersectObject(own, true) : []),
    ].sort((a, b) => a.distance - b.distance)[0];
    if (!hit) return;
    let wallId = item.wall, side = item.side;
    const wallHit = hit.object.userData.wall;
    if (wallHit) wallId = wallHit.uuid;
    const wall = this.#wallData(wallId);
    const proj = wall && projectOnWall(this.data, wall, hit.point);
    if (!proj) return;
    if (wallHit && hit.face) {
      // lico z normalnej trafionej ściany (korona i końce ściany nie zmieniają strony)
      const nr = hit.face.normal;
      const along = Math.abs(nr.x * proj.seg.u.x + nr.z * proj.seg.u.z);
      if (Math.abs(nr.y) < 0.5 && along < 0.7) side = nr.x * proj.n.x + nr.z * proj.n.z > 0 ? 'left' : 'right';
    }
    const step = this.#step();
    const offset = +(snap(proj.along - pr.grab.t - proj.seg.start, step) + proj.seg.start).toFixed(4);
    const elevation = Math.max(0, snap(hit.point.y - pr.grab.y, step));
    if (wallId === item.wall && side === item.side && offset === item.offset && elevation === item.elevation) return;
    Object.assign(item, { wall: wallId, side, offset, elevation });
    this.needsWallItems = true;
    this.#emitWallItem();
  }

  #onRelease(e) {
    const pr = this.press;
    if (!pr || e.pointerId !== pr.pointerId) return;
    this.#abortPress(e);

    if (pr.dragging) {
      if (pr.kind === 'dimension') this.#rebuildDimensions();
      else if (pr.kind === 'wall' || pr.kind === 'point' || pr.kind === 'opening' || pr.kind === 'wallItem') {
        this.needsRebuild = false;
        this.#rebuild();                                // pełna przebudowa razem z wymiarami
      }
      this.#emitChange();
      return;
    }
    const isClick = e.type === 'pointerup' && Math.hypot(e.clientX - pr.x, e.clientY - pr.y) <= CLICK_TOLERANCE;
    if (pr.kind === 'rotate') {                         // klik w przycisk obrotu = obrót o stały kąt
      if (isClick) this.rotateObject(pr.uuid, ROTATE_CLICK);
      return;
    }
    if (pr.captureEl) return;                           // klik w przycisk przesuwania – nic
    if (pr.kind === 'point') { this.#updateHandles(); return; }
    if (!isClick) return;                               // ruch na tle = obrót kamery

    if (this.tool === TOOL_DRAW) {
      this.#drawClick();
      return;
    }
    if (this.opts.floorEdit) {
      this.selectFloor(this.#floorHit());
      return;
    }
    // klik: ściana / obiekt -> zaznacz, tło -> odznacz
    const target = ['wall', 'object', 'opening', 'wallItem'].includes(pr.kind) ? pr : pr.kind === 'background' ? this.#sceneHit() : null;
    if (pr.kind === 'dimension') return;
    if (target?.kind === 'wallItem') this.selectWallItem(target.uuid);
    else if (target?.kind === 'opening') this.selectOpening(target.uuid);
    else if (target?.kind === 'object') this.selectObject(target.uuid);
    else if (target?.kind === 'wall') this.select(target.uuid);
    else { this.select(null); this.selectObject(null); this.selectOpening(null); this.selectWallItem(null); }
  }

  // ---------- rysowanie ścian ----------
  /**
   * Gdzie wyląduje kolejny punkt: istniejący punkt pod kursorem, punkt na licu ściany pod kursorem
   * (ściana zostanie w tym miejscu podzielona) albo węzeł siatki na gruncie.
   */
  #updateDrawCursor() {
    const d = this.draw;
    const step = this.#step();
    let id = this.#pointAt(this.data.points.map((p) => String(p.id)));
    let cursor = null, targetWall = null;

    if (!id) {
      const hit = this.#wallHit();
      const onWall = hit && this.#projectOnWall(hit.object.userData.wall.uuid, hit.point, step);
      if (onWall?.pointId) id = onWall.pointId;         // blisko końca ściany -> jej punkt
      else if (onWall) { cursor = onWall.cursor; targetWall = onWall.target; }
    }
    if (id) {
      const p = findPoint(this.data, id);
      cursor = { x: p.x, z: p.z, y: pointHeights(this.data).get(id) ?? 0 };
    } else if (!cursor) {
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const g = this.raycaster.ray.intersectPlane(this.groundPlane, new THREE.Vector3());
      cursor = g ? { x: snap(g.x, step), z: snap(g.z, step), y: 0 } : null;
    }

    d.cursor = cursor;
    d.targetWall = targetWall;
    if (id !== d.targetId) {
      d.targetId = id;
      this.hoverPointId = id;
      this.#updateHandles();
    }
  }

  /** Rzut punktu trafienia na linię odniesienia najbliższego odcinka ściany (z dociąganiem do siatki). */
  #projectOnWall(wallId, hitPoint, step) {
    const wall = this.#wallData(wallId);
    if (!wall) return null;
    const pts = wall.points.map((id) => findPoint(this.data, id));
    let best = null;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (!a || !b) continue;
      const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz;
      if (len2 < 1e-9) continue;
      // najpierw dociągnięcie do siatki, potem z powrotem na linię ściany
      const gx = snap(hitPoint.x, step), gz = snap(hitPoint.z, step);
      const t = THREE.MathUtils.clamp(((gx - a.x) * dx + (gz - a.z) * dz) / len2, 0, 1);
      const x = a.x + dx * t, z = a.z + dz * t;
      const dist = Math.hypot(hitPoint.x - x, hitPoint.z - z);
      if (!best || dist < best.dist) best = { i, a, b, t, x, z, dist, len: Math.sqrt(len2) };
    }
    if (!best) return null;
    const END = 0.02;                                   // [m] przy samym końcu -> istniejący punkt
    if (best.t * best.len < END) return { pointId: String(best.a.id) };
    if ((1 - best.t) * best.len < END) return { pointId: String(best.b.id) };
    return {
      cursor: { x: +best.x.toFixed(4), z: +best.z.toFixed(4), y: wall.height ?? DEFAULTS.height },
      target: { wallId, segIndex: best.i },
    };
  }

  #drawClick() {
    this.#updateDrawCursor();
    const d = this.draw;
    if (!d.cursor) return;
    let target = d.targetId;
    if (!target && d.targetWall) {
      // klik w lico ściany: wstawiamy tam punkt, dalej działa jak klik w istniejący punkt
      target = splitWall(this.data, d.targetWall.wallId, d.targetWall.segIndex, d.cursor.x, d.cursor.z);
    }

    // pierwszy klik: początek ciągu (istniejący punkt albo nowy)
    if (!d.chain.length) {
      const id = target ?? addPoint(this.data, d.cursor.x, d.cursor.z).id;
      d.chain = [id];
      d.createdStart = !target;
      this.#rebuild();
      this.#emitTool();
      return;
    }

    const last = d.chain.at(-1);
    if (target === last) return;                        // ten sam punkt – nic
    if (target === d.chain[0] && d.chain.length < 3) return;   // ściana tam i z powrotem
    if (target) {
      // dociągnięcie do istniejącego punktu (także początkowego) kończy ciąg;
      // jeśli ściany zamknęły obszar, pomieszczenie z podłogą powstaje samo (rooms.js)
      addWall(this.data, last, target);
      this.#endChain();
    } else {
      const p = addPoint(this.data, d.cursor.x, d.cursor.z);
      addWall(this.data, last, p.id);
      d.chain.push(p.id);
    }
    this.#rebuild();
    this.#emitChange();
    this.#emitTool();
  }

  /** Kończy rysowany ciąg; samotny, nowo dodany punkt startowy (bez ścian) jest usuwany. */
  #endChain() {
    const d = this.draw;
    if (d.chain.length === 1 && d.createdStart && !isPointUsed(this.data, d.chain[0])) {
      removePoint(this.data, d.chain[0]);
    }
    d.chain = [];
    d.createdStart = false;
    this.#updatePreview();
  }

  #emitChange() {
    this.container.dispatchEvent(new CustomEvent('planner:change', { detail: { data: this.getData() } }));
  }

  #emitObject() {
    this.#syncGizmo();
    const obj = this.#objectData(this.selectedObjectUuid);
    this.container.dispatchEvent(new CustomEvent('planner:select-object', { detail: obj ? { ...obj } : null }));
  }

  #emitSelect() {
    this.container.dispatchEvent(new CustomEvent('planner:select', { detail: this.#wallData(this.selectedUuid) }));
  }

  #emitWallItem() {
    this.#syncGizmo();
    const item = this.#wallItemData(this.selectedWallItemUuid);
    this.container.dispatchEvent(new CustomEvent('planner:select-wall-item', {
      detail: item ? this.#wallItemDetail(item) : null,
    }));
  }

  #wallItemDetail(item) {
    return { ...item, ...wallItemSize(item), wallName: this.#wallData(item.wall)?.name ?? null };
  }

  #emitOpening() {
    this.#syncGizmo();
    const op = this.#openingData(this.selectedOpeningUuid);
    this.container.dispatchEvent(new CustomEvent('planner:select-opening', { detail: op ? this.#openingDetail(op) : null }));
  }

  /** Dane otworu dla zdarzeń: z wymiarami po dopasowaniu do ściany i nazwą ściany. */
  #openingDetail(op) {
    const box = this.openings.find((o) => o.data === op)?.group.userData.box;
    return {
      ...op, ...openingSize(op),
      ...(box ? { width: +box.width.toFixed(4), height: +(box.y1 - box.y0).toFixed(4), sill: +box.y0.toFixed(4) } : {}),
      wallName: this.#wallData(op.wall)?.name ?? null,
    };
  }

  #emitTool() {
    this.container.dispatchEvent(new CustomEvent('planner:tool', {
      detail: {
        tool: this.tool, drawing: this.draw.chain.length > 0,
        dimensionEdit: this.opts.dimensionEdit, floorEdit: this.opts.floorEdit,
      },
    }));
  }

  #wallData(uuid) {
    return uuid == null ? null : this.data?.walls?.find((w) => w.uuid === uuid) ?? null;
  }

  #objectData(uuid) {
    return uuid == null ? null : this.data?.objects?.find((o) => o.uuid === uuid) ?? null;
  }

  #wallItemData(uuid) {
    return uuid == null ? null : this.data?.wallItems?.find((o) => o.uuid === uuid) ?? null;
  }

  #openingData(uuid) {
    return uuid == null ? null : this.data?.openings?.find((o) => o.uuid === uuid) ?? null;
  }

  #dimData(uuid) {
    return uuid == null ? null : this.data?.dimensions?.find((d) => d.uuid === uuid) ?? null;
  }

  #resize() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.labelRenderer.setSize(w, h);
    this.post?.setSize(w, h);
    const px = this.renderer.getPixelRatio();
    this.ground.setSize(w * px, h * px);
  }

  // ---------- budowanie sceny ----------
  /** Przebudowa ścian i podłóg z this.data; wymiary tylko poza przeciąganiem. */
  #rebuild({ dimensions = true } = {}) {
    this.#clear();
    const plan = resolvePlan(this.data);
    this.data.rooms = plan.rooms.map((r) => r.data);   // pomieszczenia wynikają z obrysu ścian
    const footprints = computeWallFootprints(plan);
    const fx = this.opts.effects;
    const openings = resolveOpenings(this.data, plan.walls, footprints);   // otwory dopasowane do ścian
    this.walls = buildWalls(footprints, this.wallGroup, this.wallColor, {
      edges: this.opts.wallEdges, roughness: fx.environment ? 0.92 : 1, ao: fx.wallAO, openings: openingCuts(openings),
    });
    this.openings = buildOpenings(openings, footprints, this.openingGroup, () => { this.needsModels = true; });
    this.lastPlan = { walls: plan.walls, footprints };   // do przebudowy samych obiektów na ścianie
    this.#buildWallItems();
    if (this.selectedOpeningUuid && !this.#openingData(this.selectedOpeningUuid)) this.selectOpening(null);
    if (this.selectedWallItemUuid && !this.#wallItemData(this.selectedWallItemUuid)) this.selectWallItem(null);
    this.#updateGizmo();
    buildFloors(plan.rooms, this.floorGroup, (room, i) => this.#floorMaterial(room, i));
    if (this.selectedRoomUuid && !plan.rooms.some((r) => r.data.uuid === this.selectedRoomUuid)) this.selectFloor(null);
    const height = Math.min(...plan.walls.map((w) => w.height), DEFAULTS.height);
    if (dimensions || this.roomLights.children.length !== plan.rooms.length) this.#buildRoomLights(plan.rooms, height);
    this.#fitShadow();
    syncDimensions(this.data, footprints);             // każdy odcinek ściany ma swój wymiar w data.dimensions
    if (dimensions && this.opts.dimensions) {
      buildDimensions(plan.points, this.data.dimensions, this.dimGroup, this.#hotDimension(),
        { labels: this.opts.dimensionLabels });
    }
    this.#applyColors();
    this.#updateHandles();
  }

  /** Materiał podłogi: wybrany komponent pomieszczenia (room.floor), domyślne panele (efekt floorPanels) albo odcień. */
  #floorMaterial(room, i) {
    const fx = this.opts.effects;
    const type = room.floor ?? (fx.floorPanels ? DEFAULT_FLOOR : null);
    const component = type ? getComponent('floor', type) : null;
    if (!component) return tintMaterial(i);
    return floorMaterial(component, this.#floorTexturesFor(component), fx.floorPanels);
  }

  #floorTexturesFor(component) {
    let t = this.floorTextures.get(component.type);
    if (!t) {
      t = createFloorTextures(component, this.renderer.capabilities.getMaxAnisotropy());
      this.floorTextures.set(component.type, t);
    }
    return t;
  }

  #roomDetail(uuid) {
    const mesh = this.floorGroup.children.find((m) => m.userData.room?.uuid === uuid);
    if (!mesh) return null;
    const room = mesh.userData.room;
    const type = room.floor ?? (this.opts.effects.floorPanels ? DEFAULT_FLOOR : null);
    return {
      uuid: room.uuid, name: room.name, area: +mesh.userData.area.toFixed(2),
      floor: room.floor ?? null, floorName: type ? getComponent('floor', type)?.name ?? type : null,
    };
  }

  #emitFloor() {
    this.container.dispatchEvent(new CustomEvent('planner:select-floor', {
      detail: this.selectedRoomUuid ? this.#roomDetail(this.selectedRoomUuid) : null,
    }));
  }

  /** Podłoga pod kursorem (ściany zasłaniają) → uuid pomieszczenia. */
  #floorHit() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects([...this.wallGroup.children, ...this.floorGroup.children], false)[0];
    return hit?.object.userData.room?.uuid ?? null;
  }

  // ---------- spacer (pierwsza osoba) ----------
  #emitWalk() {
    this.container.dispatchEvent(new CustomEvent('planner:walk', {
      detail: { active: !!this.walk, locked: !!this.walk?.locked },
    }));
  }

  /**
   * Miejsce startu: podłoga pod środkiem widoku, a gdy tam jej nie ma – środek największego pomieszczenia.
   * Miejsce musi być wolne: z góry widać podłogę (nie ścianę) w środku i w promieniu ciała dookoła.
   */
  #walkStart() {
    const down = new THREE.Vector3(0, -1, 0);
    const targets = [...this.wallGroup.children, ...this.floorGroup.children];
    const free = (x, z) => {
      this.raycaster.set(new THREE.Vector3(x, 10, z), down);
      return this.raycaster.intersectObjects(targets, false)[0]?.object.userData.room != null;
    };
    // próbki co 5 cm w krzyżu i po przekątnych do promienia ciała – łapią też cienkie ścianki działowe
    const samples = [[0, 0]];
    for (let d = 0.05; d <= WALK_RADIUS * 1.2 + 1e-6; d += 0.05) {
      samples.push([d, 0], [-d, 0], [0, d], [0, -d], [d * 0.7, d * 0.7], [-d * 0.7, d * 0.7], [d * 0.7, -d * 0.7], [-d * 0.7, -d * 0.7]);
    }
    const onFloor = (x, z) => samples.every(([dx, dz]) => free(x + dx, z + dz));
    const t = this.controls.target;
    if (onFloor(t.x, t.z)) return { x: t.x, z: t.z };
    // najbliższe wolne miejsce wokół środka widoku (spirala do 3 m)
    for (let rad = 0.2; rad <= 3; rad += 0.2) {
      const n = Math.ceil((2 * Math.PI * rad) / 0.2);
      for (let k = 0; k < n; k++) {
        const x = t.x + Math.cos((k / n) * Math.PI * 2) * rad, z = t.z + Math.sin((k / n) * Math.PI * 2) * rad;
        if (onFloor(x, z)) return { x, z };
      }
    }
    const floors = [...this.floorGroup.children].sort((a, b) => b.userData.area - a.userData.area);
    for (const f of floors) {
      const c = new THREE.Box3().setFromObject(f).getCenter(new THREE.Vector3());
      if (onFloor(c.x, c.z)) return { x: c.x, z: c.z };
      const pos = f.geometry.attributes.position;          // np. pomieszczenie w kształcie L – środek trójkąta
      const p = new THREE.Vector3();
      for (let i = 0; i + 2 < pos.count; i += 3) {
        p.set(0, 0, 0);
        for (let k = 0; k < 3; k++) p.add(new THREE.Vector3().fromBufferAttribute(pos, i + k));
        p.multiplyScalar(1 / 3);
        if (onFloor(p.x, p.z)) return { x: p.x, z: p.z };
      }
    }
    return { x: t.x, z: t.z };
  }

  #walkApplyRotation() {
    this.camera.rotation.set(this.walk.pitch, this.walk.yaw, 0, 'YXZ');
  }

  #walkLook(dx, dy) {
    const w = this.walk;
    w.yaw -= dx * WALK_LOOK;
    w.pitch = THREE.MathUtils.clamp(w.pitch - dy * WALK_LOOK, -1.4, 1.4);
    this.#walkApplyRotation();
  }

  #onWalkKey(e) {
    if (e.target.closest?.('input, select, textarea')) return;
    const k = WALK_KEYS[e.code];
    if (!k) return;
    e.preventDefault();
    if (e.type === 'keydown') this.walk.keys.add(k); else this.walk.keys.delete(k);
  }

  /** Ruch w tej klatce: kierunek z klawiszy, osobno w x i z – przy ścianie "ślizga się" wzdłuż niej. */
  #updateWalk() {
    const w = this.walk, now = performance.now();
    const dt = Math.min(0.05, (now - w.last) / 1000);
    w.last = now;
    const k = w.keys;
    const fwd = (k.has('f') ? 1 : 0) - (k.has('b') ? 1 : 0);
    const str = (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0);
    if (!fwd && !str) return;
    const sin = Math.sin(w.yaw), cos = Math.cos(w.yaw);
    let mx = -sin * fwd + cos * str, mz = -cos * fwd - sin * str;
    const len = Math.hypot(mx, mz);
    const dist = (k.has('run') ? WALK_RUN : WALK_SPEED) * dt;
    mx = mx / len * dist; mz = mz / len * dist;
    const pos = this.camera.position;
    if (mx && !this.#walkBlocked(mx, 0)) pos.x += mx;
    if (mz && !this.#walkBlocked(0, mz)) pos.z += mz;
  }

  /** Czy ruch o (dx, dz) wejdzie w ścianę albo mebel: promienie na wysokości kolan i piersi, środek i boki ciała. */
  #walkBlocked(dx, dz) {
    const len = Math.hypot(dx, dz);
    const dir = new THREE.Vector3(dx / len, 0, dz / len);
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const pos = this.camera.position;
    const origin = new THREE.Vector3();
    this.raycaster.far = len + WALK_RADIUS;
    try {
      for (const h of [0.35, 1.1]) {
        for (const s of [-0.7, 0, 0.7]) {
          origin.set(pos.x + side.x * s * WALK_RADIUS, h, pos.z + side.z * s * WALK_RADIUS);
          this.raycaster.set(origin, dir);
          if (this.raycaster.intersectObjects(this.wallGroup.children, false).length) return true;
          if (this.raycaster.intersectObjects(this.objectGroup.children, true).length) return true;
        }
      }
      return false;
    } finally {
      this.raycaster.far = Infinity;
    }
  }

  /** Obiekty na ścianach (z ostatnich obrysów ścian) – osobno, bo przy ich przesuwaniu ściany się nie zmieniają. */
  #buildWallItems() {
    this.wallItemGroup.children.slice().forEach((g) => { disposeObject(g); this.wallItemGroup.remove(g); });
    const { walls, footprints } = this.lastPlan ?? {};
    if (!walls) { this.wallItems = []; return; }
    const resolved = resolveWallItems(this.data, walls, footprints);
    this.wallItems = buildWallItems(resolved, footprints, this.wallItemGroup, () => { this.needsModels = true; });
  }

  #clear() {
    for (const g of [this.wallGroup, this.floorGroup, this.openingGroup]) {
      g.children.slice().forEach((m) => {
        disposeObject(m);
        g.remove(m);
      });
    }
    clearDimensions(this.dimGroup);
    this.walls = [];
    this.openings = [];
  }

  #frame() {
    const box = new THREE.Box3().setFromObject(this.wallGroup);
    if (box.isEmpty()) box.set(new THREE.Vector3(-4, 0, -4), new THREE.Vector3(4, 2.7, 4));   // pusty plan
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length();
    this.homeCenter.set(c.x, 0.5, c.z);
    this.camAnim = null;

    this.controls.target.copy(this.homeCenter);
    this.camera.position.set(c.x + size * 0.7, size * 0.8, c.z + size * 0.7);
    this.homeDistance = this.camera.position.distanceTo(this.homeCenter);
    this.controls.update();
  }

  // ---------- co klatkę ----------
  #wallHit() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.intersectObjects(this.wallGroup.children, false)[0] ?? null;
  }

  /** Pierwsze trafienie promienia: ściana albo obiekt → { kind, uuid, point }. */
  /**
   * Pierwsze trafienie promienia: ściana albo obiekt → { kind, uuid, point }.
   * Rodzaje spoza setPickKinds są pomijane (promień "przechodzi" przez nie do następnego trafienia).
   */
  #sceneHit(kinds = this.pickKinds) {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = [
      ...this.raycaster.intersectObjects(this.wallGroup.children, false),
      ...this.raycaster.intersectObjects([...this.objectGroup.children, ...this.openingGroup.children,
        ...this.wallItemGroup.children], true),
    ].sort((a, b) => a.distance - b.distance);
    for (const hit of hits) {
      let o = hit.object;
      while (o && !o.userData.wall && !o.userData.object && !o.userData.opening && !o.userData.wallItem) o = o.parent;
      if (!o) continue;
      const r = o.userData.wallItem ? { kind: 'wallItem', uuid: o.userData.wallItem.uuid }
        : o.userData.wall ? { kind: 'wall', uuid: o.userData.wall.uuid }
        : o.userData.opening ? { kind: 'opening', uuid: o.userData.opening.uuid }
        : { kind: 'object', uuid: o.userData.object.uuid };
      if (kinds && !kinds.has(r.kind)) continue;
      return { ...r, point: hit.point, object: o };
    }
    return null;
  }

  #setHovered(kind, uuid) {
    kind = uuid ? kind : null;
    uuid = uuid ?? null;
    if (kind === this.hover.kind && uuid === this.hover.uuid) return;
    const dimChanged = this.hover.kind === 'dimension' || kind === 'dimension';
    this.hover = { kind, uuid };
    this.hoveredUuid = kind === 'wall' ? uuid : null;
    this.#applyColors();
    if (dimChanged && !this.press?.dragging) this.#rebuildDimensions();

    let detail = null;
    if (kind === 'wall') detail = this.#wallData(uuid);
    else if (kind === 'object') detail = this.#objectData(uuid);
    else if (kind === 'opening') {
      const op = this.#openingData(uuid);
      detail = op ? this.#openingDetail(op) : null;
    } else if (kind === 'floor') detail = this.#roomDetail(uuid);
    else if (kind === 'wallItem') {
      const item = this.#wallItemData(uuid);
      detail = item ? this.#wallItemDetail(item) : null;
    }
    else if (kind === 'dimension') {
      const dim = this.#dimData(uuid);
      const g = dim && dimensionLine(this.#pointMap(), dim);
      detail = dim ? { ...dim, length: g ? +g.len.toFixed(4) : 0 } : null;
    }
    this.container.dispatchEvent(new CustomEvent('planner:hover', { detail }));
  }

  #applyColors() {
    for (const w of this.walls) {
      const uuid = w.data.uuid;
      w.mesh.material.color.copy(
        uuid === this.selectedUuid ? COLOR_SELECTED : uuid === this.hoveredUuid ? COLOR_HOVER : this.wallColor);
    }
    for (const { data, group } of this.objects) {
      const hot = this.hover.kind === 'object' && this.hover.uuid === data.uuid;
      group.traverse((o) => o.material?.emissive?.setHex(hot ? OBJECT_HOVER : 0x000000));
    }
    for (const { data, group } of this.openings) {
      const hot = this.hover.kind === 'opening' && this.hover.uuid === data.uuid;
      group.traverse((o) => o.material?.emissive?.setHex(hot ? OBJECT_HOVER : 0x000000));
    }
    for (const { data, group } of this.wallItems) {
      const hot = this.hover.kind === 'wallItem' && this.hover.uuid === data.uuid;
      group.traverse((o) => o.material?.emissive?.setHex(hot ? OBJECT_HOVER : 0x000000));
    }
    for (const mesh of this.floorGroup.children) {
      const uuid = mesh.userData.room?.uuid;
      const hot = this.hover.kind === 'floor' && this.hover.uuid === uuid;
      mesh.material.emissive?.setHex(uuid === this.selectedRoomUuid ? FLOOR_SELECTED : hot ? OBJECT_HOVER : 0x000000);
    }
  }

  /** Najechanie: uchwyt / wymiar / ściana / obiekt (zaznaczanie) albo miejsce następnego punktu (rysowanie). */
  #updateHover() {
    const dom = this.renderer.domElement;
    if (this.press?.dragging) {
      dom.style.cursor = 'grabbing';
      return;
    }
    if (!this.data || !this.pointerInside || this.walk) {
      this.#setHovered(null, null);
      return;
    }
    if (this.tool === TOOL_DRAW) {
      this.#updateDrawCursor();
      dom.style.cursor = this.draw.targetId ? 'pointer' : 'crosshair';
      return;
    }
    if (this.opts.floorEdit) {
      const room = this.#floorHit();
      this.#setHovered('floor', room);
      dom.style.cursor = room ? 'pointer' : '';
      return;
    }
    const pr = this.press;
    const pointId = pr ? pr.pointId ?? null : this.#pointAt(this.#handleIds());
    if (pointId !== this.hoverPointId) {
      this.hoverPointId = pointId;
      this.#updateHandles();
    }
    if (pointId) {
      this.#setHovered(null, null);
      dom.style.cursor = 'move';
      return;
    }
    const dimId = pr ? (pr.kind === 'dimension' ? pr.uuid : null) : this.#dimAt();
    if (dimId) {
      this.#setHovered('dimension', dimId);
      dom.style.cursor = 'move';
      return;
    }
    const hit = this.#sceneHit();
    this.#setHovered(hit?.kind, hit?.uuid);
    dom.style.cursor = hit ? 'pointer' : '';
  }

  #tick() {
    if (this.walk) this.#updateWalk();
    else {
      this.#updateCamAnim();
      this.controls.update();
    }
    if (this.needsModels && !this.press?.dragging) {
      // plik 3D komponentu wczytał się po zbudowaniu modeli – teraz jest w pamięci, budujemy jeszcze raz
      this.needsModels = false;
      this.#buildObjects();
      this.#rebuild();
    }
    if (this.needsWallItems) {
      this.needsWallItems = false;
      this.#buildWallItems();
      this.#applyColors();
      this.#updateGizmo();
    }
    if (this.needsRebuild) {
      this.needsRebuild = false;
      // przesuwanie otworu nie zmienia ścian -> wymiary zostają; przy ścianie / punkcie znikają na czas ruchu
      this.#rebuild({ dimensions: this.press?.kind === 'opening' });
    }
    this.#updateHover();
    this.#syncGizmo();
    this.#updatePreview();
    this.#scaleHandles();
    orientDimensionLabels(this.dimGroup, this.camera);
    this.ground.beginFrame();
    if (this.opts.effects.ao) this.post.render();   // AO wymaga post-processingu
    else this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
    this.viewCube?.update(this.camera);
  }
}
