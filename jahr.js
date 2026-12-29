'use strict';

/* =========================================================================
   Milon – Fortschritt → Jahr (#/jahr), v121, Wunsch des Nutzers 28./29.12.2026: Jahres-Heatmap rund um Zuhause, längste Einheiten,
   Wettkämpfe, Bestzeiten, Sportarten, Stunden pro Monat. Ersetzt die frühere Jahresübersicht unten in der Statistik.
   Daten (Daten-Repository): health/stats.json → years/days (wie Statistik), health/jahr-JJJJ.json (Strecken, training/skripte/strecken.py),
   health/jahr-karte.json (Straßen, Grenzen, Orte) – die beiden letzten erst beim Öffnen der Seite, Gerätespeicher wie bei der Radkarte.
   Linien: ganze Zahlen in 5-m-Schritten, Nullpunkt Zuhause (steht nur in den Daten). Gezeichnet wird nur bei Bewegung.
   Farbverlauf der Heatmap = eigene Farben, Ausnahme vom gedämpften Design nur auf dieser Karte.
   ========================================================================= */
const JR_SPORTS = [['bike', 'Radfahrt', 'Rad'], ['run', 'Lauf', 'Laufen'], ['swim', 'Schwimmen', 'Schwimmen']];
const JR_RAMP = {   // selten → oft (Anteil, RGB)
  light: [[0, [222, 164, 76]], [0.3, [196, 96, 48]], [0.65, [150, 38, 40]], [1, [52, 14, 24]]],
  dark: [[0, [120, 52, 30]], [0.3, [190, 84, 44]], [0.65, [236, 160, 72]], [1, [255, 246, 214]]],
};
const JR_GAP = 700;            // Lücke im GPS ab ca. 3,5 km nicht als Strich zeichnen (5-m-Schritte)
let jrYear = null, jrSport = 'all', jrHot = null, jrHotText = '';
let jrV = null, jrHome = null, jrRaf = 0;   // Ausschnitt: Mitte x/y und Pixel je 5 m
let jrMap = null;              // Hintergrund { roads, minor, land, places }
const jrTracks = new Map();    // Jahr → { n, tr }
const jrText = new Map();      // Schlüssel → geladener Text (nur bei Änderung neu zeichnen)
let jrLoading = null, jrStatus = '';   // Jahr, das gerade geladen wird; Text statt Karte
const jrOff = document.createElement('canvas');

