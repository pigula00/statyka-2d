/* Statyka 2D – edytor i wizualizacja. */
'use strict';
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const cv = $('#cv');
  const ctx = cv.getContext('2d');
  const wrap = $('#canvasWrap');

  // ───────────────────────── Dane stałe ─────────────────────────
  const SECTIONS = [
    { name: 'IPE 160', A: 20.1, I: 869 },
    { name: 'IPE 200', A: 28.5, I: 1943 },
    { name: 'IPE 240', A: 39.1, I: 3892 },
    { name: 'IPE 300', A: 53.8, I: 8356 },
    { name: 'IPE 360', A: 72.7, I: 16270 },
    { name: 'IPE 400', A: 84.5, I: 23130 },
    { name: 'HEB 160', A: 54.3, I: 2492 },
    { name: 'HEB 200', A: 78.1, I: 5696 },
    { name: 'HEB 300', A: 149, I: 25170 },
    { name: 'Prostokąt 10×20 cm', A: 200, I: 6667 },
    { name: 'Prostokąt 30×50 cm', A: 1500, I: 312500 },
  ];
  const MATERIALS = [
    { name: 'Stal', E: 210 },
    { name: 'Beton C30/37', E: 32 },
    { name: 'Drewno C24', E: 11 },
    { name: 'Aluminium', E: 70 },
  ];
  const SUPPORT_NAMES = {
    fixed: 'Utwierdzenie (blokuje X, Y, obrót)',
    pin: 'Przegubowa nieprzesuwna (blokuje X, Y)',
    rollerX: 'Przegubowa przesuwna – przesuw poziomy (blokuje tylko Y)',
    rollerY: 'Przegubowa przesuwna – przesuw pionowy (blokuje tylko X)',
    sliderX: 'Utwierdzenie przesuwne – poziomo (blokuje Y i obrót)',
    sliderY: 'Utwierdzenie przesuwne – pionowo (blokuje X i obrót)',
  };
  const SUPPORT_SHORT = { pin: 'Przegubowa nieprzesuwna', rollerX: 'Przegubowa przesuwna ↔', rollerY: 'Przegubowa przesuwna ↕', fixed: 'Utwierdzenie', sliderX: 'Utwierdzenie przesuwne ↔', sliderY: 'Utwierdzenie przesuwne ↕', none: 'Usuń podporę' };
  const HATCH = y => `<path d="M3 ${y}h18" stroke="currentColor" stroke-width="1.6"/><path d="M6 ${y}l-3 4M10 ${y}l-3 4M14 ${y}l-3 4M18 ${y}l-3 4M22 ${y}l-3 4" stroke="currentColor" stroke-width="1"/>`;
  const SUP_ICONS = {
    pin: `<path d="M12 5l-6 10h12z" fill="none" stroke="currentColor" stroke-width="1.8"/>${HATCH(16)}`,
    rollerX: `<path d="M12 3l-6 9h12z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 15h14" stroke="currentColor" stroke-width="1.8"/>${HATCH(18)}`,
    rollerY: `<g transform="rotate(90 12 12)"><path d="M12 3l-6 9h12z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 15h14" stroke="currentColor" stroke-width="1.8"/>${HATCH(18)}</g>`,
    fixed: `<path d="M12 3v9" stroke="currentColor" stroke-width="2.6"/><path d="M3 12h18" stroke="currentColor" stroke-width="2.6"/><path d="M6 12l-3 4M10 12l-3 4M14 12l-3 4M18 12l-3 4M22 12l-3 4" stroke="currentColor" stroke-width="1"/>`,
    sliderX: `<path d="M12 2v6M5 8h14" stroke="currentColor" stroke-width="2.4"/><circle cx="8.5" cy="11.5" r="2.4" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="15.5" cy="11.5" r="2.4" fill="none" stroke="currentColor" stroke-width="1.4"/>${HATCH(15)}`,
    sliderY: `<g transform="rotate(90 12 12)"><path d="M12 2v6M5 8h14" stroke="currentColor" stroke-width="2.4"/><circle cx="8.5" cy="11.5" r="2.4" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="15.5" cy="11.5" r="2.4" fill="none" stroke="currentColor" stroke-width="1.4"/>${HATCH(15)}</g>`,
    none: '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  };
  const DIR_NAMES = {
    gy: 'Pionowo (Y) – na długość pręta',
    gyp: 'Pionowo (Y) – na rzut poziomy',
    gx: 'Poziomo (X)',
    local: 'Prostopadle do pręta',
  };
  const SHAPES = [['rect', '▭ Równomierne (prostokąt)'], ['triUp', '◺ Trójkątne rosnące'], ['triDown', '◹ Trójkątne malejące'], ['trap', '⏢ Trapezowe']];
  function shapeOf(q1, q2) {
    q1 = +q1 || 0; q2 = q2 === undefined || q2 === null ? q1 : +q2 || 0;
    if (Math.abs(q1 - q2) < 1e-12) return 'rect';
    if (Math.abs(q1) < 1e-12) return 'triUp';
    if (Math.abs(q2) < 1e-12) return 'triDown';
    return 'trap';
  }
  /** Ustawia q1/q2 według kształtu, zachowując największą wartość obciążenia. */
  function applyShape(o, shape) {
    const a = +o.q1 || 0, b = +o.q2 || 0;
    const q = (Math.abs(a) >= Math.abs(b) ? a : b) || -10;
    if (shape === 'rect') { o.q1 = q; o.q2 = q; }
    else if (shape === 'triUp') { o.q1 = 0; o.q2 = q; }
    else if (shape === 'triDown') { o.q1 = q; o.q2 = 0; }
    else { o.q1 = q / 2; o.q2 = q; }
  }
  const SHAPE_NAMES = { rect: 'równomierne', triUp: 'trójkątne', triDown: 'trójkątne', trap: 'trapezowe' };
  const MODE_NAMES = { model: 'Model', def: 'Deformacja', N: 'Siły normalne N [kN]', V: 'Siły tnące T [kN]', M: 'Momenty zginające M [kNm]', reac: 'Reakcje' };

  const ICONS = {
    select: '<path d="M6 3l12 8-5 1.5L16 19l-2.5 1.2-3-6.4L6 18z" fill="currentColor"/>',
    node: '<circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" stroke-width="1.6"/>',
    frame: '<path d="M4 20V6h16v14" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>',
    truss: '<path d="M3 18h18L15 7H9z M9 7l3 11 3-11" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
    support: '<path d="M12 6l-6 9h12z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 18h18M5 18l-2 3M9 18l-2 3M13 18l-2 3M17 18l-2 3M21 18l-2 3" stroke="currentColor" stroke-width="1.3"/>',
    force: '<path d="M12 2v15" stroke="currentColor" stroke-width="2.2"/><path d="M6 13l6 8 6-8z" fill="currentColor"/>',
    moment: '<path d="M18 15A7 7 0 1 1 15 6" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 2l6 3.5-5 4z" fill="currentColor"/>',
    dist: '<path d="M3 4h18" stroke="currentColor" stroke-width="1.6"/><path d="M5 4v11M12 4v11M19 4v11" stroke="currentColor" stroke-width="1.6"/><path d="M2.5 14l2.5 4 2.5-4zM9.5 14l2.5 4 2.5-4zM16.5 14l2.5 4 2.5-4z" fill="currentColor"/><path d="M2 21h20" stroke="currentColor" stroke-width="2.4"/>',
    hinge: '<path d="M2 14h6M16 14h6" stroke="currentColor" stroke-width="3"/><circle cx="12" cy="14" r="3.6" fill="none" stroke="currentColor" stroke-width="2"/>',
    dim: '<path d="M3 7v10M21 7v10" stroke="currentColor" stroke-width="1.5"/><path d="M3 12h18" stroke="currentColor" stroke-width="1.6"/><path d="M5.5 14.5l-5-5M23.5 14.5l-5-5" stroke="currentColor" stroke-width="1.6"/><text x="12" y="9" font-size="7" text-anchor="middle" fill="currentColor" font-family="sans-serif">6.0</text>',
    label: '<circle cx="8" cy="16" r="2.6" fill="currentColor"/><text x="15" y="12" font-size="12" font-weight="700" text-anchor="middle" fill="currentColor" font-family="sans-serif">A</text>',
    erase: '<path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  };
  const TOOLS = [
    { id: 'select', name: 'Zaznacz', key: 'V' },
    { sep: true },
    { id: 'node', name: 'Węzeł', key: 'N' },
    { id: 'frame', name: 'Rama', key: 'B' },
    { id: 'truss', name: 'Krat.', key: 'K' },
    { id: 'hinge', name: 'Przegub', key: 'H' },
    { sep: true },
    { id: 'support', name: 'Podpora', key: 'P' },
    { id: 'force', name: 'Siła', key: 'F' },
    { id: 'moment', name: 'Moment', key: 'M' },
    { id: 'dist', name: 'Obc. q', key: 'Q' },
    { sep: true },
    { id: 'dim', name: 'Wymiar', key: 'W' },
    { id: 'label', name: 'Oznacz', key: 'L' },
    { sep: true },
    { id: 'erase', name: 'Usuń', key: 'D' },
  ];

  // ───────────────────────── Stan ─────────────────────────
  let model = emptyModel();
  let results = null;
  let selection = null; // {kind:'node'|'element', id}
  let tool = 'select';
  let drawStart = null; // {x,y}
  let drag = null;
  let hover = null;
  let spaceDown = false;
  const mouse = { sx: 0, sy: 0, wx: 0, wy: 0, inside: false };
  const view = { scale: 60, ox: 150, oy: 450 };
  const settings = { grid: 0.5, snap: true, mode: 'model', diagScale: 1, showLoads: true, showNums: true, autoDims: false, showReac: false };
  const toolOpts = {
    support: 'pin', Fx: 0, Fy: -10, M: 10, fMode: 'xy', F: 10, ang: -90, hingeMode: 'auto', dimType: 'auto', q1: -10, q2: -10, qdir: 'gy',
    E: 210, A: 53.8, I: 8356, tE: 210, tA: 20,
  };
  const undoStack = [], redoStack = [];
  let maps = { node: new Map(), elem: new Map() };

  function emptyModel() { return { nodes: [], elements: [], nodeLoads: [], elemLoads: [], dims: [], nextId: 1 }; }
  function newId() { return model.nextId++; }
  function rebuildMaps() {
    maps.node = new Map(model.nodes.map(n => [n.id, n]));
    maps.elem = new Map(model.elements.map(e => [e.id, e]));
  }
  const nodeById = id => maps.node.get(id);
  const elemById = id => maps.elem.get(id);
  const nodeNo = id => model.nodes.findIndex(n => n.id === id) + 1;
  const nodeName = id => { const n = maps.node.get(id); return n && n.label ? n.label : String(nodeNo(id)); };
  const dimById = id => (model.dims || []).find(d => d.id === id);
  const elemNo = id => model.elements.findIndex(e => e.id === id) + 1;

  function num(v, d = 0) { const x = parseFloat(v); return Number.isFinite(x) ? x : d; }
  function fmt(v, d = 2) {
    if (!Number.isFinite(v)) return '–';
    const s = v.toFixed(d);
    return /^-0\.?0*$/.test(s) ? s.slice(1) : s;
  }
  function fmtIn(v) { return Number.isFinite(v) ? String(+v.toFixed(6)) : ''; }
  const DEG = Math.PI / 180;
  function forceAngle(Fx, Fy) { return Math.abs(Fx) < 1e-12 && Math.abs(Fy) < 1e-12 ? 0 : Math.atan2(Fy, Fx) / DEG; }
  function setPolar(l, F, a) { l.Fx = clean(F * Math.cos(a * DEG)); l.Fy = clean(F * Math.sin(a * DEG)); }
  function toolForce() {
    if (toolOpts.fMode === 'polar') return [clean(toolOpts.F * Math.cos(toolOpts.ang * DEG)), clean(toolOpts.F * Math.sin(toolOpts.ang * DEG))];
    return [toolOpts.Fx, toolOpts.Fy];
  }
  /** Węzły, w których rysujemy jeden przegub (wszystkie pręty poza co najwyżej jednym są uwolnione). */
  function hingeNodeSet() {
    const cnt = new Map();
    for (const e of model.elements) {
      if (e.type === 'truss') continue;
      for (const [nid, k] of [[e.n1, 'h1'], [e.n2, 'h2']]) {
        const c = cnt.get(nid) || { r: 0, u: 0 };
        if (e[k]) c.r++; else c.u++;
        cnt.set(nid, c);
      }
    }
    const set = new Set();
    for (const [nid, c] of cnt) if (c.r >= 1 && c.u <= 1) set.add(nid);
    return set;
  }
  let curHingeNodes = new Set();
  function elemLen(e) { const a = nodeById(e.n1), b = nodeById(e.n2); return Math.hypot(b.x - a.x, b.y - a.y); }

  // ───────────────────────── Historia i zapis ─────────────────────────
  function pushUndo() {
    undoStack.push(JSON.stringify(model));
    if (undoStack.length > 300) undoStack.shift();
    redoStack.length = 0;
  }
  function undo() {
    if (!undoStack.length) return;
    redoStack.push(JSON.stringify(model));
    model = JSON.parse(undoStack.pop());
    afterLoad();
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(JSON.stringify(model));
    model = JSON.parse(redoStack.pop());
    afterLoad();
  }
  function afterLoad() {
    rebuildMaps();
    if (selection && !(selection.kind === 'node' ? nodeById(selection.id) : selection.kind === 'dim' ? dimById(selection.id) : elemById(selection.id))) selection = null;
    dimDraft = null;
    drawStart = null;
    changed();
  }
  function edit(fn) { pushUndo(); fn(); changed(); }

  function changed(opts = {}) {
    rebuildMaps();
    recalc();
    try { localStorage.setItem('statyka2d.model', JSON.stringify(model)); } catch (e) { /* brak dostępu */ }
    render();
    if (!opts.keepSide) refreshSide();
    else refreshResults();
  }

  function recalc() {
    if (!model.elements.length) { results = null; showMsg(null); setCalc('', ''); return; }
    try {
      results = Solver.solve(model);
    } catch (err) {
      results = { error: 'Błąd obliczeń: ' + err.message };
    }
    if (results.error) {
      showMsg(results.error);
      setCalc('Błąd obliczeń', 'err');
    } else {
      showMsg(null);
      results.elemMap = new Map(results.elems.map(e => [e.id, e]));
      results.reacMap = new Map(results.reactions.map(r => [r.node, r]));
      setCalc('✓ Obliczono (' + model.nodes.length + ' węzłów, ' + model.elements.length + ' prętów)', 'ok');
    }
  }
  function showMsg(t) { const m = $('#msg'); if (t) { m.textContent = '⚠ ' + t; m.classList.remove('hidden'); } else m.classList.add('hidden'); }
  function setCalc(t, cls) { const s = $('#stCalc'); s.textContent = t; s.className = cls; }
  const resOk = () => results && results.ok;

  // ───────────────────────── Widok ─────────────────────────
  function w2s(x, y) { return [view.ox + x * view.scale, view.oy - y * view.scale]; }
  function s2w(sx, sy) { return [(sx - view.ox) / view.scale, (view.oy - sy) / view.scale]; }
  let cssW = 800, cssH = 600, dpr = 1;
  function resize() {
    const r = wrap.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1;
    cssW = Math.max(100, r.width); cssH = Math.max(100, r.height);
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    render();
  }
  function fitView() {
    if (!model.nodes.length) { view.scale = 60; view.ox = 120; view.oy = cssH - 120; render(); return; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of model.nodes) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); }
    const w = Math.max(x1 - x0, 1), h = Math.max(y1 - y0, 1);
    const pad = 110;
    view.scale = Math.min((cssW - 2 * pad) / w, (cssH - 2 * pad) / h, 400);
    view.scale = Math.max(view.scale, 5);
    view.ox = cssW / 2 - (x0 + x1) / 2 * view.scale;
    view.oy = cssH / 2 + (y0 + y1) / 2 * view.scale;
    render();
  }

  // ───────────────────────── Geometria / trafienia ─────────────────────────
  function projSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    const qx = ax + t * dx, qy = ay + t * dy;
    return { t, d: Math.hypot(px - qx, py - qy) };
  }
  function hitNode(sx, sy, r = 9) {
    let best = null, bd = r;
    for (const n of model.nodes) {
      const [x, y] = w2s(n.x, n.y);
      const d = Math.hypot(x - sx, y - sy);
      if (d <= bd) { bd = d; best = n; }
    }
    return best;
  }
  function hitElement(sx, sy, r = 7) {
    let best = null, bd = r;
    for (const e of model.elements) {
      const a = nodeById(e.n1), b = nodeById(e.n2);
      const A = w2s(a.x, a.y), B = w2s(b.x, b.y);
      const p = projSeg(sx, sy, A[0], A[1], B[0], B[1]);
      if (p.d <= bd) { bd = p.d; best = { el: e, t: p.t }; }
    }
    return best;
  }
  function snapW(x, y) {
    if (!settings.snap) return [x, y];
    const g = settings.grid;
    return [Math.round(x / g) * g, Math.round(y / g) * g];
  }
  const clean = v => Math.round(v * 1e6) / 1e6;

  /** Punkt docelowy kliknięcia: istniejący węzeł, punkt na pręcie lub punkt siatki. */
  function pickPoint(sx, sy) {
    const n = hitNode(sx, sy);
    if (n) return { x: n.x, y: n.y, node: n };
    const h = hitElement(sx, sy, 6);
    if (h) {
      const a = nodeById(h.el.n1), b = nodeById(h.el.n2), L = elemLen(h.el);
      const [gx, gy] = snapW(...s2w(sx, sy));
      const pg = projSeg(gx, gy, a.x, a.y, b.x, b.y);
      let t;
      if (settings.snap && pg.d < 1e-6 && pg.t > 1e-6 && pg.t < 1 - 1e-6) t = pg.t;
      else t = Math.round(h.t * L / 0.05) * 0.05 / L;
      if (t > 1e-6 && t < 1 - 1e-6) return { x: clean(a.x + t * (b.x - a.x)), y: clean(a.y + t * (b.y - a.y)), elem: h.el, t };
      return t <= 0.5 ? { x: a.x, y: a.y, node: a } : { x: b.x, y: b.y, node: b };
    }
    const [x, y] = snapW(...s2w(sx, sy));
    return { x: clean(x), y: clean(y) };
  }
  function findNodeAt(x, y) { return model.nodes.find(n => Math.abs(n.x - x) < 1e-6 && Math.abs(n.y - y) < 1e-6); }

  /** Zwraca węzeł w punkcie (x,y) – istniejący, po podziale pręta lub nowy. Wymaga wcześniejszego pushUndo. */
  function resolvePoint(x, y) {
    const ex = findNodeAt(x, y);
    if (ex) return ex;
    for (const e of model.elements) {
      const a = nodeById(e.n1), b = nodeById(e.n2);
      const p = projSeg(x, y, a.x, a.y, b.x, b.y);
      if (p.d < 1e-6 && p.t > 1e-6 && p.t < 1 - 1e-6) return splitElement(e, p.t);
    }
    const n = { id: newId(), x: clean(x), y: clean(y), sup: null };
    model.nodes.push(n);
    rebuildMaps();
    return n;
  }

  function splitElement(el, t) {
    const a = nodeById(el.n1), b = nodeById(el.n2), L = elemLen(el), Lc = t * L;
    const nn = { id: newId(), x: clean(a.x + t * (b.x - a.x)), y: clean(a.y + t * (b.y - a.y)), sup: null };
    model.nodes.push(nn);
    const e2 = { ...el, id: newId(), n1: nn.id, n2: el.n2, h1: false, h2: !!el.h2 };
    el.n2 = nn.id; el.h2 = false;
    model.elements.splice(model.elements.indexOf(el) + 1, 0, e2);
    for (const ld of model.elemLoads.filter(l => l.elem === el.id)) {
      if (ld.kind === 'point' || ld.kind === 'moment') {
        if (num(ld.a) > Lc + 1e-9) { ld.elem = e2.id; ld.a = clean(num(ld.a) - Lc); }
      } else {
        const x1 = num(ld.a, 0), full = ld.b === null || ld.b === undefined || ld.b === '';
        const x2 = full ? L : num(ld.b, L);
        if (x2 <= Lc + 1e-9) { if (Math.abs(x2 - Lc) < 1e-9) ld.b = null; continue; }
        if (x1 >= Lc - 1e-9) { ld.elem = e2.id; ld.a = clean(Math.max(0, x1 - Lc)); ld.b = full ? null : clean(x2 - Lc); continue; }
        const q1 = num(ld.q1), q2 = num(ld.q2, q1), qm = q1 + (q2 - q1) * (Lc - x1) / (x2 - x1);
        model.elemLoads.push({ ...ld, id: newId(), elem: e2.id, a: 0, b: full ? null : clean(x2 - Lc), q1: clean(qm), q2 });
        ld.b = null; ld.q2 = clean(qm);
      }
    }
    rebuildMaps();
    return nn;
  }

  function mergeCoincident(node) {
    const other = model.nodes.find(n => n !== node && Math.abs(n.x - node.x) < 1e-6 && Math.abs(n.y - node.y) < 1e-6);
    if (!other) return false;
    for (const e of model.elements) { if (e.n1 === node.id) e.n1 = other.id; if (e.n2 === node.id) e.n2 = other.id; }
    for (const l of model.nodeLoads) if (l.node === node.id) l.node = other.id;
    if (!other.sup && node.sup) other.sup = node.sup;
    model.nodes.splice(model.nodes.indexOf(node), 1);
    // usuń pręty zerowe i zdublowane
    const seen = new Set();
    model.elements = model.elements.filter(e => {
      if (e.n1 === e.n2) return false;
      const k = Math.min(e.n1, e.n2) + '-' + Math.max(e.n1, e.n2);
      if (seen.has(k)) return false;
      seen.add(k); return true;
    });
    const ids = new Set(model.elements.map(e => e.id));
    model.elemLoads = model.elemLoads.filter(l => ids.has(l.elem));
    for (const d of model.dims || []) { if (d.p1.node === node.id) d.p1.node = other.id; if (d.p2.node === node.id) d.p2.node = other.id; }
    if (!other.label && node.label) other.label = node.label;
    if (selection && selection.kind === 'node' && selection.id === node.id) selection = { kind: 'node', id: other.id };
    return true;
  }

  // ───────────────────────── Operacje na modelu ─────────────────────────
  function addElement(p1, p2, type) {
    if (Math.hypot(p1.x - p2.x, p1.y - p2.y) < 1e-6) return null;
    const n1 = resolvePoint(p1.x, p1.y);
    const n2 = resolvePoint(p2.x, p2.y);
    if (n1 === n2) return null;
    const dup = model.elements.find(e => (e.n1 === n1.id && e.n2 === n2.id) || (e.n1 === n2.id && e.n2 === n1.id));
    if (dup) return dup;
    const e = type === 'truss'
      ? { id: newId(), n1: n1.id, n2: n2.id, type: 'truss', E: toolOpts.tE, A: toolOpts.tA, I: 100, h1: false, h2: false }
      : { id: newId(), n1: n1.id, n2: n2.id, type: 'frame', E: toolOpts.E, A: toolOpts.A, I: toolOpts.I, h1: false, h2: false };
    model.elements.push(e);
    rebuildMaps();
    return e;
  }
  function deleteNode(id) {
    model.dims = (model.dims || []).filter(d => d.p1.node !== id && d.p2.node !== id);
    const rem = new Set(model.elements.filter(e => e.n1 === id || e.n2 === id).map(e => e.id));
    model.elements = model.elements.filter(e => !rem.has(e.id));
    model.elemLoads = model.elemLoads.filter(l => !rem.has(l.elem));
    model.nodeLoads = model.nodeLoads.filter(l => l.node !== id);
    model.nodes = model.nodes.filter(n => n.id !== id);
  }
  function deleteElement(id) {
    model.elements = model.elements.filter(e => e.id !== id);
    model.elemLoads = model.elemLoads.filter(l => l.elem !== id);
  }
  function deleteSelection() {
    if (!selection) return;
    edit(() => {
      if (selection.kind === 'node') deleteNode(selection.id);
      else if (selection.kind === 'dim') model.dims = model.dims.filter(d => d.id !== selection.id);
      else deleteElement(selection.id);
      selection = null;
    });
  }
  function nodeHingeState(nodeId) {
    const ends = [];
    for (const e of model.elements) {
      if (e.type === 'truss') continue;
      if (e.n1 === nodeId) ends.push([e, 'h1']);
      if (e.n2 === nodeId) ends.push([e, 'h2']);
    }
    return ends;
  }
  function toggleNodeHinge(nodeId) {
    const ends = nodeHingeState(nodeId);
    if (!ends.length) return;
    const all = ends.every(([e, k]) => e[k]);
    edit(() => ends.forEach(([e, k]) => { e[k] = !all; }));
  }

  // ───────────────────────── Rysowanie ─────────────────────────
  let rq = false;
  function render() { if (!rq) { rq = true; requestAnimationFrame(() => { rq = false; draw(); }); } }

  const COL = {
    frame: '#1f2937', truss: '#475569', sel: '#f59e0b', hov: '#60a5fa', node: '#111827',
    sup: '#0f766e', supFill: '#ccfbf1', load: '#c2410c', loadFill: 'rgba(234,88,12,.08)', reac: '#047857',
    pos: '#2563eb', posFill: 'rgba(37,99,235,.17)', neg: '#dc2626', negFill: 'rgba(220,38,38,.17)', def: '#7c3aed',
  };

  function line(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function text(t, x, y, opts = {}) {
    ctx.save();
    ctx.font = (opts.bold ? '600 ' : '') + (opts.size || 12) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = opts.align || 'center';
    ctx.textBaseline = opts.base || 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = opts.halo || 'rgba(255,255,255,.92)';
    ctx.lineWidth = 3.5;
    ctx.strokeText(t, x, y);
    ctx.fillStyle = opts.color || '#111';
    ctx.fillText(t, x, y);
    ctx.restore();
  }
  function arrowHead(x, y, ux, uy, size = 9) {
    // grot w punkcie (x,y), kierunek (ux,uy)
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - ux * size - uy * size * 0.45, y - uy * size + ux * size * 0.45);
    ctx.lineTo(x - ux * size + uy * size * 0.45, y - uy * size - ux * size * 0.45);
    ctx.closePath();
    ctx.fill();
  }
  /** Strzałka zakończona w (tx,ty), skierowana wzdłuż (ux,uy). */
  /** Podpis przy ogonie strzałki (nie zasłania jej). */
  function arrowLabel(t, tx, ty, ux, uy, len, opts) {
    const lx = tx - ux * (len + 6), ly = ty - uy * (len + 6);
    const align = ux > 0.3 ? 'right' : ux < -0.3 ? 'left' : 'center';
    text(t, lx, align === 'center' ? ly - uy * 8 : ly, { ...opts, align });
  }
  function arrow(tx, ty, ux, uy, len, color, width = 2) {
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width;
    line(tx - ux * len, ty - uy * len, tx - ux * 6, ty - uy * 6);
    arrowHead(tx, ty, ux, uy, 10);
  }
  function momentArc(x, y, M, color, r = 20) {
    const dir = M >= 0 ? -1 : 1; // M>0 – przeciwnie do wskazówek zegara (na ekranie kąt maleje)
    const a0 = Math.PI * 0.75;
    const span = Math.PI * 1.45;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = 0; k <= 30; k++) {
      const a = a0 + dir * span * k / 30;
      const px = x + r * Math.cos(a), py = y + r * Math.sin(a);
      k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.stroke();
    const ae = a0 + dir * span;
    const ex = x + r * Math.cos(ae), ey = y + r * Math.sin(ae);
    const tx = dir * -Math.sin(ae), ty = dir * Math.cos(ae);
    arrowHead(ex + tx * 4, ey + ty * 4, tx, ty, 9);
    return [x + r * Math.cos(a0) - 6, y + r * Math.sin(a0) + 8];
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, cssW, cssH);
    drawGrid();
    const mode = settings.mode;
    const showRes = resOk() && mode !== 'model';
    if (showRes && (mode === 'N' || mode === 'V' || mode === 'M')) drawDiagram(mode);
    curHingeNodes = hingeNodeSet();
    drawElements(showRes && mode === 'def');
    if (showRes && mode === 'def') drawDeformed();
    drawSupports();
    drawNodes();
    if (settings.showLoads && (mode === 'model' || !showRes || mode === 'reac')) drawLoads(1);
    else if (settings.showLoads && showRes) drawLoads(0.25);
    if (resOk() && (mode === 'reac' || settings.showReac)) drawReactions();
    drawDims();
    drawNodeLabels();
    drawPreview();
    drawHoverMarker();
    drawLegend();
  }

  function drawGrid() {
    let g = settings.grid;
    while (g * view.scale < 9) g *= 2;
    const [x0, y1] = s2w(0, 0), [x1, y0] = s2w(cssW, cssH);
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#eef1f5';
    ctx.beginPath();
    for (let x = Math.floor(x0 / g) * g; x <= x1; x += g) { const sx = Math.round(w2s(x, 0)[0]) + 0.5; ctx.moveTo(sx, 0); ctx.lineTo(sx, cssH); }
    for (let y = Math.floor(y0 / g) * g; y <= y1; y += g) { const sy = Math.round(w2s(0, y)[1]) + 0.5; ctx.moveTo(0, sy); ctx.lineTo(cssW, sy); }
    ctx.stroke();
    // główne linie co 1 m (lub więcej)
    let G = 1;
    while (G * view.scale < 45) G *= 2;
    while (G * view.scale > 220 && G > 0.25) G /= 2;
    ctx.strokeStyle = '#dde3ea';
    ctx.beginPath();
    for (let x = Math.floor(x0 / G) * G; x <= x1; x += G) { const sx = Math.round(w2s(x, 0)[0]) + 0.5; ctx.moveTo(sx, 0); ctx.lineTo(sx, cssH); }
    for (let y = Math.floor(y0 / G) * G; y <= y1; y += G) { const sy = Math.round(w2s(0, y)[1]) + 0.5; ctx.moveTo(0, sy); ctx.lineTo(cssW, sy); }
    ctx.stroke();
    const [ax, ay] = w2s(0, 0);
    ctx.strokeStyle = '#b8c2cf';
    line(0, ay, cssW, ay); line(ax, 0, ax, cssH);
    ctx.save();
    ctx.font = '10px "Segoe UI", sans-serif'; ctx.fillStyle = '#9aa5b4';
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (let x = Math.floor(x0 / G) * G; x <= x1; x += G) ctx.fillText(+x.toFixed(2), w2s(x, 0)[0], cssH - 14);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    for (let y = Math.floor(y0 / G) * G; y <= y1; y += G) ctx.fillText(+y.toFixed(2), 4, w2s(0, y)[1]);
    ctx.restore();
  }

  // ───────── Wymiary ─────────
  let dimDraft = null; // {p1, p2?}
  function dimPt(p) {
    if (p.node !== undefined && p.node !== null) { const n = nodeById(p.node); return n ? { x: n.x, y: n.y } : null; }
    return { x: p.x, y: p.y };
  }
  function dimType(A, B, t) {
    if (t && t !== 'auto') return t;
    if (Math.abs(A.y - B.y) < 1e-9) return 'h';
    if (Math.abs(A.x - B.x) < 1e-9) return 'v';
    return 'a';
  }
  function dimGeom(d) {
    const A = dimPt(d.p1), B = dimPt(d.p2);
    if (!A || !B) return null;
    let dx, dy;
    if (d.type === 'h') { dx = 1; dy = 0; } else if (d.type === 'v') { dx = 0; dy = 1; }
    else { const l = Math.hypot(B.x - A.x, B.y - A.y); if (l < 1e-9) return null; dx = (B.x - A.x) / l; dy = (B.y - A.y) / l; }
    const nx = -dy, ny = dx;
    const val = Math.abs((B.x - A.x) * dx + (B.y - A.y) * dy);
    const sB = (B.x - A.x) * nx + (B.y - A.y) * ny;
    const off = num(d.off, 0);
    return { A, B, L1: { x: A.x + nx * off, y: A.y + ny * off }, L2: { x: B.x + nx * (off - sB), y: B.y + ny * (off - sB) }, val, nx, ny, dx, dy, off };
  }
  function dimOffsetFor(d, wx, wy) {
    const g = dimGeom({ ...d, off: 0 });
    return g ? clean((wx - g.A.x) * g.nx + (wy - g.A.y) * g.ny) : 0;
  }
  function drawDim(g, label, col, small) {
    if (!g || g.val < 1e-9) return;
    const a = w2s(g.A.x, g.A.y), b = w2s(g.B.x, g.B.y), l1 = w2s(g.L1.x, g.L1.y), l2 = w2s(g.L2.x, g.L2.y);
    ctx.save();
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1;
    const ext = (p, l) => {
      const vx = l[0] - p[0], vy = l[1] - p[1], len = Math.hypot(vx, vy);
      if (len < 2) return;
      const ux = vx / len, uy = vy / len;
      line(p[0] + ux * 5, p[1] + uy * 5, l[0] + ux * 6, l[1] + uy * 6);
    };
    ext(a, l1); ext(b, l2);
    line(l1[0], l1[1], l2[0], l2[1]);
    const sdx = g.dx, sdy = -g.dy;
    const snx = g.nx, sny = -g.ny;
    ctx.lineWidth = 1.6;
    for (const p of [l1, l2]) line(p[0] - (sdx + snx) * 4.5, p[1] - (sdy + sny) * 4.5, p[0] + (sdx + snx) * 4.5, p[1] + (sdy + sny) * 4.5);
    // tekst nad linią (po stronie odsunięcia)
    const side = g.off >= 0 ? 1 : -1;
    const mx = (l1[0] + l2[0]) / 2 + snx * side * 9, my = (l1[1] + l2[1]) / 2 + sny * side * 9;
    let ang = Math.atan2(sdy, sdx);
    if (ang > Math.PI / 2 + 1e-6) ang -= Math.PI; else if (ang < -Math.PI / 2 - 1e-6) ang += Math.PI;
    ctx.translate(mx, my); ctx.rotate(ang);
    text(label, 0, 0, { color: col, size: small ? 11 : 12, bold: !small });
    ctx.restore();
  }
  function hitDim(sx, sy) {
    let best = null, bd = 7;
    for (const d of model.dims || []) {
      const g = dimGeom(d); if (!g) continue;
      const l1 = w2s(g.L1.x, g.L1.y), l2 = w2s(g.L2.x, g.L2.y);
      const p = projSeg(sx, sy, l1[0], l1[1], l2[0], l2[1]);
      const mx = (l1[0] + l2[0]) / 2, my = (l1[1] + l2[1]) / 2;
      const dd = Math.min(p.d, Math.hypot(sx - mx, sy - my) < 18 ? Math.hypot(sx - mx, sy - my) / 3 : Infinity);
      if (dd <= bd) { bd = dd; best = d; }
    }
    return best;
  }
  function autoDims() {
    const out = [];
    if (model.nodes.length < 2) return out;
    const k = v => Math.round(v * 1e6) / 1e6;
    let minX = Infinity, minY = Infinity;
    for (const n of model.nodes) { minX = Math.min(minX, n.x); minY = Math.min(minY, n.y); }
    const off1 = 58 / view.scale, off2 = 88 / view.scale;
    const lowest = new Map(), leftmost = new Map();
    for (const n of model.nodes) {
      const x = k(n.x), y = k(n.y);
      if (!lowest.has(x) || n.y < lowest.get(x).y) lowest.set(x, n);
      if (!leftmost.has(y) || n.x < leftmost.get(y).x) leftmost.set(y, n);
    }
    const xs = [...lowest.keys()].sort((a, b) => a - b);
    const ys = [...leftmost.keys()].sort((a, b) => a - b);
    const hd = (A, B, extra) => ({ p1: { x: A.x, y: A.y }, p2: { x: B.x, y: B.y }, type: 'h', off: (minY - A.y) - extra });
    const vd = (A, B, extra) => ({ p1: { x: A.x, y: A.y }, p2: { x: B.x, y: B.y }, type: 'v', off: (A.x - minX) + extra });
    for (let i = 0; i < xs.length - 1; i++) out.push(hd(lowest.get(xs[i]), lowest.get(xs[i + 1]), off1));
    if (xs.length > 2) out.push(hd(lowest.get(xs[0]), lowest.get(xs[xs.length - 1]), off2));
    for (let i = 0; i < ys.length - 1; i++) out.push(vd(leftmost.get(ys[i]), leftmost.get(ys[i + 1]), off1));
    if (ys.length > 2) out.push(vd(leftmost.get(ys[0]), leftmost.get(ys[ys.length - 1]), off2));
    return out;
  }
  function drawDims() {
    if (settings.autoDims) for (const d of autoDims()) { const g = dimGeom(d); if (g) drawDim(g, fmt(g.val), '#64748b', true); }
    for (const d of model.dims || []) {
      const g = dimGeom(d); if (!g) continue;
      const col = isSel('dim', d.id) ? COL.sel : isHov('dim', d.id) ? COL.hov : '#374151';
      drawDim(g, d.text ? d.text : fmt(g.val), col);
    }
    if (tool === 'dim' && dimDraft && mouse.inside) {
      const cur = pickPoint(mouse.sx, mouse.sy);
      if (!dimDraft.p2) {
        const A = dimPt(dimDraft.p1);
        const [a1, a2] = w2s(A.x, A.y), [b1, b2] = w2s(cur.x, cur.y);
        ctx.strokeStyle = 'rgba(37,99,235,.7)'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1; line(a1, a2, b1, b2); ctx.setLineDash([]);
      } else {
        const d = { p1: dimDraft.p1, p2: dimDraft.p2, type: dimDraft.type, off: 0 };
        d.off = dimOffsetFor(d, mouse.wx, mouse.wy);
        const g = dimGeom(d);
        if (g) drawDim(g, fmt(g.val), '#2563eb');
      }
    }
  }
  function nextLabel() {
    const used = new Set(model.nodes.map(n => n.label).filter(Boolean));
    const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (let i = 0; ; i++) {
      const name = L[i % 26] + (i >= 26 ? String(Math.floor(i / 26)) : '');
      if (!used.has(name)) return name;
    }
  }
  function isSel(kind, id) { return selection && selection.kind === kind && selection.id === id; }
  function isHov(kind, id) { return hover && hover.kind === kind && hover.id === id; }

  function drawElements(faint) {
    ctx.lineCap = 'round';
    for (const e of model.elements) {
      const a = nodeById(e.n1), b = nodeById(e.n2);
      const A = w2s(a.x, a.y), B = w2s(b.x, b.y);
      const truss = e.type === 'truss';
      let col = truss ? COL.truss : COL.frame;
      if (isHov('element', e.id)) col = COL.hov;
      if (isSel('element', e.id)) col = COL.sel;
      if (results && results.badNode && (e.n1 === results.badNode || e.n2 === results.badNode)) col = isSel('element', e.id) ? COL.sel : '#ef4444';
      ctx.globalAlpha = faint ? 0.3 : 1;
      if (isSel('element', e.id)) { ctx.strokeStyle = 'rgba(245,158,11,.25)'; ctx.lineWidth = 10; line(A[0], A[1], B[0], B[1]); }
      ctx.strokeStyle = col;
      ctx.lineWidth = truss ? 2 : 3.2;
      if (faint) ctx.setLineDash([6, 4]);
      line(A[0], A[1], B[0], B[1]);
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      // przeguby
      const len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / len, uy = (B[1] - A[1]) / len;
      const hinge = (x, y) => { ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 1.8; ctx.stroke(); };
      if (!truss) {
        const off = Math.min(9, len / 3);
        if (e.h1 && !curHingeNodes.has(e.n1)) hinge(A[0] + ux * off, A[1] + uy * off);
        if (e.h2 && !curHingeNodes.has(e.n2)) hinge(B[0] - ux * off, B[1] - uy * off);
      }
      if (settings.showNums) {
        const mx = (A[0] + B[0]) / 2 + uy * 11, my = (A[1] + B[1]) / 2 - ux * 11;
        text(String(elemNo(e.id)), mx, my, { size: 11, color: truss ? '#64748b' : '#334155' });
      }
    }
  }

  function drawNodes() {
    const trussOnly = new Set();
    const frameAt = new Set();
    for (const e of model.elements) {
      if (e.type === 'truss') { trussOnly.add(e.n1); trussOnly.add(e.n2); } else { frameAt.add(e.n1); frameAt.add(e.n2); }
    }
    model.nodes.forEach((n, i) => {
      const [x, y] = w2s(n.x, n.y);
      const hinged = trussOnly.has(n.id) || curHingeNodes.has(n.id);
      let col = COL.node;
      if (isHov('node', n.id)) col = COL.hov;
      if (isSel('node', n.id)) col = COL.sel;
      if (isSel('node', n.id)) { ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fillStyle = 'rgba(245,158,11,.25)'; ctx.fill(); }
      ctx.beginPath();
      ctx.arc(x, y, hinged ? 4.8 : 3.4, 0, Math.PI * 2);
      ctx.fillStyle = hinged || !frameAt.has(n.id) ? '#fff' : col;
      ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 1.8; ctx.stroke();
    });
  }

  /** Wybiera kierunek (ekranowy) na etykietę węzła, możliwie daleko od prętów, podpór i obciążeń. */
  function labelDir(n) {
    const occ = [];
    const add = (dx, dy, w = 1) => { const l = Math.hypot(dx, dy); if (l > 1e-9) occ.push({ a: Math.atan2(dy / l, dx / l), w }); };
    for (const e of model.elements) {
      let o = null;
      if (e.n1 === n.id) o = nodeById(e.n2); else if (e.n2 === n.id) o = nodeById(e.n1);
      if (!o) continue;
      const ex = o.x - n.x, ey = -(o.y - n.y);
      add(ex, ey);
      // obciążenie ciągłe na pręcie – strzałki po stronie "ogonów"
      for (const l of model.elemLoads) {
        if (l.elem !== e.id || l.kind !== 'dist') continue;
        const L = Math.hypot(ex, ey) || 1, c = ex / L, sn = -ey / L;
        let ux, uy;
        if (l.dir === 'gx') { ux = 1; uy = 0; } else if (l.dir === 'local') { ux = -sn; uy = -c; } else { ux = 0; uy = -1; }
        const sg = (num(l.q1) + num(l.q2, num(l.q1))) >= 0 ? 1 : -1;
        add(-ux * sg, -uy * sg, 0.8);
        add(ex / L - ux * sg, ey / L - uy * sg, 0.8);
      }
    }
    if (n.sup) {
      const ang = supportAngle(n);
      const gx = -Math.sin(ang), gy = Math.cos(ang);
      add(gx, gy, 1.2);
      add(gx + gy * 0.8, gy - gx * 0.8, 1); add(gx - gy * 0.8, gy + gx * 0.8, 1);
    }
    for (const l of model.nodeLoads) {
      if (l.node !== n.id) continue;
      const Fx = num(l.Fx), Fy = num(l.Fy);
      if (Math.abs(Fx) > 1e-12 && Math.abs(Fy) > 1e-12) add(-Fx, Fy, 1.2);
      else { if (Math.abs(Fx) > 1e-12) add(-Math.sign(Fx), 0, 1.2); if (Math.abs(Fy) > 1e-12) add(0, Math.sign(Fy), 1.2); }
      if (Math.abs(num(l.M)) > 1e-12) add(-1, 1, 0.6);
    }
    const pref = -Math.PI * 0.75; // domyślnie lewa-góra
    if (!occ.length) return pref;
    let best = pref, bs = -Infinity;
    for (let k = 0; k < 16; k++) {
      const a = -Math.PI + k * Math.PI / 8;
      let m = Infinity;
      for (const o of occ) { let d = Math.abs(a - o.a) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; m = Math.min(m, d / o.w); }
      let pd = Math.abs(a - pref) % (2 * Math.PI); if (pd > Math.PI) pd = 2 * Math.PI - pd;
      const score = m - pd * 0.02;
      if (score > bs) { bs = score; best = a; }
    }
    return best;
  }
  function drawNodeLabels() {
    model.nodes.forEach((n, i) => {
      const lab = n.label || (settings.showNums ? String(i + 1) : '');
      if (!lab) return;
      const [x, y] = w2s(n.x, n.y);
      const a = labelDir(n);
      const r = n.label ? 17 + (lab.length - 1) * 3 : 13;
      const opts = n.label ? { size: 15, color: '#111827', bold: true } : { size: 11, color: '#1d4ed8', bold: true };
      text(lab, x + Math.cos(a) * r, y + Math.sin(a) * r, opts);
    });
  }
  function supportAngle(n) {
    const t = n.sup;
    if (t === 'rollerX' || t === 'sliderX') return 0;
    let mx = 0, my = 0;
    for (const e of model.elements) {
      let o = null;
      if (e.n1 === n.id) o = nodeById(e.n2); else if (e.n2 === n.id) o = nodeById(e.n1);
      if (!o) continue;
      const dx = o.x - n.x, dy = -(o.y - n.y), l = Math.hypot(dx, dy) || 1;
      mx += dx / l; my += dy / l;
    }
    if (t === 'rollerY' || t === 'sliderY') return mx > 0 ? Math.PI / 2 : -Math.PI / 2;
    if (Math.hypot(mx, my) < 1e-6) return 0;
    const l = Math.hypot(mx, my), gx = -mx / l, gy = -my / l; // kierunek "do gruntu" na ekranie
    if (gy > 0.3) return 0;
    if (gy < -0.3) return Math.PI;
    return gx < 0 ? Math.PI / 2 : -Math.PI / 2;
  }

  function drawSupportSymbol(type, x, y, ang, col = COL.sup, fill = COL.supFill) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(ang);
    ctx.strokeStyle = col; ctx.fillStyle = fill; ctx.lineWidth = 1.6;
    const ground = (yy, w) => {
      ctx.lineWidth = 1.8; line(-w, yy, w, yy);
      ctx.lineWidth = 1;
      for (let xx = -w + 4; xx <= w + 1; xx += 5) line(xx, yy, xx - 5, yy + 6);
    };
    const tri = h => { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-9, h); ctx.lineTo(9, h); ctx.closePath(); ctx.fill(); ctx.stroke(); };
    switch (type) {
      case 'fixed': ground(0, 15); break;
      case 'pin': tri(15); ground(15, 14); break;
      case 'rollerX': case 'rollerY': tri(13); ctx.lineWidth = 1.6; line(-12, 16, 12, 16); ground(20, 14); break;
      case 'sliderX': case 'sliderY':
        ctx.lineWidth = 2.6; line(-12, 0, 12, 0);
        ctx.lineWidth = 1.4;
        for (const cx of [-6, 6]) { ctx.beginPath(); ctx.arc(cx, 4.5, 3.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        ground(9, 14); break;
    }
    ctx.restore();
  }
  function drawSupports() {
    for (const n of model.nodes) {
      if (!n.sup) continue;
      const [x, y] = w2s(n.x, n.y);
      drawSupportSymbol(n.sup, x, y, supportAngle(n), isSel('node', n.id) ? COL.sel : COL.sup);
    }
  }

  function elemScreen(e) {
    const a = nodeById(e.n1), b = nodeById(e.n2);
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    return { a, b, L, c: (b.x - a.x) / L, s: (b.y - a.y) / L, A: w2s(a.x, a.y), B: w2s(b.x, b.y) };
  }

  function drawLoads(alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    let qmax = 0;
    for (const l of model.elemLoads) if (l.kind === 'dist') qmax = Math.max(qmax, Math.abs(num(l.q1)), Math.abs(num(l.q2, num(l.q1))));
    const stack = new Map();
    const groups = new Map();
    for (const l of model.elemLoads) {
      if (l.kind !== 'dist' || !l.g) continue;
      const m = Math.max(Math.abs(num(l.q1)), Math.abs(num(l.q2, num(l.q1))));
      const G = groups.get(l.g);
      if (!G || m > G.m + 1e-9) groups.set(l.g, { m, id: l.id });
    }
    const qLabel = (a, b) => {
      a = Math.abs(a); b = Math.abs(b);
      if (Math.abs(a - b) < 1e-9 || a < 1e-9 || b < 1e-9) return `q = ${fmt(Math.max(a, b))} kN/m`;
      return `q = ${fmt(a)}…${fmt(b)} kN/m`;
    };
    for (const l of model.elemLoads) {
      const e = elemById(l.elem); if (!e) continue;
      const g = elemScreen(e);
      const at = x => [g.A[0] + (g.B[0] - g.A[0]) * x / g.L, g.A[1] + (g.B[1] - g.A[1]) * x / g.L];
      if (l.kind === 'dist') {
        const x1 = Math.max(0, Math.min(g.L, num(l.a, 0)));
        const x2 = l.b === null || l.b === undefined || l.b === '' ? g.L : Math.max(0, Math.min(g.L, num(l.b, g.L)));
        if (x2 <= x1) continue;
        const q1 = num(l.q1), q2 = num(l.q2, q1);
        let ux, uy; // jednostkowy kierunek obciążenia dodatniego (ekran)
        if (l.dir === 'gx') { ux = 1; uy = 0; } else if (l.dir === 'local') { ux = -g.s; uy = -g.c; } else { ux = 0; uy = -1; }
        const off = stack.get(e.id) || 0;
        const lenPx = (x2 - x1) * view.scale;
        const nArr = Math.max(2, Math.min(40, Math.round(lenPx / 22)));
        const tails = [];
        ctx.strokeStyle = COL.load; ctx.fillStyle = COL.load; ctx.lineWidth = 1.3;
        let maxLen = 0;
        for (let k = 0; k <= nArr; k++) {
          const x = x1 + (x2 - x1) * k / nArr;
          const q = q1 + (q2 - q1) * k / nArr;
          const L = qmax > 0 ? 8 + 30 * Math.abs(q) / qmax : 0;
          maxLen = Math.max(maxLen, L);
          const sg = q >= 0 ? 1 : -1;
          const [px0, py0] = at(x);
          // punkt przyłożenia przesunięty przy nakładaniu kilku obciążeń
          const px = px0 - ux * sg * off, py = py0 - uy * sg * off;
          const tx = px - ux * sg * L, ty = py - uy * sg * L;
          tails.push([tx, ty]);
          if (Math.abs(q) > 1e-9) {
            line(tx, ty, px - ux * sg * 3, py - uy * sg * 3);
            arrowHead(px, py, ux * sg, uy * sg, 6);
          }
        }
        ctx.lineWidth = 1.6;
        ctx.beginPath(); tails.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
        stack.set(e.id, off + maxLen + 6);
        const sgm = (q1 + q2) >= 0 ? 1 : -1;
        if (l.g) {
          const G = groups.get(l.g);
          if (G && G.id === l.id) {
            const gq = l.gq || [q1, q2];
            const tp = Math.abs(q1) >= Math.abs(q2) ? tails[0] : tails[tails.length - 1];
            text(qLabel(gq[0], gq[1]), tp[0] - ux * sgm * 12, tp[1] - uy * sgm * 12, { color: COL.load, size: 12, bold: true });
          }
        } else {
          const triangle = Math.abs(q1) < 1e-9 || Math.abs(q2) < 1e-9;
          const tp = triangle ? (Math.abs(q1) >= Math.abs(q2) ? tails[0] : tails[tails.length - 1]) : tails[Math.floor(tails.length / 2)];
          text(qLabel(q1, q2), tp[0] - ux * sgm * 12, tp[1] - uy * sgm * 12, { color: COL.load, size: 11 });
        }
      } else if (l.kind === 'moment') {
        const a = Math.max(0, Math.min(g.L, num(l.a)));
        const M = num(l.M);
        if (Math.abs(M) < 1e-12) continue;
        const lenPx = g.L * view.scale;
        const shift = Math.min(16, lenPx / 3);
        const ux = (g.B[0] - g.A[0]) / (lenPx || 1), uy = (g.B[1] - g.A[1]) / (lenPx || 1);
        let [px, py] = at(a);
        if (a < 1e-9) { px += ux * shift; py += uy * shift; } else if (a > g.L - 1e-9) { px -= ux * shift; py -= uy * shift; }
        ctx.beginPath(); ctx.arc(px, py, 2.5, 0, Math.PI * 2); ctx.fillStyle = COL.load; ctx.fill();
        const p = momentArc(px, py, M, COL.load, 18);
        text(`${fmt(Math.abs(M))} kNm`, p[0] - 4, p[1] + 8, { color: COL.load, size: 11, bold: true, align: 'right' });
      } else {
        const a = Math.max(0, Math.min(g.L, num(l.a)));
        let gx = num(l.Fx), gy = num(l.Fy);
        if (l.local) { const fx = gx, fy = gy; gx = fx * g.c - fy * g.s; gy = fx * g.s + fy * g.c; }
        const F = Math.hypot(gx, gy);
        if (F < 1e-12) continue;
        const [px, py] = at(a);
        const ux = gx / F, uy = -gy / F;
        arrow(px, py, ux, uy, 50, COL.load, 2.2);
        const perp = l.local && Math.abs(num(l.Fx)) < 1e-12;
        const along = l.local && Math.abs(num(l.Fy)) < 1e-12;
        if (perp) {
          // znak kąta prostego przy pręcie
          const lenPx = g.L * view.scale || 1;
          let ex = (g.B[0] - g.A[0]) / lenPx, ey = (g.B[1] - g.A[1]) / lenPx;
          if (a > g.L - 1e-9) { ex = -ex; ey = -ey; }
          const k = 9;
          ctx.strokeStyle = COL.load; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(px + ex * k, py + ey * k); ctx.lineTo(px + ex * k - ux * k, py + ey * k - uy * k); ctx.lineTo(px - ux * k, py - uy * k); ctx.stroke();
        }
        const lab = perp || along || !(Math.abs(gx) > 1e-12 && Math.abs(gy) > 1e-12) ? `P = ${fmt(F)} kN` : `P = ${fmt(F)} kN, α = ${fmt(forceAngle(gx, gy), 1)}°`;
        arrowLabel(lab, px, py, ux, uy, 50, { color: COL.load, size: 12, bold: true });
      }
    }
    for (const l of model.nodeLoads) {
      const n = nodeById(l.node); if (!n) continue;
      const [x, y] = w2s(n.x, n.y);
      const Fx = num(l.Fx), Fy = num(l.Fy), M = num(l.M);
      if (Math.abs(Fx) > 1e-12 && Math.abs(Fy) > 1e-12) {
        const F = Math.hypot(Fx, Fy), ux = Fx / F, uy = -Fy / F;
        arrow(x - ux * 4, y - uy * 4, ux, uy, 54, COL.load, 2.2);
        arrowLabel(`P = ${fmt(F)} kN, α = ${fmt(forceAngle(Fx, Fy), 1)}°`, x - ux * 4, y - uy * 4, ux, uy, 54, { color: COL.load, size: 11, bold: true });
      } else if (Math.abs(Fy) > 1e-12) {
        const uy = Fy < 0 ? 1 : -1;
        arrow(x, y - uy * 4, 0, uy, 50, COL.load, 2.2);
        text(`${fmt(Math.abs(Fy))} kN`, x + 6, y - uy * 58, { color: COL.load, size: 11, bold: true, align: 'left' });
      } else if (Math.abs(Fx) > 1e-12) {
        const ux = Fx > 0 ? 1 : -1;
        arrow(x - ux * 4, y, ux, 0, 50, COL.load, 2.2);
        text(`${fmt(Math.abs(Fx))} kN`, x - ux * 34, y - 10, { color: COL.load, size: 11, bold: true });
      }
      if (Math.abs(M) > 1e-12) {
        const p = momentArc(x, y, M, COL.load, 22);
        text(`${fmt(Math.abs(M))} kNm`, p[0] - 4, p[1] + 8, { color: COL.load, size: 11, bold: true, align: 'right' });
      }
    }
    ctx.restore();
  }

  /** Tekst z indeksem dolnym, np. V_A = 42 kN. */
  function textSub(main, sub, rest, x, y, color, align = 'center') {
    ctx.save();
    const f1 = '600 13px "Segoe UI", system-ui, sans-serif', f2 = '600 10px "Segoe UI", system-ui, sans-serif';
    ctx.font = f1; const w1 = ctx.measureText(main).width, w3 = ctx.measureText(rest).width;
    ctx.font = f2; const w2 = ctx.measureText(sub).width;
    const W = w1 + w2 + w3;
    let x0 = align === 'left' ? x : align === 'right' ? x - W : x - W / 2;
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = 3.5; ctx.fillStyle = color;
    const part = (t, font, dx, dy) => { ctx.font = font; ctx.strokeText(t, x0 + dx, y + dy); ctx.fillText(t, x0 + dx, y + dy); };
    part(main, f1, 0, 0); part(sub, f2, w1, 4); part(rest, f1, w1 + w2, 0);
    ctx.restore();
  }
  function drawReactions() {
    for (const r of results.reactions) {
      const n = nodeById(r.node); if (!n) continue;
      const [x, y] = w2s(n.x, n.y);
      const name = n.label || String(r.index + 1);
      const ang = supportAngle(n);
      const gx = -Math.sin(ang), gy = Math.cos(ang); // kierunek do gruntu (ekran)
      const below = gy > 0.5;
      if (r.dofs[1] && Math.abs(r.Ry) > 1e-9) {
        const uy = r.Ry > 0 ? -1 : 1; // zwrot na ekranie
        const base = below ? 30 : 6;
        // strzałka pod podporą, skierowana zgodnie ze zwrotem reakcji
        const tipY = uy < 0 ? y + base : y + base + 46;
        arrow(x - 4, tipY, 0, uy, 46, COL.reac, 2.4);
        textSub('V', name, ` = ${fmt(Math.abs(r.Ry))} kN`, x + 4, y + base + 30, COL.reac, 'left');
      }
      if (r.dofs[0] && Math.abs(r.Rx) > 1e-9) {
        const ux = r.Rx > 0 ? 1 : -1;
        const side = Math.abs(gx) > 0.5 ? -Math.sign(gx) : -1; // po stronie bez gruntu
        const yy = y + (below ? 14 : 0);
        const tipX = ux > 0 ? x - 14 : x - 14 - 46;
        const tx = side < 0 ? tipX : (ux > 0 ? x + 14 + 46 : x + 14);
        arrow(tx, yy, ux, 0, 46, COL.reac, 2.4);
        textSub('H', name, ` = ${fmt(Math.abs(r.Rx))} kN`, side < 0 ? x - 16 : x + 16, yy - 13, COL.reac, side < 0 ? 'right' : 'left');
      }
      if (r.dofs[2] && Math.abs(r.M) > 1e-9) {
        const p = momentArc(x, y, r.M, COL.reac, 30);
        void p;
        textSub('M', name, ` = ${fmt(Math.abs(r.M))} kNm`, x + 34, y + 30, COL.reac, 'left');
      }
    }
  }

  function drawDiagram(q) {
    const maxV = results.max[q];
    if (!(maxV > 1e-9)) return;
    const k = 60 * settings.diagScale / maxV;
    const sign = q === 'M' ? -1 : 1;
    const labels = [];
    for (const er of results.elems) {
      const e = elemById(er.id); if (!e) continue;
      const g = elemScreen(e);
      const px = -g.s, py = -g.c; // lokalna oś +y na ekranie
      const base = x => [g.A[0] + (g.B[0] - g.A[0]) * x / g.L, g.A[1] + (g.B[1] - g.A[1]) * x / g.L];
      // pręt kratownicy bez obciążeń poprzecznych: stała siła osiowa – kolorujemy pręt i podajemy wartość
      if (q === 'N' && er.truss && !er.loads.dist.length && !er.loads.pts.length) {
        const v = er.samples[0].N;
        const tiny = Math.abs(v) < maxV * 1e-6;
        ctx.strokeStyle = tiny ? '#9ca3af' : v > 0 ? COL.pos : COL.neg;
        ctx.lineWidth = tiny ? 2 : 2 + 5 * Math.abs(v) / maxV;
        ctx.globalAlpha = 0.55;
        line(g.A[0], g.A[1], g.B[0], g.B[1]);
        ctx.globalAlpha = 1;
        const [mx, my] = base(g.L / 2);
        labels.push({ x: mx - px * 12, y: my - py * 12, t: tiny ? '0' : fmt(v), col: tiny ? '#6b7280' : v > 0 ? COL.pos : COL.neg });
        continue;
      }
      const pts = er.samples.map(sm => {
        const v = sm[q];
        const [bx, by] = base(sm.x);
        const off = v * k * sign;
        return { x: sm.x, v, bx, by, X: bx + px * off, Y: by + py * off };
      });
      // wypełnienie z podziałem na znak
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i], p1 = pts[i + 1];
        const quad = (a, b, val) => {
          ctx.fillStyle = val >= 0 ? COL.posFill : COL.negFill;
          ctx.beginPath(); ctx.moveTo(a.bx, a.by); ctx.lineTo(a.X, a.Y); ctx.lineTo(b.X, b.Y); ctx.lineTo(b.bx, b.by); ctx.closePath(); ctx.fill();
        };
        if (p0.v * p1.v < 0) {
          const t = p0.v / (p0.v - p1.v);
          const z = { bx: p0.bx + (p1.bx - p0.bx) * t, by: p0.by + (p1.by - p0.by) * t };
          z.X = z.bx; z.Y = z.by;
          quad(p0, z, p0.v); quad(z, p1, p1.v);
        } else quad(p0, p1, p0.v + p1.v);
      }
      ctx.lineWidth = 1.6;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i], p1 = pts[i + 1];
        ctx.strokeStyle = (p0.v + p1.v) >= 0 ? COL.pos : COL.neg;
        line(p0.X, p0.Y, p1.X, p1.Y);
      }
      ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 0.8;
      for (const i of [0, pts.length - 1]) line(pts[i].bx, pts[i].by, pts[i].X, pts[i].Y);
      // etykiety: końce, ekstremum, skoki
      const eps = maxV * 1e-3;
      const cand = [];
      const p0 = pts[0], pn = pts[pts.length - 1];
      cand.push(p0, pn);
      let ext = null;
      for (let i = 1; i < pts.length - 1; i++) {
        const p = pts[i];
        if (Math.abs(p.v) > Math.abs(p0.v) + eps && Math.abs(p.v) > Math.abs(pn.v) + eps && (!ext || Math.abs(p.v) > Math.abs(ext.v))) ext = p;
      }
      if (ext) cand.push(ext);
      // nieciągłości (siły skupione)
      for (let i = 1; i < pts.length; i++) if (pts[i].x - pts[i - 1].x < g.L * 1e-5 && Math.abs(pts[i].v - pts[i - 1].v) > eps) cand.push(pts[i - 1], pts[i]);
      const shown = [];
      for (const p of cand) {
        if (Math.abs(p.v) < eps && cand.length > 1 && !(p === p0 || p === pn)) continue;
        if (shown.some(s => Math.hypot(s.X - p.X, s.Y - p.Y) < 26 && Math.abs(s.v - p.v) < eps * 10)) continue;
        shown.push(p);
        if (Math.abs(p.v) < eps) continue;
        const dir = (p.v * sign) >= 0 ? 1 : -1;
        labels.push({ x: p.X + px * dir * 11, y: p.Y + py * dir * 11, t: fmt(p.v), col: p.v >= 0 ? COL.pos : COL.neg });
      }
    }
    for (const l of labels) text(l.t, l.x, l.y, { color: l.col, bold: true, size: 11 });
  }

  function defMag() {
    const md = results.max.d;
    if (!(md > 1e-14)) return 0;
    return 55 * settings.diagScale / md / view.scale; // przemnożenie przemieszczeń
  }
  function drawDeformed() {
    const mag = defMag();
    if (!mag) return;
    ctx.strokeStyle = COL.def; ctx.lineWidth = 2.4;
    for (const er of results.elems) {
      const e = elemById(er.id); if (!e) continue;
      const a = nodeById(e.n1);
      ctx.beginPath();
      er.samples.forEach((sm, i) => {
        const wx = a.x + er.c * sm.x + (er.c * sm.u - er.s * sm.v) * mag;
        const wy = a.y + er.s * sm.x + (er.s * sm.u + er.c * sm.v) * mag;
        const [sx, sy] = w2s(wx, wy);
        i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
      });
      ctx.stroke();
    }
    // przemieszczenia węzłów
    model.nodes.forEach((n, i) => {
      const ux = results.U[3 * i], uy = results.U[3 * i + 1];
      const d = Math.hypot(ux, uy);
      const [sx, sy] = w2s(n.x + ux * mag, n.y + uy * mag);
      ctx.beginPath(); ctx.arc(sx, sy, 3, 0, Math.PI * 2); ctx.fillStyle = COL.def; ctx.fill();
      if (d > results.max.d * 0.02) text(`${fmt(d * 1000, 2)} mm`, sx + 8, sy + 12, { color: COL.def, size: 11, align: 'left' });
    });
  }

  /** Obciążenie liniowo zmienne od p1 do p2 rozdzielone na wszystkie pręty leżące na tym odcinku. */
  function spanPieces(p1, p2) {
    const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    if (len < 1e-6) return [];
    const ux = (p2.x - p1.x) / len, uy = (p2.y - p1.y) / len;
    const q1 = toolOpts.q1, q2 = toolOpts.q2;
    const qAt = sv => q1 + (q2 - q1) * sv / len;
    const out = [];
    for (const e of model.elements) {
      const a = nodeById(e.n1), b = nodeById(e.n2);
      const da = Math.abs((a.x - p1.x) * uy - (a.y - p1.y) * ux), db = Math.abs((b.x - p1.x) * uy - (b.y - p1.y) * ux);
      if (da > 1e-6 || db > 1e-6) continue;
      const sa = (a.x - p1.x) * ux + (a.y - p1.y) * uy, sb = (b.x - p1.x) * ux + (b.y - p1.y) * uy;
      const lo = Math.max(0, Math.min(sa, sb)), hi = Math.min(len, Math.max(sa, sb));
      if (hi - lo < 1e-9) continue;
      const L = elemLen(e), sign = sb > sa ? 1 : -1;
      const xOf = sv => (sv - sa) * sign;
      const x1 = Math.min(xOf(lo), xOf(hi)), x2 = Math.max(xOf(lo), xOf(hi));
      const sOf = x => sa + x * sign;
      out.push({ e, x1, x2, L, q1: qAt(sOf(x1)), q2: qAt(sOf(x2)) });
    }
    return out;
  }
  function addSpanLoad(p1, p2) {
    const pieces = spanPieces(p1, p2);
    if (!pieces.length) { flash('Na zaznaczonym odcinku nie leży żaden pręt. Przeciągnij wzdłuż prętów (od punktu do punktu).'); render(); return; }
    edit(() => {
      const gid = pieces.length > 1 ? newId() : undefined;
      for (const pc of pieces) {
        model.elemLoads.push({
          g: gid, gq: gid ? [toolOpts.q1, toolOpts.q2] : undefined,
          id: newId(), elem: pc.e.id, kind: 'dist', dir: toolOpts.qdir,
          q1: clean(pc.q1), q2: clean(pc.q2), a: pc.x1 < 1e-9 ? 0 : clean(pc.x1), b: pc.x2 > pc.L - 1e-9 ? null : clean(pc.x2),
        });
      }
    });
    select('element', pieces[0].e.id);
    flash(`Dodano obciążenie na ${pieces.length} ${pieces.length === 1 ? 'pręcie' : 'prętach'}.`);
  }
  function drawPreview() {
    if (drag && drag.type === 'span' && drag.moved) {
      const p2 = pickPoint(mouse.sx, mouse.sy);
      const [x1, y1] = w2s(drag.p1.x, drag.p1.y), [x2, y2] = w2s(p2.x, p2.y);
      const ok = spanPieces(drag.p1, p2).length > 0;
      ctx.strokeStyle = ok ? 'rgba(234,88,12,.9)' : 'rgba(156,163,175,.9)'; ctx.lineWidth = 5; ctx.globalAlpha = 0.5;
      line(x1, y1, x2, y2); ctx.globalAlpha = 1;
      const L = Math.hypot(p2.x - drag.p1.x, p2.y - drag.p1.y);
      text(`q: ${fmt(toolOpts.q1)} → ${fmt(toolOpts.q2)} kN/m na długości ${fmt(L)} m`, (x1 + x2) / 2, (y1 + y2) / 2 - 16, { color: COL.load, bold: true });
    }
    if (!(tool === 'frame' || tool === 'truss') || !drawStart || !mouse.inside) return;
    const p = pickPoint(mouse.sx, mouse.sy);
    const [x1, y1] = w2s(drawStart.x, drawStart.y), [x2, y2] = w2s(p.x, p.y);
    ctx.strokeStyle = 'rgba(37,99,235,.8)'; ctx.lineWidth = tool === 'truss' ? 2 : 3; ctx.setLineDash([7, 5]);
    line(x1, y1, x2, y2); ctx.setLineDash([]);
    const L = Math.hypot(p.x - drawStart.x, p.y - drawStart.y);
    text(`L = ${fmt(L)} m`, (x1 + x2) / 2, (y1 + y2) / 2 - 14, { color: '#1d4ed8', bold: true });
  }
  function drawCursorMarker() {
    if (!mouse.inside || drag) return;
    if (!['node', 'frame', 'truss', 'dim'].includes(tool)) return;
    const p = pickPoint(mouse.sx, mouse.sy);
    const [x, y] = w2s(p.x, p.y);
    ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.stroke();
    line(x - 10, y, x - 7, y); line(x + 7, y, x + 10, y); line(x, y - 10, x, y - 7); line(x, y + 7, x, y + 10);
  }
  let hoverInfo = null;
  function drawHoverMarker() {
    drawCursorMarker();
    if (!hoverInfo) return;
    const { e, x } = hoverInfo;
    const g = elemScreen(e);
    const bx = g.A[0] + (g.B[0] - g.A[0]) * x / g.L, by = g.A[1] + (g.B[1] - g.A[1]) * x / g.L;
    ctx.strokeStyle = '#111'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    line(bx + g.s * 70, by + g.c * 70, bx - g.s * 70, by - g.c * 70);
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(bx, by, 3.5, 0, Math.PI * 2); ctx.fillStyle = '#111'; ctx.fill();
  }
  function drawLegend() {
    const mode = settings.mode;
    if (mode === 'model' || !resOk()) return;
    const lines = [MODE_NAMES[mode]];
    if (mode === 'M') lines.push('rysowane po stronie włókien rozciąganych');
    if (mode === 'N') lines.push('+ rozciąganie, − ściskanie');
    if (mode === 'V') lines.push('+ obrót zgodny z ruchem wskazówek zegara');
    const mx = results.max;
    if (mode === 'N' || mode === 'V' || mode === 'M') lines.push(`max |${mode === 'V' ? 'T' : mode}| = ${fmt(mx[mode])}`);
    if (mode === 'def') { lines.push(`max przemieszczenie = ${fmt(mx.d * 1000)} mm`); const m = defMag(); if (m) lines.push(`skala deformacji ×${fmt(m, m < 10 ? 1 : 0)}`); }
    ctx.save();
    ctx.font = '12px "Segoe UI", sans-serif';
    const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 20;
    ctx.fillStyle = 'rgba(255,255,255,.93)'; ctx.strokeStyle = '#dfe3ea';
    ctx.beginPath(); ctx.roundRect(10, 10, w, lines.length * 18 + 12, 8); ctx.fill(); ctx.stroke();
    lines.forEach((l, i) => { ctx.fillStyle = i ? '#4b5563' : '#111'; ctx.font = (i ? '' : '600 ') + '12px "Segoe UI", sans-serif'; ctx.fillText(l, 20, 28 + i * 18); });
    ctx.restore();
  }

  // ───────────────────────── Zdarzenia myszy ─────────────────────────
  function evPos(ev) { const r = cv.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; }

  cv.addEventListener('contextmenu', ev => ev.preventDefault());
  cv.addEventListener('mousedown', ev => {
    const [sx, sy] = evPos(ev);
    if (ev.button === 1 || (ev.button === 0 && spaceDown)) { startPan(sx, sy); ev.preventDefault(); return; }
    if (ev.button === 2) {
      if (drawStart || dimDraft) { drawStart = null; dimDraft = null; render(); setHint(); return; }
      startPan(sx, sy); return;
    }
    if (ev.button !== 0) return;
    onToolClick(sx, sy, ev);
  });
  function startPan(sx, sy) { drag = { type: 'pan', sx, sy, ox: view.ox, oy: view.oy, moved: false }; cv.style.cursor = 'grabbing'; }

  function onToolClick(sx, sy, ev) {
    const n = hitNode(sx, sy);
    const h = n ? null : hitElement(sx, sy);
    const hd = n || h ? null : hitDim(sx, sy);
    switch (tool) {
      case 'dim': {
        const p = pickPoint(sx, sy);
        const ref = p.node ? { node: p.node.id } : { x: p.x, y: p.y };
        if (!dimDraft) { dimDraft = { p1: ref }; }
        else if (!dimDraft.p2) {
          const A = dimPt(dimDraft.p1);
          if (Math.hypot(A.x - p.x, A.y - p.y) < 1e-9) break;
          dimDraft.p2 = ref;
          dimDraft.type = dimType(A, { x: p.x, y: p.y }, toolOpts.dimType);
        } else {
          const d = { id: 0, p1: dimDraft.p1, p2: dimDraft.p2, type: dimDraft.type, off: 0, text: '' };
          d.off = dimOffsetFor(d, mouse.wx, mouse.wy);
          edit(() => { d.id = newId(); model.dims = model.dims || []; model.dims.push(d); });
          dimDraft = null;
          select('dim', d.id);
        }
        setHint(); render();
        break;
      }
      case 'label':
        if (n) {
          edit(() => { n.label = n.label ? '' : nextLabel(); });
          select('node', n.id);
        }
        break;
      case 'select':
        if (hd) { select('dim', hd.id); break; }
        if (n) { select('node', n.id); drag = { type: 'node', node: n, moved: false, sx, sy }; }
        else if (h) select('element', h.el.id);
        else { select(null); startPan(sx, sy); }
        break;
      case 'node': {
        const p = pickPoint(sx, sy);
        if (p.node) { select('node', p.node.id); break; }
        let nn;
        edit(() => { nn = resolvePoint(p.x, p.y); });
        select('node', nn.id);
        break;
      }
      case 'frame': case 'truss': {
        const p = pickPoint(sx, sy);
        if (!drawStart) { drawStart = { x: p.x, y: p.y }; setHint(); render(); break; }
        if (Math.hypot(p.x - drawStart.x, p.y - drawStart.y) < 1e-6) break;
        let el;
        edit(() => { el = addElement(drawStart, p, tool); });
        if (el) select('element', el.id, true);
        drawStart = ev.shiftKey ? drawStart : { x: p.x, y: p.y };
        render();
        break;
      }
      case 'support':
        if (n) {
          edit(() => { n.sup = toolOpts.support === 'none' ? null : (n.sup === toolOpts.support ? null : toolOpts.support); });
          select('node', n.id);
        }
        break;
      case 'force':
        if (toolOpts.fMode === 'perp' || toolOpts.fMode === 'along') {
          const he = hitElement(sx, sy, 12);
          if (!he) { flash('Kliknij pręt, do którego siła ma być prostopadła (blisko węzła, jeśli działa w węźle).'); break; }
          const el = he.el, L = elemLen(el);
          const g = elemScreen(el);
          let a = he.t * L;
          if (n && (el.n1 === n.id || el.n2 === n.id)) a = el.n1 === n.id ? 0 : L;
          else if (a * view.scale < 25) a = 0; else if ((L - a) * view.scale < 25) a = L; else a = Math.round(a / 0.05) * 0.05;
          let Fx = 0, Fy = 0;
          if (toolOpts.fMode === 'along') Fx = toolOpts.F;
          else {
            // lokalna oś y = (-s, c): F > 0 ma mieć zwrot w górę (pręt pionowy: w prawo)
            const up = Math.abs(g.c) > 1e-9 ? g.c > 0 : -g.s > 0;
            Fy = up ? toolOpts.F : -toolOpts.F;
          }
          edit(() => model.elemLoads.push({ id: newId(), elem: el.id, kind: 'point', a: clean(a), Fx, Fy, local: true }));
          select('element', el.id);
          break;
        }
        if (n) {
          const [fx, fy] = toolForce();
          edit(() => model.nodeLoads.push({ id: newId(), node: n.id, Fx: fx, Fy: fy, M: 0 }));
          select('node', n.id);
        } else if (h) {
          const p = pickPoint(sx, sy);
          const L = elemLen(h.el);
          const a = p.elem === h.el ? p.t * L : h.t * L;
          const [fx, fy] = toolForce();
          edit(() => model.elemLoads.push({ id: newId(), elem: h.el.id, kind: 'point', a: clean(a), Fx: fx, Fy: fy, local: false }));
          select('element', h.el.id);
        }
        break;
      case 'moment':
        if (n) {
          edit(() => model.nodeLoads.push({ id: newId(), node: n.id, Fx: 0, Fy: 0, M: toolOpts.M }));
          select('node', n.id);
        } else if (h) {
          const L = elemLen(h.el);
          let a = h.t * L;
          if (a * view.scale < 25) a = 0; else if ((L - a) * view.scale < 25) a = L; else a = Math.round(a / 0.05) * 0.05;
          edit(() => model.elemLoads.push({ id: newId(), elem: h.el.id, kind: 'moment', a: clean(a), M: toolOpts.M }));
          select('element', h.el.id);
        }
        break;
      case 'dist': {
        const p = pickPoint(sx, sy);
        drag = { type: 'span', p1: { x: p.x, y: p.y }, sx, sy, el: h ? h.el : null, moved: false };
        break;
      }
      case 'hinge':
        if (n) { toggleNodeHinge(n.id); select('node', n.id); }
        else if (h) {
          if (h.el.type === 'truss') { flash('Pręt kratownicy ma przeguby na obu końcach z definicji.'); break; }
          const L = elemLen(h.el), Lpx = L * view.scale;
          const zone = Math.max(14, Math.min(40, 0.25 * Lpx));
          const dA = h.t * Lpx, dB = (1 - h.t) * Lpx;
          const p = pickPoint(sx, sy);
          const t = p.elem === h.el ? p.t : null;
          const mode = toolOpts.hingeMode;
          const nearEnd = dA < zone || dB < zone;
          if (mode === 'end' || (mode === 'auto' && nearEnd) || t === null) {
            const key = h.t < 0.5 ? 'h1' : 'h2';
            edit(() => { h.el[key] = !h.el[key]; });
            select('element', h.el.id);
          } else {
            let nn;
            edit(() => { nn = splitElement(h.el, t); h.el.h2 = true; });
            select('node', nn.id);
          }
        }
        break;
      case 'erase':
        if (n) edit(() => { deleteNode(n.id); if (selection && selection.id === n.id) selection = null; });
        else if (h) edit(() => { deleteElement(h.el.id); if (selection && selection.id === h.el.id) selection = null; });
        else if (hd) edit(() => { model.dims = model.dims.filter(d => d !== hd); if (selection && selection.id === hd.id) selection = null; });
        break;
    }
  }

  window.addEventListener('mousemove', ev => {
    const [sx, sy] = evPos(ev);
    mouse.sx = sx; mouse.sy = sy;
    [mouse.wx, mouse.wy] = s2w(sx, sy);
    if (drag) {
      if (drag.type === 'pan') {
        view.ox = drag.ox + (sx - drag.sx); view.oy = drag.oy + (sy - drag.sy);
        drag.moved = true; render();
      } else if (drag.type === 'span') {
        if (Math.hypot(sx - drag.sx, sy - drag.sy) > 8) drag.moved = true;
        render();
      } else if (drag.type === 'node') {
        if (!drag.moved && Math.hypot(sx - drag.sx, sy - drag.sy) < 4) return;
        if (!drag.moved) { pushUndo(); drag.moved = true; }
        const [x, y] = snapW(mouse.wx, mouse.wy);
        drag.node.x = clean(x); drag.node.y = clean(y);
        recalc(); render();
      }
      updateCoords();
      return;
    }
    if (ev.target !== cv) return;
    updateCoords();
    const n = hitNode(sx, sy);
    const h = n ? null : hitElement(sx, sy);
    const hd = n || h ? null : hitDim(sx, sy);
    const nh = n ? { kind: 'node', id: n.id } : h ? { kind: 'element', id: h.el.id } : hd ? { kind: 'dim', id: hd.id } : null;
    hover = nh;
    updateTooltip(h, sx, sy);
    cv.style.cursor = spaceDown ? 'grab' : tool === 'select' ? (n ? 'move' : h || hd ? 'pointer' : 'default') : 'crosshair';
    render();
  });
  window.addEventListener('mouseup', () => {
    if (!drag) return;
    const d = drag; drag = null;
    cv.style.cursor = '';
    if (d.type === 'node' && d.moved) {
      mergeCoincident(d.node);
      changed();
    } else if (d.type === 'span') {
      if (d.moved) {
        const p2 = pickPoint(mouse.sx, mouse.sy);
        addSpanLoad(d.p1, { x: p2.x, y: p2.y });
      } else if (d.el) {
        const el = d.el;
        edit(() => model.elemLoads.push({ id: newId(), elem: el.id, kind: 'dist', dir: toolOpts.qdir, q1: toolOpts.q1, q2: toolOpts.q2, a: 0, b: null }));
        select('element', el.id);
      } else render();
    } else if (d.type === 'pan') render();
  });
  cv.addEventListener('mouseenter', () => { mouse.inside = true; });
  cv.addEventListener('mouseleave', () => { mouse.inside = false; hover = null; hoverInfo = null; $('#tooltip').classList.add('hidden'); render(); });
  cv.addEventListener('wheel', ev => {
    ev.preventDefault();
    const [sx, sy] = evPos(ev);
    const f = Math.exp(-ev.deltaY * 0.0015);
    const ns = Math.max(3, Math.min(2000, view.scale * f));
    const [wx, wy] = s2w(sx, sy);
    view.scale = ns;
    view.ox = sx - wx * ns; view.oy = sy + wy * ns;
    render();
  }, { passive: false });
  cv.addEventListener('dblclick', ev => {
    if (tool === 'frame' || tool === 'truss') { drawStart = null; setHint(); render(); }
    void ev;
  });

  function updateCoords() {
    const [x, y] = settings.snap && tool !== 'select' ? snapW(mouse.wx, mouse.wy) : [mouse.wx, mouse.wy];
    $('#stCoords').textContent = `x = ${fmt(x)} m, y = ${fmt(y)} m`;
  }

  function updateTooltip(h, sx, sy) {
    const tt = $('#tooltip');
    hoverInfo = null;
    if (!h || !resOk() || settings.mode === 'model') { tt.classList.add('hidden'); return; }
    const er = results.elemMap.get(h.el.id);
    if (!er) { tt.classList.add('hidden'); return; }
    const x = h.t * er.L;
    const sf = Solver.sectionForces(er, x);
    // interpolacja przemieszczeń
    let u = 0, v = 0;
    const S = er.samples;
    for (let i = 1; i < S.length; i++) {
      if (S[i].x >= x) {
        const t = (x - S[i - 1].x) / ((S[i].x - S[i - 1].x) || 1);
        u = S[i - 1].u + (S[i].u - S[i - 1].u) * t; v = S[i - 1].v + (S[i].v - S[i - 1].v) * t;
        break;
      }
    }
    const gx = er.c * u - er.s * v, gy = er.s * u + er.c * v;
    hoverInfo = { e: h.el, x };
    tt.innerHTML = `<b>Pręt ${elemNo(h.el.id)}</b> &nbsp; x = ${fmt(x)} m<br>` +
      `N = ${fmt(sf.N)} kN<br>T = ${fmt(sf.V)} kN<br>M = ${fmt(sf.M)} kNm<br>` +
      `u<sub>x</sub> = ${fmt(gx * 1000)} mm, u<sub>y</sub> = ${fmt(gy * 1000)} mm`;
    tt.classList.remove('hidden');
    const w = tt.offsetWidth, hh = tt.offsetHeight;
    tt.style.left = Math.min(sx + 16, cssW - w - 6) + 'px';
    tt.style.top = Math.min(sy + 16, cssH - hh - 6) + 'px';
  }

  // ───────────────────────── Klawiatura ─────────────────────────
  window.addEventListener('keydown', ev => {
    const tag = (ev.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    if ($('#genDialog').open) return;
    const k = ev.key;
    if ((ev.ctrlKey || ev.metaKey) && (k === 'z' || k === 'Z')) { ev.preventDefault(); ev.shiftKey ? redo() : undo(); return; }
    if ((ev.ctrlKey || ev.metaKey) && (k === 'y' || k === 'Y')) { ev.preventDefault(); redo(); return; }
    if ((ev.ctrlKey || ev.metaKey) && (k === 's' || k === 'S')) { ev.preventDefault(); saveFile(); return; }
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (k === ' ') { spaceDown = true; cv.style.cursor = 'grab'; ev.preventDefault(); return; }
    if (k === 'Escape') { if (drawStart || dimDraft) { drawStart = null; dimDraft = null; render(); return; } select(null); setTool('select'); return; }
    if (k === 'Delete' || k === 'Backspace') { deleteSelection(); ev.preventDefault(); return; }
    if (k === '0') { fitView(); return; }
    const modes = ['model', 'def', 'N', 'V', 'M', 'reac'];
    if (/^[1-6]$/.test(k)) { setMode(modes[+k - 1]); return; }
    const t = TOOLS.find(t => t.key && t.key.toLowerCase() === k.toLowerCase());
    if (t) setTool(t.id);
  });
  window.addEventListener('keyup', ev => { if (ev.key === ' ') { spaceDown = false; cv.style.cursor = ''; } });

  // ───────────────────────── Interfejs: narzędzia ─────────────────────────
  function buildTools() {
    const nav = $('#tools');
    nav.innerHTML = '';
    for (const t of TOOLS) {
      if (t.sep) { nav.append(h('div', { class: 'sep' })); continue; }
      const b = h('button', { 'data-tool': t.id, title: `${t.name} (${t.key})`, onclick: () => setTool(t.id) });
      b.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[t.id]}</svg><span>${t.name}</span>`;
      nav.append(b);
    }
  }
  function setTool(id) {
    tool = id;
    drawStart = null;
    dimDraft = null;
    $$('#tools button').forEach(b => b.classList.toggle('active', b.dataset.tool === id));
    buildToolOptions();
    setHint();
    render();
  }
  function setHint() {
    const H = {
      select: 'Kliknij węzeł lub pręt, aby edytować. Przeciągnij węzeł, aby go przesunąć. Przeciągnij tło – przesuwanie widoku, kółko – zoom.',
      node: 'Kliknij, aby dodać węzeł. Kliknięcie na pręcie dzieli go na dwa.',
      frame: drawStart ? 'Kliknij punkt końcowy pręta (rysowanie łańcuchem). Prawy przycisk / Esc / dwuklik – zakończ. Shift – z tego samego punktu.' : 'Kliknij punkt początkowy pręta ramy (węzeł, punkt siatki lub punkt na pręcie).',
      truss: drawStart ? 'Kliknij punkt końcowy pręta kratownicy. Prawy przycisk / Esc – zakończ. Shift – z tego samego punktu.' : 'Kliknij punkt początkowy pręta kratownicy.',
      support: 'Kliknij węzeł, aby nadać mu wybraną podporę (ponowne kliknięcie usuwa).',
      force: 'Kliknij węzeł (siła węzłowa) lub punkt na pręcie (siła na pręcie).',
      moment: 'Kliknij węzeł (moment w węźle) albo pręt (moment na pręcie, np. tuż przy przegubie – kliknij pręt blisko jego końca).',
      dist: 'Kliknij pręt – obciążenie na całym pręcie. PRZECIĄGNIJ od punktu do punktu – jedno obciążenie przez kilka prętów (np. trójkąt przez przeguby): q₁ w punkcie początkowym, q₂ w końcowym.',
      hinge: 'Kliknij w środkowej części pręta – przetnie go przegubem. Kliknij pręt blisko jego końca – przegub tylko na tym końcu (np. belka oparta przegubowo na słupie). Kliknij węzeł – przegub we wszystkich prętach.',
      erase: 'Kliknij węzeł, pręt lub wymiar, aby go usunąć.',
      dim: !dimDraft ? 'Wymiar: kliknij pierwszy punkt (węzeł lub punkt siatki).' : !dimDraft.p2 ? 'Wymiar: kliknij drugi punkt.' : 'Wymiar: przesuń mysz i kliknij, aby ustawić położenie linii wymiarowej. Esc – anuluj.',
      label: 'Kliknij węzeł, aby nadać mu kolejną literę (A, B, C…). Ponowne kliknięcie usuwa oznaczenie. Własną nazwę wpiszesz w panelu Właściwości.',
    };
    $('#stHint').textContent = H[tool] || '';
  }

  function h(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'class') e.className = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'value') e.value = v;
      else if (k === 'checked') e.checked = !!v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
    return e;
  }
  function numIn(value, onCommit, opts = {}) {
    return h('input', {
      type: 'number', step: opts.step || 'any', value: fmtIn(value), placeholder: opts.placeholder,
      onchange: e => {
        const raw = e.target.value.trim();
        if (raw === '' && opts.allowEmpty) { onCommit(null); return; }
        const v = parseFloat(raw.replace(',', '.'));
        if (Number.isFinite(v) && (!opts.positive || v > 0)) onCommit(v);
        else e.target.value = fmtIn(value);
      },
    });
  }
  function liveNum(obj, key, label, unit) {
    return h('label', {}, label, h('input', {
      type: 'number', step: 'any', value: fmtIn(obj[key]),
      oninput: e => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) obj[key] = v; },
    }), unit ? h('span', { class: 'hint' }, unit) : null);
  }
  function selectEl(options, value, onChange) {
    const s = h('select', { onchange: e => onChange(e.target.value) });
    for (const [v, t] of options) s.append(h('option', { value: v }, t));
    s.value = value;
    return s;
  }
  function row(label, input, unit) {
    return h('label', { class: 'row' }, h('span', { class: 'lbl' }, label), input, unit !== undefined ? h('span', { class: 'unit' }, unit) : null);
  }
  function sectionSelect(onPick) {
    const opts = [['', 'Przekrój z listy…'], ...SECTIONS.map((s, i) => [String(i), `${s.name} (A=${s.A}, I=${s.I})`])];
    return selectEl(opts, '', v => { if (v !== '') onPick(SECTIONS[+v]); });
  }
  function materialSelect(onPick) {
    const opts = [['', 'Materiał…'], ...MATERIALS.map((m, i) => [String(i), `${m.name} (E=${m.E} GPa)`])];
    return selectEl(opts, '', v => { if (v !== '') onPick(MATERIALS[+v]); });
  }

  function buildToolOptions() {
    const box = $('#toolOptions');
    box.innerHTML = '';
    const name = (TOOLS.find(t => t.id === tool) || {}).name;
    const titles = { select: 'Zaznaczanie', node: 'Węzeł', frame: 'Pręt ramy', truss: 'Pręt kratownicy', hinge: 'Przegub', support: 'Podpora', force: 'Siła skupiona', moment: 'Moment skupiony', dist: 'Obciążenie ciągłe', erase: 'Usuwanie' };
    box.append(h('span', { class: 'title' }, titles[tool] || name));
    switch (tool) {
      case 'frame': {
        const eIn = liveNum(toolOpts, 'E', 'E', 'GPa'), aIn = liveNum(toolOpts, 'A', 'A', 'cm²'), iIn = liveNum(toolOpts, 'I', 'I', 'cm⁴');
        box.append(eIn, aIn, iIn,
          sectionSelect(s => { toolOpts.A = s.A; toolOpts.I = s.I; buildToolOptions(); }),
          materialSelect(m => { toolOpts.E = m.E; buildToolOptions(); }));
        break;
      }
      case 'truss':
        box.append(liveNum(toolOpts, 'tE', 'E', 'GPa'), liveNum(toolOpts, 'tA', 'A', 'cm²'),
          materialSelect(m => { toolOpts.tE = m.E; buildToolOptions(); }));
        break;
      case 'support':
        for (const k of ['pin', 'rollerX', 'rollerY', 'fixed', 'sliderX', 'sliderY', 'none']) {
          const b = h('button', { class: 'supbtn' + (toolOpts.support === k ? ' active' : ''), title: k === 'none' ? 'Kliknij węzeł, aby usunąć podporę' : SUPPORT_NAMES[k], onclick: () => { toolOpts.support = k; buildToolOptions(); } });
          b.innerHTML = `<svg viewBox="0 0 24 24">${SUP_ICONS[k]}</svg><span>${SUPPORT_SHORT[k]}</span>`;
          box.append(b);
        }
        break;
      case 'force':
        box.append(h('label', {}, 'Zadawanie', selectEl([['xy', 'składowe Fx, Fy'], ['polar', 'wartość i kąt'], ['perp', 'prostopadle do pręta'], ['along', 'wzdłuż pręta']], toolOpts.fMode, v => { toolOpts.fMode = v; buildToolOptions(); })));
        if (toolOpts.fMode === 'perp' || toolOpts.fMode === 'along') box.append(liveNum(toolOpts, 'F', 'F', 'kN'), h('span', { class: 'hint' }, toolOpts.fMode === 'perp'
          ? 'Kliknij pręt (blisko końca = siła w węźle na końcu pręta). F > 0 – zwrot w górę (dla pręta pionowego w prawo), F < 0 – przeciwnie.'
          : 'Kliknij pręt (blisko końca = siła w węźle). F > 0 – od początku do końca pręta, F < 0 – przeciwnie.'));
        else if (toolOpts.fMode === 'polar') box.append(liveNum(toolOpts, 'F', 'F', 'kN'), liveNum(toolOpts, 'ang', 'α', '°'), h('span', { class: 'hint' }, 'kąt od osi +X, przeciwnie do wskazówek zegara: 0° →, 90° ↑, 180° ←, −90° ↓ (np. −60° = ukośnie w dół w prawo)'));
        else box.append(liveNum(toolOpts, 'Fx', 'Fx', 'kN'), liveNum(toolOpts, 'Fy', 'Fy', 'kN'), h('span', { class: 'hint' }, '(+ w prawo / w górę, − w lewo / w dół; obie składowe = siła ukośna)'));
        break;
      case 'dim':
        box.append(h('label', {}, 'Rodzaj', selectEl([['auto', 'automatyczny'], ['h', 'poziomy'], ['v', 'pionowy'], ['a', 'równoległy (ukośny)']], toolOpts.dimType, v => { toolOpts.dimType = v; })),
          h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: settings.autoDims, onchange: e => { settings.autoDims = e.target.checked; $('#chkDims').checked = e.target.checked; render(); } }), 'wymiary automatyczne całej konstrukcji'));
        break;
      case 'label':
        box.append(h('button', { onclick: () => edit(() => { const used = new Set(); model.nodes.forEach(n => { n.label = ''; }); model.nodes.forEach(n => { n.label = nextLabel(); used.add(n.label); }); }) }, 'Oznacz wszystkie węzły A, B, C…'),
          h('button', { onclick: () => edit(() => model.nodes.forEach(n => { n.label = ''; })) }, 'Usuń wszystkie oznaczenia'));
        break;
      case 'hinge':
        box.append(h('label', {}, 'Tryb', selectEl([['auto', 'automatyczny'], ['cut', 'przetnij pręt w klikniętym punkcie'], ['end', 'przegub na najbliższym końcu pręta']], toolOpts.hingeMode, v => { toolOpts.hingeMode = v; setHint(); })),
          h('span', { class: 'hint' }, 'środek pręta → przecięcie z przegubem; blisko końca → przegub na tym końcu; węzeł → przegub we wszystkich prętach'));
        break;
      case 'moment':
        box.append(liveNum(toolOpts, 'M', 'M', 'kNm'), h('span', { class: 'hint' }, '(+ przeciwnie do ruchu wskazówek zegara). Kliknij węzeł albo pręt – kliknięcie pręta blisko końca przykłada moment do tego pręta tuż przy węźle (np. przy przegubie).'));
        break;
      case 'dist':
        box.append(
          h('label', {}, 'Kształt', selectEl(SHAPES, shapeOf(toolOpts.q1, toolOpts.q2), v => { applyShape(toolOpts, v); buildToolOptions(); })),
          h('label', {}, 'Kierunek', selectEl(Object.entries(DIR_NAMES), toolOpts.qdir, v => { toolOpts.qdir = v; })),
          liveNum(toolOpts, 'q1', 'q₁ (początek)', 'kN/m'), liveNum(toolOpts, 'q2', 'q₂ (koniec)', 'kN/m'),
          h('span', { class: 'hint' }, 'klik – jeden pręt, przeciągnięcie – przez kilka prętów;'),
          h('span', { class: 'hint' }, '(− w dół / w lewo)'));
        break;
      default:
        box.append(h('span', { class: 'hint' }, ({
          select: 'Delete – usuń zaznaczone, Ctrl+Z – cofnij, 0 – dopasuj widok, 1–6 – tryby wyników',
          node: 'Węzły powstają też automatycznie przy rysowaniu prętów.',
          erase: 'Usunięcie węzła usuwa też pręty do niego dochodzące.',
        })[tool] || ''));
    }
  }

  // ───────────────────────── Panel boczny ─────────────────────────
  function select(kind, id, keepTab) {
    selection = kind ? { kind, id } : null;
    if (kind && !keepTab) showTab('props');
    refreshSide();
    render();
  }
  function showTab(t) {
    $$('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
    $('#tabProps').classList.toggle('hidden', t !== 'props');
    $('#tabResults').classList.toggle('hidden', t !== 'results');
  }
  function refreshSide() { buildProps(); refreshResults(); }
  function refreshResults() { buildResults(); }

  function buildProps() {
    const box = $('#tabProps');
    box.innerHTML = '';
    if (!selection) return buildModelInfo(box);
    if (selection.kind === 'dim') {
      const d = dimById(selection.id);
      if (!d) { selection = null; return buildModelInfo(box); }
      return buildDimProps(box, d);
    }
    if (selection.kind === 'node') {
      const n = nodeById(selection.id);
      if (!n) { selection = null; return buildModelInfo(box); }
      buildNodeProps(box, n);
    } else {
      const e = elemById(selection.id);
      if (!e) { selection = null; return buildModelInfo(box); }
      buildElemProps(box, e);
    }
  }

  function buildModelInfo(box) {
    box.append(
      h('h3', {}, 'Model'),
      h('div', { class: 'kv' },
        h('span', {}, 'Węzły'), h('span', {}, String(model.nodes.length)),
        h('span', {}, 'Pręty'), h('span', {}, String(model.elements.length)),
        h('span', {}, 'Podpory'), h('span', {}, String(model.nodes.filter(n => n.sup).length)),
        h('span', {}, 'Obciążenia'), h('span', {}, String(model.nodeLoads.length + model.elemLoads.length))),
      h('h3', {}, 'Jak zacząć'),
      h('ul', { class: 'help', html: `
        <li><b>Generator…</b> – gotowe belki, ramy i kratownice z parametrami.</li>
        <li><b>Rama <kbd>B</kbd></b> / <b>Krat. <kbd>K</kbd></b> – rysuj pręty klikając kolejne punkty siatki.</li>
        <li><b>Podpora <kbd>P</kbd></b> – wybierz typ na pasku i kliknij węzeł.</li>
        <li><b>Siła <kbd>F</kbd></b>, <b>Moment <kbd>M</kbd></b>, <b>q <kbd>Q</kbd></b> – obciążenia.</li>
        <li><b>Wymiar <kbd>W</kbd></b> – dwa punkty + położenie linii; <b>Oznacz <kbd>L</kbd></b> – litery A, B, C przy węzłach. Wymiary całej konstrukcji: pole „wymiary” u góry.</li>
        <li><b>Przegub <kbd>H</kbd></b> – kliknij środek pręta (przecięcie), koniec pręta lub węzeł.</li>
        <li>Siłę ukośną zadasz wartością i kątem α (pasek narzędzia Siła lub panel Właściwości).</li>
        <li>Obliczenia wykonują się automatycznie – przełącz <b>N / T / M</b> u góry.</li>
        <li>Najedź na pręt w trybie wyników, by odczytać siły w dowolnym przekroju.</li>` }),
      h('h3', {}, 'Jednostki i znaki'),
      h('p', { class: 'note', html: 'Długości [m], siły [kN], momenty [kNm], E [GPa], A [cm²], I [cm⁴].<br>Oś Y w górę: siła <b>Fy = −10</b> działa w dół. Moment dodatni – przeciwnie do ruchu wskazówek zegara. Kąt siły α liczony od osi +X przeciwnie do wskazówek zegara (−90° = w dół).<br>N &gt; 0 rozciąganie; M rysowany po stronie włókien rozciąganych; „spody” pręta po prawej stronie kierunku 1→2 (pod prętem rysowanym od lewej do prawej).' }),
    );
  }

  function buildDimProps(box, d) {
    const g = dimGeom(d);
    const pn = p => p.node !== undefined && p.node !== null ? `węzeł ${nodeName(p.node)}` : `(${fmt(p.x)}; ${fmt(p.y)})`;
    box.append(h('h3', {}, 'Wymiar'),
      h('div', { class: 'kv' },
        h('span', {}, 'Od'), h('span', {}, pn(d.p1)),
        h('span', {}, 'Do'), h('span', {}, pn(d.p2)),
        h('span', {}, 'Wartość'), h('span', {}, g ? fmt(g.val, 3) + ' m' : '–')),
      row('Rodzaj', selectEl([['h', 'poziomy'], ['v', 'pionowy'], ['a', 'równoległy (ukośny)']], d.type, v => edit(() => { d.type = v; }))),
      row('Odsunięcie', numIn(d.off, v => edit(() => { d.off = v; })), 'm'),
      row('Własny tekst', h('input', { type: 'text', value: d.text || '', placeholder: 'np. L = 6,0 m', onchange: ev => edit(() => { d.text = ev.target.value; }) })),
      h('p', { class: 'note' }, 'Wymiar przypięty do węzłów przesuwa się razem z nimi. Puste pole „Własny tekst” – wyświetlana jest zmierzona długość [m].'),
      h('div', { class: 'btnrow' }, h('button', { class: 'danger', onclick: () => deleteSelection() }, 'Usuń wymiar')));
  }
  function buildNodeProps(box, n) {
    const no = nodeNo(n.id);
    box.append(h('h3', {}, n.label ? `Węzeł ${n.label} (nr ${no})` : `Węzeł ${no}`));
    box.append(
      row('X', numIn(n.x, v => edit(() => { n.x = clean(v); mergeCoincident(n); })), 'm'),
      row('Y', numIn(n.y, v => edit(() => { n.y = clean(v); mergeCoincident(n); })), 'm'),
      row('Oznaczenie', h('input', { type: 'text', value: n.label || '', placeholder: 'np. A', maxlength: 12, onchange: ev => edit(() => { n.label = ev.target.value.trim(); }) })),
      row('Podpora', selectEl([['', 'brak'], ...Object.entries(SUPPORT_NAMES)], n.sup || '', v => edit(() => { n.sup = v || null; }))),
    );
    const ends = nodeHingeState(n.id);
    if (ends.length) {
      const all = ends.every(([e, k]) => e[k]);
      box.append(h('h3', {}, 'Połączenie prętów w węźle'));
      for (const [e, k] of ends) {
        box.append(h('label', { class: 'chk', style: 'display:flex;margin:4px 0;color:inherit' },
          h('input', { type: 'checkbox', checked: e[k], onchange: ev => edit(() => { e[k] = ev.target.checked; }) }),
          `Pręt ${elemNo(e.id)} – połączony przegubowo (przegub na końcu pręta)`));
      }
      box.append(h('div', { class: 'btnrow' }, h('button', { onclick: () => toggleNodeHinge(n.id) }, all ? 'Usuń wszystkie przeguby' : 'Przegub we wszystkich prętach')),
        h('p', { class: 'note' }, 'Zaznacz pręt, który ma się opierać na przegubie, np. belkę opartą na słupie – słup pozostaje ciągły. Podporę przegubową (połączenie z gruntem) ustawisz wyżej w polu „Podpora”.'));
    }
    box.append(h('h3', {}, 'Obciążenia węzłowe'));
    const loads = model.nodeLoads.filter(l => l.node === n.id);
    if (!loads.length) box.append(h('p', { class: 'note' }, 'Brak obciążeń.'));
    loads.forEach((l, i) => {
      box.append(h('div', { class: 'card' },
        h('div', { class: 'head' }, `Obciążenie ${i + 1}`, h('button', { class: 'small danger', onclick: () => edit(() => { model.nodeLoads = model.nodeLoads.filter(x => x !== l); }) }, 'Usuń')),
        row('Fx', numIn(l.Fx, v => edit(() => { l.Fx = v; })), 'kN'),
        row('Fy', numIn(l.Fy, v => edit(() => { l.Fy = v; })), 'kN'),
        row('F (wartość)', numIn(Math.hypot(l.Fx, l.Fy), v => edit(() => setPolar(l, v, forceAngle(l.Fx, l.Fy)))), 'kN'),
        row('α (kąt od +X)', numIn(forceAngle(l.Fx, l.Fy), v => edit(() => setPolar(l, Math.hypot(l.Fx, l.Fy) || 10, v))), '°'),
        row('M', numIn(l.M, v => edit(() => { l.M = v; })), 'kNm')));
    });
    box.append(h('div', { class: 'btnrow' },
      h('button', { onclick: () => edit(() => model.nodeLoads.push({ id: newId(), node: n.id, Fx: 0, Fy: -10, M: 0 })) }, '+ Siła'),
      h('button', { onclick: () => edit(() => model.nodeLoads.push({ id: newId(), node: n.id, Fx: 0, Fy: 0, M: 10 })) }, '+ Moment'),
      h('button', { class: 'danger', onclick: () => deleteSelection() }, 'Usuń węzeł')));
    if (resOk()) {
      const i = model.nodes.indexOf(n);
      const U = results.U;
      const rot = results.auto[3 * i + 2] ? '– (przegub)' : fmt(U[3 * i + 2] * 1000, 3) + ' mrad';
      box.append(h('h3', {}, 'Wyniki'), h('div', { class: 'kv' },
        h('span', {}, 'uₓ'), h('span', {}, fmt(U[3 * i] * 1000, 3) + ' mm'),
        h('span', {}, 'uᵧ'), h('span', {}, fmt(U[3 * i + 1] * 1000, 3) + ' mm'),
        h('span', {}, 'φ'), h('span', {}, rot)));
      const r = results.reacMap.get(n.id);
      if (r) {
        box.append(h('div', { class: 'kv', style: 'margin-top:8px' },
          ...(r.dofs[0] ? [h('span', {}, 'Rₓ'), h('span', {}, fmt(r.Rx) + ' kN')] : []),
          ...(r.dofs[1] ? [h('span', {}, 'Rᵧ'), h('span', {}, fmt(r.Ry) + ' kN')] : []),
          ...(r.dofs[2] ? [h('span', {}, 'Mᵣ'), h('span', {}, fmt(r.M) + ' kNm')] : [])));
      }
    }
  }

  function buildElemProps(box, e) {
    const no = elemNo(e.id), L = elemLen(e);
    const truss = e.type === 'truss';
    box.append(h('h3', {}, `Pręt ${no}`),
      h('div', { class: 'kv' },
        h('span', {}, 'Węzły'), h('span', {}, `${nodeName(e.n1)} → ${nodeName(e.n2)}`),
        h('span', {}, 'Długość'), h('span', {}, fmt(L, 3) + ' m')),
      row('Typ', selectEl([['frame', 'Pręt ramy (belkowy)'], ['truss', 'Pręt kratownicy']], e.type, v => edit(() => { e.type = v; }))),
      row('Materiał', materialSelect(m => edit(() => { e.E = m.E; }))),
      row('E', numIn(e.E, v => edit(() => { e.E = v; }), { positive: true }), 'GPa'));
    box.append(row('Przekrój', sectionSelect(s => edit(() => { e.A = s.A; e.I = s.I; }))));
    box.append(row('A', numIn(e.A, v => edit(() => { e.A = v; }), { positive: true }), 'cm²'));
    if (!truss) {
      box.append(row('I', numIn(e.I, v => edit(() => { e.I = v; }), { positive: true }), 'cm⁴'));
      box.append(h('label', { class: 'row' }, h('span', { class: 'lbl' }, 'Przeguby'),
        h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: e.h1, onchange: ev => edit(() => { e.h1 = ev.target.checked; }) }), `w węźle ${nodeName(e.n1)}`),
        h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: e.h2, onchange: ev => edit(() => { e.h2 = ev.target.checked; }) }), `w węźle ${nodeName(e.n2)}`)));
    }
    box.append(h('div', { class: 'btnrow' },
      h('button', { class: 'small', onclick: () => edit(() => { model.elements.filter(x => x.type === e.type).forEach(x => { x.E = e.E; x.A = e.A; x.I = e.I; }); }) }, 'Zastosuj E, A, I do wszystkich prętów tego typu'),
      h('button', { class: 'small', onclick: () => edit(() => { const t = e.n1; e.n1 = e.n2; e.n2 = t; const hh = e.h1; e.h1 = e.h2; e.h2 = hh; flipLoads(e, L); }) }, 'Odwróć kierunek')));

    box.append(h('h3', {}, 'Obciążenia pręta'));
    const loads = model.elemLoads.filter(l => l.elem === e.id);
    if (!loads.length) box.append(h('p', { class: 'note' }, 'Brak obciążeń.'));
    loads.forEach((l, i) => {
      const del = h('button', { class: 'small danger', onclick: () => edit(() => { model.elemLoads = model.elemLoads.filter(x => x !== l); }) }, 'Usuń');
      if (l.kind === 'dist') {
        box.append(h('div', { class: 'card' },
          h('div', { class: 'head' }, `${i + 1}. Obciążenie ciągłe ${SHAPE_NAMES[shapeOf(l.q1, l.q2)]}`, del),
          l.g ? h('p', { class: 'note' }, `Fragment jednego obciążenia rozłożonego na ${model.elemLoads.filter(x => x.g === l.g).length} pręty (opis na rysunku pokazany raz). `,
            h('button', { class: 'small danger', onclick: () => edit(() => { model.elemLoads = model.elemLoads.filter(x => x.g !== l.g); }) }, 'Usuń całe obciążenie')) : null,
          row('Kształt', selectEl(SHAPES, shapeOf(l.q1, l.q2), v => edit(() => applyShape(l, v)))),
          row('Kierunek', selectEl(Object.entries(DIR_NAMES), l.dir || 'gy', v => edit(() => { l.dir = v; }))),
          row('q₁ (początek)', numIn(l.q1, v => edit(() => { l.q1 = v; })), 'kN/m'),
          row('q₂ (koniec)', numIn(l.q2, v => edit(() => { l.q2 = v; })), 'kN/m'),
          row('od x =', numIn(l.a || 0, v => edit(() => { l.a = Math.max(0, v); })), 'm'),
          row('do x =', numIn(l.b, v => edit(() => { l.b = v === null ? null : v; }), { allowEmpty: true, placeholder: `${fmt(L, 3)} (koniec)` }), 'm')));
      } else if (l.kind === 'moment') {
        box.append(h('div', { class: 'card' },
          h('div', { class: 'head' }, `${i + 1}. Moment skupiony na pręcie`, del),
          row('x =', numIn(l.a, v => edit(() => { l.a = Math.max(0, Math.min(L, v)); })), 'm'),
          row('M', numIn(l.M, v => edit(() => { l.M = v; })), 'kNm'),
          h('p', { class: 'note' }, `x = 0 – przy węźle ${nodeName(e.n1)}, x = ${fmt(L, 3)} – przy węźle ${nodeName(e.n2)}. M > 0 przeciwnie do ruchu wskazówek zegara.`)));
      } else {
        box.append(h('div', { class: 'card' },
          h('div', { class: 'head' }, `${i + 1}. Siła skupiona`, del),
          row('x =', numIn(l.a, v => edit(() => { l.a = Math.max(0, Math.min(L, v)); })), 'm'),
          row(l.local ? 'F (wzdłuż)' : 'Fx', numIn(l.Fx, v => edit(() => { l.Fx = v; })), 'kN'),
          row(l.local ? 'F (poprzecznie)' : 'Fy', numIn(l.Fy, v => edit(() => { l.Fy = v; })), 'kN'),
          row('F (wartość)', numIn(Math.hypot(l.Fx, l.Fy), v => edit(() => setPolar(l, v, forceAngle(l.Fx, l.Fy)))), 'kN'),
          row(l.local ? 'α (od osi pręta)' : 'α (kąt od +X)', numIn(forceAngle(l.Fx, l.Fy), v => edit(() => setPolar(l, Math.hypot(l.Fx, l.Fy) || 10, v))), '°'),
          h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: l.local, onchange: ev => edit(() => { l.local = ev.target.checked; }) }), 'w układzie lokalnym pręta')));
      }
    });
    box.append(h('div', { class: 'btnrow' },
      h('button', { onclick: () => edit(() => model.elemLoads.push({ id: newId(), elem: e.id, kind: 'dist', dir: 'gy', q1: -10, q2: -10, a: 0, b: null })) }, '+ Obc. równomierne'),
      h('button', { onclick: () => edit(() => model.elemLoads.push({ id: newId(), elem: e.id, kind: 'dist', dir: 'gy', q1: 0, q2: -10, a: 0, b: null })) }, '+ Obc. trójkątne'),
      h('button', { onclick: () => edit(() => model.elemLoads.push({ id: newId(), elem: e.id, kind: 'dist', dir: 'gy', q1: -5, q2: -10, a: 0, b: null })) }, '+ Obc. trapezowe'),
      h('button', { onclick: () => edit(() => model.elemLoads.push({ id: newId(), elem: e.id, kind: 'point', a: clean(L / 2), Fx: 0, Fy: -10, local: false })) }, '+ Siła skupiona'),
      h('button', { onclick: () => edit(() => model.elemLoads.push({ id: newId(), elem: e.id, kind: 'moment', a: clean(L), M: 10 })) }, '+ Moment na pręcie'),
      h('button', { class: 'danger', onclick: () => deleteSelection() }, 'Usuń pręt')));

    if (resOk()) {
      const er = results.elemMap.get(e.id);
      if (er) {
        const s0 = Solver.sectionForces(er, 0), s1 = Solver.sectionForces(er, er.L);
        const ext = q => { let mx = -Infinity, mn = Infinity, xmx = 0, xmn = 0; for (const s of er.samples) { if (s[q] > mx) { mx = s[q]; xmx = s.x; } if (s[q] < mn) { mn = s[q]; xmn = s.x; } } return { mx, mn, xmx, xmn }; };
        const M = ext('M'), V = ext('V'), N = ext('N');
        let dmax = 0; for (const s of er.samples) dmax = Math.max(dmax, Math.abs(s.v));
        const tbl = h('table', { class: 'res' });
        tbl.innerHTML = `<thead><tr><th></th><th>N [kN]</th><th>T [kN]</th><th>M [kNm]</th></tr></thead><tbody>
          <tr><td>początek (${nodeName(e.n1)})</td><td>${fmt(s0.N)}</td><td>${fmt(s0.V)}</td><td>${fmt(s0.M)}</td></tr>
          <tr><td>koniec (${nodeName(e.n2)})</td><td>${fmt(s1.N)}</td><td>${fmt(s1.V)}</td><td>${fmt(s1.M)}</td></tr>
          <tr><td>max</td><td>${fmt(N.mx)}</td><td>${fmt(V.mx)}</td><td>${fmt(M.mx)}</td></tr>
          <tr><td>min</td><td>${fmt(N.mn)}</td><td>${fmt(V.mn)}</td><td>${fmt(M.mn)}</td></tr></tbody>`;
        box.append(h('h3', {}, 'Wyniki'), tbl, h('div', { class: 'kv' },
          h('span', {}, 'M max w x ='), h('span', {}, fmt(M.xmx) + ' m'),
          h('span', {}, 'M min w x ='), h('span', {}, fmt(M.xmn) + ' m'),
          h('span', {}, 'max ugięcie względne'), h('span', {}, fmt(relDeflection(er) * 1000, 3) + ' mm'),
          h('span', {}, 'max przemieszczenie ⟂'), h('span', {}, fmt(dmax * 1000, 3) + ' mm'),
          h('span', {}, 'σ = N/A (max)'), h('span', {}, fmt(Math.max(Math.abs(N.mx), Math.abs(N.mn)) / (e.A * 1e-4) / 1000, 1) + ' MPa')));
      }
    }
  }
  /** Ugięcie względem cięciwy łączącej przemieszczone końce. */
  function relDeflection(er) {
    const S = er.samples, v0 = S[0].v, v1 = S[S.length - 1].v;
    let m = 0;
    for (const s of S) m = Math.max(m, Math.abs(s.v - (v0 + (v1 - v0) * s.x / er.L)));
    return m;
  }
  function flipLoads(e, L) {
    for (const l of model.elemLoads) {
      if (l.elem !== e.id) continue;
      if (l.kind === 'moment') l.a = clean(L - num(l.a));
      else if (l.kind === 'point') { l.a = clean(L - num(l.a)); if (l.local) { l.Fx = -l.Fx; l.Fy = -l.Fy; } }
      else {
        const x1 = num(l.a, 0), x2 = l.b === null || l.b === undefined || l.b === '' ? L : num(l.b, L);
        const q1 = l.q1; l.q1 = l.q2; l.q2 = q1;
        l.a = clean(L - x2); l.b = x1 <= 1e-9 ? null : clean(L - x1);
        if (l.dir === 'local') { l.q1 = -l.q1; l.q2 = -l.q2; }
      }
    }
  }

  function buildResults() {
    const box = $('#tabResults');
    box.innerHTML = '';
    if (!results) { box.append(h('p', { class: 'note' }, 'Brak konstrukcji do obliczenia.')); return; }
    if (results.error) {
      box.append(h('p', {}, h('span', { class: 'badge err' }, 'Błąd')), h('p', {}, results.error),
        h('p', { class: 'note' }, 'Wskazówki: każda konstrukcja musi być podparta tak, aby nie mogła się przemieszczać jak bryła sztywna. Kratownica wymaga trójkątnej siatki prętów. Zbyt wiele przegubów tworzy mechanizm.'));
      return;
    }
    const s = results.sum;
    const okEq = Math.abs(s.Fx + s.Rx) < 1e-6 * Math.max(1, Math.abs(s.Fx)) && Math.abs(s.Fy + s.Ry) < 1e-6 * Math.max(1, Math.abs(s.Fy));
    box.append(h('h3', {}, 'Podsumowanie'),
      h('div', { class: 'kv' },
        h('span', {}, 'Status'), h('span', {}, h('span', { class: 'badge ok' }, 'obliczono')),
        h('span', {}, 'max |N|'), h('span', {}, fmt(results.max.N) + ' kN'),
        h('span', {}, 'max |T|'), h('span', {}, fmt(results.max.V) + ' kN'),
        h('span', {}, 'max |M|'), h('span', {}, fmt(results.max.M) + ' kNm'),
        h('span', {}, 'max przemieszczenie'), h('span', {}, fmt(results.max.d * 1000, 3) + ' mm'),
        h('span', {}, 'ΣFx obc. / ΣRx'), h('span', {}, `${fmt(s.Fx)} / ${fmt(s.Rx)}`),
        h('span', {}, 'ΣFy obc. / ΣRy'), h('span', {}, `${fmt(s.Fy)} / ${fmt(s.Ry)}`),
        h('span', {}, 'Równowaga'), h('span', {}, h('span', { class: 'badge ' + (okEq ? 'ok' : 'err') }, okEq ? 'spełniona' : 'BŁĄD'))));

    const mk = (head, rows) => {
      const t = h('table', { class: 'res' });
      t.innerHTML = `<thead><tr>${head.map(x => `<th>${x}</th>`).join('')}</tr></thead>`;
      const tb = h('tbody');
      for (const r of rows) {
        const tr = h('tr', { class: r.sel ? 'sel' : '', onclick: r.onclick });
        tr.innerHTML = r.cells.map(c => `<td>${c}</td>`).join('');
        tb.append(tr);
      }
      t.append(tb);
      return t;
    };
    box.append(h('h3', {}, 'Reakcje'), mk(['Węzeł', 'Rx [kN]', 'Ry [kN]', 'M [kNm]'], results.reactions.map(r => ({
      cells: [nodeName(r.node), r.dofs[0] ? fmt(r.Rx) : '–', r.dofs[1] ? fmt(r.Ry) : '–', r.dofs[2] ? fmt(r.M) : '–'],
      sel: isSel('node', r.node), onclick: () => select('node', r.node, true),
    }))));
    box.append(h('h3', {}, 'Siły przekrojowe na końcach prętów'), mk(['Pręt', 'N₁', 'T₁', 'M₁', 'N₂', 'T₂', 'M₂'], results.elems.map(er => {
      const a = Solver.sectionForces(er, 0), b = Solver.sectionForces(er, er.L);
      return { cells: [String(er.index + 1), fmt(a.N), fmt(a.V), fmt(a.M), fmt(b.N), fmt(b.V), fmt(b.M)], sel: isSel('element', er.id), onclick: () => select('element', er.id, true) };
    })));
    box.append(h('h3', {}, 'Ekstremalne momenty w prętach'), mk(['Pręt', 'L [m]', 'M max', 'x', 'M min', 'x'], results.elems.map(er => {
      let mx = -Infinity, mn = Infinity, xa = 0, xb = 0;
      for (const sm of er.samples) { if (sm.M > mx) { mx = sm.M; xa = sm.x; } if (sm.M < mn) { mn = sm.M; xb = sm.x; } }
      return { cells: [String(er.index + 1), fmt(er.L), fmt(mx), fmt(xa), fmt(mn), fmt(xb)], sel: isSel('element', er.id), onclick: () => select('element', er.id, true) };
    })));
    box.append(h('h3', {}, 'Przemieszczenia węzłów'), mk(['Węzeł', 'uₓ [mm]', 'uᵧ [mm]', 'φ [mrad]'], model.nodes.map((n, i) => ({
      cells: [nodeName(n.id), fmt(results.U[3 * i] * 1000, 3), fmt(results.U[3 * i + 1] * 1000, 3), results.auto[3 * i + 2] ? '–' : fmt(results.U[3 * i + 2] * 1000, 3)],
      sel: isSel('node', n.id), onclick: () => select('node', n.id, true),
    }))));
    box.append(h('p', { class: 'note' }, 'N > 0 – rozciąganie. T > 0 – obraca odcinek pręta zgodnie z ruchem wskazówek zegara. M > 0 – rozciąga włókna „spodnie” (po prawej stronie kierunku 1→2). Indeks 1 – początek pręta, 2 – koniec.'));
  }

  // ───────────────────────── Generator ─────────────────────────
  function G() {
    const m = emptyModel();
    const fr = () => ({ type: 'frame', E: toolOpts.E, A: toolOpts.A, I: toolOpts.I, h1: false, h2: false });
    return {
      m,
      node(x, y, sup = null) { const n = { id: m.nextId++, x: clean(x), y: clean(y), sup }; m.nodes.push(n); return n.id; },
      frame(a, b, o = {}) { const e = { id: m.nextId++, n1: a, n2: b, ...fr(), ...o }; m.elements.push(e); return e.id; },
      truss(a, b) { const e = { id: m.nextId++, n1: a, n2: b, type: 'truss', E: toolOpts.tE, A: toolOpts.tA, I: 100, h1: false, h2: false }; m.elements.push(e); return e.id; },
      dist(e, q, dir = 'gy') { if (q) m.elemLoads.push({ id: m.nextId++, elem: e, kind: 'dist', dir, q1: -q, q2: -q, a: 0, b: null }); },
      force(n, Fx, Fy) { if (Fx || Fy) m.nodeLoads.push({ id: m.nextId++, node: n, Fx, Fy, M: 0 }); },
    };
  }
  const int = (v, min = 1) => Math.max(min, Math.round(v));
  const GENERATORS = {
    beamSS: {
      name: 'Belka swobodnie podparta', params: [['L', 'Rozpiętość L [m]', 6], ['q', 'Obciążenie ciągłe q [kN/m]', 10], ['P', 'Siła w środku P [kN]', 0]],
      build(p) { const g = G(); const a = g.node(0, 0, 'pin'), b = g.node(p.L, 0, 'rollerX'); const e = g.frame(a, b); g.dist(e, p.q); if (p.P) g.m.elemLoads.push({ id: g.m.nextId++, elem: e, kind: 'point', a: p.L / 2, Fx: 0, Fy: -p.P, local: false }); return g.m; },
    },
    cantilever: {
      name: 'Wspornik (belka utwierdzona)', params: [['L', 'Długość L [m]', 3], ['P', 'Siła na końcu P [kN]', 10], ['q', 'Obciążenie ciągłe q [kN/m]', 0]],
      build(p) { const g = G(); const a = g.node(0, 0, 'fixed'), b = g.node(p.L, 0); const e = g.frame(a, b); g.dist(e, p.q); g.force(b, 0, -p.P); return g.m; },
    },
    beamFixed: {
      name: 'Belka obustronnie utwierdzona', params: [['L', 'Rozpiętość L [m]', 6], ['q', 'Obciążenie ciągłe q [kN/m]', 10]],
      build(p) { const g = G(); const a = g.node(0, 0, 'fixed'), b = g.node(p.L, 0, 'fixed'); g.dist(g.frame(a, b), p.q); return g.m; },
    },
    beamOverhang: {
      name: 'Belka ze wspornikiem', params: [['L', 'Rozpiętość przęsła L [m]', 6], ['c', 'Wysięg wspornika c [m]', 2], ['q', 'Obciążenie ciągłe q [kN/m]', 10], ['P', 'Siła na końcu wspornika P [kN]', 10]],
      build(p) { const g = G(); const a = g.node(0, 0, 'pin'), b = g.node(p.L, 0, 'rollerX'), c = g.node(p.L + p.c, 0); g.dist(g.frame(a, b), p.q); g.dist(g.frame(b, c), p.q); g.force(c, 0, -p.P); return g.m; },
    },
    beamCont: {
      name: 'Belka ciągła wieloprzęsłowa', params: [['n', 'Liczba przęseł', 3], ['L', 'Rozpiętość przęsła L [m]', 5], ['q', 'Obciążenie ciągłe q [kN/m]', 10]],
      build(p) { const g = G(); const n = int(p.n); let prev = g.node(0, 0, 'pin'); for (let i = 1; i <= n; i++) { const c = g.node(i * p.L, 0, 'rollerX'); g.dist(g.frame(prev, c), p.q); prev = c; } return g.m; },
    },
    gerber: {
      name: 'Belka przegubowa (Gerbera)', params: [['L', 'Rozpiętość przęsła L [m]', 6], ['a', 'Położenie przegubu od podpory [m]', 1.5], ['q', 'Obciążenie ciągłe q [kN/m]', 10]],
      build(p) { const g = G(); const A = g.node(0, 0, 'pin'), B = g.node(p.L, 0, 'rollerX'), H = g.node(p.L + p.a, 0), C = g.node(2 * p.L, 0, 'rollerX'); g.dist(g.frame(A, B), p.q); g.dist(g.frame(B, H, { h2: true }), p.q); g.dist(g.frame(H, C), p.q); return g.m; },
    },
    portal: {
      name: 'Rama portalowa (wielonawowa, wielokondygnacyjna)',
      params: [['nb', 'Liczba naw', 1], ['ns', 'Liczba kondygnacji', 1], ['L', 'Rozpiętość nawy L [m]', 6], ['h', 'Wysokość kondygnacji h [m]', 4], ['q', 'q na ryglach [kN/m]', 15], ['H', 'Siła pozioma na kondygnację H [kN]', 10], ['base', 'Podstawy słupów', 'fixed', [['fixed', 'utwierdzone'], ['pin', 'przegubowe']]]],
      build(p) {
        const g = G(); const nb = int(p.nb), ns = int(p.ns); const id = [];
        for (let j = 0; j <= ns; j++) { id[j] = []; for (let i = 0; i <= nb; i++) id[j][i] = g.node(i * p.L, j * p.h, j === 0 ? p.base : null); }
        for (let j = 1; j <= ns; j++) {
          for (let i = 0; i <= nb; i++) g.frame(id[j - 1][i], id[j][i]);
          for (let i = 0; i < nb; i++) g.dist(g.frame(id[j][i], id[j][i + 1]), p.q);
          g.force(id[j][0], p.H, 0);
        }
        return g.m;
      },
    },
    gable: {
      name: 'Rama dwuspadowa / trójprzegubowa',
      params: [['L', 'Rozpiętość L [m]', 12], ['h', 'Wysokość słupów h [m]', 5], ['f', 'Wyniesienie kalenicy f [m]', 2], ['q', 'q na rzut połaci [kN/m]', 8], ['H', 'Siła pozioma (wiatr) H [kN]', 5], ['type', 'Schemat', 'fixed', [['fixed', 'słupy utwierdzone'], ['pin', 'słupy przegubowe (dwuprzegubowa)'], ['three', 'trójprzegubowa']]]],
      build(p) {
        const g = G(); const base = p.type === 'fixed' ? 'fixed' : 'pin';
        const A = g.node(0, 0, base), B = g.node(0, p.h), C = g.node(p.L / 2, p.h + p.f), D = g.node(p.L, p.h), E = g.node(p.L, 0, base);
        g.frame(A, B); g.dist(g.frame(B, C, { h2: p.type === 'three' }), p.q, 'gyp'); g.dist(g.frame(C, D), p.q, 'gyp'); g.frame(E, D);
        g.force(B, p.H, 0);
        return g.m;
      },
    },
    pratt: {
      name: 'Kratownica Pratta (pasy równoległe)', params: [['L', 'Rozpiętość L [m]', 12], ['h', 'Wysokość h [m]', 2], ['n', 'Liczba przedziałów', 6], ['P', 'Siła w węzłach pasa dolnego P [kN]', 10]],
      build(p) { return parallelTruss(p, 'pratt'); },
    },
    howe: {
      name: 'Kratownica Howe’a (pasy równoległe)', params: [['L', 'Rozpiętość L [m]', 12], ['h', 'Wysokość h [m]', 2], ['n', 'Liczba przedziałów', 6], ['P', 'Siła w węzłach pasa dolnego P [kN]', 10]],
      build(p) { return parallelTruss(p, 'howe'); },
    },
    warren: {
      name: 'Kratownica Warrena (trójkątna)', params: [['L', 'Rozpiętość L [m]', 12], ['h', 'Wysokość h [m]', 2], ['n', 'Liczba przedziałów', 6], ['P', 'Siła w węzłach pasa dolnego P [kN]', 10]],
      build(p) {
        const g = G(); const n = int(p.n), d = p.L / n; const b = [], t = [];
        for (let i = 0; i <= n; i++) b.push(g.node(i * d, 0, i === 0 ? 'pin' : i === n ? 'rollerX' : null));
        for (let i = 0; i < n; i++) t.push(g.node((i + 0.5) * d, p.h));
        for (let i = 0; i < n; i++) { g.truss(b[i], b[i + 1]); g.truss(b[i], t[i]); g.truss(t[i], b[i + 1]); if (i < n - 1) g.truss(t[i], t[i + 1]); }
        for (let i = 1; i < n; i++) g.force(b[i], 0, -p.P);
        return g.m;
      },
    },
    roofTruss: {
      name: 'Kratownica dachowa (dwuspadowa)', params: [['L', 'Rozpiętość L [m]', 12], ['h', 'Wysokość w kalenicy h [m]', 3], ['n', 'Liczba przedziałów (parzysta)', 6], ['P', 'Siła w węzłach pasa górnego P [kN]', 10]],
      build(p) {
        const g = G(); let n = int(p.n, 2); if (n % 2) n++;
        const d = p.L / n; const b = [], t = [];
        for (let i = 0; i <= n; i++) b.push(g.node(i * d, 0, i === 0 ? 'pin' : i === n ? 'rollerX' : null));
        for (let i = 1; i < n; i++) t[i] = g.node(i * d, p.h * (1 - Math.abs(i * d - p.L / 2) / (p.L / 2)));
        t[0] = b[0]; t[n] = b[n];
        for (let i = 0; i < n; i++) { g.truss(b[i], b[i + 1]); g.truss(t[i], t[i + 1]); }
        for (let i = 1; i < n; i++) g.truss(b[i], t[i]);
        for (let i = 1; i < n / 2; i++) g.truss(b[i], t[i + 1]);
        for (let i = n / 2 + 1; i < n; i++) g.truss(b[i], t[i - 1]);
        for (let i = 1; i < n; i++) g.force(t[i], 0, -p.P);
        return g.m;
      },
    },
  };
  function parallelTruss(p, kind) {
    const g = G(); const n = int(p.n), d = p.L / n; const b = [], t = [];
    for (let i = 0; i <= n; i++) b.push(g.node(i * d, 0, i === 0 ? 'pin' : i === n ? 'rollerX' : null));
    for (let i = 0; i <= n; i++) t.push(g.node(i * d, p.h));
    for (let i = 0; i < n; i++) { g.truss(b[i], b[i + 1]); g.truss(t[i], t[i + 1]); }
    for (let i = 0; i <= n; i++) g.truss(b[i], t[i]);
    for (let i = 0; i < n; i++) {
      const left = i < n / 2;
      if ((kind === 'pratt') === left) g.truss(t[i], b[i + 1]); else g.truss(b[i], t[i + 1]);
    }
    for (let i = 1; i < n; i++) g.force(b[i], 0, -p.P);
    return g.m;
  }

  function genValues() {
    const def = GENERATORS[$('#genType').value];
    const p = {};
    for (const prm of def.params) {
      const inp = $(`#gen_${prm[0]}`);
      p[prm[0]] = prm[3] ? inp.value : num(inp.value, prm[2]);
    }
    return p;
  }
  function buildGenParams() {
    const def = GENERATORS[$('#genType').value];
    const box = $('#genParams');
    box.innerHTML = '';
    for (const [key, label, defv, opts] of def.params) {
      const inp = opts
        ? selectEl(opts, defv, () => drawGenPreview())
        : h('input', { type: 'number', step: 'any', value: defv, oninput: () => drawGenPreview() });
      inp.id = `gen_${key}`;
      box.append(row(label, inp));
    }
    drawGenPreview();
  }
  function drawGenPreview() {
    const box = $('#genPreview');
    let c = box.querySelector('canvas');
    if (!c) { c = document.createElement('canvas'); box.append(c); }
    const r = box.getBoundingClientRect();
    const W = r.width || 420, H = r.height || 120, d = window.devicePixelRatio || 1;
    c.width = W * d; c.height = H * d;
    const g = c.getContext('2d');
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, W, H);
    let m;
    try { m = GENERATORS[$('#genType').value].build(genValues()); } catch (e) { return; }
    if (!m.nodes.length) return;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const n of m.nodes) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); }
    const s = Math.min((W - 40) / Math.max(x1 - x0, 1e-3), (H - 30) / Math.max(y1 - y0, 1e-3));
    const ox = W / 2 - (x0 + x1) / 2 * s, oy = H / 2 + (y0 + y1) / 2 * s;
    const P = n => [ox + n.x * s, oy - n.y * s];
    const nm = new Map(m.nodes.map(n => [n.id, n]));
    for (const e of m.elements) {
      const [ax, ay] = P(nm.get(e.n1)), [bx, by] = P(nm.get(e.n2));
      g.strokeStyle = e.type === 'truss' ? '#475569' : '#1f2937'; g.lineWidth = e.type === 'truss' ? 1.5 : 2.6;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
      if (e.h2 || e.h1) { const [hx, hy] = e.h2 ? [bx, by] : [ax, ay]; g.beginPath(); g.arc(hx, hy, 3.5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.5; g.stroke(); }
    }
    for (const n of m.nodes) {
      if (!n.sup) continue;
      const [x, y] = P(n);
      g.fillStyle = '#0f766e';
      if (n.sup === 'fixed') g.fillRect(x - 8, y, 16, 4);
      else { g.beginPath(); g.moveTo(x, y); g.lineTo(x - 6, y + 10); g.lineTo(x + 6, y + 10); g.closePath(); g.fill(); }
    }
  }
  function openGenerator() {
    const sel = $('#genType');
    if (!sel.options.length) for (const [k, v] of Object.entries(GENERATORS)) sel.append(h('option', { value: k }, v.name));
    $('#genDialog').showModal();
    buildGenParams();
  }
  $('#genType').addEventListener('change', buildGenParams);
  $('#genDialog').addEventListener('close', () => {
    if ($('#genDialog').returnValue !== 'ok') return;
    const m = GENERATORS[$('#genType').value].build(genValues());
    pushUndo();
    model = m;
    selection = null;
    afterLoad();
    fitView();
  });

  // ───────────────────────── Pliki ─────────────────────────
  function download(name, href) { const a = h('a', { href, download: name }); document.body.append(a); a.click(); a.remove(); }
  function saveFile() {
    const blob = new Blob([JSON.stringify({ app: 'statyka2d', version: 1, model }, null, 1)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    download('konstrukcja.json', url);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function loadModelData(data) {
    const m = data && data.model ? data.model : data;
    if (!m || !Array.isArray(m.nodes) || !Array.isArray(m.elements)) throw new Error('Nieprawidłowy format pliku.');
    m.nodeLoads = m.nodeLoads || []; m.elemLoads = m.elemLoads || []; m.dims = m.dims || [];
    let mx = 0;
    for (const arr of [m.nodes, m.elements, m.nodeLoads, m.elemLoads, m.dims]) for (const o of arr) mx = Math.max(mx, o.id || 0);
    m.nextId = Math.max(m.nextId || 1, mx + 1);
    return m;
  }
  $('#fileInput').addEventListener('change', ev => {
    const f = ev.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const m = loadModelData(JSON.parse(rd.result));
        pushUndo(); model = m; selection = null; afterLoad(); fitView();
      } catch (e) { alert('Nie udało się wczytać pliku: ' + e.message); }
    };
    rd.readAsText(f);
    ev.target.value = '';
  });
  let flashT = 0;
  function flash(t) { showMsg(t); clearTimeout(flashT); flashT = setTimeout(() => showMsg(results && results.error ? results.error : null), 2500); }

  // ───────────────────────── Pasek górny ─────────────────────────
  function setMode(m) {
    settings.mode = m;
    $$('#viewModes button').forEach(b => b.classList.toggle('active', b.dataset.mode === m));
    if (m !== 'model' && results && results.error) flash(results.error);
    render();
  }
  $$('#viewModes button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('#diagScale').addEventListener('input', e => { settings.diagScale = +e.target.value; render(); });
  $('#chkLoads').addEventListener('change', e => { settings.showLoads = e.target.checked; render(); });
  $('#chkNums').addEventListener('change', e => { settings.showNums = e.target.checked; render(); });
  $('#chkReac').addEventListener('change', e => { settings.showReac = e.target.checked; render(); });
  $('#chkDims').addEventListener('change', e => { settings.autoDims = e.target.checked; if (tool === 'dim') buildToolOptions(); render(); });
  $('#gridStep').addEventListener('change', e => { const v = parseFloat(e.target.value); if (v > 0) settings.grid = v; else e.target.value = settings.grid; render(); });
  $('#chkSnap').addEventListener('change', e => { settings.snap = e.target.checked; });
  $('#btnNew').addEventListener('click', () => {
    if (model.nodes.length && !confirm('Utworzyć nowy, pusty model? (Można cofnąć Ctrl+Z)')) return;
    pushUndo(); model = emptyModel(); selection = null; afterLoad(); fitView(); setTool('frame');
  });
  $('#btnGen').addEventListener('click', openGenerator);
  $('#btnOpen').addEventListener('click', () => $('#fileInput').click());
  $('#btnSave').addEventListener('click', saveFile);
  $('#btnPng').addEventListener('click', () => { draw(); download('konstrukcja.png', cv.toDataURL('image/png')); });
  $('#btnUndo').addEventListener('click', undo);
  $('#btnRedo').addEventListener('click', redo);
  $('#btnFit').addEventListener('click', fitView);
  $$('.tabs button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
  new ResizeObserver(resize).observe(wrap);

  // ───────────────────────── Start ─────────────────────────
  buildTools();
  setTool('select');
  resize();
  let loaded = false;
  try {
    const s = localStorage.getItem('statyka2d.model');
    if (s) { model = loadModelData(JSON.parse(s)); loaded = model.nodes.length > 0; }
  } catch (e) { model = emptyModel(); }
  if (!loaded) model = GENERATORS.portal.build({ nb: 1, ns: 1, L: 6, h: 4, q: 15, H: 10, base: 'fixed' });
  rebuildMaps();
  changed();
  fitView();
  if (!loaded) setMode('M');

  // dostęp do debugowania
  window.statyka = { get model() { return model; }, get results() { return results; }, setMode, fitView, w2s };
})();
