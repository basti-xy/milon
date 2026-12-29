/* Radkarte (Idee des Nutzers 14.12.2026): bewertete Straßen zum Rennradfahren, Heatmap, Notizen.
 * v88/v89 = ansehen, v90 = bearbeiten (Schritt 2b). Daten liegen privat im Daten-Repository unter radkarte/:
 *   strassen.json, punkte.json  – Stand aus seiner Zeichnung (Radkarte.pdf, von Claude auf die Straßen eingerastet), schreibt Claude
 *   aenderungen.json            – Änderungen aus Milon (ganze Netz-Abschnitte und Punkte), je id gewinnt das neueste updatedAt
 *   netz/index.json + netz/<lat10>_<lon10>.json – Straßennetz (OSM) von Kreuzung zu Kreuzung, für Antippen und Wegsuche
 *   heatmap.json                – alle Fahrten/Läufe draußen (alle 2 Wochen von Claude neu gebaut)
 *   wege/index.json + wege/<lat10>_<lon10>.json – Feld-/Waldwege und Pfade aus OSM (v100), die netz/ fehlen; gleiche Bewertungen, Knoten a/b
 *                                 stehen im Abschnitt, ja/jb = Abzweig mitten an einem netz/-Abschnitt
 * Im Code stehen keine Orte. Farben = genau die Farben seiner Zeichnung (Entscheidung des Nutzers 14.12.2026), Laufen lila ohne Bewertung.
 * Leaflet 1.9.4 liegt unter vendor/leaflet und wird erst beim Öffnen der Seite geladen. */

const RK_FILES = { strassen: 'radkarte/strassen.json', punkte: 'radkarte/punkte.json', heatmap: 'radkarte/heatmap.json', netz: 'radkarte/netz/index.json', unsicher: 'radkarte/unsicher.json', wege: 'radkarte/wege/index.json' };
const RK_AEND_PATH = 'radkarte/aenderungen.json';
const RK_CACHE = 'milon-radkarte';            // eigener Speicher – der Service Worker löscht nur milon-v…
const RK_KEYS = {
  ebenen: 'milon.radkarte.ebenen.v1', view: 'milon.radkarte.view.v1', bg: 'milon.radkarte.bg.v1', checkedV: 'milon.radkarte.checked-v.v1', checked: 'milon.radkarte.checked.v1',
  aend: 'milon.radkarte.aenderungen.v1', dirty: 'milon.radkarte.dirty.v1',
};
const RK_REFRESH_MS = 6 * 3600 * 1000;       // höchstens alle 6 h neu bei GitHub nachsehen
const RK_V = 101;                            // für ?v= der Leaflet-Dateien

// Farben aus der Zeichnung (Radkarte.pdf, Stiftfarben in GoodNotes); Heatmap Rad rot (v89, Wunsch des Nutzers: grau war nicht zu sehen)
const RK_COL = {
  sehr_gut: '#2eff00', gut: '#b0ff00', naja: '#00a300', viel_los: '#ffff26', unbekannt: '#249cff',
  tt: '#ff59c4', pflaster: '#a33d00', radweg: '#03458f', x: '#ff2921', bergauf: '#ffa612', notiz: '#17d9ff',
  laufen: '#7a00d0', heat_rad: '#d1002f',
  heat_lauf: '#ff1fa6',   // v99 (Wunsch des Nutzers 16.12.2026): pink – vorher fehlte die Farbe, die Linien waren schwarz
  gravel: '#c8a165', verkehr: '#ffff26',   // v92 (Wunsch des Nutzers 15.12.2026): Gravel sandfarben (eigene Wahl Claude), mehr Verkehr = gelb wie in der Zeichnung
};
const RK_NAME = {
  sehr_gut: 'Sehr gut', gut: 'Gut', naja: 'Naja', viel_los: 'Viel los', unbekannt: 'Unbekannt (??)',
  tt: 'TT-tauglich', pflaster: 'Gepflastert', radweg: 'Radweg', gravel: 'Gravel', verkehr: 'Mehr Verkehr',
};
const RK_HINT = {
  sehr_gut: '', gut: '', naja: '', viel_los: 'eher meiden, muss aber nicht',
  unbekannt: 'noch nicht gefahren oder nicht mehr gewusst', tt: '', pflaster: 'mit dem Rennrad nicht schön', radweg: '',
  gravel: 'Schotter oder Feldweg', verkehr: 'etwas mehr befahren',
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
  ['gravel', 'Gravel', RK_COL.gravel, 'gravel', true],
  ['verkehr', 'Mehr Verkehr', RK_COL.verkehr, 'halo', true],
  ['untergrund', 'Untergrund', '#e07b00', 'gravel', true],   // v100 (Farbe = RK_UG_COL.lose, das erst weiter unten steht)
  ['x', 'Meiden (X)', RK_COL.x, 'x', true],
  ['bergauf', 'Bergauf', RK_COL.bergauf, 'line', true],
  ['notizen', 'Notizen', RK_COL.notiz, 'line', true],
  ['unsicher', 'Unsicher zugeordnet', '#888888', 'dash', false],
  ['laufen', 'Laufstrecken', RK_COL.laufen, 'dot', false],
  ['heat_rad', 'Heatmap Rad', RK_COL.heat_rad, 'heat', false],
  ['heat_lauf', 'Heatmap Laufen', RK_COL.heat_lauf, 'heat', false],
  ['orte', 'Ortsnamen', '#1e1c19', 'text', true],   // v96 (Wunsch des Nutzers 15.12.2026): Beschriftung über dem Satellitenbild
];
const RK_LABEL_ZOOM = 14;   // v96 (Wunsch des Nutzers 15.12.2026): ab diesem Zoom steht der Text der Notizen dauerhaft neben dem i-Punkt; v99: 14 statt 15 (Wunsch 16.12.2026)
const RK_QUAL = ['unbekannt', 'viel_los', 'naja', 'gut', 'sehr_gut'];   // Zeichenreihenfolge: gute Straßen oben
const RK_RATE = ['sehr_gut', 'gut', 'naja', 'viel_los', 'unbekannt'];   // Reihenfolge im Bearbeiten-Feld
const RK_EXTRA = ['tt', 'pflaster', 'radweg', 'gravel', 'verkehr'];
// Zusätze: Zeichenstil auf der Karte; „mehr Verkehr“ = gelber Rand unter der farbigen Linie (gelb neben der Straße wie in der Zeichnung)
const RK_EXTRA_STYLE = {
  verkehr: { color: RK_COL.verkehr, weight: 13, opacity: 0.95 },
  pflaster: { color: RK_COL.pflaster, weight: 9, opacity: 0.7 },
  radweg: { color: RK_COL.radweg, weight: 9, opacity: 0.7 },
  gravel: { color: RK_COL.gravel, weight: 7, dashArray: '3 6', opacity: 0.95 },
  tt: { color: RK_COL.tt, weight: 3, dashArray: '9 6' },
};
// Untergrund (v100, Wunsch des Nutzers 19.12.2026): eine Stufe je Abschnitt, unabhängig von Bewertung und Zusätzen; Feld `ug` in aenderungen.json.
// v101 (Wunsch des Nutzers 19.12.2026): Auswahl beim Graveln = Fester Schotter, Feldweg, Betonplatten, Trail/Cross/MTB (dazu Asphalt).
// lose/erde aus v100 werden nur noch angezeigt, nicht mehr angeboten. Farben: eigene Wahl Claude (gut unterscheidbar, nicht wie die Bewertungen).
const RK_UG = ['asphalt', 'fest', 'feldweg', 'beton', 'trail'];
const RK_UG_NAME = { asphalt: 'Asphalt', fest: 'Fester Schotter', feldweg: 'Feldweg', beton: 'Betonplatten', trail: 'Trail / Cross / MTB', lose: 'Loser Schotter', erde: 'Erde / Waldboden' };
const RK_UG_COL = { asphalt: '#4a4a4a', fest: '#d9b26f', feldweg: '#8a5a2b', beton: '#7f8c99', trail: '#e07b00', lose: '#e07b00', erde: '#7b4a26' };
const RK_UG_STYLE = {
  asphalt: { color: RK_UG_COL.asphalt, weight: 3, opacity: 0.85 },
  fest: { color: RK_UG_COL.fest, weight: 7, dashArray: '2 10', opacity: 0.95 },
  feldweg: { color: RK_UG_COL.feldweg, weight: 7, dashArray: '2 10', opacity: 0.95 },
  beton: { color: RK_UG_COL.beton, weight: 6, dashArray: '8 8', opacity: 0.95 },
  trail: { color: RK_UG_COL.trail, weight: 7, dashArray: '1 7', opacity: 0.95 },
  lose: { color: RK_UG_COL.lose, weight: 7, dashArray: '2 10', opacity: 0.95 },
  erde: { color: RK_UG_COL.erde, weight: 7, dashArray: '1 9', opacity: 0.95 },
};
// Belag laut OpenStreetMap (wege/: Feld `s`, über Overture nur grob) – als Hinweis im Strecke-Feld
const RK_OSM_S = { a: 'Asphalt', b: 'Beton', v: 'Pflaster/Platten', p: 'Kopfsteinpflaster', f: 'befestigt', g: 'Schotter', u: 'unbefestigt', d: 'Erde' };
const RK_PT_NAME = { x: 'Meiden (X)', notiz: 'Notiz', bergauf: 'Bergauf' };
// Wegsuche: Umweg-Faktor je Straßenart (h aus netz/: p Haupt-, s Staats-, t Kreisstraße, u Neben-, r Wohnstraße, c Radweg,
// a asphaltierter Wirtschaftsweg, x sonstiger Weg) – Annahme Claude 14.12.2026: lieber Straße als Feldweg, große Straßen etwas meiden
const RK_COST = { p: 1.25, s: 1.1, t: 1, u: 1, r: 1.05, c: 1.05, a: 1.15, x: 2.5, w: 2.5, f: 3 };   // v100: w Feld-/Waldweg, f Pfad (wege/)

let rkMap = null;
let rkGroups = {};
let rkBase = null;
let rkData = { strassen: null, punkte: null, heatmap: null, netz: null, unsicher: null, wege: null };
let rkU = { order: [], cur: null, pending: null };   // Liste „Unsichere Stellen“ (v93): Reihenfolge, aktuelle Stelle, „Andere Straße“ läuft
let rkStatus = '';
let rkNet = { version: '', tiles: new Map(), links: new Map(), adj: new Map(), loading: new Map(), jx: new Map() };
let rkEdit = { mode: 'view', sel: [], pt: null, form: null };
let rkSyncTimer = 0;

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
  const newApp = store.get(RK_KEYS.checkedV, 0) !== RK_V;      // neue Milon-Version: Daten einmal sofort neu holen (z. B. neue Zusätze)
  if (!force && !newApp && have && Date.now() - last < RK_REFRESH_MS) return;
  try {
    const got = await Promise.all(Object.entries(RK_FILES).map(async ([k, path]) => [k, await GHSync.readFile(gh, path)]));
    for (const [k, r] of got) {
      if (!r) continue;
      rkData[k] = r.data;
      await rkCachePut(k, r.data);
    }
    store.set(RK_KEYS.checked, Date.now());
    store.set(RK_KEYS.checkedV, RK_V);
  } catch (e) {
    rkStatus = have ? 'Offline – gespeicherter Stand.' : `Radkarte nicht geladen: ${e.message || e}`;
  }
}

/* ---------- Änderungen aus Milon (aenderungen.json) ---------- */
/* Änderungen zusätzlich im Speicher der Seite (rkAendMem): Geht ein Schreiben in den Gerätespeicher verloren oder
   überschreibt ein anderes Fenster/Tab den Eintrag mit einem älteren Stand, bleibt nichts verloren – gelesen wird immer
   die Vereinigung (je id das neueste updatedAt). Anlass: entfernte Strecke tauchte beim Entfernen der nächsten wieder
   auf (Nutzer 14.12.2026, am PC nicht nachstellbar). */
