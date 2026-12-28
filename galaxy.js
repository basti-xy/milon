'use strict';

/* =========================================================================
   Milon – Trainings-Galaxy (#/galaxy), v119, Wunsch des Nutzers 28.12.2026: jede Einheit ist ein Stern.
   Ansichten: Jahres-Arme, Spirale, Milchstraße (Nacht) und Sternkarte (Papier).
   Daten: health/galaxy.json (Daten-Repository, training/skripte/galaxy.py, alle 4 Wochen), geladen erst beim Öffnen der Seite.
   units = [Tag seit start, Minute des Tages, Sportart, min, km, Intensität % der Schwelle, Wettkampf].
   Rechenaufwand: Positionen einmal beim Öffnen, danach wird nur gezeichnet, wenn sich etwas bewegt (Finger, Wechsel, Zeitraffer) –
   in Ruhe läuft nichts. Ausnahme vom Druck-Look (Leuchten, eigene Farben) nur auf dieser Seite.
   ========================================================================= */
const GX_PATH = 'health/galaxy.json';
const GX_KEY = 'milon.health.galaxy.v1';
const GX_VIEW_KEY = 'milon.galaxy.view.v1';     // je Gerät: Ansicht und Farben
const GX_TAU = Math.PI * 2;
const GX_SPORTS = ['Schwimmen', 'Rad', 'Laufen', 'Gym', 'Triathlon', 'Sonstiges'];
const GX_NIGHT = ['#5fb0ff', '#6fe09a', '#ff7058', '#b48cff', '#ffd873', '#a9a39a'];
const GX_INK = ['#3d6e8f', '#4e7a45', '#a9443a', '#6a5a8c', '#a57a1e', '#8f877b'];   // wie --sport-* (hell), Canvas kennt keine Variablen
const GX_CALM = ['#86a9e0', '#b4c8ea', '#e8e4de', '#f3cf9f', '#f0a868', '#aeb0c4'];   // locker → hart, zuletzt ohne Intensität
const GX_VIEWS = [
  { id: 'jahre', label: 'Jahres-Arme', text: 'Ein Arm ist ein Jahr: innen Januar, außen Dezember. Jeder Tag ist gleich lang, dichte Stellen sind also volle Phasen.', tilt: 0.36, roll: 0.15, turn: true },
  { id: 'spirale', label: 'Spirale', text: 'Alle Tage hintereinander, die neuesten liegen innen. Jeder Tag ist gleich lang, egal ob innen oder außen.', tilt: 0.36, roll: -0.2, turn: true },
  { id: 'milchstrasse', label: 'Milchstraße', text: 'Eine gerade Zeitachse, rechts oben das Neueste. Je mehr Stunden in einer Woche, desto breiter das Band.', tilt: 0, roll: 0, turn: false },
  { id: 'sternkarte', label: 'Sternkarte', text: 'Der Winkel ist die Uhrzeit. In der Mitte liegen harte Einheiten, außen lockere, ganz am Rand Gym und alles ohne Intensität.', tilt: 0, roll: 0, turn: false },
];
let gxLoading = false, gx = null;   // gx = Zustand der offenen Seite

const gxData = () => { const d = store.get(GX_KEY, null); return d && Array.isArray(d.units) && d.units.length && d.start ? d : null; };
async function loadGalaxy() {
  const c = GHSync.getConfig();
  if (!c || navigator.onLine === false) return false;
  try {
    const r = await GHSync.readFile(c, GX_PATH);
    if (!Array.isArray(r?.data?.units) || r.data.updated === gxData()?.updated && r.data.units.length === gxData()?.units.length) return false;
    return store.set(GX_KEY, r.data) !== false;
  } catch { return false; }
}
function galaxyTileHtml() {
  if (!GHSync.getConfig()) return '';
  return mehrTile('#/galaxy', 'star', 'Galaxy', 'Jede Einheit ein Stern');
}