/* ---------- Daten ---------- */
function jrDec(p) {
  const o = [];
  let i = 0, x = 0, y = 0;
  const next = () => {
    let s = 0, r = 0, b;
    do { b = p.charCodeAt(i++) - 63; r += (b & 31) * 2 ** s; s += 5; } while (b >= 32);
    return r % 2 ? -(r + 1) / 2 : r / 2;
  };
  while (i < p.length) { x += next(); y += next(); o.push(x, y); }
  const a = Float32Array.from(o);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let j = 0; j < a.length; j += 2) {
    x0 = Math.min(x0, a[j]); x1 = Math.max(x1, a[j]);
    y0 = Math.min(y0, a[j + 1]); y1 = Math.max(y1, a[j + 1]);
  }
  return { a, x0, x1, y0, y1 };
}
/** Geladene Datei übernehmen; true = neu oder geändert. */
function jrTake(key, d) {
  if (!d) return false;
  const text = JSON.stringify(d);
  if (jrText.get(key) === text) return false;
  if (key === 'karte') {
    if (!d.roads || !Array.isArray(d.land)) return false;
    jrMap = { roads: (d.roads.p || []).map(jrDec), minor: (d.roads.t || []).map(jrDec), land: d.land.map(jrDec), places: (d.places || []).slice().sort((a, b) => a[3] - b[3]) };
  } else {
    if (!Array.isArray(d.tr)) return false;
    jrTracks.set(key, d.tr.map((t) => ({ id: t.id, d: t.d, s: t.s, km: t.km, h: t.h, g: Object.assign(jrDec(t.p), { gps: true }) })));
  }
  jrText.set(key, text);
  return true;
}
/** Strecken eines Jahres und Hintergrund: erst aus dem Gerätespeicher, dann vom Server (lädt nur Geändertes). */
async function jrLoad(year) {
  if (jrLoading === year) return;
  jrLoading = year;
  try { await jrLoadFiles(year); } finally { if (jrLoading === year) jrLoading = null; }
}
async function jrLoadFiles(year) {
  const files = [['karte', 'health/jahr-karte.json'], [String(year), `health/jahr-${year}.json`]];
  const show = () => { if (currentRoute().name === 'jahr' && String(jrYear) === String(year)) renderJahr({ load: false }); };
  let changed = false;
  for (const [k] of files) if (!jrText.has(k) && jrTake(k, await rkCacheGet(`jahr-${k}`))) changed = true;
  if (changed) show();
  const c = GHSync.getConfig();
  if (!c || navigator.onLine === false) {
    if (!jrTracks.has(String(year))) { jrStatus = 'Offline, noch keine Strecken gespeichert.'; show(); }
    return;
  }
  changed = false;
  try {
    const got = await Promise.all(files.map(([, path]) => GHSync.readFile(c, path)));
    for (let i = 0; i < files.length; i++) {
      if (!jrTake(files[i][0], got[i]?.data)) continue;
      changed = true;
      await rkCachePut(`jahr-${files[i][0]}`, got[i].data);
    }
    jrStatus = 'Für dieses Jahr gibt es keine Strecken.';
  } catch (e) { jrStatus = `Strecken nicht geladen: ${e.message || e}`; }
  if (changed || !jrTracks.has(String(year))) show();
}
const jrCur = () => jrTracks.get(String(jrYear)) || [];