let rkAendMem = null;
let rkSyncState = { saved: null, ok: null, err: '' };
function rkAendStored() {
  const a = store.get(RK_KEYS.aend, null);
  return a && Array.isArray(a.strassen) ? { ...a, unsicher: a.unsicher || [] } : { app: 'milon-radkarte', version: 1, strassen: [], punkte: [], unsicher: [] };
}
function rkAend() {
  const m = rkMergeAend(rkAendMem, rkAendStored());
  return { ...m, strassen: m.strassen.map((x) => ({ ...x })), punkte: m.punkte.map((x) => ({ ...x })), unsicher: m.unsicher.map((x) => ({ ...x })) };
}
/* Neue Grunddatei (v97, Wunsch des Nutzers 15.12.2026): Claude baut ab und zu strassen.json/punkte.json aus Grunddatei + Änderungen neu
   (werkzeuge/grunddatei_neu.py) und setzt „stand“ = neuestes updatedAt der übernommenen Änderungen – in strassen.json und im dann leeren
   aenderungen.json. Änderungen bis zu diesem Stand stecken in der Grunddatei: Milon wirft sie weg (auch aus dem Gerätespeicher), damit
   kein Gerät sie wieder hochlädt. Kommt beim Abgleich ein neuerer Stand an, holt Milon die Grunddatei sofort neu. */
const rkT = (s) => (s ? Date.parse(s) || 0 : 0);
function rkStand(...more) {
  return [rkData.strassen?.stand, rkAendMem?.stand, store.get(RK_KEYS.aend, null)?.stand, ...more].reduce((a, s) => (rkT(s) > rkT(a) ? s : a), '');
}
const rkCut = (list = [], stand) => (stand ? list.filter((x) => rkT(x.updatedAt) > rkT(stand)) : list);
function rkMergeList(a = [], b = []) {
  const by = new Map();
  for (const x of [...a, ...b]) {
    const cur = by.get(x.id);
    if (!cur || String(x.updatedAt || '') > String(cur.updatedAt || '')) by.set(x.id, x);
  }
  return [...by.values()].sort((x, y) => String(x.id).localeCompare(String(y.id)));
}
function rkMergeAend(local, remote) {
  const stand = rkStand(local?.stand, remote?.stand);
  return { app: 'milon-radkarte', version: 1, ...(stand ? { stand } : {}),
    strassen: rkCut(rkMergeList(local?.strassen, remote?.strassen), stand), punkte: rkCut(rkMergeList(local?.punkte, remote?.punkte), stand),
    unsicher: rkCut(rkMergeList(local?.unsicher, remote?.unsicher), stand) };
}
const rkAendKey = (a) => JSON.stringify([a?.strassen || [], a?.punkte || [], a?.unsicher || []].map((l) => l.map((x) => [x.id, x.updatedAt]).sort()));
function rkSaveAend(a) {
  rkAendMem = rkMergeAend(rkAendMem, a);
  const ok = store.set(RK_KEYS.aend, rkAendMem);
  const back = rkAendStored();
  rkSyncState.saved = ok && rkAendKey(rkMergeAend(back, rkAendMem)) === rkAendKey(back);   // wirklich alles im Gerätespeicher?
  store.set(RK_KEYS.dirty, true);
  rkSetSyncNote();
  clearTimeout(rkSyncTimer);
  rkSyncTimer = setTimeout(() => rkSyncAend().then((ch) => { if (ch) rkDrawData(); }), 1500);
}
/** Abgleich mit dem Daten-Repository; true = von anderen Geräten kam etwas dazu. */
async function rkSyncAend() {
  const c = GHSync.getConfig();
  if (!c || navigator.onLine === false) return false;
  const local = rkAend();
  const before = rkAendKey(local);
  try {
    const res = await GHSync.syncFile(RK_AEND_PATH, {
      local, merge: rkMergeAend, equals: (x, y) => rkAendKey(x) === rkAendKey(y), message: 'Milon: Radkarte',
    });
    const merged = rkMergeAend(rkAend(), res.data);   // während des Abgleichs Gespeichertes nicht verlieren
    rkAendMem = merged;
    store.set(RK_KEYS.aend, merged);
    if (rkT(res.data?.stand) > rkT(rkData.strassen?.stand)) {   // neue Grunddatei bei GitHub → sofort holen
      await rkLoad({ force: true });
      rkSetSyncNote();
      return true;
    }
    const done = rkAendKey(merged) === rkAendKey(res.data);
    if (done) store.set(RK_KEYS.dirty, false);
    rkSyncState.ok = done ? new Date() : null; rkSyncState.err = '';
    rkSetSyncNote();
    return rkAendKey(merged) !== before;
  } catch (e) {
    rkSyncState.ok = null; rkSyncState.err = e?.message || String(e);
    rkSetSyncNote();
    clearTimeout(rkSyncTimer);
    rkSyncTimer = setTimeout(() => { if (location.hash.startsWith('#/radkarte')) rkSyncAend().then((ch) => { if (ch) rkDrawData(); }); }, 20000);
    return false;
  }
}
/** Zeile unter der Karte: wie viele Änderungen auf dem Gerät liegen und ob sie bei GitHub angekommen sind. */
function rkSetSyncNote() {
  const el = document.getElementById('rk-syncnote');
  if (!el) return;
  const a = rkAend();
  const n = a.strassen.length + a.punkte.length + (a.unsicher || []).length;
  if (!n && rkSyncState.saved === null) { el.textContent = ''; return; }
  const parts = [`${n} ${n === 1 ? 'Änderung' : 'Änderungen'} auf diesem Gerät`];
  if (rkSyncState.saved === false) parts.push('Achtung: Gerätespeicher hat nicht alles übernommen');
  if (rkSyncState.err) parts.push(`Abgleich mit GitHub fehlgeschlagen (${rkSyncState.err}) – neuer Versuch in 20 s`);
  else if (store.get(RK_KEYS.dirty, false)) parts.push('Abgleich mit GitHub folgt');
  else if (rkSyncState.ok) parts.push(`mit GitHub abgeglichen ${rkSyncState.ok.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`);
  el.textContent = parts.join(' · ') + '.';
}

