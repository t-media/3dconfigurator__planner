import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { uuid } from './uuid';

// Wymiary leżą tuż nad gruntem (DIM_Y).
//
// Format danych:
//   dimensions: [{ uuid, points: [idA, idB], offset }]
//     offset [m] – odsunięcie linii wymiarowej od punktów, ze znakiem: dodatnie w lewo patrząc z A do B
//                  (wzdłuż normal(A→B) = (−dz, dx)), ujemne w prawo, 0 = na linii punktów.
// Każdy odcinek ściany ma dokładnie jeden wymiar (syncDimensions); wymiar odcinka, którego już nie ma
// (np. po podzieleniu ściany), jest usuwany, a nowy odcinek dostaje wymiar z domyślnym offsetem.
//
// Wartość wymiaru: tekst leżący na płaszczyźnie XZ (labels: 'plane', domyślnie) albo etykieta HTML (labels: 'html').

export const DIM_Y = 0.02;          // [m] wysokość linii wymiarowych nad gruntem
export const DEFAULT_GAP = 0.4;     // [m] domyślne odsunięcie od lica, po stronie wolnej od grubości
export const DIM_COLOR = 0xd93025;  // linie i tekst wymiarów
export const DIM_COLOR_HOT = 0xff8a3d;
const EXT = 0.08;                   // [m] o ile linie pomocnicze wychodzą poza linię wymiarową
const TICK = 0.07;                  // [m] pół długości ukośnej kreski na końcach
const TEXT_H = 0.26;                // [m] wysokość tekstu na płaszczyźnie XZ
const TEXT_GAP = 0.04;              // [m] odstęp tekstu od linii wymiarowej

const fmt = (m) => `${m.toFixed(2).replace('.', ',')} m`;
const pairKey = (a, b) => [String(a), String(b)].sort().join('|');

/**
 * Uzgadnia data.dimensions z odcinkami ścian (footprints z computeWallFootprints):
 * zostawia istniejące (z ich offsetem), dodaje brakujące, usuwa wymiary odcinków, których nie ma.
 */
export function syncDimensions(data, footprints) {
  const segs = new Map();
  for (const { segments } of footprints) {
    for (const s of segments) {
      const key = pairKey(s.a.id, s.b.id);
      // grubość zajmuje [R, L] wzdłuż normal(a→b) -> wymiar po przeciwnej stronie
      if (!segs.has(key)) segs.set(key, { a: s.a.id, b: s.b.id, offset: s.L > 0 ? -DEFAULT_GAP : DEFAULT_GAP });
    }
  }

  const out = [];
  const seen = new Set();
  for (const d of data.dimensions ?? []) {
    if (!Array.isArray(d.points) || d.points.length !== 2) continue;
    const key = pairKey(...d.points);
    const seg = segs.get(key);
    if (!seg || seen.has(key)) continue;
    seen.add(key);
    d.uuid ??= uuid();
    d.points = d.points.map(String);
    if (!Number.isFinite(+d.offset)) {
      d.offset = String(d.points[0]) === String(seg.a) ? seg.offset : -seg.offset;
    }
    d.offset = +d.offset;
    out.push(d);
  }
  for (const [key, s] of segs) {
    if (!seen.has(key)) out.push({ uuid: uuid(), points: [String(s.a), String(s.b)], offset: s.offset });
  }
  data.dimensions = out;
}

/** Geometria wymiaru w rzucie: punkty A, B, kierunek u, normalna n i końce linii wymiarowej. */
export function dimensionLine(points, dim) {
  const A = points.get(String(dim.points[0]));
  const B = points.get(String(dim.points[1]));
  if (!A || !B) return null;
  const len = Math.hypot(B.x - A.x, B.z - A.z);
  if (len < 1e-6) return null;
  const u = { x: (B.x - A.x) / len, z: (B.z - A.z) / len };
  const n = { x: -u.z, z: u.x };
  const o = dim.offset ?? 0;
  return {
    A, B, u, n, len,
    a: { x: A.x + n.x * o, z: A.z + n.z * o },
    b: { x: B.x + n.x * o, z: B.z + n.z * o },
  };
}

// ---------- tekst na płaszczyźnie XZ ----------
// Tekstury napisów są współdzielone (ten sam tekst i kolor), bo wymiary przebudowują się przy każdym ruchu.
const textCache = new Map();
const TEXT_CACHE_MAX = 300;