/* ---------- Positionen ---------- */
/** Fester Zufall, damit jeder Stern immer an derselben Stelle liegt. */
function gxRandom(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
/** Archimedische Spirale mit gleichem Maßstab: Anteil der Strecke (0–1) → [Radius, Winkel]. */
function gxCurve(r0, turn) {
  const N = 1000, len = [0];
  for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot((1 - r0) / N, (r0 + (1 - r0) * i / N) * turn / N));
  return (f) => {
    const w = f * len[N];
    let a = 0, b = N;
    while (a < b) { const m = (a + b) >> 1; if (len[m] < w) a = m + 1; else b = m; }
    return [r0 + (1 - r0) * a / N, turn * a / N];
  };
}
const gxDay = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const gxAt = (r, a, z = 0) => [Math.cos(a) * r, Math.sin(a) * r, z];

/** Alle Sterne mit einer Position je Ansicht (p[0…3]) und die Beschriftungen dazu. */
function gxBuild(d) {
  const t0 = gxDay(d.start), date = (n) => new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + n);
  const dayNo = (dt) => Math.round((dt - t0) / DAY_MS);
  const last = Math.max(1, dayNo(gxDay(d.updated)), d.units[d.units.length - 1][0]);
  const rnd = gxRandom(7), gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) / 1.15;
  // Intensität als Rang innerhalb der eigenen Sportart (0 locker … 1 hart), sonst wäre Schwimmen immer am hellsten; -1 = keine Angabe
  const all = GX_SPORTS.map(() => []);
  for (const u of d.units) if (u[5]) all[u[2]].push(u[5]);
  const rank = all.map((a) => {
    a.sort((x, y) => x - y);
    const m = new Map();
    a.forEach((v, i) => { const e = m.get(v); if (e) e[1] = i; else m.set(v, [i, i]); });
    return a.length > 9 ? m : null;
  });
  const week = {};
  const stars = d.units.map((u) => {
    const e = rank[u[2]]?.get(u[5]), dt = date(u[0]), y = dt.getFullYear(), jan = new Date(y, 0, 1);
    const s = { d: u[0], m: u[1], k: u[2], min: u[3], km: u[4], int: u[5], race: u[6] || '', y,
      f: (dt - jan) / (new Date(y + 1, 0, 1) - jan), q: e ? (e[0] + e[1] + 1) / 2 / all[u[2]].length : -1, g: [gauss(), gauss(), gauss()], p: [] };
    if (s.race) s.q = 1;
    s.r = 1.1 + 1.55 * Math.sqrt(s.min / 60);
    const w = Math.floor(s.d / 7);
    week[w] = (week[w] || 0) + s.min / 60;
    return s;
  });
  const y0 = date(0).getFullYear(), years = Array.from({ length: date(last).getFullYear() - y0 + 1 }, (_, i) => y0 + i);
  const cA = gxCurve(0.17, 3.5), arm = (y, f) => { const [r, a] = cA(f); return [r, a + (y - y0) * GX_TAU / years.length - 1.1]; };
  const cS = gxCurve(0.1, GX_TAU * 0.72 * last / 365), spi = (n) => { const [r, a] = cS(Math.max(0, last - n) / last); return [r, a - 1.2]; };
  const lane = (s, w) => (s.q < 0 ? 0 : 0.5 - s.q) * 0.8 * w + s.g[0] * 0.5 * w;   // quer zum Band: hart auf der einen, locker auf der anderen Seite
  const mX = (n) => -1 + 2 * n / last;
  for (const s of stars) {
    let [r, a] = arm(s.y, s.f);
    s.p.push(gxAt(r - lane(s, 0.085), a + s.g[1] * 0.012 / r, s.g[2] * 0.03));
    [r, a] = spi(s.d);
    s.p.push(gxAt(r - lane(s, 0.085), a + s.g[1] * 0.01 / r, s.g[2] * 0.03));
    s.p.push([mX(s.d), lane(s, 0.05 + 0.0175 * Math.min(18, week[Math.floor(s.d / 7)])), 0]);
    a = GX_TAU * ((s.m ?? 720) + s.g[0] * 6) / 1440 - Math.PI / 2;
    s.p.push(gxAt(s.q < 0 ? 1.02 + s.g[1] * 0.03 : 0.1 + 0.82 * Math.sqrt(1 - s.q) + s.g[1] * 0.012, a));
  }
  const jan = years.slice(1).map((y) => ({ y, d: dayNo(new Date(y, 0, 1)) }));
  const labels = [
    years.map((y, i) => { const [r, a] = arm(y, y === years[years.length - 1] ? Math.max(0.05, stars[stars.length - 1].f) : 1); return { t: String(y), d: i ? jan[i - 1].d : 0, p: gxAt(r + 0.07, a + 0.07), strong: true }; }),
    jan.map((j) => ({ t: `Jan ${j.y}`, d: j.d, p: gxAt(...spi(j.d)) })),
    jan.map((j) => ({ t: `Jan ${j.y}`, d: j.d, p: [mX(j.d), 0.27, 0] })),
    [],
  ];
  return { stars, labels, last, date };
}