/* ---------- Leaflet erst bei Bedarf laden ---------- */
function rkLoadLeaflet() {
  if (window.L?.map) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (!document.querySelector('link[data-rk]')) {
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = `vendor/leaflet/leaflet.css?v=${RK_V}`; css.dataset.rk = '1';
      document.head.appendChild(css);
    }
    const s = document.createElement('script');
    s.src = `vendor/leaflet/leaflet.js?v=${RK_V}`;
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
function rkEncode(pts) {
  let out = '', pa = 0, po = 0;
  for (const [la, lo] of pts) {
    const a = Math.round(la * 1e5), o = Math.round(lo * 1e5);
    for (let v of [a - pa, o - po]) {
      v = v < 0 ? ~(v << 1) : v << 1;
      while (v >= 0x20) { out += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; }
      out += String.fromCharCode(v + 63);
    }
    pa = a; po = o;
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

/* ---------- Wirksamer Stand: Zeichnung + Änderungen aus Milon ---------- */
function rkEffective() {
  const a = rkAend();
  const changedLinks = new Map(a.strassen.map((x) => [x.id, x]));
  // Unsichere Stellen (v93): „Passt“ = Stücke nicht mehr unsicher; „Andere Straße“/„Weglassen“ = unsichere Stücke ausblenden
  const uDone = new Map(a.unsicher.map((x) => [x.id, x.s]));
  const uOk = new Set(), uHide = new Set();
  for (const e of rkData.unsicher?.items || []) {
    const s = uDone.get(e.id);
    if (s) for (const id of e.items) (s === 'ok' ? uOk : uHide).add(id);
  }
  const base = (rkData.strassen?.items || []).filter((it) => !changedLinks.has(it.l || it.id) && !(it.u && uHide.has(it.id)))
    .map((it) => (it.u && uOk.has(it.id) ? { ...it, u: undefined } : it));
  const own = a.strassen.filter((x) => !x.deleted && x.k !== 'lauf' && (x.b || (x.z || []).length || x.n || x.ug));
  const ptChanged = new Map(a.punkte.map((x) => [x.id, x]));
  const p = rkData.punkte || {};
  const pts = [
    ...(p.x || []).filter((x) => !ptChanged.has(x.id)).map((x) => ({ ...x, k: 'x' })),
    ...(p.texte || []).filter((x) => !ptChanged.has(x.id)).map((x) => ({ ...x, k: 'notiz' })),
    ...(p.bergauf || []).filter((x) => !ptChanged.has(x.id)).map((x) => ({ ...x, k: 'bergauf' })),   // v97: Pfeile aus Milon in der Grunddatei
    ...a.punkte.filter((x) => !x.deleted && x.k !== 'zeichen'),
  ];
  const zeichen = (p.zeichen || []).filter((z) => !z.id || !ptChanged.has(z.id));
  // Laufstrecken (v99): Änderungen aus Milon stehen ebenfalls in strassen[], id „lauf:<Netz-Abschnitt>“, k 'lauf' (deleted = keine Laufstrecke).
  // Eigene ids statt eigener Liste, damit ältere Milon-Versionen sie beim Abgleich nicht verlieren (sie mischen strassen[] je id).
  const laufCh = new Map(a.strassen.filter((x) => x.k === 'lauf').map((x) => [x.l, x]));
  const laufen = [
    ...(rkData.strassen?.laufen || []).filter((l) => !laufCh.has(l.l || l.id)),
    ...[...laufCh.values()].filter((x) => !x.deleted).map((x) => ({ ...x, id: x.l })),
  ];
  return { items: [...base, ...own], pts, zeichen, laufen };
}
/** Ist der Netz-Abschnitt (ganz oder teilweise) Laufstrecke? */
function rkLinkLauf(lid) {
  const own = rkAend().strassen.find((x) => x.id === 'lauf:' + lid);
  if (own) return !own.deleted;
  return (rkData.strassen?.laufen || []).some((l) => (l.l || l.id) === lid);
}

/* ---------- Seite ---------- */
function renderRadkarte() {
  rkLocStop();
  if (rkMap) { rkMap.remove(); rkMap = null; }
  rkEdit = { mode: 'view', sel: [], pt: null, form: null };
  const bg = store.get(RK_KEYS.bg, 'karte');
  app.innerHTML = `<div class="page page-wide rk-page">${topbar({ backHref: '#/mehr', title: 'Radkarte' })}
    <div class="rk-wrap">
      <div id="rk-map" class="rk-map" aria-label="Karte"><div class="rk-wait small muted">Karte wird geladen …</div></div>
      <div class="rk-ctl">
        <div class="seg rk-bg" role="group" aria-label="Hintergrund">
          <button data-act="rk-bg" data-bg="karte" class="${bg === 'karte' ? 'is-on' : ''}">Karte</button>
          <button data-act="rk-bg" data-bg="satellit" class="${bg === 'satellit' ? 'is-on' : ''}">Satellit</button>
        </div>
        <div class="seg rk-mode" role="group" aria-label="Bearbeiten">
          <button data-act="rk-mode" data-mode="view" class="is-on">Ansehen</button>
          <button data-act="rk-mode" data-mode="strecke">Strecke</button>
          <button data-act="rk-mode" data-mode="punkt">Punkt</button>
        </div>
        <button class="btn btn-sm rk-info-btn" data-act="rk-info" aria-expanded="false" aria-controls="rk-info">Ebenen</button>
      </div>
      <div id="rk-panel" class="rk-panel" hidden></div>
      <div id="rk-info" class="rk-info" hidden></div>
    </div>
  </div>`;
  const myHash = location.hash;
  Promise.all([rkLoadLeaflet(), rkLoad()]).then(() => {
    if (location.hash !== myHash) return;
    rkBuildMap();
    if (GHSync.getConfig()) rkSyncAend().then((ch) => { if (ch && location.hash === myHash) rkDrawData(); });
  }).catch((e) => {
    const el = document.getElementById('rk-map');
    if (el) el.innerHTML = `<div class="rk-wait small muted">${esc(e.message || e)}</div>`;
  });
}

function rkInfoHtml() {
  const on = rkOn();
  const eff = rkEffective();
  const km = {};
  for (const it of eff.items) {
    if (it.b) km[it.b] = (km[it.b] || 0) + it.m;
    for (const z of it.z || []) km[z] = (km[z] || 0) + it.m;
    if (it.ug) km.untergrund = (km.untergrund || 0) + it.m;
    if (it.u) km.unsicher = (km.unsicher || 0) + it.m;
  }
  const lauf = eff.laufen.reduce((a, x) => a + x.m, 0);
  if (lauf) km.laufen = lauf;
  const hm = rkData.heatmap?.items || [];
  const hmCount = (s) => new Set(hm.filter((x) => x.s === s).map((x) => x.id)).size;   // eine Einheit kann mehrere Linien haben (Pausen)
  const cnt = { heat_rad: hmCount('rad'), heat_lauf: hmCount('lauf'), x: eff.pts.filter((x) => x.k === 'x').length };
  const rows = RK_LAYERS.map(([id, title, col, kind]) => {
    const sub = id === 'orte' ? 'beim Satellitenbild' : km[id] ? `${rkKm(km[id])} km` : cnt[id] ? `${cnt[id]}${id === 'heat_rad' ? ' Fahrten' : id === 'heat_lauf' ? ' Läufe' : ''}` : '';
    return `<button class="rk-layer ${on[id] ? 'is-on' : ''}" data-act="rk-layer" data-id="${id}" aria-pressed="${on[id]}">
      <span class="rk-sw rk-sw-${kind}" style="--c:${col}"></span><span class="rk-lt">${esc(title)}${sub ? `<small class="rk-ls">${esc(sub)}</small>` : ''}</span></button>`;
  }).join('');
  const hmDate = rkData.heatmap?.erstellt;
  const own = rkAend().strassen.filter((x) => !x.deleted).length + rkAend().punkte.filter((x) => !x.deleted).length;
  return `${rkStatus ? `<p class="small bad">${esc(rkStatus)}</p>` : ''}
    <section class="tile rk-legend"><h2 class="section-title">Ebenen</h2><div class="rk-layers">${rows}</div>
      <p class="small muted rk-foot">Bewertungen aus deiner Zeichnung (auf die Straßen gelegt am 14.12.2026)${rkData.strassen?.stand ? ` mit allen Änderungen bis ${esc(new Date(rkData.strassen.stand).toLocaleDateString('de-DE'))}` : ''}${own ? ` und ${own} neuen Änderungen aus Milon` : ''}${hmDate ? ` · Heatmap Stand ${esc(new Date(hmDate).toLocaleDateString('de-DE'))}, wird alle 2 Wochen in der Wochenauswertung erneuert` : ''}.
      Bearbeiten: oben „Strecke“ oder „Punkt“ wählen. Straßennetz © OpenStreetMap-Mitwirkende.</p>
      ${rkUHtml()}
      <p class="small muted" id="rk-syncnote"></p></section>`;
}

function rkBuildMap() {
  const el = document.getElementById('rk-map');
  if (!el) return;
  el.innerHTML = '';
  if (!rkData.strassen) {
    el.innerHTML = `<div class="rk-wait small muted">${esc(rkStatus || 'Noch keine Radkarte im Daten-Repository.')}</div>`;
    document.getElementById('rk-info').innerHTML = rkInfoHtml();
    return;
  }
  const view = store.get(RK_KEYS.view, null);
  rkMap = L.map(el, { zoomControl: true, preferCanvas: true, attributionControl: true });
  rkMap.rkRenderer = L.canvas({ tolerance: 10 });
  rkGroups = {};
  rkSetBase(store.get(RK_KEYS.bg, 'karte'));
  // Heatmap und Laufstrecken ändern sich in Milon nicht – einmal zeichnen
  for (const h of rkData.heatmap?.items || []) {
    const id = h.s === 'lauf' ? 'heat_lauf' : 'heat_rad';
    rkLine(rkDecode(h.p), { color: RK_COL[id], weight: 3, opacity: 0.25, interactive: false }).addTo(rkG(id));
  }
  rkDrawData();
  if (view?.c) rkMap.setView(view.c, view.z);
  else {
    const all = (rkData.strassen.items || []).flatMap((it) => { const d = rkDecode(it.p); return [d[0], d[d.length - 1]]; });
    rkMap.fitBounds(L.latLngBounds(all), { padding: [12, 12] });
  }
  const labZoom = () => el.classList.toggle('rk-lab-off', rkMap.getZoom() < RK_LABEL_ZOOM);
  rkMap.on('zoomend', labZoom);
  labZoom();
  rkMap.on('moveend', () => {
    const c = rkMap.getCenter();
    store.set(RK_KEYS.view, { c: [c.lat, c.lng], z: rkMap.getZoom() });
    if (rkEdit.mode !== 'view') rkShowNet();
  });
  rkMap.on('click', rkOnMapClick);
  rkLocAddControl();
  rkMap.on('dragstart', () => { if (rkLoc.follow) { rkLoc.follow = false; rkLocBtn(); } });
  rkMap.on('popupopen', () => { if (rkEdit.mode !== 'view') rkMap.closePopup(); });
}
/** Klick auf eine Linie: beim Ansehen das Info-Fenster, beim Bearbeiten wie ein Tipp auf die Karte.
 *  (v90 hatte bindPopup: das hält den Klick an, die Karte bekam ihn nicht – eine bewertete Straße ließ sich nicht
 *  direkt antippen, nur knapp daneben; gemeldet vom Nutzer 14.12.2026.) */
function rkLayerClick(html) {
  return (e) => {
    if (rkEdit.mode !== 'view') return;               // Bearbeiten: der Klick läuft weiter an die Karte (rkOnMapClick)
    L.DomEvent.stop(e);
    rkMap.openPopup(html, e.latlng);
  };
}
function rkG(id) { return (rkGroups[id] ||= L.layerGroup()); }
function rkLine(pts, opt) { return L.polyline(pts, { renderer: rkMap.rkRenderer, ...opt }); }

/** Bewertungen und Punkte (veränderlich) neu zeichnen. */
function rkDrawData() {
  if (!rkMap) return;
  const DYN = [...RK_QUAL, ...RK_EXTRA, 'untergrund', 'unsicher', 'x', 'pts_notiz', 'pts_bergauf', 'bergauf', 'notizen', 'laufen'];
  for (const id of Object.keys(rkGroups)) {
    if (DYN.includes(id) || id.startsWith('unsicher_')) { rkGroups[id].clearLayers(); }
  }
  const eff = rkEffective();
  for (const q of RK_QUAL) {
    for (const it of eff.items) {
      if (it.b !== q) continue;
      rkLine(rkDecode(it.p), { color: RK_COL[q], weight: 5, opacity: 0.95 }).on('click', rkLayerClick(rkPopup(it))).addTo(rkG(it.u ? 'unsicher_q_' + q : q));
    }
  }
  for (const z of Object.keys(RK_EXTRA_STYLE)) {
    for (const it of eff.items) {
      if (!(it.z || []).includes(z)) continue;
      rkLine(rkDecode(it.p), RK_EXTRA_STYLE[z]).on('click', rkLayerClick(rkPopup(it))).addTo(rkG(it.u ? 'unsicher_z_' + z : z));
    }
  }
  for (const it of eff.items) {   // v100: Untergrund über der Bewertung (ohne Bewertung allein sichtbar)
    if (!RK_UG_STYLE[it.ug] || (it.ug === 'asphalt' && it.b)) continue;   // Asphalt nur ohne Bewertung als Linie (sonst verdeckt er die Farbe)
    rkLine(rkDecode(it.p), RK_UG_STYLE[it.ug]).on('click', rkLayerClick(rkPopup(it))).addTo(rkG('untergrund'));
  }
  for (const z of eff.zeichen) {
    z._pts ||= rkDecode(z.p);
    rkLine(z._pts, { color: z.c, weight: Math.max(2, Math.min(4, z.w * 1.4)), opacity: 0.95, interactive: false }).addTo(rkG(z.k === 'bergauf' ? 'bergauf' : 'notizen'));
  }
  for (const it of eff.items) {
    if (!it.u) continue;
    rkLine(rkDecode(it.p), { color: '#444', weight: 2, dashArray: '4 6', opacity: 0.9 }).on('click', rkLayerClick(rkPopup(it))).addTo(rkG('unsicher'));
  }
  for (const l of eff.laufen) {
    rkLine(rkDecode(l.p), { color: RK_COL.laufen, weight: 3, dashArray: '2 5', opacity: 0.9 }).on('click', rkLayerClick(rkPopup({ lauf: true, m: l.m, src: l.src }))).addTo(rkG('laufen'));
  }
  for (const p of eff.pts) {
    const grp = p.k === 'x' ? 'x' : p.k === 'bergauf' ? 'pts_bergauf' : 'pts_notiz';
    rkPointMarker(p).addTo(rkG(grp));
  }
  rkApplyLayers();
  const info = document.getElementById('rk-info');
  if (info) info.innerHTML = rkInfoHtml();
  rkSetSyncNote();
}
function rkPointMarker(p) {
  const src = p.src === 'milon' ? `in Milon eingetragen${p.updatedAt ? ` am ${new Date(p.updatedAt).toLocaleDateString('de-DE')}` : ''}` : p.k === 'x' ? 'rotes X aus der Zeichnung – meist beginnt hier Schotter' : 'Notiz aus der Zeichnung, abgeschrieben von Claude';
  let icon;
  if (p.k === 'x') icon = L.divIcon({ className: 'rk-x', html: '✕', iconSize: [24, 24] });
  else if (p.k === 'bergauf') {
    icon = L.divIcon({ className: 'rk-up', iconSize: [26, 26],
      html: `<svg viewBox="0 0 26 26" style="transform:rotate(${Number(p.r) || 0}deg)"><path d="M13 3 L21 19 L13 15 L5 19 Z" fill="${RK_COL.bergauf}" stroke="#1e1c19" stroke-width="1.5" stroke-linejoin="round"/></svg>` });
  } else icon = L.divIcon({ className: 'rk-note', html: '<span>i</span>', iconSize: [22, 22] });
  const title = p.k === 'x' ? 'Meiden' : p.k === 'bergauf' ? 'Bergauf' : (p.t || 'Notiz');
  const body = p.k === 'notiz' ? '' : p.t ? `<div>${esc(p.t)}</div>` : '';
  const mk = L.marker([p.lat, p.lon], { icon, rkPt: p });
  if (p.k === 'notiz' && p.t) {        // Text dauerhaft daneben; ausgeblendet unter RK_LABEL_ZOOM (Klasse rk-lab-off an der Karte)
    const txt = p.t.length > 90 ? `${p.t.slice(0, 88).trimEnd()} …` : p.t;
    mk.bindTooltip(esc(txt), { permanent: true, direction: 'right', offset: [12, 0], className: 'rk-note-lab', interactive: false });
  }
  return mk
    .on('click', (e) => {
      L.DomEvent.stop(e);                               // Marker geben Klicks nie an die Karte weiter
      if (rkEdit.mode === 'punkt') rkEditPoint(p);
      else if (rkEdit.mode === 'strecke') rkOnMapClick({ latlng: e.latlng });
      else rkMap.openPopup(`<div class="rk-pop"><b>${esc(title)}</b>${body}${p.h ? `<div class="rk-pop-s">${esc(p.h)}</div>` : ''}<div class="rk-pop-s">${esc(src)}</div></div>`, [p.lat, p.lon]);
    });
}

function rkApplyLayers() {
  if (!rkMap) return;
  const on = rkOn();
  const want = new Set();
  for (const [id] of RK_LAYERS) if (on[id]) want.add(id);
  for (const q of [...RK_QUAL, ...RK_EXTRA]) if (on[q]) { want.add('unsicher_q_' + q); want.add('unsicher_z_' + q); }
  if (on.bergauf) want.add('pts_bergauf');
  if (on.notizen) want.add('pts_notiz');
  if (rkEdit.mode !== 'view') { want.add('netz'); want.add('sel'); }
  want.add('uref');
  const order = ['heat_rad', 'heat_lauf', 'netz', 'laufen', 'unsicher_z_verkehr', 'verkehr', ...RK_QUAL.flatMap((q) => ['unsicher_q_' + q, q]),
    ...['pflaster', 'radweg', 'gravel', 'tt'].flatMap((z) => ['unsicher_z_' + z, z]), 'untergrund', 'unsicher', 'uref', 'sel', 'bergauf', 'notizen', 'pts_bergauf', 'pts_notiz', 'x'];
  for (const id of order) { const g = rkGroups[id]; if (g && rkMap.hasLayer(g)) rkMap.removeLayer(g); }
  for (const id of order) if (want.has(id) && rkGroups[id]) rkGroups[id].addTo(rkMap);   // in Reihenfolge = richtige Stapelung
  rkApplyLabels();
}
/** Ortsnamen (v96): Esri-Beschriftung über dem Satellitenbild wie Esris „Hybrid“-Karte – Orte (World Boundaries and Places, über den Linien)
 *  und Straßen mit Namen (World Transportation, unter den bewerteten Linien). Die Karte (OSM) hat die Namen schon.
 *  CARTO „only labels“ zeigte „API KEY REQUIRED“ (geprüft 15.12.2026). */
let rkLabels = null;
function rkApplyLabels() {
  if (!rkMap) return;
  const want = rkOn().orte && store.get(RK_KEYS.bg, 'karte') === 'satellit';
  if (want && !rkLabels) {
    if (!rkMap.getPane('rkLabels')) { const pane = rkMap.createPane('rkLabels'); pane.style.zIndex = 450; pane.style.pointerEvents = 'none'; }
    const esri = (n) => `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/${n}/MapServer/tile/{z}/{y}/{x}`;
    rkLabels = L.layerGroup([
      L.tileLayer(esri('World_Transportation'), { maxZoom: 19, opacity: 0.85 }),
      L.tileLayer(esri('World_Boundaries_and_Places'), { maxZoom: 19, pane: 'rkLabels', attribution: 'Beschriftung: Esri' }),
    ]);
  }
  if (!rkLabels) return;
  if (want && !rkMap.hasLayer(rkLabels)) rkLabels.addTo(rkMap);
  if (!want && rkMap.hasLayer(rkLabels)) rkMap.removeLayer(rkLabels);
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
  rkApplyLabels();
}

function rkPopup(it) {
  if (it.lauf) return `<div class="rk-pop"><b>Laufstrecke</b><div class="rk-pop-s">${it.src === 'milon' ? 'aus Milon' : 'aus der Zeichnung'} · ${rkKm(it.m)} km · ohne Bewertung</div></div>`;
  const parts = [];
  if (it.b) parts.push(`<b style="--c:${RK_COL[it.b]}" class="rk-pop-b">${esc(RK_NAME[it.b])}</b>${RK_HINT[it.b] ? `<div class="rk-pop-s">${esc(RK_HINT[it.b])}</div>` : ''}`);
  const z = (it.z || []).map((x) => RK_NAME[x]).filter(Boolean);
  if (z.length) parts.push(`<div>${esc(z.join(' · '))}</div>`);
  if (it.ug) parts.push(`<div>Untergrund: ${esc(RK_UG_NAME[it.ug] || it.ug)}</div>`);
  if (it.n) parts.push(`<div>${esc(it.n)}</div>`);
  const src = it.src === 'milon' ? `in Milon eingetragen${it.updatedAt ? ` am ${new Date(it.updatedAt).toLocaleDateString('de-DE')}` : ''}` : it.src === 'claude' ? 'von Claude eingetragen' : 'aus deiner Zeichnung';
  parts.push(`<div class="rk-pop-s">${it.name ? `${esc(it.name)} · ` : ''}${rkKm(it.m)} km · ${esc(src)}</div>`);
  if (it.u) parts.push(`<div class="rk-pop-s bad">Zuordnung unsicher: ${esc(it.u)}</div>`);
  return `<div class="rk-pop">${parts.join('')}</div>`;
}

/* ---------- Standort (v98, Wunsch des Nutzers 15.12.2026) ----------
 * Blauer Punkt mit Genauigkeitskreis. Der Standort bleibt auf dem Gerät: nichts wird gespeichert oder gesendet.
 * Knopf links unter dem Zoom: tippen = an und mitführen · Karte verschieben = Mitführen aus (Punkt bleibt) · erneut tippen = wieder
 * mitführen · tippen beim Mitführen = aus. Beim Verlassen der Seite endet die Ortung. */
let rkLoc = { watch: null, on: false, follow: false, pos: null, marker: null, circle: null, btn: null, warned: false };
const RK_LOC_COL = '#0a84ff';
function rkLocStop() {
  if (rkLoc.watch != null && navigator.geolocation) navigator.geolocation.clearWatch(rkLoc.watch);
  rkLoc.marker?.remove(); rkLoc.circle?.remove();
  rkLoc = { watch: null, on: false, follow: false, pos: null, marker: null, circle: null, btn: rkLoc.btn, warned: false };
  rkLocBtn();
}
function rkLocBtn() {
  const b = rkLoc.btn;
  if (!b || !b.isConnected) return;
  b.classList.toggle('is-on', rkLoc.on);
  b.classList.toggle('is-follow', rkLoc.on && rkLoc.follow);
  b.setAttribute('aria-pressed', String(rkLoc.on));
  b.title = !rkLoc.on ? 'Mein Standort' : rkLoc.follow ? 'Standort aus' : 'Karte wieder mitführen';
}
function rkLocAddControl() {
  const Ctl = L.Control.extend({
    options: { position: 'topleft' },
    onAdd() {
      const d = L.DomUtil.create('div', 'leaflet-bar rk-loc-ctl');
      const b = L.DomUtil.create('button', 'rk-loc-btn', d);
      b.type = 'button';
      b.setAttribute('aria-label', 'Mein Standort');
      b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M20 4 4 11.2l7.1 1.7L12.8 20z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
      L.DomEvent.disableClickPropagation(d);
      L.DomEvent.on(b, 'click', (e) => { L.DomEvent.preventDefault(e); rkLocToggle(); });
      rkLoc.btn = b;
      return d;
    },
  });
  new Ctl().addTo(rkMap);
  rkLocBtn();
}
function rkLocToggle() {
  if (!navigator.geolocation) { toast('Dieses Gerät gibt keinen Standort heraus.'); return; }
  if (rkLoc.on && rkLoc.follow) { rkLocStop(); return; }
  if (rkLoc.on) { rkLoc.follow = true; rkLocBtn(); if (rkLoc.pos) rkLocCenter(true); return; }
  rkLoc.on = true; rkLoc.follow = true; rkLocBtn();
  rkLoc.watch = navigator.geolocation.watchPosition(rkLocUpdate, rkLocError, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
}
function rkLocCenter(first) {
  if (!rkMap || !rkLoc.pos) return;
  if (first && rkMap.getZoom() < 15) rkMap.setView(rkLoc.pos, 15);
  else rkMap.panTo(rkLoc.pos);
}
function rkLocUpdate(p) {
  if (!rkMap || !rkMap.getContainer().isConnected) { rkLocStop(); return; }
  const first = !rkLoc.pos;
  const ll = [p.coords.latitude, p.coords.longitude];
  const acc = Math.max(0, p.coords.accuracy || 0);
  rkLoc.pos = ll;
  if (!rkLoc.marker) {
    rkLoc.circle = L.circle(ll, { radius: acc, color: RK_LOC_COL, weight: 1, opacity: 0.5, fillColor: RK_LOC_COL, fillOpacity: 0.12, interactive: false }).addTo(rkMap);
    rkLoc.marker = L.marker(ll, { icon: L.divIcon({ className: 'rk-loc-dot', iconSize: [18, 18] }), interactive: false, keyboard: false, zIndexOffset: 1000 }).addTo(rkMap);
  } else {
    rkLoc.circle.setLatLng(ll).setRadius(acc);
    rkLoc.marker.setLatLng(ll);
  }
  if (rkLoc.follow) rkLocCenter(first);
}
function rkLocError(e) {
  if (e.code === 1) {
    toast('Standort nicht erlaubt. Erlauben: iPhone-Einstellungen → Datenschutz & Sicherheit → Ortungsdienste → Safari-Websites → „Beim Verwenden der App“.');
    rkLocStop();
    return;
  }
  if (!rkLoc.pos && !rkLoc.warned) { rkLoc.warned = true; toast('Standort gerade nicht gefunden – Milon sucht weiter.'); }
}
window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/radkarte')) rkLocStop(); });

/* ---------- Straßennetz (Kacheln) ---------- */
const rkTileKey = (lat, lon) => `${Math.floor(lat * 10)}_${Math.floor(lon * 10)}`;
function rkTilesIn(s, w, n, e) {
  const out = [];
  for (let a = Math.floor(s * 10); a <= Math.floor(n * 10); a++) for (let o = Math.floor(w * 10); o <= Math.floor(e * 10); o++) out.push(`${a}_${o}`);
  const have = new Set([...(rkData.netz?.tiles || []), ...(rkData.wege?.tiles || [])]);
  return out.filter((k) => have.has(k));
}
async function rkNetEnsure(keys) {
  const ver = `${rkData.netz?.version || ''}|${rkData.wege?.version || ''}`;
  if (rkNet.version !== ver) rkNet = { version: ver, tiles: new Map(), links: new Map(), adj: new Map(), loading: new Map(), jx: new Map() };
  await Promise.all(keys.map((k) => {
    if (rkNet.tiles.has(k)) return null;
    if (!rkNet.loading.has(k)) rkNet.loading.set(k, rkNetLoadTile(k));
    return rkNet.loading.get(k);
  }));
}
async function rkTileFile(dir, ver, k) {
  const ck = `${dir}-${ver}-${k}`;
  let d = await rkCacheGet(ck);
  if (d) return d;
  const gh = GHSync.getConfig();
  if (!gh) return null;
  const r = await GHSync.readFile(gh, `radkarte/${dir}/${k}.json`);
  d = r?.data || null;
  if (d) await rkCachePut(ck, d);
  return d;
}
async function rkNetLoadTile(k) {
  const want = [];
  if ((rkData.netz?.tiles || []).includes(k)) want.push(['netz', rkData.netz.version || '']);
  if ((rkData.wege?.tiles || []).includes(k)) want.push(['wege', rkData.wege.version || '']);   // v100: Feld-/Waldwege
  let ds;
  try { ds = await Promise.all(want.map(([dir, v]) => rkTileFile(dir, v, k))); } catch { rkNet.loading.delete(k); return; }
  ds.forEach((d, i) => {
    const wege = want[i][0] === 'wege';
    for (const l of d?.links || []) {
      const pts = rkDecode(l.p);
      const [a, b] = wege ? [l.a, l.b] : l.id.split('~')[0].split('-');
      let s = 90, w = 180, n = -90, e = -180;
      for (const [la, lo] of pts) { if (la < s) s = la; if (la > n) n = la; if (lo < w) w = lo; if (lo > e) e = lo; }
      const link = { ...l, pts, a, b, bb: [s, w, n, e], w: wege };
      rkNet.links.set(l.id, link);
      for (const node of [a, b]) { if (!rkNet.adj.has(node)) rkNet.adj.set(node, []); rkNet.adj.get(node).push(l.id); }
      // Abzweig mitten an einem netz/-Abschnitt: Knoten des Feldwegs ↔ dieser Abschnitt (beide Richtungen)
      for (const [end, node] of [['ja', a], ['jb', b]]) {
        if (!l[end]) continue;
        for (const [x, y] of [[node, l[end]], ['L' + l[end], node]]) { if (!rkNet.jx.has(x)) rkNet.jx.set(x, []); rkNet.jx.get(x).push(y); }
      }
    }
  });
  rkNet.tiles.set(k, true);
}
/** Netz im Bearbeiten-Modus dünn anzeigen (ab Zoom 14, damit man sieht, was antippbar ist). */
async function rkShowNet() {
  if (!rkMap) return;
  const g = rkG('netz');
  if (rkMap.getZoom() < 14) { g.clearLayers(); g.rkKeys = ''; rkHint(); return; }
  const b = rkMap.getBounds();
  const keys = rkTilesIn(b.getSouth(), b.getWest(), b.getNorth(), b.getEast()).slice(0, 12);
  await rkNetEnsure(keys);
  const sig = keys.join(',');
  if (g.rkKeys === sig) { rkHint(); return; }
  g.clearLayers(); g.rkKeys = sig;
  const ks = new Set(keys);
  for (const l of rkNet.links.values()) {
    if (!ks.has(rkTileKey(l.pts[Math.floor(l.pts.length / 2)][0], l.pts[Math.floor(l.pts.length / 2)][1]))) continue;
    if (l.w) rkLine(l.pts, { color: '#8a4f00', weight: 2, dashArray: '5 4', opacity: 0.7, interactive: false }).addTo(g);   // v100: Feld-/Waldweg, Pfad
    else rkLine(l.pts, { color: '#1e1c19', weight: l.h === 'x' ? 1 : 2, opacity: l.h === 'x' ? 0.35 : 0.45, interactive: false }).addTo(g);
  }
  rkApplyLayers();
  rkHint();
}

/** Nächster Netz-Abschnitt zum Tipp-Punkt (Abstand in Bildschirm-Pixeln), höchstens 28 px. */
function rkNearestLink(latlng) {
  const P = rkMap.latLngToLayerPoint(latlng);
  const tol = 28;
  const pad = rkMap.layerPointToLatLng(L.point(P.x + tol, P.y + tol));
  const dLat = Math.abs(pad.lat - latlng.lat), dLon = Math.abs(pad.lng - latlng.lng);
  let best = null, bd = tol;
  for (const l of rkNet.links.values()) {
    const [s, w, n, e] = l.bb;
    if (latlng.lat < s - dLat || latlng.lat > n + dLat || latlng.lng < w - dLon || latlng.lng > e + dLon) continue;
    let prev = rkMap.latLngToLayerPoint(l.pts[0]);
    for (let i = 1; i < l.pts.length; i++) {
      const cur = rkMap.latLngToLayerPoint(l.pts[i]);
      const d = L.LineUtil.pointToSegmentDistance(P, prev, cur);
      if (d < bd) { bd = d; best = { link: l, i }; }
      prev = cur;
    }
  }
  return best;
}

/** Kürzester Weg (Dijkstra) von irgendeinem Knoten der Auswahl zu einem Knoten des Ziel-Abschnitts. */
function rkRoute(fromNodes, target) {
  const dist = new Map(), prev = new Map(), done = new Set();
  const heap = [];
  const push = (n, d) => { heap.push([d, n]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  for (const n of fromNodes) { dist.set(n, 0); push(n, 0); }
  const goal = new Set([target.a, target.b]);
  while (heap.length) {
    const [d, n] = pop();
    if (done.has(n)) continue;
    done.add(n);
    if (goal.has(n)) {
      const path = [];
      let cur = n;
      while (prev.has(cur)) { const [lid, from] = prev.get(cur); path.unshift(lid); cur = from; }
      return path;
    }
    if (d > 40000) break;   // höchstens ca. 40 km Umweg-Kosten
    const step = (lid, o, cost) => { const nd = d + cost; if (nd < (dist.get(o) ?? Infinity)) { dist.set(o, nd); prev.set(o, [lid, n]); push(o, nd); } };
    for (const lid of rkNet.adj.get(n) || []) {
      const l = rkNet.links.get(lid);
      step(lid, l.a === n ? l.b : l.a, l.m * (RK_COST[l.h] || 1.5));
      // v100: Abzweig eines Feldwegs mitten an diesem Straßenabschnitt – über den (ganzen) Abschnitt zum Feldweg
      for (const k of rkNet.jx.get('L' + lid) || []) step(lid, k, l.m / 2 * (RK_COST[l.h] || 1.5));
    }
    for (const lid of rkNet.jx.get(n) || []) {   // v100: vom Feldweg auf die Straße, an der er abzweigt
      const l = rkNet.links.get(lid);
      if (l) for (const o of [l.a, l.b]) step(lid, o, l.m / 2 * (RK_COST[l.h] || 1.5));
    }
  }
  return null;
}

/* ---------- Bearbeiten ---------- */
function rkSetMode(mode) {
  rkEdit = { mode, sel: [], pt: null, form: null };
  document.querySelectorAll('[data-act="rk-mode"]').forEach((b) => b.classList.toggle('is-on', b.dataset.mode === mode));
  rkG('sel').clearLayers();
  if (!rkU.pending) rkG('uref').clearLayers();
  if (rkMap) rkMap.closePopup();
  document.getElementById('rk-map')?.classList.toggle('is-edit', mode !== 'view');
  if (mode === 'view') { rkG('netz').clearLayers(); rkG('netz').rkKeys = ''; rkPanel(''); rkApplyLayers(); return; }
  rkApplyLayers();
  rkShowNet();
}
function rkHint() {
  if (rkEdit.mode === 'view' || rkEdit.mode === 'unsicher' || rkEdit.sel.length || rkEdit.pt || rkEdit.zeichen) return;
  if (rkEdit.mode === 'strecke' && rkU.pending) {
    rkPanel(`<p class="small rk-hint">Tippe Anfang und Ende auf der richtigen Straße – deine Farbe ist schon vorgewählt. Dein Strich ist gestrichelt zu sehen.</p>
      <div class="btn-row"><button class="btn btn-sm btn-ghost" data-act="rk-u-back">Zurück zur Liste</button></div>`);
    return;
  }
  const low = rkMap && rkMap.getZoom() < 14;
  const t = rkEdit.mode === 'strecke'
    ? (low ? 'Näher heranzoomen – dann erscheinen die Straßen zum Antippen.' : 'Tippe auf eine Straße oder einen Feldweg (braun gestrichelt). Tippst du danach ein zweites Stück an, nimmt Milon den Weg dazwischen.')
    : 'Tippe auf die Stelle für ein X, eine Notiz oder einen Bergauf-Pfeil – auf einen vorhandenen Punkt, um ihn zu ändern, oder auf Handschrift aus deiner Zeichnung, um sie zu löschen.';
  rkPanel(`<p class="small rk-hint">${esc(t)}</p><div class="btn-row"><button class="btn btn-sm btn-ghost" data-act="rk-mode" data-mode="view">Fertig</button></div>`);
}
function rkPanel(html) {
  const el = document.getElementById('rk-panel');
  if (!el) return;
  el.hidden = !html;
  el.innerHTML = html;
  if (html) rkInfoShow(false);   // Vollbild (v109): Bearbeiten-Fenster und Ebenen teilen sich den unteren Rand
}
/** Ebenen & Legende als Fenster über der Vollbild-Karte (v109, Wunsch des Nutzers 21.12.2026). */
function rkInfoShow(show) {
  const el = document.getElementById('rk-info');
  if (!el) return;
  el.hidden = !show;
  document.querySelector('[data-act="rk-info"]')?.setAttribute('aria-expanded', String(show));
}

async function rkOnMapClick(e) {
  if (rkEdit.mode === 'view') rkInfoShow(false);
  if (rkEdit.mode === 'view' || rkEdit.mode === 'unsicher') return;
  if (rkEdit.mode === 'punkt') { rkNewPoint(e.latlng); return; }
  if (rkMap.getZoom() < 14) { rkMap.setView(e.latlng, 15); return; }
  const k = rkTileKey(e.latlng.lat, e.latlng.lng);
  const [a, o] = k.split('_').map(Number);
  await rkNetEnsure(rkTilesIn((a - 1) / 10, (o - 1) / 10, (a + 1.99) / 10, (o + 1.99) / 10));
  const hit = rkNearestLink(e.latlng);
  if (!hit) return;
  const lid = hit.link.id;
  if (rkEdit.sel.includes(lid)) {
    rkEdit.sel = rkEdit.sel.filter((x) => x !== lid);          // nochmal antippen = abwählen
  } else if (!rkEdit.sel.length) {
    rkEdit.sel = [lid];
  } else {
    // Weg von der Auswahl zum neuen Abschnitt: Kacheln zwischen beiden laden
    const nodes = new Set();
    let s = e.latlng.lat, n = s, w = e.latlng.lng, ea = w;
    for (const id of rkEdit.sel) {
      const l = rkNet.links.get(id);
      nodes.add(l.a); nodes.add(l.b);
      s = Math.min(s, l.bb[0]); w = Math.min(w, l.bb[1]); n = Math.max(n, l.bb[2]); ea = Math.max(ea, l.bb[3]);
    }
    await rkNetEnsure(rkTilesIn(s - 0.05, w - 0.05, n + 0.05, ea + 0.05).slice(0, 30));
    const path = rkRoute([...nodes], hit.link) || [];
    rkEdit.sel = [...new Set([...rkEdit.sel, ...path, lid])];
  }
  rkDrawSel();
  rkStreckePanel();
  rkKeepVisible(e.latlng);
}
/** Tippstelle nicht unter dem Feld verschwinden lassen: wenn nötig die Karte nach oben schieben. */
function rkKeepVisible(latlng) {
  const panel = document.getElementById('rk-panel');
  if (!panel || panel.hidden || !rkMap) return;
  const mapBox = rkMap.getContainer().getBoundingClientRect();
  const top = panel.getBoundingClientRect().top - mapBox.top;
  const p = rkMap.latLngToContainerPoint(latlng);
  const panelBox = panel.getBoundingClientRect();
  const overlapsX = p.x + mapBox.left >= panelBox.left - 10 && p.x + mapBox.left <= panelBox.right + 10;
  if (overlapsX && p.y > top - 30) rkMap.panBy([0, p.y - (top - 30) / 2], { animate: true });
}
function rkDrawSel() {
  const g = rkG('sel');
  g.clearLayers();
  for (const id of rkEdit.sel) {
    const l = rkNet.links.get(id);
    if (!l) continue;
    rkLine(l.pts, { color: '#1e1c19', weight: 11, opacity: 0.35, interactive: false }).addTo(g);
    rkLine(l.pts, { color: '#ffffff', weight: 2, opacity: 0.95, dashArray: '6 6', interactive: false }).addTo(g);
  }
  rkApplyLayers();
}
/** Wirksame Bewertung eines Netz-Abschnitts (Änderung aus Milon, sonst Zeichnung – bei Teilstücken das längste). */
function rkLinkRating(lid) {
  const own = rkAend().strassen.find((x) => x.id === lid);
  if (own) return own.deleted ? { b: null, z: [], n: '', ug: null } : { b: own.b || null, z: own.z || [], n: own.n || '', ug: own.ug || null };
  const parts = (rkData.strassen?.items || []).filter((it) => (it.l || it.id) === lid).sort((x, y) => y.m - x.m);
  return parts.length ? { b: parts[0].b || null, z: parts[0].z || [], n: parts[0].n || '', ug: parts[0].ug || null } : { b: null, z: [], n: '', ug: null };
}
function rkStreckePanel() {
  if (!rkEdit.sel.length) { rkEdit.form = null; rkPanel(''); rkHint(); return; }
  const rs = rkEdit.sel.map(rkLinkRating);
  const same = (f) => rs.every((r) => JSON.stringify(f(r)) === JSON.stringify(f(rs[0])));
  if (!rkEdit.form && rkU.pending) rkEdit.form = { b: rkU.pending.b, z: [...rkU.pending.z], n: '' };   // „Andere Straße“: Farbe der Zeichnung
  if (!rkEdit.form) {
    rkEdit.form = {
      b: same((r) => r.b) ? rs[0].b : null,
      z: same((r) => [...r.z].sort()) ? [...rs[0].z] : [],
      n: same((r) => r.n) ? rs[0].n : '',
      ug: same((r) => r.ug) ? rs[0].ug : null,
    };
  }
  if (!('lauf' in rkEdit.form)) {   // v99: Laufstrecke unabhängig von der Bewertung; null = nicht angetippt
    const ls = rkEdit.sel.map(rkLinkLauf);
    Object.assign(rkEdit.form, { lauf: null, lauf0: ls.every(Boolean) ? 'ja' : ls.some(Boolean) ? 'teils' : 'nein', n0: rkEdit.form.n, rt: false });
  }
  const f = rkEdit.form;
  const m = rkEdit.sel.reduce((a, id) => a + (rkNet.links.get(id)?.m || 0), 0);
  const names = [...new Set(rkEdit.sel.map((id) => rkNet.links.get(id)?.n).filter(Boolean))];
  const hasAny = rs.some((r) => r.b || r.z.length || r.n || r.ug);
  const osm = [...new Set(rkEdit.sel.map((id) => rkNet.links.get(id)).filter((l) => l?.w).map((l) => RK_OSM_S[l.s] || 'keine Angabe'))];
  rkPanel(`<div class="rk-ph"><b>${rkEdit.sel.length} ${rkEdit.sel.length === 1 ? 'Abschnitt' : 'Abschnitte'} · ${rkKm(m)} km</b>
      ${names.length ? `<div class="small muted">${esc(names.slice(0, 3).join(', '))}${names.length > 3 ? ' …' : ''}</div>` : ''}
      <div class="small muted">Weitere Straße antippen = Weg dorthin dazu · Markierte antippen = abwählen</div></div>
    <div class="rk-chips" role="group" aria-label="Bewertung">${RK_RATE.map((k) => `<button class="rk-chip ${f.b === k ? 'is-on' : ''}" data-act="rk-f-b" data-k="${k}"><i style="--c:${RK_COL[k]}"></i>${esc(RK_NAME[k])}</button>`).join('')}</div>
    <div class="rk-ug"><span class="small muted">Untergrund${osm.length ? ` · OpenStreetMap: ${esc(osm.join(', '))}` : ''}</span>
      <div class="rk-chips" role="group" aria-label="Untergrund">${RK_UG.map((k) => `<button class="rk-chip ${f.ug === k ? 'is-on' : ''}" data-act="rk-f-ug" data-k="${k}" aria-pressed="${f.ug === k}"><i style="--c:${RK_UG_COL[k]}"></i>${esc(RK_UG_NAME[k])}</button>`).join('')}</div></div>
    <div class="rk-chips" role="group" aria-label="Zusätze und Laufstrecke">${RK_EXTRA.map((k) => `<button class="rk-chip ${f.z.includes(k) ? 'is-on' : ''}" data-act="rk-f-z" data-k="${k}"><i style="--c:${RK_COL[k]}"></i>${esc(RK_NAME[k])}</button>`).join('')}<button class="rk-chip ${(f.lauf ?? f.lauf0 === 'ja') ? 'is-on' : ''} ${f.lauf === null && f.lauf0 === 'teils' ? 'is-part' : ''}" data-act="rk-f-lauf" aria-pressed="${!!(f.lauf ?? f.lauf0 === 'ja')}"><i class="rk-dot-lauf" style="--c:${RK_COL.laufen}"></i>Laufstrecke${f.lauf === null && f.lauf0 === 'teils' ? ' (teilweise)' : ''}</button></div>
    <input class="rk-in" id="rk-f-n" type="text" placeholder="Notiz (optional), z. B. Schlaglöcher" value="${esc(f.n)}">
    <div class="btn-row">
      <button class="btn btn-sm" data-act="rk-save-strecke">Speichern</button>
      ${hasAny ? '<button class="btn btn-sm btn-danger" data-act="rk-del-strecke">Bewertung entfernen</button>' : ''}
      <button class="btn btn-sm btn-ghost" data-act="rk-cancel">Abbrechen</button>
    </div>`);
}
function rkSaveStrecke(remove = false) {
  const f = rkEdit.form;
  const n = (document.getElementById('rk-f-n')?.value || '').trim();
  // v99: Nur „Laufstrecke“ angetippt → Bewertungen bleiben unangetastet (sonst würde eine gemischte Auswahl ohne Farbe die Bewertungen löschen)
  const laufTouched = !remove && f.lauf !== null && f.lauf !== undefined;
  const ratingTouched = f.rt || n !== (f.n0 || '').trim();
  const writeRating = remove || ratingTouched || !laufTouched;
  if (!remove && !f.b && !f.z.length && !n && !f.ug) { remove = true; }
  const now = new Date().toISOString();
  const a = rkAend();
  if (laufTouched) {
    for (const id of rkEdit.sel) {
      const l = rkNet.links.get(id);
      if (!l || rkLinkLauf(id) === f.lauf && !(rkData.strassen?.laufen || []).some((x) => (x.l || x.id) === id && x.id.includes('#'))) continue;
      a.strassen = a.strassen.filter((x) => x.id !== 'lauf:' + id);
      a.strassen.push({ id: 'lauf:' + id, k: 'lauf', l: id, ...(f.lauf ? {} : { deleted: true }), ...(l.n ? { name: l.n } : {}), p: rkEncode(l.pts), m: l.m, src: 'milon', updatedAt: now });
    }
    if (f.lauf && !rkOn().laufen) store.set(RK_KEYS.ebenen, { ...rkOn(), laufen: true });   // sonst sieht man die neue Laufstrecke nicht
  }
  for (const id of writeRating ? rkEdit.sel : []) {
    const l = rkNet.links.get(id);
    if (!l) continue;
    const rec = remove
      ? { id, deleted: true, p: rkEncode(l.pts), m: l.m, src: 'milon', updatedAt: now }
      : { id, ...(f.b ? { b: f.b } : {}), ...(f.z.length ? { z: [...f.z].sort() } : {}), ...(f.ug ? { ug: f.ug } : {}), ...(n ? { n } : {}), ...(l.n ? { name: l.n } : {}),
        p: rkEncode(l.pts), m: l.m, src: 'milon', updatedAt: now };
    a.strassen = a.strassen.filter((x) => x.id !== id);
    a.strassen.push(rec);
  }
  const fromU = rkU.pending;
  if (fromU) rkUMark(a, fromU.id, 'anders');
  rkSaveAend(a);
  rkEdit.sel = []; rkEdit.form = null;
  rkDrawSel();
  rkDrawData();
  if (fromU) { rkU.pending = null; rkUList(fromU.id); return; }
  rkPanel(''); rkHint();
}

/* Punkte */
function rkNearestPoint(latlng) {
  const P = rkMap.latLngToLayerPoint(latlng);
  let best = null, bd = 22;
  for (const p of rkEffective().pts) {
    const d = P.distanceTo(rkMap.latLngToLayerPoint([p.lat, p.lon]));
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
/** Handgeschriebene Gruppe (Wort, Pfeil) aus der Zeichnung beim Tipp-Punkt, höchstens 16 px entfernt; nur sichtbare Ebenen. */
function rkNearestZeichen(latlng) {
  const on = rkOn();
  const P = rkMap.latLngToLayerPoint(latlng);
  let best = null, bd = 16;
  for (const z of rkEffective().zeichen) {
    if (!z.id || !on[z.k === 'bergauf' ? 'bergauf' : 'notizen']) continue;
    const pts = (z._pts ||= rkDecode(z.p)).map((q) => rkMap.latLngToLayerPoint(q));
    for (let i = 1; i < pts.length; i++) {
      const d = L.LineUtil.pointToSegmentDistance(P, pts[i - 1], pts[i]);
      if (d < bd) { bd = d; best = z; }
    }
  }
  return best;
}
function rkZeichenPanel(z, latlng) {
  const grp = rkEffective().zeichen.filter((x) => x.id === z.id);
  rkEdit.pt = null;
  rkEdit.zeichen = { id: z.id, k: z.k, latlng, n: grp.length };
  const g = rkG('sel');
  g.clearLayers();
  for (const x of grp) {
    rkLine(x._pts ||= rkDecode(x.p), { color: '#1e1c19', weight: 10, opacity: 0.35, interactive: false }).addTo(g);
    rkLine(x._pts, { color: '#ffffff', weight: 2, opacity: 0.95, dashArray: '4 4', interactive: false }).addTo(g);
  }
  rkApplyLayers();
  const what = z.k === 'bergauf' ? 'Bergauf-Pfeil' : z.k === 'schrift' ? 'Schrift' : 'Notiz';
  rkPanel(`<div class="rk-ph"><b>${what} aus deiner Zeichnung</b>
      <div class="small muted">${grp.length} ${grp.length === 1 ? 'Strich' : 'Striche'} – Löschen entfernt alle markierten zusammen.</div></div>
    <div class="btn-row">
      <button class="btn btn-sm btn-danger" data-act="rk-del-z">Löschen</button>
      <button class="btn btn-sm" data-act="rk-z-new">Neuer Punkt hier</button>
      <button class="btn btn-sm btn-ghost" data-act="rk-cancel">Abbrechen</button>
    </div>`);
  rkKeepVisible(latlng);
}
function rkDeleteZeichen() {
  const z = rkEdit.zeichen;
  if (!z) return;
  const a = rkAend();
  a.punkte = a.punkte.filter((x) => x.id !== z.id);
  a.punkte.push({ id: z.id, k: 'zeichen', deleted: true, lat: Math.round(z.latlng.lat * 1e5) / 1e5, lon: Math.round(z.latlng.lng * 1e5) / 1e5, src: 'milon', updatedAt: new Date().toISOString() });
  rkSaveAend(a);
  rkEdit.zeichen = null;
  rkG('sel').clearLayers();
  rkDrawData();
  rkPanel(''); rkHint();
}
async function rkNewPoint(latlng, force = false) {
  const near = force ? null : rkNearestPoint(latlng);
  if (near) { rkEditPoint(near); return; }
  const zn = force ? null : rkNearestZeichen(latlng);
  if (zn) { rkZeichenPanel(zn, latlng); return; }
  rkEdit.zeichen = null;
  const r = await rkBearingAt(latlng);
  rkEdit.pt = { id: `m${Date.now().toString(36)}`, k: 'x', lat: Math.round(latlng.lat * 1e5) / 1e5, lon: Math.round(latlng.lng * 1e5) / 1e5, t: '', r, isNew: true };
  rkPointPanel();
  rkKeepVisible(latlng);
}
function rkEditPoint(p) {
  rkEdit.pt = { ...p, isNew: false };
  rkPointPanel();
  rkKeepVisible(L.latLng(p.lat, p.lon));
}
/** Richtung der Straße an der Stelle (für den Bergauf-Pfeil), in Grad von Norden; ohne Netz 0. */
async function rkBearingAt(latlng) {
  if (rkMap.getZoom() >= 13) {
    await rkNetEnsure(rkTilesIn(latlng.lat - 0.02, latlng.lng - 0.03, latlng.lat + 0.02, latlng.lng + 0.03));
    const hit = rkNearestLink(latlng);
    if (hit) {
      const [la1, lo1] = hit.link.pts[hit.i - 1], [la2, lo2] = hit.link.pts[hit.i];
      return Math.round((Math.atan2((lo2 - lo1) * Math.cos((la1 * Math.PI) / 180), la2 - la1) * 180) / Math.PI + 360) % 360;
    }
  }
  return 0;
}
function rkPointPanel() {
  const p = rkEdit.pt;
  const g = rkG('sel');
  g.clearLayers();
  L.circleMarker([p.lat, p.lon], { radius: 16, color: '#1e1c19', weight: 2, dashArray: '4 4', fill: false, interactive: false }).addTo(g);
  rkApplyLayers();
  const fromDrawing = p.src === 'zeichnung';
  rkPanel(`<div class="rk-ph"><b>${p.isNew ? 'Neuer Punkt' : 'Punkt ändern'}</b>${fromDrawing ? '<div class="small muted">aus deiner Zeichnung</div>' : ''}</div>
    <div class="rk-chips" role="group" aria-label="Art">${['x', 'notiz', 'bergauf'].map((k) => `<button class="rk-chip ${p.k === k ? 'is-on' : ''}" data-act="rk-p-k" data-k="${k}">${esc(RK_PT_NAME[k])}</button>`).join('')}</div>
    ${p.k === 'bergauf' ? `<div class="btn-row rk-dir"><span class="small muted">Pfeil zeigt bergauf (${p.r}°)</span><button class="btn btn-sm btn-ghost" data-act="rk-p-flip">Richtung umdrehen</button></div>` : ''}
    <input class="rk-in" id="rk-p-t" type="text" placeholder="${p.k === 'notiz' ? 'Text der Notiz' : p.k === 'bergauf' ? 'Steigung (optional), z. B. 12 %' : 'Grund (optional), z. B. Schotter'}" value="${esc(p.t || '')}">
    <div class="btn-row">
      <button class="btn btn-sm" data-act="rk-save-pt">Speichern</button>
      ${p.isNew ? '' : '<button class="btn btn-sm btn-danger" data-act="rk-del-pt">Löschen</button>'}
      <button class="btn btn-sm btn-ghost" data-act="rk-cancel">Abbrechen</button>
    </div>`);
}
function rkSavePoint(remove = false) {
  const p = rkEdit.pt;
  const t = (document.getElementById('rk-p-t')?.value || '').trim();
  if (!remove && p.k === 'notiz' && !t) { document.getElementById('rk-p-t')?.focus(); return; }
  const now = new Date().toISOString();
  const a = rkAend();
  const rec = remove
    ? { id: p.id, deleted: true, lat: p.lat, lon: p.lon, src: 'milon', updatedAt: now }
    : { id: p.id, k: p.k, lat: p.lat, lon: p.lon, ...(t ? { t } : {}), ...(p.k === 'bergauf' ? { r: p.r || 0 } : {}), src: 'milon', updatedAt: now };
  a.punkte = a.punkte.filter((x) => x.id !== p.id);
  a.punkte.push(rec);
  rkSaveAend(a);
  rkEdit.pt = null;
  rkG('sel').clearLayers();
  rkDrawData();
  rkPanel(''); rkHint();
}

function handleRkAction(act, el) {
  if (act === 'rk-layer') {
    const on = rkOn();
    on[el.dataset.id] = !on[el.dataset.id];
    store.set(RK_KEYS.ebenen, on);
    el.classList.toggle('is-on', on[el.dataset.id]);
    el.setAttribute('aria-pressed', String(on[el.dataset.id]));
    rkApplyLayers();
  } else if (act === 'rk-info') {
    const el2 = document.getElementById('rk-info');
    rkInfoShow(!!el2?.hidden);
  } else if (act === 'rk-bg') {
    store.set(RK_KEYS.bg, el.dataset.bg);
    el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('is-on', b === el));
    rkSetBase(el.dataset.bg);
  } else if (act === 'rk-mode') {
    if (rkMap) { rkU.pending = null; rkSetMode(el.dataset.mode); }
  } else if (act === 'rk-f-lauf') {
    rkEdit.form.n = document.getElementById('rk-f-n')?.value || '';
    const cur = rkEdit.form.lauf ?? rkEdit.form.lauf0 === 'ja';
    rkEdit.form.lauf = !cur;
    rkStreckePanel();
  } else if (act === 'rk-f-b') {
    rkEdit.form.rt = true;
    rkEdit.form.n = document.getElementById('rk-f-n')?.value || '';
    rkEdit.form.b = rkEdit.form.b === el.dataset.k ? null : el.dataset.k;
    rkStreckePanel();
  } else if (act === 'rk-f-z') {
    rkEdit.form.rt = true;
    rkEdit.form.n = document.getElementById('rk-f-n')?.value || '';
    const z = new Set(rkEdit.form.z);
    if (z.has(el.dataset.k)) z.delete(el.dataset.k); else z.add(el.dataset.k);
    rkEdit.form.z = [...z];
    rkStreckePanel();
  } else if (act === 'rk-f-ug') {   // v100: Untergrund, nochmal antippen = keiner
    rkEdit.form.rt = true;
    rkEdit.form.n = document.getElementById('rk-f-n')?.value || '';
    rkEdit.form.ug = rkEdit.form.ug === el.dataset.k ? null : el.dataset.k;
    rkStreckePanel();
  } else if (act === 'rk-save-strecke') rkSaveStrecke(false);
  else if (act === 'rk-del-strecke') rkSaveStrecke(true);
  else if (act === 'rk-p-k') {
    rkEdit.pt.t = document.getElementById('rk-p-t')?.value || '';
    rkEdit.pt.k = el.dataset.k;
    rkPointPanel();
  } else if (act === 'rk-p-flip') {
    rkEdit.pt.t = document.getElementById('rk-p-t')?.value || '';
    rkEdit.pt.r = ((Number(rkEdit.pt.r) || 0) + 180) % 360;
    rkPointPanel();
  } else if (act === 'rk-save-pt') rkSavePoint(false);
  else if (act === 'rk-del-pt') rkSavePoint(true);
  else if (act === 'rk-del-z') rkDeleteZeichen();
  else if (act === 'rk-z-new') { const ll = rkEdit.zeichen?.latlng; rkEdit.zeichen = null; if (ll) rkNewPoint(ll, true); }
  else if (act === 'rk-u-open') rkUList();
  else if (act === 'rk-u-ok') rkUDecide('ok');
  else if (act === 'rk-u-weg') rkUDecide('weg');
  else if (act === 'rk-u-next') rkUStep(1);
  else if (act === 'rk-u-prev') rkUStep(-1);
  else if (act === 'rk-u-anders') rkUAnders();
  else if (act === 'rk-u-ganz') rkUTeil('ganz');
  else if (act === 'rk-u-mz') { if (rkU.mz) rkU.mz.on = !rkU.mz.on; rkUShow(); }
  else if (act === 'rk-u-mb') rkUMisch('ganz', el.dataset.b || null, !!rkU.mz?.on);
  else if (act === 'rk-u-mzganz') rkUMisch('ganz', undefined, true);
  else if (act === 'rk-u-mzweg') rkUMisch('weg', undefined, false);
  else if (act === 'rk-u-mlassen') rkUMisch('lassen');
  else if (act === 'rk-u-lassen') rkUTeil('lassen');
  else if (act === 'rk-u-teilweg') rkUTeil('weg');
  else if (act === 'rk-u-back') { const id = rkU.pending?.id; rkU.pending = null; rkUList(id); }
  else if (act === 'rk-u-close') { rkU.pending = null; rkSetMode('view'); rkG('uref').clearLayers(); }
  else if (act === 'rk-cancel') {
    rkEdit.sel = []; rkEdit.form = null; rkEdit.pt = null; rkEdit.zeichen = null;
    rkG('sel').clearLayers();
    rkPanel(''); rkHint();
  }
}

/* ---------- Unsichere Stellen (v93, Idee des Nutzers 14.12.2026, Plan vom 15.12.2026) ----------
   Striche der Zeichnung, die beim Einrasten nicht sicher zugeordnet wurden (radkarte/unsicher.json): nacheinander ansehen –
   Passt / Andere Straße / Weglassen / Später. Entscheidung in aenderungen.json → unsicher[] ({ id, s, updatedAt }). */
const RK_WHY = {
  'keine GPS-Fahrt': 'Laut GPS bist du dort nie gefahren.',
  'Länge passt nicht': 'Gezeichnete Länge und Straße passen nicht zusammen.',
  'weit weg': 'Dein Strich liegt deutlich neben der Straße.',
  'keine Straße in der Nähe': 'Keine passende Straße in der Nähe gefunden.',
};
/* v94 (Wunsch des Nutzers 15.12.2026): dazu teilweise gefärbte Abschnitte (unsicher.json → teil[], werkzeuge/teilweise.py):
   Ganz färben / So lassen / Stück entfernen – Entscheidung ebenfalls in aenderungen.json → unsicher[] (s ganz | lassen | weg). */
function rkUAll() {
  return [...(rkData.unsicher?.items || []), ...(rkData.unsicher?.teil || []).map((t) => ((t.art = 'teil'), t)),
    ...(rkData.unsicher?.misch || []).map((t) => ((t.art = 'misch'), t))];   // v95: zwei Bewertungen / Zusatz nur auf einem Teil
}
const rkUPts = (e) => (e._d ||= rkDecode(e.d || e.p));
function rkUOpenItems() {
  const done = new Set(rkAend().unsicher.map((x) => x.id));
  return rkUAll().filter((e) => !done.has(e.id));
}
function rkUHtml() {
  const all = rkUAll();
  if (!all.length) return '';
  const open = rkUOpenItems().length;
  return `<div class="btn-row rk-u-row">${open ? `<button class="btn btn-sm" data-act="rk-u-open">Stellen prüfen (${open} offen)</button>` : ''}
    <span class="small muted">${open ? `${all.length - open} von ${all.length} erledigt` : `Alle ${all.length} Stellen erledigt.`}</span></div>`;
}
function rkUMark(a, id, s) {
  a.unsicher = (a.unsicher || []).filter((x) => x.id !== id);
  a.unsicher.push({ id, s, updatedAt: new Date().toISOString() });
}
/** Liste öffnen (nächste Stelle zum Kartenausschnitt zuerst); keep = bei dieser Stelle bleiben bzw. dort weitermachen. */
function rkUList(keep) {
  if (!rkMap) return;
  const open = rkUOpenItems();
  if (!open.length) { rkSetMode('view'); rkG('uref').clearLayers(); rkDrawData(); return; }
  const c = rkMap.getCenter();
  const dist = (e) => { const d = rkUPts(e); const q = d[Math.floor(d.length / 2)]; return c.distanceTo(q); };
  const keepIdx = keep ? rkU.order.indexOf(keep) : -1;
  if (!keep || keepIdx < 0) rkU.order = open.map((e) => [dist(e), e.id]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  else rkU.order = rkU.order.filter((id) => id === keep || open.some((e) => e.id === id));
  const ids = new Set(open.map((e) => e.id));
  let cur = keep && ids.has(keep) ? keep : null;
  if (!cur) {                                   // erledigt → die nächste in der Reihenfolge
    const after = keepIdx >= 0 ? rkU.order.slice(keepIdx).find((id) => ids.has(id)) : null;
    cur = after || rkU.order.find((id) => ids.has(id));
  }
  rkU.order = rkU.order.filter((id) => ids.has(id));
  rkU.cur = cur;
  if (rkEdit.mode !== 'unsicher') rkSetMode('unsicher');
  rkUShow();
}
function rkUStep(dir) {
  const i = rkU.order.indexOf(rkU.cur);
  rkU.cur = rkU.order[(i + dir + rkU.order.length) % rkU.order.length];
  rkUShow();
}
function rkUShow() {
  const e = rkUAll().find((x) => x.id === rkU.cur);
  if (!e) return;
  if (e.art === 'teil') { rkUShowTeil(e); return; }
  if (e.art === 'misch') { rkUShowMisch(e); return; }
  const d = rkUPts(e);
  const col = RK_COL[e.cat] || '#888888';
  const ref = rkG('uref');
  ref.clearLayers();
  rkLine(d, { color: '#1e1c19', weight: 8, opacity: 0.3, interactive: false }).addTo(ref);
  rkLine(d, { color: col, weight: 4, opacity: 1, dashArray: '8 6', interactive: false }).addTo(ref);
  const sel = rkG('sel');
  sel.clearLayers();
  const byId = new Map((rkData.strassen?.items || []).map((it) => [it.id, it]));
  const prop = e.items.map((id) => byId.get(id)).filter(Boolean).map((it) => rkDecode(it.p));
  for (const pts of prop) {
    rkLine(pts, { color: '#1e1c19', weight: 11, opacity: 0.35, interactive: false }).addTo(sel);
    rkLine(pts, { color: '#ffffff', weight: 2, opacity: 0.95, dashArray: '6 6', interactive: false }).addTo(sel);
  }
  rkApplyLayers();
  const why = e.why.split(', ').map((w) => RK_WHY[w] || w).join(' ');
  const n = rkU.order.length, i = rkU.order.indexOf(e.id) + 1;
  rkPanel(`<div class="rk-ph"><b>Stelle ${i} von ${n} · unsicher zugeordnet</b><div class="small muted">${esc(why)}</div></div>
    <div class="small rk-u-lines"><span><i class="rk-sw rk-sw-dash" style="--c:${col}"></i> Dein Strich: ${esc(RK_NAME[e.cat] || e.cat)}, ${rkKm(e.m_draw)} km</span>
      <span>${prop.length ? `<i class="rk-sw rk-u-sel"></i> Mein Vorschlag: ${rkKm(e.m_road)} km` : 'Kein Vorschlag – keine passende Straße gefunden.'}</span></div>
    <div class="btn-row">
      ${prop.length ? '<button class="btn btn-sm" data-act="rk-u-ok">Passt</button>' : ''}
      <button class="btn btn-sm" data-act="rk-u-anders">Andere Straße</button>
      <button class="btn btn-sm btn-danger" data-act="rk-u-weg">Weglassen</button>
    </div>
    ${rkUNav()}`);
  const b = L.latLngBounds(d);
  for (const pts of prop) b.extend(L.latLngBounds(pts));
  rkUFit(b);
}
function rkUFit(b) {
  const panel = document.getElementById('rk-panel');
  const ph = panel && !panel.hidden ? panel.getBoundingClientRect().height : 0;
  const wide = window.innerWidth >= 768;
  rkMap.fitBounds(b, { paddingTopLeft: [30, 60], paddingBottomRight: [wide ? 440 : 30, wide ? 30 : ph + 30], maxZoom: 17 });
}
const rkUNav = () => `<div class="btn-row">
      <button class="btn btn-sm btn-ghost" data-act="rk-u-prev" aria-label="Vorige Stelle">‹ Zurück</button>
      <button class="btn btn-sm btn-ghost" data-act="rk-u-next">Später ›</button>
      <button class="btn btn-sm btn-ghost" data-act="rk-u-close">Schließen</button>
    </div>`;
/** Teilweise gefärbter Abschnitt: ganzer Abschnitt weiß gestrichelt, gefärbter Teil hervorgehoben. */
function rkUShowTeil(e) {
  const d = rkUPts(e);
  const key = e.b || e.z?.[0] || 'unbekannt';
  const col = RK_COL[key] || '#888888';
  const ref = rkG('uref');
  ref.clearLayers();
  rkLine(d, { color: '#1e1c19', weight: 11, opacity: 0.35, interactive: false }).addTo(ref);
  rkLine(d, { color: '#ffffff', weight: 2, opacity: 0.95, dashArray: '6 6', interactive: false }).addTo(ref);
  const sel = rkG('sel');
  sel.clearLayers();
  const byId = new Map((rkData.strassen?.items || []).map((it) => [it.id, it]));
  for (const it of e.items.map((id) => byId.get(id)).filter(Boolean)) {
    const pts = rkDecode(it.p);
    rkLine(pts, { color: '#1e1c19', weight: 9, opacity: 0.5, interactive: false }).addTo(sel);
    rkLine(pts, { color: col, weight: 6, opacity: 1, interactive: false }).addTo(sel);
  }
  rkApplyLayers();
  const n = rkU.order.length, i = rkU.order.indexOf(e.id) + 1;
  const what = [e.b ? RK_NAME[e.b] : null, ...(e.z || []).map((z) => RK_NAME[z])].filter(Boolean).join(' + ');
  rkPanel(`<div class="rk-ph"><b>Stelle ${i} von ${n} · nur teilweise gefärbt</b>
      <div class="small muted">Nur ${Math.round(e.m_bunt)} von ${Math.round(e.m)} m dieses Abschnitts${e.name ? ` (${esc(e.name)})` : ''} haben deine Farbe – gilt sie für den ganzen?</div></div>
    <div class="small rk-u-lines"><span><i class="rk-sw" style="--c:${col}"></i> Gefärbt: ${esc(what)}</span>
      <span><i class="rk-sw rk-u-sel"></i> Ganzer Abschnitt: ${rkKm(e.m)} km</span></div>
    <div class="btn-row">
      <button class="btn btn-sm" data-act="rk-u-ganz">Ganz färben</button>
      <button class="btn btn-sm" data-act="rk-u-lassen">So lassen</button>
      <button class="btn btn-sm btn-danger" data-act="rk-u-teilweg">Stück entfernen</button>
    </div>
    ${rkUNav()}`);
  rkUFit(L.latLngBounds(d));
}
/* v95 (Wunsch des Nutzers 15.12.2026): Abschnitt ganz gefärbt, aber zwei Bewertungen (bklar false) und/oder ein Zusatz (zc) nur auf einem Teil. */
function rkUShowMisch(e) {
  const d = rkUPts(e);
  const ref = rkG('uref');
  ref.clearLayers();
  rkLine(d, { color: '#1e1c19', weight: 15, opacity: 0.3, interactive: false }).addTo(ref);
  rkLine(d, { color: '#ffffff', weight: 2, opacity: 0.95, dashArray: '6 6', interactive: false }).addTo(ref);
  const sel = rkG('sel');
  sel.clearLayers();
  const byId = new Map((rkData.strassen?.items || []).map((it) => [it.id, it]));
  for (const it of e.items.map((id) => byId.get(id)).filter(Boolean)) {
    const pts = rkDecode(it.p);
    if (e.zc && (it.z || []).includes(e.zc)) rkLine(pts, { color: RK_COL[e.zc], weight: 14, opacity: 0.95, interactive: false }).addTo(sel);
    rkLine(pts, { color: '#1e1c19', weight: 8, opacity: 0.5, interactive: false }).addTo(sel);
    rkLine(pts, { color: RK_COL[it.b] || '#bbbbbb', weight: 5, opacity: 1, interactive: false }).addTo(sel);
  }
  rkApplyLayers();
  if (rkU.mz?.id !== e.id) rkU.mz = { id: e.id, on: !!e.zc && e.zc_m >= e.m / 2 };
  const n = rkU.order.length, i = rkU.order.indexOf(e.id) + 1;
  const bName = (b) => (b ? RK_NAME[b] : 'ohne Bewertung');
  const lines = [];
  if (!e.bklar) lines.push(e.bs.map(([b, m]) => `${esc(bName(b))} ${m} m`).join(', '));
  if (e.zc) lines.push(`„${esc(RK_NAME[e.zc])}“ nur auf ${e.zc_m} von ${Math.round(e.m)} m`);
  const head = !e.bklar ? 'zwei Bewertungen' : 'Zusatz nur teilweise';
  const btns = !e.bklar
    ? `${e.zc ? `<div class="rk-chips"><button class="rk-chip ${rkU.mz.on ? 'is-on' : ''}" data-act="rk-u-mz"><i style="--c:${RK_COL[e.zc]}"></i>${esc(RK_NAME[e.zc])} für ganzen Abschnitt</button></div>` : ''}
      <div class="btn-row">${e.bs.map(([b]) => `<button class="btn btn-sm" data-act="rk-u-mb" data-b="${b || ''}">Ganz: ${esc(bName(b))}</button>`).join('')}
        <button class="btn btn-sm" data-act="rk-u-mlassen">So lassen</button></div>`
    : `<div class="btn-row"><button class="btn btn-sm" data-act="rk-u-mzganz">Zusatz ganz</button>
        <button class="btn btn-sm" data-act="rk-u-mlassen">So lassen</button>
        <button class="btn btn-sm btn-danger" data-act="rk-u-mzweg">Zusatz entfernen</button></div>`;
  rkPanel(`<div class="rk-ph"><b>Stelle ${i} von ${n} · ${head}</b>
      <div class="small muted">${e.name ? `${esc(e.name)}, ${rkKm(e.m)} km: ` : `${rkKm(e.m)} km: `}${lines.join(' · ')}</div></div>
    ${btns}
    ${rkUNav()}`);
  rkUFit(L.latLngBounds(d));
}
/** b: gewählte Bewertung (undefined = die schon klare), zc: Zusatz dazu ja/nein; s = Entscheidung für unsicher[]. */
function rkUMisch(s, b, zc) {
  const e = rkUAll().find((x) => x.id === rkU.cur);
  if (!e) return;
  const a = rkAend();
  if (s !== 'lassen') {
    const bb = b === undefined ? e.b : b;
    const z = [...new Set([...(e.zfix || []), ...(zc && e.zc ? [e.zc] : [])])].sort();
    a.strassen = a.strassen.filter((x) => x.id !== e.lid);
    a.strassen.push({ id: e.lid, ...(bb ? { b: bb } : {}), ...(z.length ? { z } : {}), ...(e.n ? { n: e.n } : {}), ...(e.name ? { name: e.name } : {}),
      p: e.p, m: e.m, src: 'milon', updatedAt: new Date().toISOString() });
  }
  rkUMark(a, e.id, s);
  rkSaveAend(a);
  rkDrawData();
  rkUList(e.id);
}
function rkUTeil(s) {
  const e = rkUAll().find((x) => x.id === rkU.cur);
  if (!e) return;
  const a = rkAend();
  const now = new Date().toISOString();
  if (s !== 'lassen') {
    a.strassen = a.strassen.filter((x) => x.id !== e.lid);
    a.strassen.push(s === 'ganz'
      ? { id: e.lid, ...(e.b ? { b: e.b } : {}), ...(e.z?.length ? { z: [...e.z].sort() } : {}), ...(e.n ? { n: e.n } : {}), ...(e.name ? { name: e.name } : {}),
        p: e.p, m: e.m, src: 'milon', updatedAt: now }
      : { id: e.lid, deleted: true, p: e.p, m: e.m, src: 'milon', updatedAt: now });
  }
  rkUMark(a, e.id, s);
  rkSaveAend(a);
  rkDrawData();
  rkUList(e.id);
}
function rkUDecide(s) {
  const a = rkAend();
  rkUMark(a, rkU.cur, s);
  rkSaveAend(a);
  rkDrawData();
  rkUList(rkU.cur);
}
function rkUAnders() {
  const e = rkUAll().find((x) => x.id === rkU.cur);
  if (!e) return;
  const isExtra = RK_EXTRA.includes(e.cat);
  rkU.pending = { id: e.id, b: isExtra ? null : e.cat, z: isExtra ? [e.cat] : [] };
  rkSetMode('strecke');
  rkG('sel').clearLayers();
  rkApplyLayers();
}

function rkTileHtml() {
  if (!GHSync.getConfig()) return '';
  return mehrTile('#/radkarte', 'map', 'Radkarte', 'Straßen, Heatmap, Notizen');
}
