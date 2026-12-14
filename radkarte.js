/* Radkarte (v88, Idee des Nutzers 14.12.2026): bewertete Straßen zum Rennradfahren, Heatmap, Notizen.
 * Schritt 2a = nur ansehen. Daten liegen privat im Daten-Repository unter radkarte/ (strassen.json, punkte.json, heatmap.json),
 * erste Befüllung aus seiner Zeichnung (Radkarte.pdf, von Claude auf die Straßen eingerastet). Im Code stehen keine Orte.
 * Farben = genau die Farben seiner Zeichnung (Entscheidung des Nutzers 14.12.2026), Laufen lila und ohne Bewertung.
 * Leaflet 1.9.4 liegt unter vendor/leaflet und wird erst beim Öffnen der Seite geladen. */

const RK_FILES = { strassen: 'radkarte/strassen.json', punkte: 'radkarte/punkte.json', heatmap: 'radkarte/heatmap.json' };
const RK_CACHE = 'milon-radkarte';            // eigener Speicher – der Service Worker löscht nur milon-v…
const RK_KEYS = { ebenen: 'milon.radkarte.ebenen.v1', view: 'milon.radkarte.view.v1', bg: 'milon.radkarte.bg.v1', checked: 'milon.radkarte.checked.v1' };
const RK_REFRESH_MS = 6 * 3600 * 1000;       // höchstens alle 6 h neu bei GitHub nachsehen

// Farben aus der Zeichnung (Radkarte.pdf, Stiftfarben in GoodNotes)
const RK_COL = {
  sehr_gut: '#2eff00', gut: '#b0ff00', naja: '#00a300', viel_los: '#ffff26', unbekannt: '#249cff',
  tt: '#ff59c4', pflaster: '#a33d00', radweg: '#03458f', x: '#ff2921', bergauf: '#ffa612', notiz: '#17d9ff',
  laufen: '#7a00d0', heat_rad: '#d1002f',
};
const RK_NAME = {
  sehr_gut: 'Sehr gut', gut: 'Gut', naja: 'Naja', viel_los: 'Viel los', unbekannt: 'Unbekannt (??)',
  tt: 'TT-tauglich', pflaster: 'Gepflastert', radweg: 'Radweg',
};
const RK_HINT = {
  sehr_gut: '', gut: '', naja: '', viel_los: 'eher meiden, muss aber nicht',
  unbekannt: 'noch nicht gefahren oder nicht mehr gewusst', tt: '', pflaster: 'mit dem Rennrad nicht schön', radweg: '',
};
// Ebenen: id, Titel, Farbe, Strichart für die Legende, an beim ersten Öffnen
const RK_LAYERS = [
  ['sehr_gut', 'Sehr gut', RK_COL.sehr_gut, 'line', true],
  ['gut', 'Gut', RK_COL.gut, 'line', true],
  ['naja', 'Naja', RK_COL.naja, 'line', true],
  ['viel_los', 'Viel los', RK_COL.viel_los, 'line', true],
  ['unbekannt', 'Unbekannt (??)', RK_COL.unbekannt, 'line', true],
  ['tt', 'TT', RK_COL.tt, 'dash', true],
  ['pflaster', 'Gepflastert', RK_COL.pflaster, 'thick', true],
  ['radweg', 'Radweg', RK_COL.radweg, 'thick', true],
  ['x', 'Meiden (X)', RK_COL.x, 'x', true],
  ['bergauf', 'Bergauf', RK_COL.bergauf, 'line', true],
  ['notizen', 'Notizen', RK_COL.notiz, 'line', true],
  ['unsicher', 'Unsicher zugeordnet', '#888888', 'dash', false],
  ['laufen', 'Laufstrecken', RK_COL.laufen, 'dot', false],
  ['heat_rad', 'Heatmap Rad', RK_COL.heat_rad, 'heat', false],
  ['heat_lauf', 'Heatmap Laufen', RK_COL.laufen, 'heat', false],
];
const RK_QUAL = ['unbekannt', 'viel_los', 'naja', 'gut', 'sehr_gut'];   // Zeichenreihenfolge: gute Straßen oben

let rkMap = null;
let rkGroups = {};
let rkBase = null;
let rkData = { strassen: null, punkte: null, heatmap: null };
let rkStatus = '';
let rkLoading = null;