/* ---------- Zeichnen ---------- */
const jrEl = (id) => document.getElementById(id);
const jrCss = (n) => getComputedStyle(document.body).getPropertyValue(`--${n}`).trim();
function jrPrep(c) {
  const r = c.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.lineJoin = g.lineCap = 'round';
  return [g, w, h, d];
}
/** Linie in den Pfad legen; Punkte unter `tol` Pixel Abstand entfallen. false = außerhalb. */
function jrLine(g, l, v, w, h, tol) {
  if ((l.x1 - v.x) * v.s < -w / 2 || (l.x0 - v.x) * v.s > w / 2 || (l.y1 - v.y) * v.s < -h / 2 || (l.y0 - v.y) * v.s > h / 2) return false;
  const a = l.a, n = a.length, X = w / 2 - v.x * v.s, Y = h / 2 + v.y * v.s;
  let px = a[0] * v.s + X, py = Y - a[1] * v.s;
  g.moveTo(px, py);
  for (let i = 2; i < n; i += 2) {
    const x = a[i] * v.s + X, y = Y - a[i + 1] * v.s;
    if (l.gps && Math.abs(a[i] - a[i - 2]) + Math.abs(a[i + 1] - a[i - 1]) > JR_GAP) { g.moveTo(x, y); px = x; py = y; continue; }
    if (i < n - 2 && Math.abs(x - px) < tol && Math.abs(y - py) < tol) continue;
    g.lineTo(x, y); px = x; py = y;
  }
  return true;
}
function jrBase(g, v, w, h, d) {
  if (!jrMap) return;
  const s = v.s / d;   // Bildpunkte je 5 m
  const paint = (lines, color, alpha) => {
    g.strokeStyle = jrCss(color); g.globalAlpha = alpha; g.beginPath();
    for (const l of lines) jrLine(g, l, v, w, h, d);
    g.stroke();
  };
  g.lineWidth = d * 0.8;
  if (s < 0.06) paint(jrMap.land, 'line', 1);
  if (s > 0.004) paint(jrMap.roads, 'line', Math.min(1, s / 0.02));
  if (s > 0.03) paint(jrMap.minor, 'hair', 1);
  g.globalAlpha = 1;
}
function jrLabels(g, v, w, h, d) {
  if (!jrMap) return;
  const s = v.s / d, max = s > 0.03 ? 3 : s > 0.012 ? 2 : s > 0.004 ? 1 : 0, used = [];
  g.font = `500 ${12.5 * d}px "IBM Plex Sans", sans-serif`; g.textBaseline = 'middle';
  for (const [n, x, y, r] of jrMap.places) {
    if (r > max) continue;
    const X = (x - v.x) * v.s + w / 2, Y = h / 2 - (y - v.y) * v.s, t = g.measureText(n).width;
    if (X < 6 * d || Y < 10 * d || X + t + 10 * d > w || Y > h - 10 * d) continue;
    if (used.some((u) => Math.abs(u[1] - Y) < 17 * d && X < u[0] + u[2] + 14 * d && u[0] < X + t + 14 * d)) continue;
    used.push([X, Y, t]);
    g.strokeStyle = jrCss('tile'); g.lineWidth = 4 * d; g.strokeText(n, X + 7 * d, Y);
    g.fillStyle = jrCss('ink'); g.fillText(n, X + 7 * d, Y);
    g.beginPath(); g.arc(X, Y, 2 * d, 0, 7); g.fill();
  }
}
/** Farbtabelle: Deckkraft 0–255 (= wie oft) → Farbe. */
function jrLut() {
  const R = JR_RAMP[document.body.classList.contains('is-dark') ? 'dark' : 'light'], o = new Uint8ClampedArray(1024);
  for (let i = 1; i < 256; i++) {
    const q = Math.log10(1 + (i / 255) * 9);
    let k = 0;
    while (k < R.length - 2 && q > R[k + 1][0]) k++;
    const [a, A] = R[k], [b, B] = R[k + 1], u = (q - a) / (b - a);
    for (let c = 0; c < 3; c++) o[i * 4 + c] = A[c] + (B[c] - A[c]) * u;
    o[i * 4 + 3] = Math.min(255, (i * 255) / 20);
  }
  return o;
}
function jrHeat(g, trs, v, w, h, d) {
  jrOff.width = w; jrOff.height = h;
  const o = jrOff.getContext('2d', { willReadFrequently: true });
  o.lineJoin = o.lineCap = 'round'; o.lineWidth = 1.7 * d; o.strokeStyle = '#000'; o.globalAlpha = 0.085;
  for (const t of trs) { o.beginPath(); if (jrLine(o, t.g, v, w, h, 0.8 * d)) o.stroke(); }
  const im = o.getImageData(0, 0, w, h), p = im.data, L = jrLut();
  for (let i = 3; i < p.length; i += 4) {
    if (!p[i]) continue;
    const j = p[i] * 4;
    p[i - 3] = L[j]; p[i - 2] = L[j + 1]; p[i - 1] = L[j + 2]; p[i] = L[j + 3];
  }
  o.putImageData(im, 0, 0);
  g.drawImage(jrOff, 0, 0);
}
function jrDraw() {
  const c = jrEl('jr-map');
  if (!c || !jrV) return;
  const [g, w, h, d] = jrPrep(c);
  if (!w || !h) return;
  const v = { x: jrV.x, y: jrV.y, s: jrV.s * d };
  jrBase(g, v, w, h, d);
  jrHeat(g, jrCur().filter((t) => jrSport === 'all' || t.s === jrSport), v, w, h, d);
  if (jrHot) {
    for (const [lw, color] of [[7, 'tile'], [3.2, 'sport-swim']]) {
      g.strokeStyle = jrCss(color); g.lineWidth = lw * d;
      for (const t of jrHot) { g.beginPath(); jrLine(g, t.g, v, w, h, 0.8 * d); g.stroke(); }
    }
  }
  jrLabels(g, v, w, h, d);
  jrEl('jr-home').hidden = Math.hypot(jrV.x - jrHome.x, jrV.y - jrHome.y) * jrV.s < 30 && Math.abs(Math.log(jrV.s / jrHome.s)) < 0.15;
}
const jrRedraw = () => { cancelAnimationFrame(jrRaf); jrRaf = requestAnimationFrame(jrDraw); };
/** Eine einzelne Strecke formatfüllend (Am längsten), Punkt = Start. */
function jrRoute(c, trs, color) {
  const [g, w, h, d] = jrPrep(c);
  if (!w) return;
  const f = jrFit(trs, w, h, 6 * d);
  g.strokeStyle = jrCss(color); g.lineWidth = 2.6 * d;
  for (const t of trs) { g.beginPath(); jrLine(g, t.g, f, w, h, 0.5 * d); g.stroke(); }
  const a = trs[0].g.a;
  g.fillStyle = jrCss('ink'); g.beginPath(); g.arc(w / 2 + (a[0] - f.x) * f.s, h / 2 - (a[1] - f.y) * f.s, 4 * d, 0, 7); g.fill();
}
/** Schwimmen: ein Strich je 100 m. */
function jrDashes(c, km) {
  const [g, w, , d] = jrPrep(c), n = Math.round(km * 10), k = Math.ceil(Math.sqrt(n)), cw = w / k;
  g.strokeStyle = jrCss('sport-swim'); g.lineWidth = 2.4 * d;
  for (let i = 0; i < n; i++) {
    const x = (i % k) * cw, y = (Math.floor(i / k) + 0.5) * cw;
    g.beginPath(); g.moveTo(x + cw * 0.16, y); g.lineTo(x + cw * 0.84, y); g.stroke();
  }
}
function jrDrawAll() {
  if (!document.querySelector('.page-jahr')) return;
  jrDraw();
  const ramp = jrEl('jr-ramp');
  if (ramp) { const L = jrLut(), q = []; for (let i = 20; i < 256; i += 20) q.push(`rgb(${L[i * 4]},${L[i * 4 + 1]},${L[i * 4 + 2]})`); ramp.style.background = `linear-gradient(90deg,${q})`; }
  document.querySelectorAll('[data-jr-long]').forEach((c) => {
    if (c.dataset.jrLong === 'swim') jrDashes(c, Number(c.dataset.km));
    else jrRoute(c, jrCur().filter((t) => t.id === c.dataset.id), `sport-${c.dataset.jrLong}`);
  });
}