/* ---------- Stern-Bilder (einmal gezeichnet, danach nur noch kopiert) ---------- */
let gxSpriteCache = null;
function gxSprites() {
  if (gxSpriteCache) return gxSpriteCache;
  const make = (size, stops, extra) => {
    const c = document.createElement('canvas'), h = size / 2;
    c.width = c.height = size;
    const g = c.getContext('2d'), r = g.createRadialGradient(h, h, 0, h, h, h);
    stops.forEach(([at, col]) => r.addColorStop(at, col));
    g.fillStyle = r; g.fillRect(0, 0, size, size);
    if (extra) extra(g, h);
    return c;
  };
  const star = (c) => make(64, [[0, '#fff'], [0.16, '#fff'], [0.3, c], [0.5, `${c}44`], [1, `${c}00`]]);
  const fog = (c) => make(64, [[0, `${c}50`], [0.5, `${c}16`], [1, `${c}00`]]);
  const sun = make(256, [[0, '#fff'], [0.077, '#fffbe8'], [0.154, '#ffd873cc'], [0.275, '#ffd87333'], [0.55, '#ffd87300']], (g, h) => {
    g.globalCompositeOperation = 'lighter';
    for (const a of [0, Math.PI / 2]) {
      g.save(); g.translate(h, h); g.rotate(a);
      const l = g.createLinearGradient(-h, 0, h, 0);
      l.addColorStop(0, '#ffd87300'); l.addColorStop(0.5, '#ffffffdd'); l.addColorStop(1, '#ffd87300');
      g.fillStyle = l; g.beginPath(); g.moveTo(-h, 0); g.lineTo(0, -3); g.lineTo(h, 0); g.lineTo(0, 3); g.fill(); g.restore();
    }
  });
  gxSpriteCache = { sport: [GX_NIGHT.map(star), GX_NIGHT.map(fog)], calm: [GX_CALM.map(star), GX_CALM.map(fog)], sun };
  return gxSpriteCache;
}

/* ---------- Seite ---------- */
function renderGalaxy() {
  gx = null;
  const d = gxData();
  if (!gxLoading) {
    gxLoading = true;   // einmal pro Sitzung, die Datei ändert sich nur alle 4 Wochen
    loadGalaxy().then((ok) => { if (!gxData()) gxLoading = false; if (ok && currentRoute().name === 'galaxy') renderGalaxy(); });
  }
  const bar = topbar({ backHref: '#/mehr', title: 'Galaxy' });
  if (!d) {
    app.innerHTML = `<div class="page gx-page is-night">${bar}<p class="gx-wait">Die Sterne werden geladen. Bleibt es leer, fehlt <code>health/galaxy.json</code> im Daten-Repository oder die Verbindung.</p></div>`;
    return;
  }
  const saved = store.get(GX_VIEW_KEY, {});
  app.innerHTML = `<div class="page gx-page">
    <canvas class="gx-canvas" role="img" aria-label="Alle Einheiten als Sterne"></canvas>
    <div class="gx-head">${bar}<p class="gx-text"></p></div>
    <div class="gx-card" hidden aria-live="polite"></div>
    <div class="gx-foot">
      <div class="gx-row"><button class="btn btn-sm" data-act="gx-play">Zeitraffer</button><button class="btn btn-sm" data-act="gx-color"></button><span class="gx-key"></span></div>
      <div class="gx-sports" role="group" aria-label="Sportarten">${GX_SPORTS.map((s, i) => `<button data-act="gx-sport" data-v="${i}" aria-pressed="true" aria-label="${s}"><i></i>${{ Triathlon: 'Tri', Sonstiges: 'Rest' }[s] || s}</button>`).join('')}</div>
      <div class="gx-views" role="group" aria-label="Ansicht">${GX_VIEWS.map((v, i) => `<button class="btn btn-sm" data-act="gx-view" data-v="${i}">${v.label}</button>`).join('')}</div>
    </div></div>`;
  const root = app.querySelector('.gx-page'), canvas = root.querySelector('canvas');
  gx = { ...gxBuild(d), updated: d.updated, root, canvas, ctx: canvas.getContext('2d'), fog: document.createElement('canvas'),
    view: Math.max(0, GX_VIEWS.findIndex((v) => v.id === saved.view)), calm: saved.calm !== false, on: GX_SPORTS.map(() => true),
    from: null, k: 1, yaw: 0.4, tilt: 0, roll: 0, zoom: 1, panX: 0, panY: 0, until: Infinity, playing: false, sel: null, raf: 0, last_t: 0 };
  gx.fogCtx = gx.fog.getContext('2d');
  gxShowView(gx.view, false);
  gxPointer(canvas);
  new ResizeObserver(() => { if (gx?.canvas === canvas) gxResize(); }).observe(root);
  const me = gx;
  document.fonts?.ready.then(() => { if (gx === me) gxKick(); });
}
const gxStill = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const gxPaper = () => gx.view === 3;
const gxTurn = () => (gxPaper() ? 0 : GX_VIEWS[gx.view].turn ? gx.yaw : 0);

