// Punkt wejścia – jedyne miejsce, które "wie" o stronie (DOM, data-atrybuty).
// Po migracji do Laravela ten plik zostaje bez zmian; zmienia się tylko HTML -> Blade.
import { Viewer, TOOL_DRAW, TOOL_SELECT } from './viewer/Viewer';
import { listComponents } from './viewer/components/registry';
import { floorSwatch } from './viewer/components/floors/textures';
import { uuid as newUuid } from './viewer/uuid';

const CONFIG_KEY = (id) => `planner:config:${id}`;
const UUID_PARAM = /^[A-Za-z0-9-]{1,64}$/;     // tylko bezpieczne znaki – identyfikator trafia do adresu pliku

const SIDE_LABELS = { internal: 'do wewnątrz', external: 'na zewnątrz' };

const HINTS = {
  none: 'Wybierz tryb po prawej stronie · dwuklik w obiekt – kamera podjeżdża · przeciąganie tła – obrót kamery, kółko – zoom',
  walls: 'Ściany: kliknij ścianę, aby zaznaczyć · przeciągnij ścianę lub jej punkt · „Rysuj ścianę” – nowe ściany',
  openings: 'Okna i drzwi: zaznacz ścianę i wybierz otwór · przeciągnij otwór wzdłuż ściany (także na inną ścianę)',
  dimensions: 'Wymiarowanie: przeciągnij wymiar, aby zmienić jego odsunięcie · Esc – koniec',
  floors: 'Podłogi: kliknij podłogę pomieszczenia i wybierz materiał · Esc – koniec',
  wallItems: 'Akcesoria: zaznacz ścianę i wybierz akcesorium · przeciągnij je po ścianie (także na inną ścianę)',
  objects: 'Kliknij pozycję z listy, aby dodać · przeciągnij obiekt, aby przesunąć · nad zaznaczonym: przesuń, obróć (45°), edytuj, usuń',
  draw: 'Kliknij w puste miejsce lub w istniejący punkt, aby zacząć ścianę · Esc – koniec rysowania',
  drawing: 'Klikaj kolejne punkty · klik w punkt początkowy zamyka pomieszczenie · klik w inny punkt kończy · Esc – przerwij',
  walk: 'Spacer: kliknij widok, aby rozglądać się myszą (albo przeciągaj) · W/S/A/D lub strzałki – ruch · Shift – bieg · Esc – wyjście',
  walkLocked: 'Spacer: mysz – rozglądanie · W/S/A/D lub strzałki – ruch · Shift – bieg · Esc – zwolnij kursor',
};

/** Tryby (przyciski po prawej): co można zaznaczać (setPickKinds) i dodatkowe tryby Viewera. */
const MODES = {
  walls: { pick: ['wall'], wallEditing: true },        // tylko tu ściany można modyfikować
  openings: { pick: ['wall', 'opening'] },
  dimensions: { pick: [], dimensionEdit: true },
  floors: { pick: [], floorEdit: true },
  wallItems: { pick: ['wall', 'wallItem'] },
  home: { pick: ['object'], hint: 'objects' },
  gym: { pick: ['object'], hint: 'objects' },
  workshop: { pick: ['object'], hint: 'objects' },
};

/** Pola okna edycji (cm, poza obrotem) dla rodzajów elementów. */
const EDIT_FIELDS = {
  object: [['width', 'Szerokość [cm]'], ['height', 'Wysokość [cm]'], ['depth', 'Głębokość [cm]'], ['rotation', 'Obrót [°]']],
  opening: [['width', 'Szerokość [cm]'], ['height', 'Wysokość [cm]'], ['depth', 'Głębokość ramy [cm]'], ['sill', 'Parapet [cm]']],
  wallItem: [['width', 'Szerokość [cm]'], ['height', 'Wysokość [cm]'], ['elevation', 'Od podłogi [cm]']],
};
const EDIT_TITLES = { object: 'Obiekt', opening: 'Otwór', wallItem: 'Akcesorium' };

const m = (v) => `${(+v).toFixed(2).replace('.', ',')} m`;
const cm = (v) => Math.round(v * 100);
const objectSize = (o) => `${cm(o.width)} × ${cm(o.depth)} × ${cm(o.height)} cm`;
const short = (t, n = 60) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

const openingMeta = (o) => [
  `${cm(o.width)} × ${cm(o.height)} cm`,
  o.sill > 0 ? `parapet ${cm(o.sill)} cm` : null,
  o.wallName ? `ściana: ${o.wallName}` : null,
].filter(Boolean).join(' · ');

