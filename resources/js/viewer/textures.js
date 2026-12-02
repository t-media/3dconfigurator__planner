import * as THREE from 'three';

// Proceduralne tekstury ścian (dane) – bez zewnętrznych plików. Tekstury podłóg: components/floors/textures.js.

// ---------- ściany ----------
export const WALL_AO_HEIGHT = 1.0;   // [m] na tej wysokości tekstura AO ściany zanika

let wallAO = null;
/**
 * Tekstura ambient occlusion dla ścian: pionowy gradient – przy podłodze ściana jest przyciemniona
 * (dociera tam mniej światła rozproszonego), wyżej przyciemnienie płynnie zanika.
 * Współrzędna v = wysokość / WALL_AO_HEIGHT (patrz walls.js); powyżej – brzeg tekstury = brak AO.
 * Jedna wspólna tekstura dla wszystkich ścian.
 */
export function getWallAOTexture() {
  if (wallAO) return wallAO;
  const N = 64;
  const data = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    const h = (i / (N - 1)) * WALL_AO_HEIGHT;
    const ao = i === N - 1 ? 1 : 1 - 0.6 * Math.exp(-h / 0.18) - 0.15 * Math.exp(-h / 0.5);
    const v = Math.round(Math.min(1, ao) * 255);
    data.set([v, v, v, 255], i * 4);
  }
  wallAO = new THREE.DataTexture(data, 1, N);
  wallAO.magFilter = wallAO.minFilter = THREE.LinearFilter;
  wallAO.wrapS = wallAO.wrapT = THREE.ClampToEdgeWrapping;
  wallAO.needsUpdate = true;
  return wallAO;
}