function gxResize() {
  const g = gx, b = g.root.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (!b.width || !b.height) return;
  g.W = b.width; g.H = b.height; g.dpr = dpr;
  g.canvas.width = Math.round(g.W * dpr); g.canvas.height = Math.round(g.H * dpr);
  g.fog.width = Math.ceil(g.W / 4); g.fog.height = Math.ceil(g.H / 4);   // Nebel in Viertelgröße: sieht gleich aus, kostet 1/16
  gxLayout();
  gxDraw();   // sofort, sonst blitzt die leere Fläche
}
/** Freie Fläche zwischen Kopf und Fuß → Mitte und Maßstab; die Milchstraße liegt entlang der Diagonale dieser Fläche. */
function gxLayout() {
  const g = gx, top = g.root.querySelector('.gx-head').getBoundingClientRect().bottom - g.root.getBoundingClientRect().top + 6;
  const h = Math.max(120, g.root.querySelector('.gx-foot').getBoundingClientRect().top - g.root.getBoundingClientRect().top - 8 - top);
  g.cx = g.W / 2; g.cy = top + h / 2;
  if (g.view === 2) {
    g.bandRoll = -Math.min(1.15, Math.atan2(h * 0.72, g.W * 0.9));
    const c = Math.cos(g.bandRoll), s = -Math.sin(g.bandRoll);
    g.R = Math.min(g.W / 2 / (c + 0.3 * s), h / 2 / (s + 0.3 * c));
  } else {
    const [ew, eh] = [[1.16, 1.14], [1.06, 1.0], null, [1.24, 1.17]][g.view];
    g.R = Math.min(g.W / 2 / ew, h / 2 / eh);
  }
}
function gxShowView(i, animate = true) {
  const g = gx, v = GX_VIEWS[i];
  if (animate && !gxStill()) { g.from = g.stars.map((s) => s.w || s.p[g.view]); g.k = 0; g.fromR = g.R; g.fromCy = g.cy; g.fromYaw = gxTurn(); g.fromTilt = g.tilt; g.fromRoll = g.roll; }
  else { g.from = null; g.k = 1; }
  g.view = i; g.zoom = 1; g.panX = g.panY = 0; g.yaw = 0.4; g.tilt = v.tilt;
  gxSelect(null);
  g.root.classList.toggle('is-night', i !== 3);
  g.root.querySelector('.gx-text').textContent = v.text;
  gxControls();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = i === 3 ? '#eeeae1' : '#07070c';   // applyTheme() setzt es beim Verlassen zurück
  gxResize();
  gxKick();
}
function gxControls() {
  const g = gx, set = (sel, fn) => g.root.querySelectorAll(sel).forEach(fn);
  set('[data-act="gx-view"]', (b, i) => { b.classList.toggle('is-on', i === g.view); b.setAttribute('aria-pressed', i === g.view); });
  set('[data-act="gx-sport"]', (b, i) => { b.setAttribute('aria-pressed', g.on[i]); b.firstChild.style.background = gxPaper() ? GX_INK[i] : g.calm ? '#f3efe6' : GX_NIGHT[i]; });
  const col = g.root.querySelector('[data-act="gx-color"]');
  col.hidden = gxPaper(); col.textContent = g.calm ? 'Sportfarben' : 'Ruhige Farben';
  g.root.querySelector('[data-act="gx-play"]').textContent = g.playing ? 'Stopp' : 'Zeitraffer';
  if (!g.playing) g.root.querySelector('.gx-key').textContent = `Größe: Dauer · ${gxPaper() || !g.calm ? 'Helligkeit: Intensität' : 'kühl: locker · warm: hart'} · Stand ${kfDate(g.updated)}`;
}
function gxSelect(s) {
  const g = gx, el = g.root.querySelector('.gx-card');
  g.sel = s; el.hidden = !s;
  if (!s) return;
  const dur = s.min >= 60 ? `${Math.floor(s.min / 60)}:${pad2(s.min % 60)} h` : `${s.min} min`;
  el.innerHTML = `<b>${esc(s.race || GX_SPORTS[s.k])}</b>${esc(g.date(s.d).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }))}<br>${
    esc([s.min ? dur : 'Dauer unbekannt', s.km ? `${s.km.toLocaleString('de-DE')} km` : '', s.int ? `${s.int} % der Schwelle` : ''].filter(Boolean).join(' · '))}`;
}
function handleGalaxyAction(act, el) {
  const g = gx;
  if (!g) return;
  if (act === 'gx-view') { gxShowView(Number(el.dataset.v)); }
  if (act === 'gx-color') g.calm = !g.calm;
  if (act === 'gx-view' || act === 'gx-color') store.set(GX_VIEW_KEY, { view: GX_VIEWS[g.view].id, calm: g.calm });
  if (act === 'gx-sport') { const i = Number(el.dataset.v); g.on[i] = !g.on[i]; if (g.sel && !g.on[g.sel.k]) gxSelect(null); }
  if (act === 'gx-play') { g.playing = !g.playing; g.until = g.playing ? 0 : Infinity; gxSelect(null); }
  gxControls();
  gxKick();
}