/* ---------- Ausschnitt ---------- */
function jrFit(ts, w, h, pad) {
  let a = Infinity, b = -Infinity, c = Infinity, e = -Infinity;
  for (const { g } of ts) { a = Math.min(a, g.x0); b = Math.max(b, g.x1); c = Math.min(c, g.y0); e = Math.max(e, g.y1); }
  return { x: (a + b) / 2, y: (c + e) / 2, s: Math.min((w - 2 * pad) / (b - a || 1), (h - 2 * pad) / (e - c || 1), 1) };
}
/** Startausschnitt um Zuhause: gut 70 % aller Punkte der Einheiten, die dort starten. */
function jrHomeView() {
  const c = jrEl('jr-map'), r = [];
  for (const t of jrCur()) if (t.h) for (let i = 0; i < t.g.a.length; i += 8) r.push(Math.hypot(t.g.a[i], t.g.a[i + 1]));
  r.sort((x, y) => x - y);
  return { x: 0, y: 0, s: Math.min(c.clientWidth, c.clientHeight) / 2 / (r[Math.floor(r.length * 0.72)] || 3000) };
}
const jrCalm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function jrFly(to) {
  cancelAnimationFrame(jrRaf);
  if (jrCalm()) { jrV = { ...to }; jrDraw(); return; }
  const a = { ...jrV }, t0 = performance.now(), far = Math.hypot(to.x - a.x, to.y - a.y);
  const l0 = Math.log(a.s), l1 = Math.log(to.s), lm = Math.log(Math.min(a.s, to.s, far ? jrEl('jr-map').clientWidth * 0.8 / far : 9));
  const step = (t) => {
    if (!jrEl('jr-map')) return;   // Seite verlassen
    const k = Math.min(1, Math.max(0, (t - t0) / 1100)), e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
    const l = l0 + (l1 - l0) * e;
    jrV = k < 1 ? { s: Math.exp(l + (Math.min(lm, l) - l) * 4 * e * (1 - e)), x: a.x + (to.x - a.x) * e, y: a.y + (to.y - a.y) * e } : { ...to };
    jrDraw();
    if (k < 1) jrRaf = requestAnimationFrame(step);
  };
  jrRaf = requestAnimationFrame(step);
}
function jrZoomAt(k, px, py) {
  const c = jrEl('jr-map'), X = px - c.clientWidth / 2, Y = c.clientHeight / 2 - py, s = Math.max(0.0004, Math.min(0.6, jrV.s * k));
  jrV = { x: jrV.x + X / jrV.s - X / s, y: jrV.y + Y / jrV.s - Y / s, s };
  jrRedraw();
}
/** Ein Finger seitlich und Maus verschieben, zwei Finger verschieben und zoomen; senkrecht scrollt ein Finger die Seite. */
function jrBind(c) {
  const P = new Map();
  c.onpointerdown = (e) => { P.set(e.pointerId, [e.clientX, e.clientY]); c.setPointerCapture(e.pointerId); cancelAnimationFrame(jrRaf); };
  c.onpointermove = (e) => {
    const o = P.get(e.pointerId);
    if (!o) return;
    const n = [e.clientX, e.clientY];
    if (P.size === 1) {
      jrV.x -= (n[0] - o[0]) / jrV.s;
      if (e.pointerType === 'mouse') jrV.y += (n[1] - o[1]) / jrV.s;
      jrRedraw();
    } else {
      const q = [...P].find(([i]) => i !== e.pointerId)[1], r = c.getBoundingClientRect();
      jrV.x -= (n[0] - o[0]) / 2 / jrV.s; jrV.y += (n[1] - o[1]) / 2 / jrV.s;
      jrZoomAt(Math.hypot(n[0] - q[0], n[1] - q[1]) / (Math.hypot(o[0] - q[0], o[1] - q[1]) || 1), (n[0] + q[0]) / 2 - r.left, (n[1] + q[1]) / 2 - r.top);
    }
    P.set(e.pointerId, n);
  };
  c.onpointerup = c.onpointercancel = (e) => P.delete(e.pointerId);
  c.ontouchmove = (e) => { if (e.touches.length > 1) e.preventDefault(); };
  c.onwheel = (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const r = c.getBoundingClientRect();
    jrZoomAt(Math.exp(-e.deltaY / 200), e.clientX - r.left, e.clientY - r.top);
  };
}