const floorMeta = (f) => `${(+f.area).toFixed(2).replace('.', ',')} m² · ${f.floorName ?? 'bez materiału'}`;

const wallItemMeta = (o) => [
  `${cm(o.width)} × ${cm(o.height)} cm`,
  `${cm(o.elevation)} cm od podłogi`,
  o.wallName ? `ściana: ${o.wallName}` : null,
].filter(Boolean).join(' · ');

// opis elementu pod kursorem: podłoga (ma area), obiekt na ścianie (ma elevation), otwór (ma wall),
// obiekt (ma type), wymiar (ma offset) albo ściana; komentarz – skrócony na końcu
const describe = (d) => {
  const note = d.comment ? ` · „${short(String(d.comment))}”` : '';
  if ('elevation' in d && 'wall' in d) return `${d.name ?? d.type} · ${wallItemMeta(d)}${note}`;
  if ('area' in d && 'floorName' in d) return `${d.name} · ${floorMeta(d)}`;
  if ('wall' in d && 'sill' in d) return `${d.name ?? d.type} · ${openingMeta(d)}${note}`;
  if (d.type) return [d.name ?? d.type, objectSize(d), `obrót ${d.rotation ?? 0}°`].join(' · ') + note;
  if ('offset' in d) return `Wymiar ${m(d.length)} · odsunięcie ${m(d.offset)}`;
  return [
    d.name ?? d.uuid,
    `${cm(d.thickness ?? 0.2)} cm`,
    `wys. ${d.height ?? 2.7} m`,
    `grubość: ${SIDE_LABELS[d.side ?? 'internal']}`,
  ].join(' · ');
};

/** Link zewnętrzny: tylko http(s); bez schematu – dopisywane https://. Zwraca adres albo null (niepoprawny). */
const normalizeLink = (value) => {
  const v = value.trim();
  if (!v) return '';
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
};