/* ---------- Finger und Maus ---------- */
function gxPointer(c) {
  const pts = new Map();
  let moved = 0, dist = 0;
  const zoom = (f) => { gx.zoom = Math.max(0.6, Math.min(8, gx.zoom * f)); };
  c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); if (!pts.size) moved = 0; pts.set(e.pointerId, [e.clientX, e.clientY]); dist = 0; });
  c.addEventListener('pointermove', (e) => {
    const o = pts.get(e.pointerId), g = gx;
    if (!o || !g) return;
    const dx = e.clientX - o[0], dy = e.clientY - o[1];
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    moved += Math.abs(dx) + Math.abs(dy);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], n = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (dist) zoom(n / dist);
      dist = n; g.panX += dx / 2; g.panY += dy / 2; moved = 99;
    } else if (GX_VIEWS[g.view].turn && g.zoom < 1.6) { g.yaw -= dx * 0.006; g.tilt = Math.max(0, Math.min(1.45, g.tilt - dy * 0.005)); }
    else { g.panX += dx; g.panY += dy; }
    gxKick();
  });
  const up = (e) => {
    const tap = pts.size === 1 && moved < 8 && e.type === 'pointerup', g = gx;
    pts.delete(e.pointerId); dist = 0;
    if (!tap || !g) return;
    const box = c.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
    let best = null, bd = 24;
    for (const s of g.stars) if (s.on) { const n = Math.hypot(s.X - x, s.Y - y) - (s.race ? 8 : 0); if (n < bd) { bd = n; best = s; } }
    gxSelect(best); gxKick();
  };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('wheel', (e) => { e.preventDefault(); if (gx) { zoom(Math.exp(-e.deltaY * 0.0015)); gxKick(); } }, { passive: false });
}