/* ---------- Daten: zuerst aus dem Gerätespeicher, dann bei GitHub nachsehen ---------- */
async function rkCacheGet(name) {
  try {
    const c = await caches.open(RK_CACHE);
    const r = await c.match(`./rk-data/${name}.json`);
    return r ? await r.json() : null;
  } catch { return null; }
}
async function rkCachePut(name, data) {
  try {
    const c = await caches.open(RK_CACHE);
    await c.put(`./rk-data/${name}.json`, new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } }));
  } catch { /* ohne Cache geht es trotzdem */ }
}
async function rkLoad({ force = false } = {}) {
  rkStatus = '';
  for (const k of Object.keys(RK_FILES)) if (!rkData[k]) rkData[k] = await rkCacheGet(k);
  const gh = GHSync.getConfig();
  if (!gh) { rkStatus = 'Ohne Verbindung zum Daten-Repository gibt es keine Radkarte.'; return; }
  const last = store.get(RK_KEYS.checked, 0);
  const have = Object.keys(RK_FILES).every((k) => rkData[k]);
  if (!force && have && Date.now() - last < RK_REFRESH_MS) return;
  try {
    const got = await Promise.all(Object.entries(RK_FILES).map(async ([k, path]) => [k, await GHSync.readFile(gh, path)]));
    for (const [k, r] of got) {
      if (!r) continue;
      rkData[k] = r.data;
      await rkCachePut(k, r.data);
    }
    store.set(RK_KEYS.checked, Date.now());
    rkStatus = '';
  } catch (e) {
    rkStatus = have ? 'Offline – gespeicherter Stand.' : `Radkarte nicht geladen: ${e.message || e}`;
  }
}

/* ---------- Leaflet erst bei Bedarf laden ---------- */
function rkLoadLeaflet() {
  if (window.L?.map) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (!document.querySelector('link[data-rk]')) {
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = 'vendor/leaflet/leaflet.css?v=89'; css.dataset.rk = '1';
      document.head.appendChild(css);
    }
    const s = document.createElement('script');
    s.src = 'vendor/leaflet/leaflet.js?v=89';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Kartenbibliothek nicht geladen'));
    document.head.appendChild(s);
  });
}

/** Google-Polyline (Genauigkeit 1e5) → [[lat, lon], …] */
function rkDecode(str) {
  const out = [];
  let i = 0, la = 0, lo = 0;
  while (i < str.length) {
    for (let k = 0; k < 2; k++) {
      let r = 0, sh = 0, b;
      do { b = str.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32);
      const d = r & 1 ? ~(r >> 1) : r >> 1;
      if (k === 0) la += d; else lo += d;
    }
    out.push([la / 1e5, lo / 1e5]);
  }
  return out;
}

function rkKm(m) { return (m / 1000).toLocaleString('de-DE', { maximumFractionDigits: m < 10000 ? 1 : 0 }); }
function rkOn() {
  const saved = store.get(RK_KEYS.ebenen, null);
  const on = {};
  for (const [id, , , , def] of RK_LAYERS) on[id] = saved && id in saved ? !!saved[id] : def;
  return on;
}

/* ---------- Seite ---------- */
function renderRadkarte() {
  if (rkMap) { rkMap.remove(); rkMap = null; }
  const bg = store.get(RK_KEYS.bg, 'karte');
  app.innerHTML = `<div class="page page-wide rk-page">${topbar({ backHref: '#/training', title: 'Radkarte' })}
    <div class="rk-wrap">
      <div id="rk-map" class="rk-map" aria-label="Karte"><div class="rk-wait small muted">Karte wird geladen …</div></div>
      <div class="seg rk-bg" role="group" aria-label="Hintergrund">
        <button data-act="rk-bg" data-bg="karte" class="${bg === 'karte' ? 'is-on' : ''}">Karte</button>
        <button data-act="rk-bg" data-bg="satellit" class="${bg === 'satellit' ? 'is-on' : ''}">Satellit</button>
      </div>
    </div>
    <div id="rk-info"></div>
  </div>`;
  const myHash = location.hash;
  rkLoading = Promise.all([rkLoadLeaflet(), rkLoad()]).then(() => {
    if (location.hash !== myHash) return;
    rkBuildMap();
  }).catch((e) => {
    const el = document.getElementById('rk-map');
    if (el) el.innerHTML = `<div class="rk-wait small muted">${esc(e.message || e)}</div>`;
  });
}