function textTexture(text, color) {
  const key = `${text}|${color}`;
  let entry = textCache.get(key);
  if (entry) {
    textCache.delete(key);                 // LRU: na koniec kolejki
    textCache.set(key, entry);
    return entry;
  }
  const px = 64;                           // wysokość canvasu
  const font = `600 ${Math.round(px * 0.7)}px system-ui, sans-serif`;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width + px * 0.4);
  canvas.width = w;
  canvas.height = px;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // jasna obwódka – tekst czytelny na podłodze, panelach i kropkach gruntu
  ctx.lineJoin = 'round';
  ctx.lineWidth = px * 0.16;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.strokeText(text, w / 2, px / 2 + 1);
  ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
  ctx.fillText(text, w / 2, px / 2 + 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  entry = { texture, aspect: w / px };
  textCache.set(key, entry);
  if (textCache.size > TEXT_CACHE_MAX) {
    const [oldKey, old] = textCache.entries().next().value;
    old.texture.dispose();
    textCache.delete(oldKey);
  }
  return entry;
}

const textGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);   // leży na XZ, "góra" tekstu = −z

/**
 * Rysuje wymiary z data.dimensions: linia wymiarowa odsunięta o offset, linie pomocnicze od punktów
 * i ukośne kreski na końcach + wartość. hotUuid – wymiar podświetlony (najechany / przeciągany).
 * labels: 'plane' – tekst na płaszczyźnie XZ, 'html' – etykieta DIV (CSS2DRenderer).
 */
export function buildDimensions(points, dimensions, group, hotUuid = null, { labels = 'plane' } = {}) {
  for (const dim of dimensions) {
    const g = dimensionLine(points, dim);
    if (!g) continue;
    const { A, B, u, n, a, b, len } = g;
    const o = dim.offset ?? 0;
    const side = o >= 0 ? 1 : -1;
    const v = (p, off = 0, along = 0) => new THREE.Vector3(
      p.x + n.x * off + u.x * along, DIM_Y, p.z + n.z * off + u.z * along);

    const verts = [v(a), v(b)];
    for (const P of [A, B]) {
      // linia pomocnicza: od punktu do linii wymiarowej (z małym zapasem)
      if (Math.abs(o) > 0.02) verts.push(v(P, 0), v(P, o + side * EXT));
      // kreska ukośna 45° na końcu
      verts.push(v(P, o - TICK, -TICK), v(P, o + TICK, TICK));
    }

    const hot = dim.uuid === hotUuid;
    const color = hot ? DIM_COLOR_HOT : DIM_COLOR;
    const line = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(verts),
      new THREE.LineBasicMaterial({ color }));
    line.userData.dimension = dim;
    group.add(line);

    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    if (labels === 'html') {
      const el = document.createElement('div');
      el.className = hot ? 'planner-dim planner-dim-hot' : 'planner-dim';
      el.textContent = fmt(len);
      const label = new CSS2DObject(el);
      label.position.set(mid.x, DIM_Y, mid.z);
      group.add(label);
      continue;
    }

    // tekst leży po zewnętrznej stronie linii wymiarowej (dalej od mierzonych punktów)
    const { texture, aspect } = textTexture(fmt(len), color);
    const mesh = new THREE.Mesh(textGeometry, new THREE.MeshBasicMaterial({
      map: texture, transparent: true, depthWrite: false, toneMapped: false, fog: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    const k = side * (TEXT_H / 2 + TEXT_GAP);
    mesh.position.set(mid.x + n.x * k, DIM_Y + 0.001, mid.z + n.z * k);
    mesh.scale.set(TEXT_H * aspect, 1, TEXT_H);
    mesh.renderOrder = 2;
    mesh.userData.dimension = dim;
    mesh.userData.dimLabel = { angle: -Math.atan2(u.z, u.x), u };
    mesh.rotation.y = mesh.userData.dimLabel.angle;
    group.add(mesh);
  }
}

/**
 * Napisy na płaszczyźnie XZ zawsze czytelne z bieżącej kamery: gdy kierunek tekstu wskazuje
 * na ekranie w lewo, napis obraca się o 180° (wywoływane co klatkę – samo ustawienie rotation).
 */
export function orientDimensionLabels(group, camera) {
  const e = camera.matrixWorld.elements;        // kolumna 0 = "prawo" kamery w świecie
  const rx = e[0], rz = e[2];
  for (const o of group.children) {
    const l = o.userData.dimLabel;
    if (!l) continue;
    o.rotation.y = l.u.x * rx + l.u.z * rz < 0 ? l.angle + Math.PI : l.angle;
  }
}

/** Usuwa wymiary (również elementy HTML etykiet). Tekstury napisów zostają w pamięci podręcznej. */
export function clearDimensions(group) {
  group.children.slice().forEach((o) => {
    if (o.geometry !== textGeometry) o.geometry?.dispose();
    o.material?.dispose();
    o.element?.remove();
    group.remove(o);
  });
}
