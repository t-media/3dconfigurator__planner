import * as THREE from 'three';

// Proceduralne tekstury podłóg (canvas) dla komponentów podłóg – bez zewnętrznych plików.
// Komponent podłogi opisuje wygląd polem `texture` (parametry generatora) albo `maps` (pliki obrazów).
//
//   panele:  texture: { kind: 'panels', hue, sat, light, hueVar, satVar, lightVar, cathedral, knots, rays,
//                       pores, poreColor, edgeColor, gloss, seed }
//            wymiary deski z defaults: width – szerokość, depth – długość, height – grubość
//   płytki:  texture: { kind: 'tiles', pattern: 'speckle' | 'concrete' | 'marble' | 'terracotta',
//                       hue, sat, light, hueVar, satVar, lightVar, grout [m], groutColor, gloss, seed }
//            wymiary płytki z defaults: width × depth, height – grubość
//   pliki:   maps: { map, bumpMap, roughnessMap, normalMap, size: [szer., dł.] } – adresy obrazów (import z katalogu
//            komponentu), size – ile metrów podłogi pokrywa jeden obraz.
//
// Zwracane { map, bumpMap, roughnessMap, normalMap? } mają repeat = 1 / rozmiar kafla (UV podłóg są w metrach).

const REF_PX_PER_M = 742;      // rozdzielczość, do której dobrane są grubości linii (pełna jakość)

/** Powtarzalny generator liczb losowych – ta sama podłoga przy każdym uruchomieniu. */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// ---------- panele ----------
const PANEL_ROWS = 12;
const MIN_STAGGER = 0.3;       // [m] minimalne przesunięcie styków w sąsiednich rzędach

/**
 * Panele drewniane, lakierowane: deski z naturalną zmiennością odcienia, słoje proste i "katedralne",
 * promienie rdzeniowe, sęki, pory, fazowane krawędzie; height map (słoje, pory, fazy, fuga) i szorstkość lakieru.
 * W = szerokość canvasu w px (mniejsza dla miniatur).
 */
function drawPanels(size, t, W) {
  const PL = size.depth, PW = size.width;
  const tileW = PL * 2, tileH = PW * PANEL_ROWS;
  const pxPerM = W / tileW, sc = pxPerM / REF_PX_PER_M;
  const H = Math.round(tileH * pxPerM);
  const rowH = H / PANEL_ROWS, plankPx = PL * pxPerM;
  const rand = rng(t.seed ?? 11);
  const color = canvasOf(W, H), bump = canvasOf(W, H), rough = canvasOf(W, H);
  const ctx = { cc: color.getContext('2d'), bc: bump.getContext('2d'), rc: rough.getContext('2d'), sc, t };

  let offset = rand() * PL;
  for (let row = 0; row < PANEL_ROWS; row++) {
    const y = row * rowH;
    offset = (offset + MIN_STAGGER + rand() * (PL - 2 * MIN_STAGGER)) % PL;
    for (let k = 0; k < 2; k++) {
      const x = (offset * pxPerM + k * plankPx) % W;
      const plank = makePlank(rand, t);
      drawPlank(ctx, x, y, plankPx, rowH, plank);
      if (x + plankPx > W) drawPlank(ctx, x - W, y, plankPx, rowH, plank);   // zawinięcie – kafel bez szwu
    }
  }
  addPores(ctx, W, H, rng(5));
  return { color, bump, rough, tileW, tileH };
}

function makePlank(rand, t) {
  return {
    hue: t.hue + (rand() - 0.5) * (t.hueVar ?? 6),
    sat: t.sat + (rand() - 0.5) * (t.satVar ?? 10),
    light: t.light + (rand() - 0.5) * (t.lightVar ?? 9),
    along: [rand() - 0.5, rand() - 0.5, rand() - 0.5].map((v) => v * 7),
    cathedral: rand() < (t.cathedral ?? 0.55),
    knot: rand() < (t.knots ?? 0.18),
    height: 128 + (rand() - 0.5) * 8,
    gloss: (t.gloss ?? 95) + rand() * 40,
    seed: Math.floor(rand() * 1e9),
  };
}

