import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getWallAOTexture, WALL_AO_HEIGHT } from './textures';

/**
 * UV pod teksturę AO: v = wysokość / WALL_AO_HEIGHT na bokach ściany (u bez znaczenia – gradient jest pionowy),
 * na koronie i spodzie v poza zakresem (brzeg tekstury = brak przyciemnienia).
 */
function setHeightUV(geo) {
  const pos = geo.attributes.position, nrm = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2 + 1] = Math.abs(nrm.getY(i)) > 0.5 ? 2 : pos.getY(i) / WALL_AO_HEIGHT;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Wielokąty rzutu (x, z) wyciągnięte w pionie od y0 do y1. */
function extrude(polys, y0, y1) {
  // rzut (x, z) -> Shape (x, -z), wyciągnięcie wzdłuż +z, obrót -90° wokół X => podstawa y=0, góra y=depth
  const shapes = polys.map((poly) => new THREE.Shape(poly.map((p) => new THREE.Vector2(p.x, -p.z))));
  const geo = new THREE.ExtrudeGeometry(shapes, { depth: y1 - y0, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  if (y0) geo.translate(0, y0, 0);
  return geo;
}

/**
 * Odcinek ściany z otworami – budowany z powierzchni, bez wewnętrznych ścianek (te migotałyby na licach):
 *  - korona (góra) z obrysu; spodu nie ma (leży na podłodze),
 *  - lica wzdłuż ściany (krawędzie obrysu równoległe do odcinka): siatka prostokątów bez pól w świetle otworów,
 *  - pozostałe boki (końce, narożniki) – pełna wysokość,
 *  - ościeża otworów: boki, nadproże od spodu i parapet od góry, na całą grubość ściany.
 * cuts: [{ s, e, y0, y1 }] – s..e wzdłuż odcinka od punktu a (mieszczą się w licach – resolveOpenings).
 */
function segmentWithCuts(poly, seg, H, cuts) {
  const pos = [], nrm = [];
  const tri = (a, b, c, n) => {
    // kolejność wierzchołków tak, żeby trójkąt był zwrócony w stronę n
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const dot = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
    if (dot < 0) [b, c] = [c, b];
    pos.push(...a, ...b, ...c);
    nrm.push(...n, ...n, ...n);
  };
  const quad = (p0, p1, p2, p3, n) => { tri(p0, p1, p2, n); tri(p0, p2, p3, n); };
  const { a, u, n } = seg;
  const P = (t, off, y) => [a.x + u.x * t + n.x * off, y, a.z + u.z * t + n.z * off];
  const tOf = (p) => (p.x - a.x) * u.x + (p.z - a.z) * u.z;
  const offOf = (p) => (p.x - a.x) * n.x + (p.z - a.z) * n.z;

  // korona
  const flat = poly.map((p) => new THREE.Vector2(p.x, p.z));
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(flat, [])) {
    tri([poly[i].x, H, poly[i].z], [poly[j].x, H, poly[j].z], [poly[k].x, H, poly[k].z], [0, 1, 0]);
  }

  // boki: na zewnątrz wielokąta (orientacja z pola ze znakiem)
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    area += p.x * q.z - q.x * p.z;
  }
  const sgn = area > 0 ? 1 : -1;
  const inCut = (t, y) => cuts.some((c) => t > c.s && t < c.e && y > c.y0 && y < c.y1);
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const dx = q.x - p.x, dz = q.z - p.z, len = Math.hypot(dx, dz);
    if (len < 1e-9) continue;
    const out = [sgn * dz / len, 0, -sgn * dx / len];
    if (Math.abs(dx * u.z - dz * u.x) / len > 1e-6) {
      quad([p.x, 0, p.z], [q.x, 0, q.z], [q.x, H, q.z], [p.x, H, p.z], out);
      continue;
    }
    // lico: siatka wspólnych podziałów (bez T-złączy), pola w świetle otworów pomijane
    const off = offOf(p);
    const t0 = Math.min(tOf(p), tOf(q)), t1 = Math.max(tOf(p), tOf(q));
    const uniq = (v) => [...new Set(v.map((x) => +x.toFixed(6)))].sort((x, y) => x - y);
    const ts = uniq([t0, t1, ...cuts.flatMap((c) => [c.s, c.e]).filter((t) => t > t0 && t < t1)]);
    const ys = uniq([0, H, ...cuts.flatMap((c) => [c.y0, c.y1]).filter((y) => y > 0 && y < H)]);
    for (let ti = 0; ti < ts.length - 1; ti++) {
      for (let yi = 0; yi < ys.length - 1; yi++) {
        const ta = ts[ti], tb = ts[ti + 1], ya = ys[yi], yb = ys[yi + 1];
        if (inCut((ta + tb) / 2, (ya + yb) / 2)) continue;
        quad(P(ta, off, ya), P(tb, off, ya), P(tb, off, yb), P(ta, off, yb), out);
      }
    }
  }

  // ościeża
  const { R, L } = seg;
  for (const { s, e, y0, y1 } of cuts) {
    const along = [u.x, 0, u.z];
    quad(P(s, R, y0), P(s, L, y0), P(s, L, y1), P(s, R, y1), along);
    quad(P(e, R, y0), P(e, L, y0), P(e, L, y1), P(e, R, y1), along.map((v) => -v));
    quad(P(s, R, y1), P(e, R, y1), P(e, L, y1), P(s, L, y1), [0, -1, 0]);
    if (y0 > 1e-4) quad(P(s, R, y0), P(e, R, y0), P(e, L, y0), P(s, L, y0), [0, 1, 0]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  return geo;
}

/**
 * Buduje ściany z obrysów policzonych w plan.js (computeWallFootprints).
 * Jedna ściana = jeden mesh (także ściana złożona z kilku odcinków), wysokość = height.
 * edges – ciemne linie na krawędziach brył ścian.
 * ao – tekstura ambient occlusion: delikatny cień u podstawy ściany (działa na światło rozproszone).
 * openings – otwory do wycięcia: Map(uuid ściany -> Map(index odcinka -> [{ s, e, y0, y1 }])) (openings.js).
 */
export function buildWalls(footprints, group, color, { edges = true, roughness = 1, ao = false, openings = null } = {}) {
  const walls = [];

  for (const { wall, height, polygons, segments } of footprints) {
    const cuts = openings?.get(wall.data.uuid);
    let geo;
    if (!cuts) {
      geo = extrude(polygons, 0, height);
    } else {
      const parts = polygons.flatMap((poly, k) => {
        const c = cuts.get(segments[k].index);
        return [c?.length ? segmentWithCuts(poly, segments[k], height, c) : extrude([poly], 0, height)];
      });
      geo = mergeGeometries(parts, false);
      parts.forEach((p) => p.dispose());
      geo.clearGroups();
    }
    if (ao) setHeightUV(geo);

    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: color.clone(), roughness, aoMap: ao ? getWallAOTexture() : null, aoMapIntensity: 1,
    }));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.wall = wall.data;

    // krawędzie
    if (edges) {
      mesh.add(new THREE.LineSegments(
        new THREE.EdgesGeometry(geo, 15),
        new THREE.LineBasicMaterial({ color: 0x555555 })
      ));
    }
    group.add(mesh);
    walls.push({ data: wall.data, mesh });
  }
  return walls;
}