/* ---------- Seite ---------- */
const jrDay = (d) => `${d.slice(8)}.${d.slice(5, 7)}.`;
/** Nur eigene Namen zeigen, keine automatischen der Uhr oder von Strava. */
const jrOwnName = (n) => (n && !/^(Morning|Afternoon|Evening|Lunch|Night|Laufen|Schwimmbad)/.test(n) ? n : '');
const jrBtn = (ids, inner) => (ids.length ? `<button type="button" data-act="jr-show" data-ids="${esc(ids.join(' '))}">${inner}</button>` : `<div>${inner}</div>`);

function jrLongHtml(y) {
  const have = new Set(jrCur().map((t) => t.id));
  return JR_SPORTS.map(([k, label]) => {
    const l = y.longest?.[k];
    if (!l) return '';
    const pic = k === 'swim' || have.has(l.tid), name = jrOwnName(l.name);
    return `<div class="jr-long-${k}">${pic ? `<canvas data-jr-long="${k}" data-km="${l.km}" data-id="${esc(l.tid || '')}" aria-hidden="true"></canvas>` : ''}
      <div><div class="jr-l">${label}</div><div class="jr-v">${stFmt(l.km, 1)}<small> km</small></div>
      <div class="jr-m">${jrDay(l.date)} · ${fmtHM(l.h)} h</div>
      ${k === 'bike' && l.elev ? `<div class="jr-m">+${stFmt(l.elev)} m</div>` : ''}${name ? `<p>${esc(name)}</p>` : ''}
      ${k === 'swim' ? '<p>Ein Strich = 100 m</p>' : l.tid ? '' : '<p>Keine GPS-Strecke vorhanden</p>'}</div></div>`;
  }).join('');
}
function jrRacesHtml(y) {
  const have = new Set(jrCur().map((t) => t.id));
  return (y.races || []).map((r) => {
    const own = (p) => r.time && p.endsWith(` ${r.time}`);   // Bestzeit ist die Rennzeit selbst → Zeit nicht doppelt nennen
    return `<li>${jrBtn((r.tids || []).filter((i) => have.has(i)), `<span class="jr-n">${esc(r.name)}</span>
      <span class="jr-t${(r.prs || []).some(own) ? ' is-pr' : ''}">${esc(r.time || '')}</span>
      <span class="jr-s jr-m"><span>${jrDay(r.date)}</span>${(r.places || []).map((p) => `<span>${esc(p)}</span>`).join('')}
      ${r.prs?.length ? `<span class="jr-badge">Bestzeit ${esc(r.prs.map((p) => (own(p) ? p.replace(/ [\d:]+$/, '') : p)).join(', '))}</span>` : ''}</span>`)}</li>`;
  }).join('');
}
function jrBestHtml(y) {
  const have = new Set(jrCur().map((t) => t.id));
  return (y.best || []).map((b) => `<li>${jrBtn(have.has(b.tid) ? [b.tid] : [], `<span class="jr-n">${b.unit === 'W' ? 'Rad ' : ''}${esc(b.item)}</span>
    <span class="jr-m">${jrDay(b.date)}</span><span class="jr-t is-pr">${esc(String(b.value))}${b.unit === 'W' ? ' W' : ''}</span>`)}</li>`).join('');
}
function jrMonthsHtml(d, y) {
  const mon = Array.from({ length: 12 }, () => [0, 0, 0, 0]);
  d.days.dates.forEach((k, i) => {
    if (k.slice(0, 4) === String(y.year)) ['bike', 'run', 'swim', 'other'].forEach((s, j) => { mon[Number(k.slice(5, 7)) - 1][j] += d.days[`${s}_h`]?.[i] || 0; });
  });
  const sum = (m) => m.reduce((a, b) => a + b, 0), max = Math.max(1, ...mon.map(sum));
  return mon.map((m, i) => `<div class="jr-mb"><b>${ST_MON[i]}</b><div>${['s-bike', 's-run', 's-swim', 's-other'].map((c, j) => (m[j] ? `<i class="${c}" style="width:${((m[j] / max) * 100).toFixed(1)}%"></i>` : '')).join('')}</div><span class="jr-m">${stFmt(sum(m))} h</span></div>`).join('');
}