function drawPlank({ cc, bc, rc, sc, t }, x, y, w, h, p) {
  const r = rng(p.seed);
  const hsl = (dl = 0, a = 1, ds = 0, dh = 0) => `hsla(${p.hue + dh} ${Math.max(0, p.sat + ds)}% ${p.light + dl}% / ${a})`;
  const edgeRGB = t.edgeColor ?? '45,28,12';

  for (const c of [cc, bc, rc]) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); }

  const g = cc.createLinearGradient(x, 0, x + w, 0);
  p.along.forEach((d, i) => g.addColorStop(i / (p.along.length - 1), hsl(d)));
  cc.fillStyle = g;
  cc.fillRect(x, y, w, h);
  bc.fillStyle = `rgb(${p.height | 0},${p.height | 0},${p.height | 0})`;
  bc.fillRect(x, y, w, h);
  rc.fillStyle = `rgb(${p.gloss | 0},${p.gloss | 0},${p.gloss | 0})`;
  rc.fillRect(x, y, w, h);

  // szerokie, miękkie pasy przyrostów
  for (let i = 0; i < 5; i++) {
    const by = y + r() * h, bh = (6 + r() * 22) * sc;
    const band = cc.createLinearGradient(0, by - bh, 0, by + bh);
    band.addColorStop(0, hsl(0, 0));
    band.addColorStop(0.5, hsl((r() - 0.5) * 10, 0.35));
    band.addColorStop(1, hsl(0, 0));
    cc.fillStyle = band;
    cc.fillRect(x, by - bh, w, bh * 2);
  }

  // usłojenie: ten sam kształt na kolorze, height map i szorstkości
  const stroke = (path, alpha, width) => {
    cc.strokeStyle = hsl(-16 - r() * 10, alpha, 8, -3); cc.lineWidth = width; cc.stroke(path);
    bc.strokeStyle = `rgba(0,0,0,${alpha * 0.9})`; bc.lineWidth = width; bc.stroke(path);
    rc.strokeStyle = `rgba(255,255,255,${alpha * 0.35})`; rc.lineWidth = width; rc.stroke(path);
  };

  const lines = 34 + r() * 26;
  for (let i = 0; i < lines; i++) {
    const gy = y + r() * h;
    const amp = (0.5 + r() * 3) * sc, f1 = (0.0015 + r() * 0.004) / sc, f2 = (0.01 + r() * 0.02) / sc, ph = r() * 6.28;
    const path = new Path2D();
    const stepPx = Math.max(2, 8 * sc);
    for (let sx = -10; sx <= w + 10; sx += stepPx) {
      const yy = gy + Math.sin(sx * f1 + ph) * amp + Math.sin(sx * f2 + ph * 2) * 0.4 * sc;
      if (sx === -10) path.moveTo(x + sx, yy); else path.lineTo(x + sx, yy);
    }
    stroke(path, 0.05 + r() * 0.12, Math.max(0.3, (0.5 + r() * 1.4) * sc));
  }

  if (p.cathedral) {
    const cx = x + w * (0.15 + r() * 0.5), cy = y + h * (0.35 + r() * 0.3);
    const dir = r() < 0.5 ? 1 : -1;
    const n = 7 + Math.floor(r() * 6);
    for (let k = 1; k <= n; k++) {
      const b = k * (h * 0.045 + r() * 1.5 * sc);
      const a = k * (w * 0.035 + r() * 8 * sc) + 20 * sc;
      const tip = cx - dir * k * 6 * sc;
      const path = new Path2D();
      path.moveTo(x + (dir > 0 ? w + 10 : -10), cy - b);
      path.lineTo(tip + dir * a, cy - b);
      path.quadraticCurveTo(tip - dir * a * 0.15, cy - b, tip, cy);
      path.quadraticCurveTo(tip - dir * a * 0.15, cy + b, tip + dir * a, cy + b);
      path.lineTo(x + (dir > 0 ? w + 10 : -10), cy + b);
      stroke(path, 0.08 + r() * 0.1, Math.max(0.3, (0.8 + r() * 1.6) * sc));
    }
  }

  if (t.rays !== false) {                         // promienie rdzeniowe (dąb)
    for (let i = 0; i < 18; i++) {
      cc.fillStyle = hsl(10, 0.12 + r() * 0.1, -6);
      cc.fillRect(x + r() * w, y + r() * h, (4 + r() * 14) * sc, Math.max(0.5, (1 + r() * 1.5) * sc));
    }
  }

  if (p.knot) {
    const kx = x + w * (0.15 + r() * 0.7), ky = y + h * (0.25 + r() * 0.5), s = (0.6 + r() * 0.8) * sc;
    const core = cc.createRadialGradient(kx, ky, 0, kx, ky, 9 * s);
    core.addColorStop(0, hsl(-30, 0.9, 10, -5));
    core.addColorStop(1, hsl(-12, 0));
    cc.fillStyle = core;
    cc.beginPath(); cc.ellipse(kx, ky, 14 * s, 7 * s, 0, 0, Math.PI * 2); cc.fill();
    for (let k = 1; k < 6; k++) {
      const path = new Path2D();
      path.ellipse(kx, ky, (10 + k * 7) * s, (5 + k * 3.2) * s, 0, 0, Math.PI * 2);
      stroke(path, 0.18 - k * 0.025, 1.2 * sc);
    }
  }

  // fazowane krawędzie i fuga na styku
  const bevel = Math.max(1, 5 * sc);
  const edge = (gx0, gy0, gx1, gy1, rx, ry, rw, rh) => {
    const gc = cc.createLinearGradient(gx0, gy0, gx1, gy1);
    gc.addColorStop(0, `rgba(${edgeRGB},.38)`); gc.addColorStop(1, `rgba(${edgeRGB},0)`);
    cc.fillStyle = gc; cc.fillRect(rx, ry, rw, rh);
    const gb = bc.createLinearGradient(gx0, gy0, gx1, gy1);
    gb.addColorStop(0, 'rgba(0,0,0,.75)'); gb.addColorStop(1, 'rgba(0,0,0,0)');
    bc.fillStyle = gb; bc.fillRect(rx, ry, rw, rh);
  };
  edge(x, 0, x + bevel, 0, x, y, bevel, h);
  edge(x + w, 0, x + w - bevel, 0, x + w - bevel, y, bevel, h);
  edge(0, y, 0, y + bevel, x, y, w, bevel);
  edge(0, y + h, 0, y + h - bevel, x, y + h - bevel, w, bevel);
  cc.fillStyle = `rgba(${edgeRGB},.7)`;
  bc.fillStyle = '#000';
  const line = Math.max(0.6, sc);
  for (const c of [cc, bc]) { c.fillRect(x, y, line, h); c.fillRect(x, y, w, line); }

  for (const c of [cc, bc, rc]) c.restore();
}