function rkInfoHtml() {
  const on = rkOn();
  const s = rkData.strassen;
  const km = {};
  for (const it of s?.items || []) {
    if (it.b) km[it.b] = (km[it.b] || 0) + it.m;
    for (const z of it.z || []) km[z] = (km[z] || 0) + it.m;
    if (it.u) km.unsicher = (km.unsicher || 0) + it.m;
  }
  const lauf = (s?.laufen || []).reduce((a, x) => a + x.m, 0);
  if (lauf) km.laufen = lauf;
  const hm = rkData.heatmap?.items || [];
  const cnt = { heat_rad: hm.filter((x) => x.s === 'rad').length, heat_lauf: hm.filter((x) => x.s === 'lauf').length, x: rkData.punkte?.x?.length || 0 };
  const rows = RK_LAYERS.map(([id, title, col, kind]) => {
    const sub = km[id] ? `${rkKm(km[id])} km` : cnt[id] ? `${cnt[id]}${id === 'heat_rad' ? ' Fahrten' : id === 'heat_lauf' ? ' Läufe' : ''}` : '';
    return `<button class="rk-layer ${on[id] ? 'is-on' : ''}" data-act="rk-layer" data-id="${id}" aria-pressed="${on[id]}">
      <span class="rk-sw rk-sw-${kind}" style="--c:${col}"></span><span class="rk-lt">${esc(title)}${sub ? `<small class="rk-ls">${esc(sub)}</small>` : ''}</span></button>`;
  }).join('');
  const hmDate = rkData.heatmap?.erstellt;
  return `${rkStatus ? `<p class="small bad">${esc(rkStatus)}</p>` : ''}
    <section class="tile rk-legend"><h2 class="section-title">Ebenen</h2><div class="rk-layers">${rows}</div>
      <p class="small muted rk-foot">Bewertungen aus deiner Zeichnung (Radkarte, auf die Straßen gelegt am 14.12.2026)${hmDate ? ` · Heatmap Stand ${esc(new Date(hmDate).toLocaleDateString('de-DE'))}, wird alle 2 Wochen in der Wochenauswertung erneuert` : ''}.
      Strecke antippen für Details. Bearbeiten kommt im nächsten Schritt.</p></section>`;
}

function rkBuildMap() {
  const el = document.getElementById('rk-map');
  if (!el) return;
  el.innerHTML = '';
  document.getElementById('rk-info').innerHTML = rkInfoHtml();
  if (!rkData.strassen) { el.innerHTML = `<div class="rk-wait small muted">${esc(rkStatus || 'Noch keine Radkarte im Daten-Repository.')}</div>`; return; }
  const view = store.get(RK_KEYS.view, null);
  rkMap = L.map(el, { zoomControl: true, preferCanvas: true, attributionControl: true });
  const renderer = L.canvas({ tolerance: 10 });
  rkGroups = {};
  const g = (id) => (rkGroups[id] ||= L.layerGroup());
  const line = (pts, opt) => L.polyline(pts, { renderer, ...opt });

  // Heatmap (unten)
  for (const h of rkData.heatmap?.items || []) {
    const id = h.s === 'lauf' ? 'heat_lauf' : 'heat_rad';
    line(rkDecode(h.p), { color: RK_COL[id], weight: 3, opacity: 0.25, interactive: false }).addTo(g(id));
  }
  for (const l of rkData.strassen.laufen || []) {
    line(rkDecode(l.p), { color: RK_COL.laufen, weight: 3, dashArray: '2 5', opacity: 0.9 }).bindPopup(rkPopup({ lauf: true, m: l.m })).addTo(g('laufen'));
  }
  // Bewertete Straßen nach Qualität, dann Zusätze obendrauf
  const items = rkData.strassen.items || [];
  for (const q of RK_QUAL) {
    for (const it of items) {
      if (it.b !== q) continue;
      const pts = rkDecode(it.p);
      line(pts, { color: RK_COL[q], weight: 5, opacity: 0.95 }).bindPopup(rkPopup(it)).addTo(g(it.u ? 'unsicher_q_' + q : q));
    }
  }
  for (const z of ['pflaster', 'radweg', 'tt']) {
    for (const it of items) {
      if (!(it.z || []).includes(z)) continue;
      const opt = z === 'tt' ? { color: RK_COL.tt, weight: 3, dashArray: '9 6' } : { color: RK_COL[z], weight: 9, opacity: 0.7 };
      line(rkDecode(it.p), opt).bindPopup(rkPopup(it)).addTo(g(it.u ? 'unsicher_z_' + z : z));
    }
  }
  // Unsichere Zuordnung: eigene Ebene (gestrichelt grau darüber) – Abschnitte bleiben in ihrer Bewertung sichtbar,
  // solange „Unsicher“ aus ist; mit „Unsicher“ an kommt die Markierung dazu.
  for (const it of items) {
    if (!it.u) continue;
    line(rkDecode(it.p), { color: '#444', weight: 2, dashArray: '4 6', opacity: 0.9 }).bindPopup(rkPopup(it)).addTo(g('unsicher'));
  }
  // Punkte und Zeichen
  const p = rkData.punkte || {};
  for (const z of p.zeichen || []) {
    const id = z.k === 'bergauf' ? 'bergauf' : 'notizen';
    line(rkDecode(z.p), { color: z.c, weight: Math.max(2, Math.min(4, z.w * 1.4)), opacity: 0.95, interactive: false }).addTo(g(id));
  }
  for (const t of p.texte || []) {
    L.marker([t.lat, t.lon], { icon: L.divIcon({ className: 'rk-note', html: '<span>i</span>', iconSize: [22, 22] }) })
      .bindPopup(`<div class="rk-pop"><b>${esc(t.t)}</b>${t.h ? `<div class="rk-pop-s">${esc(t.h)}</div>` : ''}<div class="rk-pop-s">Notiz aus der Zeichnung, abgeschrieben von Claude</div></div>`)
      .addTo(g('notizen'));
  }
  for (const x of p.x || []) {
    L.marker([x.lat, x.lon], { icon: L.divIcon({ className: 'rk-x', html: '✕', iconSize: [24, 24] }) })
      .bindPopup('<div class="rk-pop"><b>Meiden</b><div class="rk-pop-s">rotes X aus der Zeichnung – meist beginnt hier Schotter</div></div>')
      .addTo(g('x'));
  }
  rkSetBase(store.get(RK_KEYS.bg, 'karte'));
  rkApplyLayers();
  if (view?.c) rkMap.setView(view.c, view.z);
  else {
    const all = items.flatMap((it) => { const d = rkDecode(it.p); return [d[0], d[d.length - 1]]; });
    rkMap.fitBounds(L.latLngBounds(all), { padding: [12, 12] });
  }
  rkMap.on('moveend', () => { const c = rkMap.getCenter(); store.set(RK_KEYS.view, { c: [c.lat, c.lng], z: rkMap.getZoom() }); });
}