function renderJahr({ load = true } = {}) {
  const d = statsData(), years = (d?.years || []).slice().reverse();
  if (!years.length) {
    app.innerHTML = `<div class="page page-mid">${fsHead('jahr')}
      <section class="card"><p class="small muted">Noch keine Statistik geladen (<code>health/stats.json</code> im Daten-Repository).</p></section></div>`;
    loadStats().then((ok) => { if (ok && currentRoute().name === 'jahr') renderJahr(); });
    return;
  }
  // Anfang Januar ist das neue Jahr noch leer → das letzte mit Einheiten zeigen
  let y = years.find((o) => String(o.year) === String(jrYear));
  if (!y) { y = years.find((o) => o.units > 0) || years[0]; jrYear = String(y.year); jrV = null; }
  const prev = years.find((o) => o.year === y.year - 1), s = y.sports;
  const km = s.swim.km + s.bike.km + s.run.km;
  const tr = jrCur();
  const seg = (items, cur, act, label) => `<div class="seg st-seg" role="group" aria-label="${label}">${items.map(([id, l]) => `<button type="button" class="${String(id) === String(cur) ? 'is-on' : ''}" aria-pressed="${String(id) === String(cur)}" data-act="${act}" data-v="${esc(String(id))}">${esc(l)}</button>`).join('')}</div>`;
  const map = tr.length ? `<div class="jr-map"><canvas id="jr-map" role="img" aria-label="Heatmap ${y.year} rund um Zuhause"></canvas>
      <button type="button" class="jr-home" id="jr-home" data-act="jr-home" hidden>Zuhause</button>
      <div class="jr-zoom"><button type="button" data-act="jr-zoom" data-v="1.6" aria-label="Näher">+</button><button type="button" data-act="jr-zoom" data-v="0.625" aria-label="Weiter weg">−</button></div></div>
    <div class="jr-scale"><span>einmal</span><i id="jr-ramp"></i><span>oft gefahren oder gelaufen</span></div>
    <p class="small muted jr-hint">Mit zwei Fingern verschieben und zoomen. Wettkampf oder Bestzeit antippen, dann springt die Karte zur Strecke.</p>`
    : y.karte ? `<div class="jr-map is-empty"><p class="small muted">${esc(jrStatus || 'Strecken werden geladen …')}</p></div>` : '';
  const long = jrLongHtml(y), races = jrRacesHtml(y), best = jrBestHtml(y);
  const cell = (l, v, m = '') => `<div><div class="jr-l">${l}</div><div class="jr-v">${v}</div>${m ? `<div class="jr-m">${m}</div>` : ''}</div>`;
  app.innerHTML = `<div class="page page-mid page-jahr">
    ${fsHead('jahr')}
    <div class="jr-bar">${seg(years.map((o) => [o.year, String(o.year)]).reverse(), y.year, 'jr-year', 'Jahr')}
      ${tr.length ? seg([['all', 'Alle'], ['b', 'Rad'], ['r', 'Laufen']], jrSport, 'jr-sport', 'Sportart auf der Karte') : ''}</div>
    <div class="jr-top jr-m"><span>${y.complete ? 'Ganzes Jahr' : `Stand ${jrDay(d.updated)}`}</span><b id="jr-lab">${esc(jrHotText)}</b></div>
    ${map}
    <div class="jr-big">${km >= 1 ? `${stFmt(km)}<small>km</small>` : `${stFmt(y.hours)}<small>Stunden</small>`}</div>
    <div class="jr-trio jr-m"><span>${stFmt(y.units)} Einheiten</span>${km >= 1 ? `<span>${stFmt(y.hours)} Stunden</span>` : ''}${y.elev_m ? `<span>+${stFmt(y.elev_m)} m</span>` : ''}</div>
    ${long ? `<h2>Am längsten</h2><div class="jr-long">${long}</div>` : ''}
    <div class="jr-cols">
      ${races ? `<section><h2>Wettkämpfe</h2><ul class="jr-rows">${races}</ul></section>` : ''}
      ${best ? `<section><h2>Bestzeiten${(y.best || []).some((b) => b.unit === 'W') ? ' und Bestwerte' : ''}</h2><ul class="jr-rows jr-best">${best}</ul></section>` : ''}
      ${km >= 1 ? `<section><h2>Nach Sportart</h2>${JR_SPORTS.map(([k, , label]) => `<div class="jr-sp s-${k}"><div><div class="jr-l">${label}</div><div class="jr-v">${stFmt(s[k].km)}<small> km</small></div></div>
        <div class="jr-m">${s[k].n} Einheiten · ${stFmt(s[k].h)} h${prev && prev.sports[k].km >= 1 ? `<br>${prev.year}: ${stFmt(prev.sports[k].km)} km` : ''}</div></div>`).join('')}</section>` : ''}
      <section><h2>Stunden pro Monat</h2>${jrMonthsHtml(d, y)}${y.other_h ? '<p>Grün Rad, rot Laufen, blau Schwimmen, grau Sonstiges</p>' : '<p>Grün Rad, rot Laufen, blau Schwimmen</p>'}</section>
    </div>
    <h2>Außerdem</h2>
    <div class="jr-more">
      ${y.biggest_week ? cell('Größte Woche', `${stFmt(y.biggest_week.h, 1)} h`, `KW ${Number(y.biggest_week.week.slice(6))}`) : ''}
      ${y.peak_ctl ? cell('Höchste Fitness', stFmt(y.peak_ctl.ctl), jrDay(y.peak_ctl.date)) : ''}
      ${y.tss ? cell('Belastung', stFmt(y.tss), 'TSS im Jahr') : ''}
      ${y.gym_n ? cell('Gym', `${y.gym_n}×`) : ''}${y.dehn_n ? cell('Dehnen', `${y.dehn_n}×`) : ''}
    </div>
    <p class="footnote">Daten ${y.year}: ${esc(y.note || '')}${tr.length ? '<br>Karte: Straßen © OpenStreetMap-Mitwirkende, Grenzen Natural Earth' : ''}</p>
  </div>`;
  const nav = document.querySelector('.fs-nav'), on = nav?.querySelector('.is-on');   // iPhone: gewählter Reiter in Sicht
  if (on) nav.scrollLeft = on.offsetLeft - nav.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2;
  const c = jrEl('jr-map');
  if (c) {
    jrHome = jrHomeView();
    if (!jrV) jrV = { ...jrHome };
    jrBind(c);
  }
  jrDrawAll();
  document.fonts?.ready.then(() => { if (jrEl('jr-map') === c) jrRedraw(); });
  if (load && y.karte) jrLoad(jrYear);
}