/** Pory drewna: drobne, wydłużone kreski (kolor + płytkie wgłębienia na height map). */
function addPores({ cc, bc, sc, t }, W, H, r) {
  const n = Math.round(W * H * 0.00713 * (t.pores ?? 1));
  const [pr, pg, pb] = t.poreColor ?? [60, 36, 16];
  for (let i = 0; i < n; i++) {
    const x = r() * W, y = r() * H, len = (2 + r() * 9) * sc, a = 0.04 + r() * 0.08;
    cc.fillStyle = `rgba(${pr},${pg},${pb},${a})`;
    cc.fillRect(x, y, len, Math.max(0.5, sc));
    bc.fillStyle = `rgba(0,0,0,${a * 1.6})`;
    bc.fillRect(x, y, len, Math.max(0.5, sc));
  }
}

// ---------- płytki ----------
/**
 * Płytki: siatka płytek (kilka w każdą stronę – różnią się odcieniem i rysunkiem), fuga,
 * na height map płaska powierzchnia z lekko zaokrąglonymi brzegami i wgłębiona fuga.
 */
function drawTiles(size, t, W) {
  const TW = size.width, TD = size.depth;
  const cols = Math.max(2, Math.round(2.4 / TW)), rows = Math.max(2, Math.round(2.4 / TD));
  const tileW = cols * TW, tileH = rows * TD;
  const pxPerM = W / tileW, sc = pxPerM / REF_PX_PER_M;
  const H = Math.round(tileH * pxPerM);
  const color = canvasOf(W, H), bump = canvasOf(W, H), rough = canvasOf(W, H);
  const cc = color.getContext('2d'), bc = bump.getContext('2d'), rc = rough.getContext('2d');
  const rand = rng(t.seed ?? 7);
  const grout = Math.max(1, (t.grout ?? 0.003) * pxPerM);

  // fuga pod spodem całego kafla
  cc.fillStyle = t.groutColor ?? '#c8c3ba'; cc.fillRect(0, 0, W, H);
  bc.fillStyle = 'rgb(40,40,40)'; bc.fillRect(0, 0, W, H);
  rc.fillStyle = 'rgb(240,240,240)'; rc.fillRect(0, 0, W, H);

  const pw = TW * pxPerM, ph = TD * pxPerM;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = i * pw + grout / 2, y = j * ph + grout / 2, w = pw - grout, h = ph - grout;
      drawTile({ cc, bc, rc, sc, t, r: rng(Math.floor(rand() * 1e9)) }, x, y, w, h, rand);
    }
  }
  return { color, bump, rough, tileW, tileH };
}