document.querySelectorAll('[data-planner]').forEach((el) => {
  const viewer = new Viewer(el);
  const q = (s) => el.querySelector(s);
  const hint = document.querySelector('[data-planner-hint]');
  const info = document.querySelector('[data-planner-hover]');
  let selectedWall = null, selectedObject = null, selectedOpening = null, selectedWallItem = null, selectedFloor = null;

  // ---------- katalogi z komponentów: nowy katalog komponentu = nowy przycisk ----------
  // data-planner-catalog = kategoria, data-group (opcjonalnie) = pole group komponentu
  const fillCatalog = (category, attr, onClick) => {
    el.querySelectorAll(`[data-planner-catalog="${category}"]`).forEach((box) => {
      const group = box.dataset.group;
      for (const c of listComponents(category)) {
        if (group && (c.group ?? 'Inne') !== group) continue;
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = c.name;
        b.dataset[attr] = c.type;
        const { width = 0, height = 0, depth = 0 } = c.defaults ?? {};
        b.title = `${c.name}: ${cm(width)} × ${cm(height)} × ${cm(depth)} cm (szer. × wys. × głęb.)`;
        b.addEventListener('click', () => onClick(c.type));
        box.append(b);
      }
    });
  };
  fillCatalog('object', 'plannerAdd', (type) => viewer.addObject(type));
  fillCatalog('opening', 'plannerAddOpening', (type) => viewer.addOpening(type));
  fillCatalog('wallItem', 'plannerAddWallItem', (type) => viewer.addWallItem(type));

  el.addEventListener('planner:hover', (e) => {
    if (info) info.textContent = e.detail ? describe(e.detail) : '';
  });

  // ---------- tryby (prawa krawędź): tylko jeden aktywny ----------
  const modeBtns = el.querySelectorAll('[data-planner-mode]');
  const flyouts = el.querySelectorAll('[data-planner-flyout]');
  let mode = null;
  let switching = false;

  const updateHint = (walk = null) => {
    if (!hint) return;
    if (walk?.active) { hint.textContent = HINTS[walk.locked ? 'walkLocked' : 'walk']; return; }
    if (viewer.tool === TOOL_DRAW) { hint.textContent = HINTS[viewer.draw?.chain?.length ? 'drawing' : 'draw']; return; }
    hint.textContent = HINTS[MODES[mode]?.hint ?? mode ?? 'none'];
  };

  const setMode = (next) => {
    if (next === mode) next = null;
    switching = true;
    mode = next;
    viewer.setWalkMode(false);
    viewer.setTool(TOOL_SELECT);
    viewer.setDimensionEdit(false);
    viewer.setFloorEdit(false);
    const cfg = MODES[mode];
    viewer.setWallEditing(!!cfg?.wallEditing);
    // bez trybu: obiekty, otwory i akcesoria – ściany (modyfikowane tylko w trybie "Ściany") nie reagują
    viewer.setPickKinds(cfg ? cfg.pick : ['object', 'opening', 'wallItem']);
    if (cfg?.dimensionEdit) {
      if (dimsBox && !dimsBox.checked) { dimsBox.checked = true; dimsBox.dispatchEvent(new Event('change')); }
      viewer.setDimensionEdit(true);
    }
    if (cfg?.floorEdit) viewer.setFloorEdit(true);
    switching = false;
    modeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.plannerMode === mode)));
    flyouts.forEach((f) => { f.hidden = f.dataset.plannerFlyout !== mode; });
    updateHint();
  };
  modeBtns.forEach((b) => b.addEventListener('click', () => setMode(b.dataset.plannerMode)));

  const drawBtn = q('[data-planner-draw]');
  drawBtn?.addEventListener('click', () => viewer.setTool(viewer.tool === TOOL_DRAW ? TOOL_SELECT : TOOL_DRAW));
  el.addEventListener('planner:tool', (e) => {
    const { tool, dimensionEdit, floorEdit } = e.detail;
    drawBtn?.setAttribute('aria-pressed', String(tool === TOOL_DRAW));
    // Viewer sam wyszedł z edycji wymiarów / podłogi (np. Esc) – tryb też się kończy
    if (!switching && ((mode === 'dimensions' && !dimensionEdit) || (mode === 'floors' && !floorEdit))) setMode(null);
    else updateHint();
  });

  // ---------- Ściany: panel zaznaczonej ściany ----------
  const wallPanel = q('[data-planner-panel]');
  const showWall = (wall) => {
    if (!wallPanel) return;
    wallPanel.hidden = !wall;
    if (!wall) return;
    q('[data-planner-panel-name]').textContent = wall.name ?? wall.uuid;
    q('[data-planner-panel-meta]').textContent = `${cm(wall.thickness ?? 0.2)} cm · wys. ${m(wall.height ?? 2.7)}`;
    wallPanel.elements.side.value = wall.side ?? 'internal';
    for (const [k, def] of [['thickness', 0.2], ['height', 2.7]]) {
      const input = wallPanel.elements[k];
      if (input && document.activeElement !== input) input.value = cm(wall[k] ?? def);
    }
  };
  wallPanel?.addEventListener('submit', (e) => e.preventDefault());
  wallPanel?.addEventListener('change', (e) => {
    if (!selectedWall) return;
    const { name, value } = e.target;
    if (name === 'side') viewer.setWallSide(selectedWall.uuid, value);
    if ((name === 'thickness' || name === 'height') && parseFloat(value) > 0) {
      viewer.updateWall(selectedWall.uuid, { [name]: parseFloat(value) / 100 });
    }
  });
  q('[data-planner-wall-delete]')?.addEventListener('click', () => { if (selectedWall) viewer.removeWall(selectedWall.uuid); });

  // ---------- Okna i drzwi / Akcesoria: przyciski aktywne, gdy wiadomo, o którą ścianę chodzi ----------
  const updateWallTargets = () => {
    const target = selectedWall ?? selectedOpening ?? selectedWallItem;
    const wallName = selectedWall?.name ?? target?.wallName ?? null;
    for (const [cat, note, empty] of [
      ['opening', '[data-planner-openings-note]', 'Zaznacz ścianę, aby dodać do niej otwór.'],
      ['wallItem', '[data-planner-wall-items-note]', 'Zaznacz ścianę, aby coś na niej powiesić.'],
    ]) {
      el.querySelectorAll(`[data-planner-catalog="${cat}"] button`).forEach((b) => { b.disabled = !target; });
      const n = q(note);
      if (n) n.textContent = target ? `Dodaj do ściany: ${wallName ?? 'zaznaczonej'}` : empty;
    }
  };
  updateWallTargets();

  // ---------- Podłogi: materiały (miniatury z komponentów components/floors) ----------
  const floorPanel = q('[data-planner-floor-panel]');
  const floorList = q('[data-planner-floor-materials]');
  const markFloor = () => floorList?.querySelectorAll('[data-floor]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.floor === selectedFloor?.floor));
  });
  // przyciski tworzone przy pierwszym pokazaniu; miniatury generowane po kolei (bez blokowania strony)
  const fillFloors = () => {
    if (!floorList || floorList.childElementCount) return;
    const groups = new Map();
    for (const c of listComponents('floor')) {
      const g = c.group ?? 'Inne';
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(c);
    }
    const queue = [];
    for (const [name, list] of groups) {
      const title = document.createElement('p');
      title.className = 'planner-swatch-group';
      title.textContent = name;
      const grid = document.createElement('div');
      grid.className = 'planner-swatches';
      for (const c of list) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'planner-swatch';
        b.dataset.floor = c.type;
        const { width = 0, depth = 0, height = 0 } = c.defaults ?? {};
        b.title = `${c.name} – ${cm(width)} × ${cm(depth)} cm, grubość ${(height * 1000).toFixed(0)} mm`;
        const img = document.createElement('span');
        img.className = 'planner-swatch-img';
        const label = document.createElement('span');
        label.textContent = c.name;
        b.append(img, label);
        b.addEventListener('click', () => { if (selectedFloor) viewer.setRoomFloor(selectedFloor.uuid, c.type); });
        grid.append(b);
        queue.push([img, c]);
      }
      floorList.append(title, grid);
    }
    const next = () => {
      const item = queue.shift();
      if (!item) return;
      const [span, c] = item;
      const img = new Image();
      img.alt = '';
      img.src = floorSwatch(c);
      span.replaceWith(img);
      setTimeout(next, 0);
    };
    setTimeout(next, 0);
  };
  el.addEventListener('planner:select-floor', (e) => {
    selectedFloor = e.detail;
    if (!floorPanel) return;
    floorPanel.hidden = !selectedFloor;
    q('[data-planner-floor-note]').hidden = !!selectedFloor;
    if (!selectedFloor) return;
    fillFloors();
    q('[data-planner-floor-name]').textContent = selectedFloor.name;
    q('[data-planner-floor-meta]').textContent = floorMeta(selectedFloor);
    markFloor();
  });
  q('[data-planner-floor-reset]')?.addEventListener('click', () => {
    if (selectedFloor) viewer.setRoomFloor(selectedFloor.uuid, null);
  });

  // ---------- okno edycji obok zaznaczonego elementu (przycisk "edytuj" nad obiektem) ----------
  const editForm = q('[data-planner-edit]');
  const editFields = q('[data-planner-edit-fields]');
  const editOpen = q('[data-planner-edit-open]');
  let editing = null;                                   // { kind, uuid }
  const currentOf = (kind) => ({ object: selectedObject, opening: selectedOpening, wallItem: selectedWallItem })[kind];

  const closeEdit = () => {
    editing = null;
    if (!editForm) return;
    editForm.hidden = true;
    el.append(editForm);                                // z powrotem do strony (okno nie znika razem z ramką)
  };
  const fillEdit = () => {
    if (!editing || !editForm) return;
    const data = currentOf(editing.kind);
    if (!data || data.uuid !== editing.uuid) { closeEdit(); return; }
    q('[data-planner-edit-title]').textContent = `${EDIT_TITLES[editing.kind]}: ${data.name ?? data.type}`;
    const set = (input, value) => { if (input && document.activeElement !== input) input.value = value; };
    set(editForm.elements.name, data.name ?? '');
    set(editForm.elements.comment, data.comment ?? '');
    set(editForm.elements.link, data.link ?? '');
    for (const [k] of EDIT_FIELDS[editing.kind]) set(editForm.elements[k], k === 'rotation' ? (data.rotation ?? 0) : cm(data[k] ?? 0));
    editOpen.hidden = !data.link;
    if (data.link) editOpen.href = data.link;
    q('[data-planner-edit-flip]').hidden = editing.kind !== 'wallItem';
  };
  const openEdit = (kind, uuid) => {
    if (!editForm || !viewer.selectionSlot) return;
    if (editing?.uuid === uuid) { closeEdit(); return; }     // drugi klik w "edytuj" zamyka
    editing = { kind, uuid };
    editFields.replaceChildren(...EDIT_FIELDS[kind].map(([k, label]) => {
      const l = document.createElement('label');
      l.textContent = label;
      const input = document.createElement('input');
      input.type = 'number';
      input.name = k;
      input.step = k === 'rotation' ? '15' : '1';
      if (k !== 'rotation') input.min = '0';
      l.append(input);
      return l;
    }));
    viewer.selectionSlot.append(editForm);
    editForm.hidden = false;
    editShift = { x: 0, y: 0 };
    editForm.style.transform = '';
    fillEdit();
    requestAnimationFrame(keepEditInView);
  };
  // okno jedzie razem z obiektem (CSS2D), ale nie może wyjść poza widok: co klatkę przesunięcie korygujące
  let editShift = { x: 0, y: 0 };
  const keepEditInView = () => {
    if (!editing || editForm.hidden) return;
    const r = editForm.getBoundingClientRect(), c = el.getBoundingClientRect(), pad = 8;
    // położenie bez korekty – z niego liczymy nową korektę (bez narastania)
    const top = r.top - editShift.y, bottom = r.bottom - editShift.y, left = r.left - editShift.x, right = r.right - editShift.x;
    let dy = 0, dx = 0;
    if (top < c.top + pad) dy = c.top + pad - top;
    else if (bottom > c.bottom - pad) dy = Math.max(c.top + pad - top, c.bottom - pad - bottom);
    if (right > c.right - pad) dx = c.right - pad - right;
    if (left + dx < c.left + pad) dx = c.left + pad - left;
    if (dx !== editShift.x || dy !== editShift.y) {
      editShift = { x: dx, y: dy };
      editForm.style.transform = `translate(${dx}px, ${dy}px)`;
    }
    requestAnimationFrame(keepEditInView);
  };
  const updateEditing = (props) => {
    if (!editing) return;
    const fn = { object: 'updateObject', opening: 'updateOpening', wallItem: 'updateWallItem' }[editing.kind];
    viewer[fn](editing.uuid, props);
  };
  editForm?.addEventListener('submit', (e) => e.preventDefault());
  editForm?.addEventListener('change', (e) => {
    const { name, value } = e.target;
    if (!editing || !name) return;
    if (name === 'name') { if (value.trim()) updateEditing({ name: value.trim() }); }
    else if (name === 'comment') updateEditing({ comment: value.trim() || undefined });
    else if (name === 'link') {
      const link = normalizeLink(value);
      e.target.setCustomValidity(link === null ? 'Podaj adres http(s)://…' : '');
      if (link === null) { e.target.reportValidity(); return; }
      e.target.value = link;
      updateEditing({ link: link || undefined });
    } else {
      const v = parseFloat(value);
      if (!Number.isFinite(v)) return;
      if (name === 'rotation') updateEditing({ rotation: v });
      else if (v > 0 || name === 'sill' || name === 'elevation' || name === 'depth') updateEditing({ [name]: Math.max(0, v) / 100 });
    }
    fillEdit();
  });
  // klawisze w oknie edycji nie sterują planem (Delete, Esc w polu tekstowym itp.)
  editForm?.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeEdit(); e.stopPropagation(); } });
  q('[data-planner-edit-close]')?.addEventListener('click', closeEdit);
  q('[data-planner-edit-flip]')?.addEventListener('click', () => { if (editing) viewer.flipWallItem(editing.uuid); });
  el.addEventListener('planner:edit', (e) => openEdit(e.detail.kind, e.detail.uuid));

  // ---------- zaznaczenia ----------
  el.addEventListener('planner:select', (e) => { selectedWall = e.detail; showWall(selectedWall); updateWallTargets(); });
  el.addEventListener('planner:select-object', (e) => { selectedObject = e.detail; fillEdit(); });
  el.addEventListener('planner:select-opening', (e) => { selectedOpening = e.detail; updateWallTargets(); fillEdit(); });
  el.addEventListener('planner:select-wall-item', (e) => { selectedWallItem = e.detail; updateWallTargets(); fillEdit(); });

  // ---------- okna lewego dolnego rogu: opcje widoku, ustawienia ----------
  const popupBtns = el.querySelectorAll('[data-planner-popup-toggle]');
  const popups = el.querySelectorAll('[data-planner-popup]');
  const openPopup = (name) => {
    popups.forEach((p) => { p.hidden = p.dataset.plannerPopup !== name; });
    popupBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.plannerPopupToggle === name)));
  };
  popupBtns.forEach((b) => b.addEventListener('click', () => {
    openPopup(b.getAttribute('aria-pressed') === 'true' ? null : b.dataset.plannerPopupToggle);
  }));
  el.querySelectorAll('[data-planner-popup-close]').forEach((b) => b.addEventListener('click', () => openPopup(null)));

  // efekty specjalne: każdy checkbox włącza jeden efekt (data-planner-effect = klucz z EFFECTS)
  const effectBoxes = el.querySelectorAll('[data-planner-effect]');
  effectBoxes.forEach((box) => box.addEventListener('change', () => viewer.setEffect(box.dataset.plannerEffect, box.checked)));
  viewer.setEffects(Object.fromEntries([...effectBoxes].map((b) => [b.dataset.plannerEffect, b.checked])));

  // grafika z aktualnego widoku kamery
  q('[data-planner-snapshot]')?.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = viewer.snapshot('image/png');
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    a.download = `planer-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.png`;
    a.click();
  });

  // ustawienia: wymiary, dociąganie do siatki, krawędzie ścian
  const dimsBox = q('[data-planner-dimensions]');
  dimsBox?.addEventListener('change', () => {
    viewer.setShowDimensions(dimsBox.checked);
    if (!dimsBox.checked && mode === 'dimensions') setMode(null);
  });
  if (dimsBox && !dimsBox.checked) viewer.setShowDimensions(false);
  const dimHtmlBox = q('[data-planner-dim-html]');
  dimHtmlBox?.addEventListener('change', () => viewer.setDimensionLabels(dimHtmlBox.checked ? 'html' : 'plane'));
  if (dimHtmlBox) viewer.setDimensionLabels(dimHtmlBox.checked ? 'html' : 'plane');

  const edgesBox = q('[data-planner-wall-edges]');
  edgesBox?.addEventListener('change', () => viewer.setWallEdges(edgesBox.checked));
  if (edgesBox) viewer.setWallEdges(edgesBox.checked);

  const snapBox = q('[data-planner-snap]');
  const gridSelect = q('[data-planner-grid]');
  const applySnap = () => {
    const enabled = snapBox ? snapBox.checked : true;
    viewer.setSnap(enabled, parseFloat(gridSelect?.value ?? '0.25'));
    if (gridSelect) gridSelect.disabled = !enabled;
  };
  snapBox?.addEventListener('change', applySnap);
  gridSelect?.addEventListener('change', applySnap);
  applySnap();

  // ---------- spacer i kamera ----------
  const walkBtn = q('[data-planner-walk]');
  const crosshair = q('[data-planner-crosshair]');
  walkBtn?.addEventListener('click', () => viewer.setWalkMode(!viewer.walkMode));
  el.addEventListener('planner:walk', (e) => {
    walkBtn?.setAttribute('aria-pressed', String(e.detail.active));
    if (crosshair) crosshair.hidden = !e.detail.active;
    if (e.detail.active) closeEdit();
    updateHint(e.detail);
  });
  for (const [selector, action] of Object.entries({
    '[data-planner-zoom-in]': () => viewer.zoomIn(),
    '[data-planner-zoom-out]': () => viewer.zoomOut(),
    '[data-planner-home]': () => viewer.resetView(),
  })) q(selector)?.addEventListener('click', action);

  // ---------- klawiatura ----------
  document.addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, select, textarea')) return;
    if (e.key === 'Escape') {
      if (editing) { closeEdit(); return; }
      if ([...popups].some((p) => !p.hidden)) { openPopup(null); return; }
      const hadSelection = selectedWall || selectedObject || selectedOpening || selectedWallItem;
      const plain = viewer.tool === TOOL_SELECT && !viewer.walkMode && !viewer.floorEdit && !viewer.dimensionEdit;
      viewer.cancel();
      if (!hadSelection && plain && mode) setMode(null);        // Esc bez zaznaczenia kończy tryb
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && !viewer.walkMode
        && (selectedObject || selectedOpening || selectedWallItem || (selectedWall && viewer.wallEditing))) {
      e.preventDefault();
      if (selectedObject) viewer.removeObject(selectedObject.uuid);
      else if (selectedOpening) viewer.removeOpening(selectedOpening.uuid);
      else if (selectedWallItem) viewer.removeWallItem(selectedWallItem.uuid);
      else viewer.removeWall(selectedWall.uuid);
    }
  });

  // ---------- dane: przykłady, adresy demo/<slug>, konfiguracje ----------
  // Adres danych przychodzi z HTML, a nie jest wpisany w kod:
  // teraz pliki statyczne, później np. route('api.plans.show', $plan)
  const fetchJson = async (src) => {
    const res = await fetch(src, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Nie udało się wczytać ${src}: ${res.status}`);
    return res.json();
  };

  const configForm = q('[data-planner-config]');
  const configStatus = q('[data-planner-config-status]');
  const configFile = q('[data-planner-config-file]');
  const copyBtn = q('[data-planner-config-copy]');
  const select = q('[data-planner-plans]');
  const demo = el.dataset.demo;                         // strona demo/<slug> (generowana przy buildzie)
  if (demo !== undefined) q('[data-planner-plans-card]')?.setAttribute('hidden', '');
  let configUuid = null;                                // identyfikator bieżącej konfiguracji (po zapisie / wczytaniu)

  const escapeHtml = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const status = (html, error = false) => {
    if (!configStatus) return;
    configStatus.innerHTML = html;
    configStatus.classList.toggle('is-error', error);
  };
  // link do konfiguracji zawsze względem katalogu aplikacji (także ze strony demo/<slug>/ – <base href>)
  const configLink = (id) => {
    const u = new URL('./', document.baseURI);
    u.searchParams.set('uuid', id);
    return u.toString();
  };
  const linkHtml = (id) => `<a href="${escapeHtml(configLink(id))}">?uuid=${escapeHtml(id)}</a>`;
  const setConfigUuid = (id) => {
    configUuid = id;
    if (copyBtn) copyBtn.disabled = !id;
  };
  const setUrl = (id) => {
    const u = new URL(location.href);
    if (id) u.searchParams.set('uuid', id); else u.searchParams.delete('uuid');
    history.replaceState(null, '', u);
  };

  /** Widok: kamera, efekty, krawędzie, wymiary, siatka – zapisywany razem z planem. */
  const getView = () => ({
    camera: viewer.getCamera(),
    effects: viewer.effects,
    wallEdges: viewer.wallEdges,
    dimensions: { show: dimsBox ? dimsBox.checked : true, labels: dimHtmlBox?.checked ? 'html' : 'plane' },
    snap: { enabled: snapBox ? snapBox.checked : true, step: parseFloat(gridSelect?.value ?? '0.25') },
  });
  /** Przywraca widok; kontrolki GUI ustawiane są tak, jak gdyby kliknął je użytkownik. */
  const applyView = (view) => {
    if (!view) return;
    const setBox = (box, value) => {
      if (!box || typeof value !== 'boolean' || box.checked === value) return;
      box.checked = value;
      box.dispatchEvent(new Event('change'));
    };
    for (const box of effectBoxes) setBox(box, view.effects?.[box.dataset.plannerEffect] ?? false);
    setBox(edgesBox, view.wallEdges);
    setBox(dimsBox, view.dimensions?.show);
    setBox(dimHtmlBox, view.dimensions?.labels === 'html');
    const step = gridSelect && [...gridSelect.options].find((o) => +o.value === +view.snap?.step);
    if (step) gridSelect.value = step.value;
    setBox(snapBox, view.snap?.enabled);
    applySnap();
    viewer.setCamera(view.camera);
  };

  /** Wczytuje konfigurację (plan + opcjonalny widok); id – jej uuid (adres ?uuid=…). */
  const applyConfig = (config, id = config?.uuid ?? null) => {
    const { view, ...data } = config;
    closeEdit();
    viewer.load(data);
    applyView(view);
    setConfigUuid(id);
    if (configForm) configForm.elements.name.value = data.name ?? '';
    if (select && id) {
      let opt = select.querySelector('option[data-config]');
      if (!opt) { opt = document.createElement('option'); opt.dataset.config = ''; select.prepend(opt); }
      opt.value = '';
      opt.textContent = `Konfiguracja: ${data.name ?? id}`;
      select.value = '';
    }
  };

  const load = async (src) => {
    applyConfig(await fetchJson(src), null);
    setUrl(null);
    select?.querySelector('option[data-config]')?.remove();
    status('');
  };

  // Zapis: POST na data-save-url (MAMP/PHP, w Laravelu – trasa API). Gdy serwer nie zapisze
  // (np. statyczny serwer bez PHP) – kopia w przeglądarce (localStorage) i pobranie pliku {uuid}.json.
  const saveConfig = async () => {
    setConfigUuid(configUuid ?? newUuid());
    const name = configForm?.elements.name.value.trim() || viewer.getData().name || 'Konfiguracja';
    const config = { ...viewer.getData(), uuid: configUuid, name, savedAt: new Date().toISOString(), view: getView() };
    const json = JSON.stringify(config, null, 2);
    try { localStorage.setItem(CONFIG_KEY(configUuid), json); } catch { /* brak miejsca – zostaje serwer / plik */ }
    setUrl(configUuid);
    const url = el.dataset.saveUrl;
    try {
      if (!url) throw new Error('brak data-save-url');
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: json });
      if (!res.ok) throw new Error(`${res.status}`);
      status(`Zapisano na serwerze. Link: ${linkHtml(configUuid)}`);
    } catch {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.download = `${configUuid}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      status(`Serwer nie zapisał konfiguracji – zapisano w tej przeglądarce i pobrano plik ${escapeHtml(configUuid)}.json `
        + `(umieść go w public/data/configurations/, aby link działał wszędzie). Link: ${linkHtml(configUuid)}`, true);
    }
  };

  /** Konfiguracja z adresu: data-config-url z {uuid}; gdy pliku nie ma – kopia z tej przeglądarki. */
  const loadConfigById = async (id) => {
    const tpl = el.dataset.configUrl ?? 'data/configurations/{uuid}.json';
    try {
      applyConfig(await fetchJson(tpl.replace('{uuid}', encodeURIComponent(id))), id);
      status(`Wczytano konfigurację ${escapeHtml(id)}.`);
      return true;
    } catch {
      const local = localStorage.getItem(CONFIG_KEY(id));
      if (local) {
        applyConfig(JSON.parse(local), id);
        status(`Wczytano konfigurację ${escapeHtml(id)} z pamięci tej przeglądarki.`);
        return true;
      }
    }
    status(`Nie znaleziono konfiguracji ${escapeHtml(id)}.`, true);
    return false;
  };

  /** Kopiuje pełny link do konfiguracji (Clipboard API, a bez niego – zaznaczenie i execCommand). */
  const copyLink = async () => {
    if (!configUuid) return;
    const link = configLink(configUuid);
    let ok = false;
    try { await navigator.clipboard.writeText(link); ok = true; } catch {
      const t = document.createElement('textarea');
      t.value = link;
      t.style.cssText = 'position:fixed;opacity:0';
      document.body.append(t);
      t.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      t.remove();
    }
    status(ok ? `Skopiowano link: ${linkHtml(configUuid)}` : `Skopiuj link ręcznie: ${linkHtml(configUuid)}`, !ok);
  };

  configForm?.addEventListener('submit', (e) => { e.preventDefault(); saveConfig(); });
  copyBtn?.addEventListener('click', copyLink);
  q('[data-planner-config-open]')?.addEventListener('click', () => configFile?.click());
  configFile?.addEventListener('change', async () => {
    const file = configFile.files?.[0];
    configFile.value = '';
    if (!file) return;
    try {
      const config = JSON.parse(await file.text());
      if (!Array.isArray(config.walls)) throw new Error('to nie jest plan');
      const id = typeof config.uuid === 'string' && UUID_PARAM.test(config.uuid) ? config.uuid : null;
      applyConfig(config, id);
      if (id) setUrl(id);
      status(`Wczytano plik ${escapeHtml(file.name)}.`);
    } catch (err) {
      status(`Nie udało się wczytać pliku: ${escapeHtml(err.message)}`, true);
    }
  });

  // Lista przykładów (select) – wartością opcji jest adres JSON, data-slug – adres demo/<slug>
  select?.addEventListener('change', () => { if (select.value) load(select.value); });
  const demoOption = demo ? select?.querySelector(`option[data-slug="${CSS.escape(demo)}"]`) : null;
  if (demoOption) select.value = demoOption.value;

  // Start: ?uuid=… odtwarza zapisaną konfigurację, bez niego – przykład (ze strony demo – jej przykład)
  const id = new URLSearchParams(location.search).get('uuid');
  // start bez trybu: ściany tylko do oglądania (edycja – po włączeniu trybu "Ściany")
  viewer.setWallEditing(false);
  viewer.setPickKinds(['object', 'opening', 'wallItem']);
  updateHint();
  (async () => {
    if (id && UUID_PARAM.test(id) && await loadConfigById(id)) return;
    await load(select?.value || el.dataset.src);
    if (id) status(`Nie znaleziono konfiguracji ${escapeHtml(id)} – wczytano przykład.`, true);
    else if (demo && !demoOption) status(`Nie ma przykładu „${escapeHtml(demo)}” – wczytano domyślny.`, true);
  })();
});