function handleJahrAction(act, el) {
  const v = el.dataset.v, c = jrEl('jr-map');
  if (act === 'jr-year') {
    const y = window.scrollY;
    jrYear = v; jrV = null; jrHot = null; jrHotText = ''; jrStatus = '';
    renderJahr();
    window.scrollTo(0, y);
  } else if (!c) return;
  else if (act === 'jr-sport') {
    jrSport = v;
    document.querySelectorAll('[data-act="jr-sport"]').forEach((b) => { b.classList.toggle('is-on', b === el); b.setAttribute('aria-pressed', b === el); });
    jrDraw();
  } else if (act === 'jr-home') {
    jrHot = null; jrHotText = ''; jrEl('jr-lab').textContent = '';
    jrFly(jrHome);
  } else if (act === 'jr-zoom') jrZoomAt(Number(v), c.clientWidth / 2, c.clientHeight / 2);
  else if (act === 'jr-show') {
    const ids = el.dataset.ids.split(' '), ts = jrCur().filter((t) => ids.includes(t.id));
    if (!ts.length) return;
    jrHot = ts;
    jrHotText = `${jrDay(ts[0].d)} · ${[...new Map(ts.map((t) => [t.id, stFmt(t.km, 1)])).values()].join(' + ')} km`;
    jrEl('jr-lab').textContent = jrHotText;
    c.scrollIntoView({ behavior: jrCalm() ? 'auto' : 'smooth', block: 'center' });
    jrFly(jrFit(ts, c.clientWidth, c.clientHeight, 44));
  }
}
/* Neu zeichnen, wenn sich die Breite (Drehen) oder „automatisch dunkel“ ändert */
let jrWidth = window.innerWidth;
window.addEventListener('resize', () => { if (window.innerWidth !== jrWidth) { jrWidth = window.innerWidth; jrDrawAll(); } });
systemDark?.addEventListener?.('change', jrDrawAll);