function drawTile(ctx, x, y, w, h, rand) {
  const { cc, bc, rc, sc, t, r } = ctx;
  const hue = t.hue + (rand() - 0.5) * (t.hueVar ?? 0);
  const sat = t.sat + (rand() - 0.5) * (t.satVar ?? 0);
  const light = t.light + (rand() - 0.5) * (t.lightVar ?? 2);
  const hsl = (dl = 0, a = 1, ds = 0, dh = 0) => `hsla(${hue + dh} ${Math.max(0, sat + ds)}% ${light + dl}% / ${a})`;

  for (const c of [cc, bc, rc]) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); }
  cc.fillStyle = hsl(); cc.fillRect(x, y, w, h);
  bc.fillStyle = 'rgb(200,200,200)'; bc.fillRect(x, y, w, h);
  const gloss = t.gloss ?? 120;
  rc.fillStyle = `rgb(${gloss},${gloss},${gloss})`; rc.fillRect(x, y, w, h);

  const blob = (bx, by, rad, col) => {
    const g = cc.createRadialGradient(bx, by, 0, bx, by, rad);
    g.addColorStop(0, col); g.addColorStop(1, hsl(0, 0));
    cc.fillStyle = g; cc.fillRect(bx - rad, by - rad, rad * 2, rad * 2);
  };
  const dots = (n, size, alphaMax, dark, bumpToo = false) => {
    for (let i = 0; i < n; i++) {
      const px = x + r() * w, py = y + r() * h, s = Math.max(0.6, size * (0.4 + r()) * sc), a = r() * alphaMax;
      cc.fillStyle = dark ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`;
      cc.fillRect(px, py, s, s);
      if (bumpToo) { bc.fillStyle = `rgba(0,0,0,${a * 2})`; bc.fillRect(px, py, s, s); }
    }
  };
  const area = (w * h) / (REF_PX_PER_M * REF_PX_PER_M * sc * sc);      // pole płytki [m²]

  switch (t.pattern) {
    case 'concrete': {
      // beton: plamy jaśniejsze i ciemniejsze, drobne pory (także na height map)
      for (let i = 0; i < 26; i++) blob(x + r() * w, y + r() * h, (40 + r() * 160) * sc, hsl((r() - 0.5) * 12, 0.25));
      dots(Math.round(9000 * area), 2, 0.25, true, true);
      dots(Math.round(5000 * area), 1.5, 0.15, false);
      for (let i = 0; i < 20; i++) {                                // szorstkość: plamy bardziej matowe
        const bx = x + r() * w, by = y + r() * h, rad = (60 + r() * 140) * sc;
        const g = rc.createRadialGradient(bx, by, 0, bx, by, rad);
        g.addColorStop(0, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        rc.fillStyle = g; rc.fillRect(bx - rad, by - rad, rad * 2, rad * 2);
      }
      break;
    }
    case 'marble': {
      // marmur: chmurki i kilka miękkich żyłek biegnących ukosem w jednym kierunku (rozmyta poświata + cienka linia)
      for (let i = 0; i < 14; i++) blob(x + r() * w, y + r() * h, (80 + r() * 220) * sc, hsl(-3 - r() * 4, 0.16, -3));
      const dir = t.veinAngle ?? 0.9;                       // [rad] główny kierunek żyłek
      const vein = (alpha, width, n) => {
        for (let v = 0; v < n; v++) {
          // start na lewej / górnej krawędzi, marsz przez płytkę z łagodnym falowaniem
          let px = x + r() * w * 0.8 - w * 0.2, py = y - 10, ang = dir + (r() - 0.5) * 0.5;
          const path = new Path2D(); path.moveTo(px, py);
          while (py < y + h + 20 && px < x + w + 40 && px > x - w) {
            ang += (r() - 0.5) * 0.22;
            ang += (dir - ang) * 0.08;                      // wraca do głównego kierunku
            const step = (16 + r() * 16) * sc;
            px += Math.cos(ang) * step; py += Math.sin(ang) * step;
            path.lineTo(px, py);
          }
          for (const [a, lw] of [[alpha * 0.18, width * 7], [alpha * 0.35, width * 3], [alpha, width]]) {
            cc.strokeStyle = `hsla(${t.veinHue ?? 215} 7% ${t.veinLight ?? 58}% / ${a})`;
            cc.lineWidth = Math.max(0.5, lw * sc); cc.lineJoin = 'round'; cc.stroke(path);
          }
        }
      };
      vein(0.38, 1.3, 1 + Math.floor(r() * 2));
      vein(0.16, 0.6, 1 + Math.floor(r() * 3));
      dots(Math.round(1200 * area), 1.5, 0.05, true);
      break;
    }
    case 'terracotta': {
      // terakota: nierówny wypał – cieplejsze i ciemniejsze plamy, przyciemnione brzegi, drobne wżery
      for (let i = 0; i < 18; i++) blob(x + r() * w, y + r() * h, (30 + r() * 90) * sc, hsl(-6 - r() * 8, 0.3, 6, -3));
      for (let i = 0; i < 10; i++) blob(x + r() * w, y + r() * h, (20 + r() * 60) * sc, hsl(6 + r() * 6, 0.25, -6, 4));
      const e = 18 * sc;
      for (const [gx0, gy0, gx1, gy1, rx, ry, rw, rh] of [
        [x, 0, x + e, 0, x, y, e, h], [x + w, 0, x + w - e, 0, x + w - e, y, e, h],
        [0, y, 0, y + e, x, y, w, e], [0, y + h, 0, y + h - e, x, y + h - e, w, e]]) {
        const g = cc.createLinearGradient(gx0, gy0, gx1, gy1);
        g.addColorStop(0, 'rgba(60,25,10,.22)'); g.addColorStop(1, 'rgba(60,25,10,0)');
        cc.fillStyle = g; cc.fillRect(rx, ry, rw, rh);
      }
      dots(Math.round(6000 * area), 2.5, 0.3, true, true);
      break;
    }
    default: {
      // gres: delikatne zróżnicowanie i drobne cętki
      for (let i = 0; i < 10; i++) blob(x + r() * w, y + r() * h, (60 + r() * 200) * sc, hsl((r() - 0.5) * 4, 0.3));
      dots(Math.round(7000 * area), 1.6, 0.12, true);
      dots(Math.round(3000 * area), 1.6, 0.25, false);
    }
  }

  // lekko zaokrąglone brzegi płytki (height map) i cień przy fudze (kolor)
  const b = Math.max(1, 4 * sc);
  for (const [gx0, gy0, gx1, gy1, rx, ry, rw, rh] of [
    [x, 0, x + b, 0, x, y, b, h], [x + w, 0, x + w - b, 0, x + w - b, y, b, h],
    [0, y, 0, y + b, x, y, w, b], [0, y + h, 0, y + h - b, x, y + h - b, w, b]]) {
    const gb = bc.createLinearGradient(gx0, gy0, gx1, gy1);
    gb.addColorStop(0, 'rgba(0,0,0,.6)'); gb.addColorStop(1, 'rgba(0,0,0,0)');
    bc.fillStyle = gb; bc.fillRect(rx, ry, rw, rh);
    const gc = cc.createLinearGradient(gx0, gy0, gx1, gy1);
    gc.addColorStop(0, 'rgba(0,0,0,.12)'); gc.addColorStop(1, 'rgba(0,0,0,0)');
    cc.fillStyle = gc; cc.fillRect(rx, ry, rw, rh);
  }
  for (const c of [cc, bc, rc]) c.restore();
}

// ---------- wspólne ----------
/** Canvasy tekstury komponentu w rozdzielczości W (px w poziomie). */
function drawFloor(component, W) {
  const t = component.texture ?? {};
  const size = component.defaults;
  return t.kind === 'tiles' ? drawTiles(size, t, W) : drawPanels(size, t, W);
}

/**
 * Tekstury podłogi dla komponentu: { map, bumpMap, roughnessMap, normalMap? }.
 * Z plików (component.maps) albo proceduralne (component.texture).
 */
export function createFloorTextures(component, anisotropy = 1) {
  const setup = (tex, w, h, srgb) => {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1 / w, 1 / h);
    tex.anisotropy = anisotropy;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  if (component.maps) {
    const { size = [1, 1], ...files } = component.maps;
    const loader = new THREE.TextureLoader();
    const out = {};
    for (const [k, url] of Object.entries(files)) {
      if (url) out[k] = setup(loader.load(url), size[0], size[1], k === 'map');
    }
    return out;
  }
  const { color, bump, rough, tileW, tileH } = drawFloor(component, 2048);
  return {
    map: setup(new THREE.CanvasTexture(color), tileW, tileH, true),
    bumpMap: setup(new THREE.CanvasTexture(bump), tileW, tileH, false),
    roughnessMap: setup(new THREE.CanvasTexture(rough), tileW, tileH, false),
  };
}

const swatches = new Map();
/** Miniatura podłogi (data URL) do GUI – generowana w niskiej rozdzielczości, z pamięcią podręczną. */
export function floorSwatch(component, px = 72) {
  if (component.swatch) return component.swatch;
  if (component.maps?.map) return component.maps.map;
  const key = `${component.type}|${px}`;
  if (swatches.has(key)) return swatches.get(key);
  const { color, tileW } = drawFloor(component, 480);
  // wycinek ok. 1,2 m – widać kilka desek / płytek z fugą
  const crop = Math.min(color.width, color.height, Math.round(color.width * (1.2 / tileW)));
  const out = canvasOf(px, px);
  out.getContext('2d').drawImage(color, 0, 0, crop, crop, 0, 0, px, px);
  const url = out.toDataURL('image/png');
  swatches.set(key, url);
  return url;
}