/* ---------- Zeichnen ---------- */
function gxKick() { if (gx && !gx.raf) { const me = gx; me.raf = requestAnimationFrame((t) => { me.raf = 0; if (gx === me && me.canvas.isConnected) gxFrame(t); }); } }
function gxFrame(t) {
  const g = gx, dt = Math.min(50, Math.max(0, t - g.last_t) || 16);
  g.last_t = t;
  let more = false;
  if (g.k < 1) { g.k = Math.min(1, g.k + dt / 1500); more = g.k < 1; if (!more) g.from = null; }
  if (g.playing) {
    g.until += dt / 14000 * g.last;   // ganze Zeit in 14 s
    if (g.until >= g.last) { g.until = Infinity; g.playing = false; gxControls(); }
    else { g.root.querySelector('.gx-key').textContent = g.date(Math.floor(g.until)).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }); more = true; }
  }
  gxDraw();
  if (more) gxKick();
}
function gxDraw() {
  const g = gx, x = g.ctx, paper = gxPaper(), e = g.k < 1 ? g.k * g.k * (3 - 2 * g.k) : 1, mix = (a, b) => (g.from ? a + (b - a) * e : b);
  const R = mix(g.fromR, g.R) * g.zoom, cx = g.cx + g.panX, cy = mix(g.fromCy, g.cy) + g.panY;
  const yaw = mix(g.fromYaw, gxTurn()), tilt = mix(g.fromTilt, g.tilt), roll = mix(g.fromRoll, g.view === 2 ? g.bandRoll : GX_VIEWS[g.view].roll);
  if (!g.from) g.roll = roll;
  const Cy = Math.cos(yaw), Sy = Math.sin(yaw), Ct = Math.cos(tilt), St = Math.sin(tilt), Cr = Math.cos(roll), Sr = Math.sin(roll);
  const proj = (p) => {
    const X = p[0] * Cy - p[1] * Sy, Y = p[0] * Sy + p[1] * Cy, y = Y * Ct - p[2] * St, f = 2.6 / (2.6 - Y * St - p[2] * Ct);
    return [cx + (X * Cr - y * Sr) * f * R, cy + (X * Sr + y * Cr) * f * R, f];
  };
  x.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  x.clearRect(0, 0, g.W, g.H);
  const vis = [];
  g.stars.forEach((s, i) => {
    const b = s.p[g.view], a = g.from ? g.from[i] : null;
    s.w = a ? [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] || 0) * e - a[2] * e] : b;
    s.on = g.on[s.k] && s.d <= g.until;
    if (!s.on) return;
    [s.X, s.Y, s.F] = proj(s.w);
    if (s.X > -60 && s.X < g.W + 60 && s.Y > -60 && s.Y < g.H + 60) vis.push(s);
  });
  const u = Math.max(0.75, Math.min(1.5, g.R / 380 * (g.view === 2 ? 0.8 : 1))) * Math.pow(g.zoom, 0.1);
  if (paper) gxChart(x, proj, R, g.k > 0.6 ? (g.k - 0.6) / 0.4 : 0);
  else {
    const sp = gxSprites(), [star, fog] = g.calm ? sp.calm : sp.sport, tone = (s) => (g.calm ? (s.q < 0 ? 5 : Math.min(4, Math.floor(s.q * 5))) : s.k);
    const n = g.fogCtx, fw = [0.17, 0.15, 0.12][g.view] * R / 4, fa = [0.62, 0.6, 0.55][g.view];
    n.globalCompositeOperation = 'source-over'; n.clearRect(0, 0, g.fog.width, g.fog.height); n.globalCompositeOperation = 'lighter';
    for (const s of vis) { const h = Math.sqrt(s.min / 60), w = fw * (0.6 + 0.25 * h); n.globalAlpha = Math.min(1, (0.16 + 0.12 * h) * fa); n.drawImage(fog[tone(s)], s.X / 4 - w / 2, s.Y / 4 - w / 2, w, w); }
    x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.85; x.imageSmoothingQuality = 'high';
    x.drawImage(g.fog, 0, 0, g.fog.width * 4, g.fog.height * 4);
    for (const s of vis) {
      if (s.race) { const w = (g.calm ? 36 : 44) * u + s.r * u * s.F * 7; x.globalAlpha = 1; x.drawImage(sp.sun, s.X - w / 2, s.Y - w / 2, w, w); continue; }
      const q = s.q < 0 ? 0.4 : s.q, w = s.r * u * s.F * 5.4;
      x.globalAlpha = (0.2 + 0.8 * q * q) * 0.9; x.drawImage(star[tone(s)], s.X - w / 2, s.Y - w / 2, w, w);
    }
  }
  if (paper) {
    x.globalCompositeOperation = 'multiply';
    for (const s of vis) {
      const r = s.r * u * s.F;
      x.fillStyle = GX_INK[s.race ? 4 : s.k]; x.globalAlpha = s.race ? 1 : 0.3 + 0.6 * (s.q < 0 ? 0.4 : s.q);
      x.beginPath();
      if (s.race) for (let j = 0; j < 10; j++) { const a = j * Math.PI / 5 - Math.PI / 2, h = (j % 2 ? 0.42 : 1) * (r + 5); x.lineTo(s.X + Math.cos(a) * h, s.Y + Math.sin(a) * h); }
      else x.arc(s.X, s.Y, r, 0, GX_TAU);
      x.fill();
    }
  }
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  if (g.k > 0.6) {
    x.globalAlpha = (g.k - 0.6) / 0.4; x.textAlign = 'center'; x.lineJoin = 'round'; x.lineWidth = 4; x.strokeStyle = '#07070ccc';
    for (const l of g.labels[g.view]) {
      if (l.d > g.until) continue;
      const p = proj(l.p);
      x.font = `${l.strong ? '600 14px' : '500 13px'} "IBM Plex Sans", sans-serif`; x.fillStyle = l.strong ? '#f3efe6' : '#f3efe6d0';
      const half = x.measureText(l.t).width / 2 + 6, X = g.zoom > 1 ? p[0] : Math.max(half, Math.min(g.W - half, p[0]));
      x.strokeText(l.t, X, p[1] + 5); x.fillText(l.t, X, p[1] + 5);
    }
    x.globalAlpha = 1;
  }
  if (g.sel?.on) {
    const s = g.sel, el = g.root.querySelector('.gx-card');
    x.strokeStyle = paper ? '#1e1c19' : '#fff'; x.lineWidth = 1.5; x.beginPath(); x.arc(s.X, s.Y, 15, 0, GX_TAU); x.stroke();
    el.style.left = `${Math.max(8, Math.min(g.W - el.offsetWidth - 8, s.X - el.offsetWidth / 2))}px`;
    el.style.top = `${Math.max(8, Math.min(g.H - el.offsetHeight - 8, s.Y > g.cy ? s.Y - el.offsetHeight - 24 : s.Y + 24))}px`;
  }
}
/** Zifferblatt der Sternkarte: 24 Stunden, 0 Uhr oben. */
function gxChart(x, proj, R, al) {
  if (!al) return;
  const c = proj([0, 0, 0]);
  x.strokeStyle = '#1e1c19'; x.fillStyle = '#1e1c19'; x.textAlign = 'center'; x.font = '14px Newsreader, serif';
  for (const [r, w] of [[0.1, 0.5], [0.51, 0.5], [0.92, 1.2], [1.08, 1.2]]) { x.globalAlpha = al * (w > 1 ? 0.8 : 0.35); x.lineWidth = w; x.beginPath(); x.arc(c[0], c[1], r * R, 0, GX_TAU); x.stroke(); }
  for (let h = 0; h < 24; h++) {
    const a = GX_TAU * h / 24 - Math.PI / 2, i = h % 6 ? 0.92 : 0.1, A = proj(gxAt(i, a)), B = proj(gxAt(1.08, a));
    x.globalAlpha = al * 0.35; x.lineWidth = 0.7; x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.stroke();
    if (h % 3 === 0) { x.globalAlpha = al; x.fillText(h % 6 ? `${h}` : `${h}${h % 12 ? '' : ' Uhr'}`, B[0] + Math.cos(a) * 14, B[1] + Math.sin(a) * 13 + 5); }
  }
  x.globalAlpha = 1;
}