function rkApplyLayers() {
  if (!rkMap) return;
  const on = rkOn();
  const want = new Set();
  for (const [id] of RK_LAYERS) if (on[id]) want.add(id);
  // unsicher zugeordnete Abschnitte gehören zu ihrer Bewertung/ihrem Zusatz
  for (const q of [...RK_QUAL, 'pflaster', 'radweg', 'tt']) if (on[q]) { want.add('unsicher_q_' + q); want.add('unsicher_z_' + q); }
  const order = ['heat_rad', 'heat_lauf', 'laufen', ...RK_QUAL.flatMap((q) => ['unsicher_q_' + q, q]),
    ...['pflaster', 'radweg', 'tt'].flatMap((z) => ['unsicher_z_' + z, z]), 'unsicher', 'bergauf', 'notizen', 'x'];
  for (const id of order) {
    const grp = rkGroups[id];
    if (!grp) continue;
    if (rkMap.hasLayer(grp)) rkMap.removeLayer(grp);
  }
  for (const id of order) if (want.has(id) && rkGroups[id]) rkGroups[id].addTo(rkMap);   // in Reihenfolge = richtige Stapelung
}

function rkSetBase(bg) {
  if (!rkMap) return;
  if (rkBase) rkMap.removeLayer(rkBase);
  rkBase = bg === 'satellit'
    ? L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19, attribution: 'Bild: Esri, Maxar, Earthstar Geographics' })
    : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' });
  rkBase.addTo(rkMap);
  rkBase.bringToBack();
}

function rkPopup(it) {
  if (it.lauf) return `<div class="rk-pop"><b>Laufstrecke</b><div class="rk-pop-s">aus der Zeichnung · ${rkKm(it.m)} km · ohne Bewertung</div></div>`;
  const parts = [];
  if (it.b) parts.push(`<b style="--c:${RK_COL[it.b]}" class="rk-pop-b">${esc(RK_NAME[it.b])}</b>${RK_HINT[it.b] ? `<div class="rk-pop-s">${esc(RK_HINT[it.b])}</div>` : ''}`);
  const z = (it.z || []).map((x) => RK_NAME[x]).filter(Boolean);
  if (z.length) parts.push(`<div>${esc(z.join(' · '))}</div>`);
  if (it.n) parts.push(`<div>${esc(it.n)}</div>`);
  const src = it.src === 'milon' ? 'in Milon eingetragen' : it.src === 'claude' ? 'von Claude eingetragen' : 'aus deiner Zeichnung';
  parts.push(`<div class="rk-pop-s">${rkKm(it.m)} km · ${esc(src)}</div>`);
  if (it.u) parts.push(`<div class="rk-pop-s bad">Zuordnung unsicher: ${esc(it.u)}</div>`);
  return `<div class="rk-pop">${parts.join('')}</div>`;
}

function handleRkAction(act, el) {
  if (act === 'rk-layer') {
    const on = rkOn();
    on[el.dataset.id] = !on[el.dataset.id];
    store.set(RK_KEYS.ebenen, on);
    el.classList.toggle('is-on', on[el.dataset.id]);
    el.setAttribute('aria-pressed', String(on[el.dataset.id]));
    rkApplyLayers();
  } else if (act === 'rk-bg') {
    store.set(RK_KEYS.bg, el.dataset.bg);
    el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('is-on', b === el));
    rkSetBase(el.dataset.bg);
  }
}

function rkTileHtml() {
  if (!GHSync.getConfig()) return '';
  return trLinkRow('#/radkarte', 'Radkarte', 'Straßen fürs Rennrad, Heatmap, Notizen');
}
