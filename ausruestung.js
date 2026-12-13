'use strict';

/* =========================================================================
   Milon – Ausrüstung (Wunsch des Nutzers 29.11.2026, seit v61)
   #/ausruestung: Räder, Schuhe, Rolle mit km, Stunden, Einheiten (drinnen/draußen getrennt), Ausgemustertes zum Aufklappen.
   #/ausruestung/<id>: Zahlen, Standard für …, km pro Jahr, Komponenten (km seit Einbau, zählt draußen/drinnen/beides,
   eigene Wechselgrenze, „Gewechselt“ → Frühere Komponenten), Notizen, letzte Einheiten.
   „Einheit erfassen“ (einheit.js): Abschnitt Ausrüstung über der Kleidung – Rad (drinnen dazu die Rolle) bzw. Schuh.
   Daten im privaten Daten-Repository:
   - ausruestung.json (schreibt Milon; angelegt aus dem Strava-Export): items[] (id fest, kind rad|schuh|rolle, name, brand,
     model, retired, limitKm, components[], notes[], updatedAt), defaults { lauf, rad_draussen, rad_drinnen, mtb, rolle, updatedAt }.
     Abgleich: je Teil (Rad/Schuh) gewinnt das neueste updatedAt, Standard ebenso.
   - health/ausruestung.json (Action, training/ausruestung.py): alle Rad-/Lauf-Einheiten mit km, h, drinnen/draußen (o: i|o)
     und Ausrüstung aus Strava-Export, Regeln des Nutzers oder dem Standard beim Abruf (fest an der Einheit).
   - Änderung je Einheit: einheiten.json → entries[].gear { rad, rolle, schuh } (nur Abweichungen; '' = bewusst ohne). Vorrang.
   ========================================================================= */
const AR_PATH = 'ausruestung.json';
const AR_UNITS_PATH = 'health/ausruestung.json';
const AR_KEYS = { cat: 'milon.ausruestung.v1', units: 'milon.ausruestung.einheiten.v1' };
const AR_KINDS = [['rad', 'Räder', 'Rad'], ['schuh', 'Schuhe', 'Schuh'], ['rolle', 'Rolle', 'Rolle']];   // Reihenfolge: Wunsch des Nutzers
const AR_ORDER = { rad: 0, schuh: 1, rolle: 2 };
const AR_COMP_NAMES = ['Kette', 'Kassette', 'Mantel vorne', 'Mantel hinten', 'Bremsbeläge'];
// Vorbelegung „Zählt für“ nach Art (änderbar): Kette läuft auf der Rolle mit; beim Direktantrieb-Hometrainer ist das Hinterrad ab, die Rolle hat
// eine eigene Kassette, gebremst wird drinnen nicht (Angabe des Nutzers 29.11.2026)
const AR_COMP_COUNTS = { kette: 'beides', kassette: 'draussen', 'mantel vorne': 'draussen', 'mantel hinten': 'draussen', bremsbeläge: 'draussen' };
const AR_COUNTS = [['draussen', 'Draußen'], ['drinnen', 'Drinnen'], ['beides', 'Beides']];
const AR_COUNTS_TEXT = { draussen: 'zählt draußen', drinnen: 'zählt drinnen', beides: 'zählt drinnen + draußen' };
const AR_DEFAULTS = { rad: [['rad_draussen', 'Rennrad draußen'], ['rad_drinnen', 'Rolle / Zwift'], ['mtb', 'Mountainbike']], schuh: [['lauf', 'Laufen']], rolle: [['rolle', 'Zwift']] };
const AR_DEFAULT_TAG = { rad_draussen: 'draußen', rad_drinnen: 'Rolle', mtb: 'MTB', lauf: 'Laufen', rolle: 'Zwift' };   // kurz für die Liste
const AR_WARN = 0.9;   // Hinweis ab 90 % der eigenen Wechselgrenze

const arCat = () => { const d = store.get(AR_KEYS.cat, null); return d && Array.isArray(d.items) ? d : null; };
const arUnitsRaw = () => store.get(AR_KEYS.units, null)?.units || [];
const arItem = (id) => arCat()?.items.find((x) => x.id === id) || null;
const arFmt = (x) => Math.round(x || 0).toLocaleString('de-DE');
const arToday = () => dayKey(new Date());
const arDate = (k) => (k ? dateYear(k) : '–');   // immer mit Jahr (Wunsch des Nutzers 29.11.2026: bei älterer Ausrüstung wichtig)
const arUid = (p) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/* ---------- Abgleich ---------- */
function arMerge(a, b) {
  if (!a?.items) return b;
  if (!b?.items) return a;
  const deleted = [...new Set([...(a.deleted || []), ...(b.deleted || [])])].sort();
  const gone = new Set(deleted);
  const by = new Map();
  for (const it of [...b.items, ...a.items]) {
    if (!it?.id || gone.has(it.id)) continue;
    const cur = by.get(it.id);
    if (!cur || String(it.updatedAt || '') > String(cur.updatedAt || '')) by.set(it.id, it);
  }
  const items = [...by.values()].sort((x, y) => (AR_ORDER[x.kind] ?? 9) - (AR_ORDER[y.kind] ?? 9));
  const da = a.defaults || {}, dbb = b.defaults || {};
  return { app: 'milon-ausruestung', version: 1, info: b.info || a.info, items,
    defaults: String(da.updatedAt || '') > String(dbb.updatedAt || '') ? da : dbb, deleted };
}
const arKey = (s) => JSON.stringify([(s?.items || []).map((x) => `${x.id}@${x.updatedAt}`).sort(), s?.defaults?.updatedAt || '', [...(s?.deleted || [])].sort()]);
/** Von syncUnitLog (einheit.js) aufgerufen. true = lokal hat sich etwas geändert. */
async function syncAusruestung() {
  const c = GHSync.getConfig();
  if (!c || navigator.onLine === false) return false;
  const beforeUnits = store.get(AR_KEYS.units, null)?.updated || '';
  try {
    const r = await GHSync.readFile(c, AR_UNITS_PATH);
    if (Array.isArray(r?.data?.units)) store.set(AR_KEYS.units, r.data);
  } catch { /* Datei fehlt oder offline */ }
  const local = arCat() || { app: 'milon-ausruestung', version: 1, items: [], defaults: {}, deleted: [] };
  const before = arKey(local);
  const res = await GHSync.syncFile(AR_PATH, { local, merge: arMerge, equals: (x, y) => arKey(x) === arKey(y), message: 'Milon: Ausrüstung' });
  const merged = arMerge(arCat() || local, res.data);
  store.set(AR_KEYS.cat, merged);
  if (arKey(merged) !== arKey(res.data)) sync.again = true;
  return arKey(merged) !== before || (store.get(AR_KEYS.units, null)?.updated || '') !== beforeUnits;
}
function arSave(cat) { store.set(AR_KEYS.cat, cat); scheduleSync(600); }
function arUpdateItem(id, fn) {
  const cat = arCat();
  const i = cat.items.findIndex((x) => x.id === id);
  if (i < 0) return;
  const it = JSON.parse(JSON.stringify(cat.items[i]));
  fn(it);
  it.updatedAt = new Date().toISOString();
  cat.items[i] = it;
  arSave(cat);
}

/* ---------- Einheiten mit wirksamer Ausrüstung ---------- */
/** Änderungen aus „Einheit erfassen“ je Garmin-ID; Plan-Einträge ohne ID: einzige Einheit derselben Sportart am selben Tag. */
function arOverrides(units) {
  const byDay = new Map();
  for (const u of units) { const k = `${u.d}|${u.s}`; byDay.set(k, [...(byDay.get(k) || []), u.id]); }
  const out = {};
  for (const e of (typeof getUnitEntries === 'function' ? getUnitEntries() : [])) {
    if (!e.gear || !Object.keys(e.gear).length) continue;
    let aid = e.activityId ? String(e.activityId) : null;
    if (!aid) { const c = byDay.get(`${e.date}|${KL_SPORT[e.sport]}`) || []; if (c.length === 1) aid = c[0]; }
    if (aid) out[aid] = { ...(out[aid] || {}), ...e.gear };
  }
  return out;
}
/** Basis-Ausrüstung einer Einheit (ohne Änderungen aus Milon) als { rad, rolle, schuh }. */
function arBase(u, kindOf) {
  const g = {};
  for (const id of u.g || []) { const k = kindOf.get(id); if (k) g[k] = id; }
  return g;
}
function arUnits() {
  const cat = arCat();
  const kindOf = new Map((cat?.items || []).map((i) => [i.id, i.kind]));
  const units = arUnitsRaw();
  const ov = arOverrides(units);
  return units.map((u) => {
    const g = arBase(u, kindOf);
    for (const [k, v] of Object.entries(ov[u.id] || {})) { if (v) g[k] = v; else delete g[k]; }
    return { ...u, gear: g, own: !!ov[u.id] };
  });
}
const arUses = (u, id) => u.gear.rad === id || u.gear.schuh === id || u.gear.rolle === id;
function arStats(id, units) {
  const s = { km: 0, h: 0, n: 0, kmIn: 0, kmOut: 0, first: null, last: null, years: {}, list: [] };
  for (const u of units) {
    if (!arUses(u, id)) continue;
    s.km += u.km; s.h += u.h; s.n += 1;
    if (u.o === 'i') s.kmIn += u.km; else s.kmOut += u.km;
    s.first = !s.first || u.d < s.first ? u.d : s.first;
    s.last = !s.last || u.d > s.last ? u.d : s.last;
    s.years[u.d.slice(0, 4)] = (s.years[u.d.slice(0, 4)] || 0) + u.km;
    s.list.push(u);
  }
  return s;
}
/** km einer Komponente: Einheiten des Rads (bzw. der Rolle) ab Einbau bis vor dem Ausbau, je nach „Zählt für“, plus „Schon gefahren“.
 *  onlyWith (seit v62, Wunsch des Nutzers 29.11.2026): Komponente der Rolle zählt nur, wenn eines dieser Räder drauf war –
 *  z. B. zwei Kassetten auf dem Hometrainer, je eine für 11- und 12-fach. Leer = alle Fahrten. */
function arCompKm(c, itemId, units) {
  let km = Number(c.startKm) || 0;
  for (const u of units) {
    if (!arUses(u, itemId) || u.d < c.installed || (c.removed && u.d >= c.removed)) continue;
    if (c.onlyWith?.length && !c.onlyWith.includes(u.gear.rad)) continue;
    if ((c.counts === 'draussen' && u.o === 'i') || (c.counts === 'drinnen' && u.o !== 'i')) continue;
    km += u.km;
  }
  return km;
}
/** Komponenten (und der Schuh selbst) nahe oder über der eigenen Wechselgrenze. */
function arWarnings(it, units) {
  const out = [];
  for (const c of (it.components || []).filter((x) => !x.removed && Number(x.limitKm) > 0)) {
    const km = arCompKm(c, it.id, units);
    if (km >= AR_WARN * c.limitKm) out.push(`${c.name}: ${arFmt(km)} von ${arFmt(c.limitKm)} km`);
  }
  if (Number(it.limitKm) > 0) {
    const km = arStats(it.id, units).km;
    if (km >= AR_WARN * it.limitKm) out.push(`${arFmt(km)} von ${arFmt(it.limitKm)} km`);
  }
  return out;
}
const arOnlyText = (c) => (c.onlyWith?.length ? ` · nur mit ${c.onlyWith.map((id) => arItem(id)?.name || id).join(', ')}` : '');
const arDefaultTags = (id) => {
  const d = arCat()?.defaults || {};
  const tags = Object.keys(AR_DEFAULT_TAG).filter((k) => d[k] === id).map((k) => AR_DEFAULT_TAG[k]);
  return tags.length ? `<div class="ar-tags"><span class="chip">Standard ${esc(tags.join(' · '))}</span></div>` : '';
};
const arSplitHtml = (s, kind) => (s.kmIn > 0 && s.kmOut > 0
  ? `<div class="ar-split ${kind === 'schuh' ? 'is-run' : ''}" aria-hidden="true"><i style="width:${Math.round((s.kmOut / s.km) * 100)}%"></i></div>` : '');
function arSubText(it, s) {
  const parts = [];
  if (s.kmIn > 0 && s.kmOut > 0) parts.push(`${arFmt(s.kmOut)} draußen · ${arFmt(s.kmIn)} ${it.kind === 'schuh' ? 'Laufband' : 'drinnen'}`);
  parts.push(`${arFmt(s.h)} h`, `${s.n} ${s.n === 1 ? 'Einheit' : 'Einheiten'}`);
  if (s.last) parts.push(`zuletzt ${arDate(s.last)}`);
  return parts.join(' · ');
}

/* ---------- Kachel im Training-Tab ---------- */
function arTileHtml() {
  const cat = arCat();
  if (!cat?.items?.length) return '';
  const units = arUnits();
  const warn = cat.items.filter((x) => !x.retired).flatMap((it) => arWarnings(it, units).map((w) => `${it.name} – ${w}`));
  return trLinkRow('#/ausruestung', 'Ausrüstung', 'Räder, Schuhe, Rolle – km und Komponenten',
    warn.length ? `${warn[0]}${warn.length > 1 ? ` (+${warn.length - 1})` : ''}` : '');
}

/* ---------- Seiten ---------- */
function renderAusruestung(arg) {
  const cat = arCat();
  if (!cat) {
    app.innerHTML = `<div class="page">${topbar({ backHref: '#/training', title: 'Ausrüstung' })}
      <section class="card"><p class="small muted">Die Ausrüstung wird beim nächsten Abgleich geladen (ausruestung.json im Daten-Repository).</p></section></div>`;
    return;
  }
  const it = arg ? arItem(arg) : null;
  if (arg && !it) { redirect('#/ausruestung'); return; }
  app.innerHTML = it ? arDetailHtml(it, arUnits()) : arListHtml(cat, arUnits());
}
function arRowHtml(it, units) {
  const s = arStats(it.id, units);
  const warn = it.retired ? [] : arWarnings(it, units);
  const lim = Number(it.limitKm) > 0 ? Number(it.limitKm) : null;   // Balken zur eigenen Wechselgrenze auch in der Liste (Wunsch des Nutzers 30.11.2026)
  const limHtml = lim && !it.retired ? `<div class="ar-prog ${s.km >= AR_WARN * lim ? 'is-warn' : ''}" role="img" aria-label="${arFmt(s.km)} von ${arFmt(lim)} km"><i style="width:${Math.min(100, Math.round((s.km / lim) * 100))}%"></i></div>
    ${s.km >= AR_WARN * lim ? '' : `<div class="small muted">${arFmt(s.km)} von ${arFmt(lim)} km (Wechselgrenze)</div>`}` : '';
  return `<a class="tile ar-row" href="#/ausruestung/${encodeURIComponent(it.id)}">
    <div class="ar-row-head"><span class="ar-name">${esc(it.name)}</span><span class="ar-km sv">${arFmt(s.km)} km</span></div>
    ${it.retired ? '' : arDefaultTags(it.id)}
    ${arSplitHtml(s, it.kind)}
    <div class="small muted">${esc(arSubText(it, s))}</div>
    ${limHtml}
    ${warn.map((w) => `<div class="small bad">${esc(w)}</div>`).join('')}
  </a>`;
}
function arListHtml(cat, units) {
  const last = (it) => arStats(it.id, units).last || '';
  const active = cat.items.filter((x) => !x.retired);
  const retired = cat.items.filter((x) => x.retired);
  const sec = AR_KINDS.map(([k, title]) => {
    const list = active.filter((x) => x.kind === k).sort((a, b) => (last(b) || '9999').localeCompare(last(a) || '9999'));   // neu (noch ohne Einheit) oben
    return list.length ? `<h2 class="section-title">${esc(title)}</h2>${list.map((x) => arRowHtml(x, units)).join('')}` : '';
  }).join('');
  const stand = store.get(AR_KEYS.units, null)?.updated;
  return `<div class="page">${topbar({ backHref: '#/training', title: 'Ausrüstung' })}
    ${sec || '<section class="card"><p class="small muted">Noch nichts eingetragen.</p></section>'}
    ${retired.length ? `<details class="ar-retired"><summary class="section-title">Ausgemustert (${retired.length})</summary>${retired.map((x) => arRowHtml(x, units)).join('')}</details>` : ''}
    <button class="btn ar-wide" data-act="ar-item-new">+ Rad, Schuh oder Rolle</button>
    <p class="small muted ar-foot">Kilometer aus Garmin bzw. Strava (Distanz der Aufzeichnung), Stunden = Bewegungszeit${stand ? ` · Stand ${esc(arDate(stand.slice(0, 10)))}` : ''}.
      Neue Einheiten bekommen beim Abruf den Standard ihrer Sportart – ändern beim Erfassen.</p>
  </div>`;
}
function arDetailHtml(it, units) {
  const s = arStats(it.id, units);
  const d = arCat().defaults || {};
  const years = Object.entries(s.years).sort((a, b) => b[0].localeCompare(a[0]));
  const maxY = Math.max(1, ...years.map(([, v]) => v));
  const comps = it.components || [];
  const active = comps.filter((c) => !c.removed).sort((a, b) => String(b.installed).localeCompare(String(a.installed)));
  const old = comps.filter((c) => c.removed).sort((a, b) => String(b.removed).localeCompare(String(a.removed)));
  const compRow = (c) => {
    const km = arCompKm(c, it.id, units);
    const lim = Number(c.limitKm) > 0 ? Number(c.limitKm) : null;
    const pct = lim ? Math.min(100, Math.round((km / lim) * 100)) : null;
    return `<div class="tile ar-comp ${lim && km >= AR_WARN * lim ? 'is-warn' : ''}">
      <div class="ar-row-head"><span class="ar-name">${esc(c.name)}${c.model ? ` <span class="muted">· ${esc(c.model)}</span>` : ''}</span><span class="ar-km sv">${arFmt(km)} km</span></div>
      ${lim ? `<div class="ar-prog" role="img" aria-label="${pct} % von ${arFmt(lim)} km"><i style="width:${pct}%"></i></div>` : ''}
      <div class="small muted">${esc(AR_COUNTS_TEXT[c.counts] || '')}${arOnlyText(c)} · seit ${esc(dateYear(c.installed))}${Number(c.startKm) ? ` · ${arFmt(c.startKm)} km vorher` : ''}${lim ? ` · Wechsel bei ${arFmt(lim)} km` : ''}</div>
      ${c.note ? `<div class="small">${esc(c.note)}</div>` : ''}
      <div class="ar-btns"><button class="btn btn-sm" data-act="ar-comp-swap" data-id="${esc(it.id)}" data-c="${esc(c.id)}">Gewechselt</button>
        <button class="btn btn-ghost btn-sm" data-act="ar-comp-edit" data-id="${esc(it.id)}" data-c="${esc(c.id)}">Bearbeiten</button></div>
    </div>`;
  };
  const notes = (it.notes || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const lastUnits = s.list.slice().sort((a, b) => b.d.localeCompare(a.d)).slice(0, 6);
  const lim = Number(it.limitKm) > 0 ? Number(it.limitKm) : null;
  const defs = it.retired ? [] : (AR_DEFAULTS[it.kind] || []);
  return `<div class="page">${topbar({ backHref: '#/ausruestung', title: esc(it.name),
    right: `<button class="btn btn-ghost btn-sm" data-act="ar-item-edit" data-id="${esc(it.id)}">Bearbeiten</button>` })}
    <section class="card ar-stats">
      <div class="ar-nums"><div><b class="sv">${arFmt(s.km)}</b><span class="small muted">km</span></div>
        <div><b class="sv">${arFmt(s.h)}</b><span class="small muted">Stunden</span></div>
        <div><b class="sv">${s.n}</b><span class="small muted">Einheiten</span></div></div>
      ${arSplitHtml(s, it.kind)}
      <div class="small muted">${s.kmIn > 0 ? `draußen ${arFmt(s.kmOut)} km · ${it.kind === 'schuh' ? 'Laufband' : 'drinnen'} ${arFmt(s.kmIn)} km · ` : ''}${s.first ? `seit ${esc(dateYear(s.first))}` : 'noch keine Einheit'}${it.brand || it.model ? ` · ${esc([it.brand, it.model].filter(Boolean).join(' '))}` : ''}</div>
      ${it.purchased || it.size ? `<div class="small ar-facts">${[it.purchased ? `Gekauft ${esc(dateYear(it.purchased))}` : '', it.size ? `Größe ${esc(it.size)}` : ''].filter(Boolean).join(' · ')}</div>` : ''}
      ${lim ? `<div class="ar-prog ${s.km >= AR_WARN * lim ? 'is-warn' : ''}" style="margin-top:8px"><i style="width:${Math.min(100, Math.round((s.km / lim) * 100))}%"></i></div><div class="small ${s.km >= AR_WARN * lim ? 'bad' : 'muted'}">${arFmt(s.km)} von ${arFmt(lim)} km (deine Wechselgrenze)</div>` : ''}
      ${it.retired ? `<p class="small muted" style="margin:6px 0 0">Ausgemustert${it.retiredAt ? ` am ${esc(dateYear(it.retiredAt))}` : ''}.</p>` : ''}
    </section>
    ${defs.length ? `<h2 class="section-title">Standard für</h2><div class="ar-defs">${defs.map(([k, l]) =>
      `<button class="pill ${d[k] === it.id ? 'ok' : ''}" data-act="ar-default" data-id="${esc(it.id)}" data-k="${k}" aria-pressed="${d[k] === it.id}">${d[k] === it.id ? '✓ ' : ''}${esc(l)}</button>`).join('')}</div>
      <p class="small muted ar-hint">Neue Einheiten dieser Sportart bekommen beim Abruf diese Ausrüstung.</p>` : ''}
    ${it.kind !== 'schuh' ? `<h2 class="section-title">Komponenten</h2>
      ${active.map(compRow).join('') || '<p class="small muted ar-hint">Noch keine Komponenten.</p>'}
      <button class="btn ar-wide" data-act="ar-comp-new" data-id="${esc(it.id)}">+ Komponente hinzufügen</button>
      ${old.length ? `<details class="ar-old"><summary class="small">Frühere Komponenten (${old.length})</summary>${old.map((c) =>
        `<button class="ar-old-row small" data-act="ar-comp-edit" data-id="${esc(it.id)}" data-c="${esc(c.id)}" aria-label="${esc(`${c.name} bearbeiten oder löschen`)}"><span>${esc(c.name)}${c.model ? ` · ${esc(c.model)}` : ''}<br><span class="muted">${esc(dateYear(c.installed))} – ${esc(dateYear(c.removed))}</span></span><span class="m">${arFmt(arCompKm(c, it.id, units))} km ›</span></button>`).join('')}</details>` : ''}` : ''}
    ${years.length ? `<h2 class="section-title">Kilometer pro Jahr</h2><section class="card ar-years">${years.map(([y, v]) =>
      `<div class="ar-year"><span class="m">${y}</span><span class="ar-ybar"><i style="width:${Math.round((v / maxY) * 100)}%"></i></span><span class="m">${arFmt(v)}</span></div>`).join('')}</section>` : ''}
    <h2 class="section-title">Notizen</h2>
    ${notes.map((n) => `<button class="tile ar-note" data-act="ar-note-edit" data-id="${esc(it.id)}" data-n="${esc(n.id)}"><span class="small muted">${esc(dateYear(n.date))}</span><span>${esc(n.text)}</span></button>`).join('')}
    <button class="btn ar-wide" data-act="ar-note-new" data-id="${esc(it.id)}">+ Notiz</button>
    ${lastUnits.length ? `<h2 class="section-title">Letzte Einheiten</h2><section class="card ar-units">${lastUnits.map((u) =>
      `<div class="ar-unit small"><span>${esc(dateShort(u.d))} · ${esc(u.n || (u.s === 'lauf' ? 'Lauf' : 'Rad'))}${u.o === 'i' ? ' <span class="muted">· drinnen</span>' : ''}${u.own ? ' <span class="muted">· in Milon geändert</span>' : ''}</span><span class="m">${u.km.toLocaleString('de-DE', { maximumFractionDigits: 1 })} km</span></div>`).join('')}</section>` : ''}
  </div>`;
}

/* ---------- Fenster ---------- */
function arModal(html, { onSubmit, onClick } = {}) {
  modalRoot.innerHTML = `<div class="modal-backdrop"><form class="modal ar-modal" role="dialog" aria-modal="true" novalidate>${html}</form></div>`;
  const root = modalRoot.querySelector('.modal-backdrop');
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  const close = (changed) => { modalRoot.innerHTML = ''; document.removeEventListener('keydown', onKey, true); if (changed) route({ keepScroll: true }); };
  root.addEventListener('click', (e) => {
    if (e.target === root) { close(); return; }
    const b = e.target.closest('button');
    if (b?.dataset.ar === 'cancel') { close(); return; }
    onClick?.(e, b, root, close);
  });
  root.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); onSubmit?.(root, close); });
  document.addEventListener('keydown', onKey, true);
  return root;
}
const arErr = (root, sel, text) => { const el = root.querySelector(sel); el.textContent = text; el.hidden = !text; };
const arNum = (v) => { const n = Number(String(v).replace(',', '.')); return v !== '' && Number.isFinite(n) && n >= 0 ? Math.round(n) : null; };
const arSegHtml = (name, opts, cur) => `<div class="seg u-seg" role="radiogroup" data-seg="${name}">${opts.map(([v, l]) =>
  `<button type="button" role="radio" data-v="${v}" class="${cur === v ? 'is-on' : ''}" aria-checked="${cur === v}">${l}</button>`).join('')}</div>`;
const arSegVal = (root, name) => root.querySelector(`[data-seg="${name}"] .is-on`)?.dataset.v || null;
function arSegClick(b) {
  const seg = b?.closest('[data-seg]');
  if (!seg || !b.dataset.v) return false;
  seg.querySelectorAll('button').forEach((x) => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-checked', String(on)); });
  return true;
}

/** Rad, Schuh oder Rolle anlegen bzw. bearbeiten (Name, Marke, Modell, Wechselgrenze beim Schuh, ausmustern). */
function arItemModal(id) {
  const it = id ? arItem(id) : null;
  const kind = it?.kind || 'rad';
  const root = arModal(`<h2>${it ? 'Bearbeiten' : 'Neu: Rad, Schuh oder Rolle'}</h2>
    ${it ? '' : `<fieldset class="u-field"><legend class="k">Art</legend>${arSegHtml('kind', AR_KINDS.map(([k, , l]) => [k, l]), kind)}</fieldset>`}
    <label class="ar-lab"><span>Name</span><input id="ar-name" type="text" maxlength="60" value="${esc(it?.name || '')}" placeholder="z. B. Laufschuh oder Rennrad"></label>
    <div class="ar-two"><label class="ar-lab"><span>Marke <span class="muted">(optional)</span></span><input id="ar-brand" type="text" maxlength="40" value="${esc(it?.brand || '')}"></label>
      <label class="ar-lab"><span>Modell <span class="muted">(optional)</span></span><input id="ar-model" type="text" maxlength="60" value="${esc(it?.model || '')}"></label></div>
    <div class="ar-two"><label class="ar-lab"><span>Gekauft am <span class="muted">(optional)</span></span><input id="ar-bought" type="date" value="${esc(it?.purchased || '')}"></label>
      <label class="ar-lab"><span>Größe <span class="muted">(optional)</span></span><input id="ar-size" type="text" maxlength="40" value="${esc(it?.size || '')}" placeholder="z. B. 42 oder M"></label></div>
    <label class="ar-lab" id="ar-limit-wrap" ${kind === 'schuh' ? '' : 'hidden'}><span>Wechsel bei <span class="muted">(optional, dein Wert, km)</span></span><input id="ar-limit" type="number" inputmode="numeric" min="0" step="50" value="${it?.limitKm ?? ''}"></label>
    ${it ? `<label class="ar-check"><input type="checkbox" id="ar-retired" ${it.retired ? 'checked' : ''}> Ausgemustert <span class="small muted">(bleibt mit allen Kilometern erhalten)</span></label>` : ''}
    <p class="small bad" id="ar-err" hidden></p>
    <div class="modal-actions"><button type="button" class="btn btn-ghost" data-ar="cancel">Abbrechen</button><button type="submit" class="btn btn-primary">Speichern</button></div>`, {
    onClick: (e, b, r) => { if (arSegClick(b)) r.querySelector('#ar-limit-wrap').hidden = arSegVal(r, 'kind') !== 'schuh'; },
    onSubmit: (r, close) => {
      const name = r.querySelector('#ar-name').value.trim();
      if (!name) { arErr(r, '#ar-err', 'Name eingeben.'); r.querySelector('#ar-name').focus(); return; }
      const lim = arNum(r.querySelector('#ar-limit').value);
      const fields = { name, brand: r.querySelector('#ar-brand').value.trim(), model: r.querySelector('#ar-model').value.trim(),
        purchased: r.querySelector('#ar-bought').value || null, size: r.querySelector('#ar-size').value.trim() };   // seit v63
      if (it) {
        const ret = r.querySelector('#ar-retired').checked;
        arUpdateItem(it.id, (x) => { Object.assign(x, fields); x.limitKm = x.kind === 'schuh' ? lim : (x.limitKm ?? null);
          if (ret !== !!x.retired) { x.retired = ret; x.retiredAt = ret ? arToday() : null; } });
      } else {
        const k = arSegVal(r, 'kind') || 'rad';
        const slug = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || k;
        const cat = arCat();
        const nid = `${slug}-${Date.now().toString(36).slice(-4)}`;
        cat.items.push({ id: nid, kind: k, ...fields, limitKm: k === 'schuh' ? lim : null, src: `in Milon angelegt am ${arToday()}`,
          retired: false, components: [], notes: [], updatedAt: new Date().toISOString() });
        arSave(cat);
        close();
        location.hash = `#/ausruestung/${encodeURIComponent(nid)}`;
        return;
      }
      close(true);
    },
  });
  setTimeout(() => root.querySelector('#ar-name')?.focus({ preventScroll: true }), 50);
}

/** Komponente anlegen/bearbeiten. Art frei benennbar; bisherige Namen nur als Vorschläge (Wunsch des Nutzers 29.11.2026). */
function arCompModal(itemId, compId, preset = null) {
  const it = arItem(itemId);
  if (!it) return;
  const c = compId ? (it.components || []).find((x) => x.id === compId) : null;
  const v = c || preset || {};
  const used = new Set(AR_COMP_NAMES);
  for (const x of arCat().items) for (const k of x.components || []) if (k.name) used.add(k.name);
  const auto = (n) => AR_COMP_COUNTS[String(n || '').trim().toLowerCase()] || (it.kind === 'rolle' ? 'drinnen' : 'beides');
  let touched = !!(c || preset);
  const root = arModal(`<h2>${c ? 'Komponente bearbeiten' : 'Neue Komponente'}</h2>
    <p class="small muted">${esc(it.name)}</p>
    <label class="ar-lab"><span>Art</span><input id="ar-c-name" type="text" maxlength="40" list="ar-c-names" value="${esc(v.name || '')}" placeholder="Kette, Mantel hinten, Lenkerband …" autocomplete="off"></label>
    <datalist id="ar-c-names">${[...used].sort((a, b) => a.localeCompare(b, 'de')).map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
    <label class="ar-lab"><span>Bezeichnung <span class="muted">(optional)</span></span><input id="ar-c-model" type="text" maxlength="60" value="${esc(v.model || '')}" placeholder="Modell, z. B. 12-fach"></label>
    ${c?.removed ? `<label class="ar-lab"><span>Ausgebaut am</span><input id="ar-c-rem" type="date" value="${esc(c.removed)}"></label>` : ''}
    <div class="ar-two"><label class="ar-lab"><span>Eingebaut am</span><input id="ar-c-inst" type="date" value="${esc(v.installed || arToday())}"></label>
      <label class="ar-lab"><span>Schon gefahren <span class="muted">(km)</span></span><input id="ar-c-start" type="number" inputmode="numeric" min="0" value="${v.startKm || ''}" placeholder="0"></label></div>
    <fieldset class="u-field"><legend class="k">Zählt für</legend>${arSegHtml('counts', AR_COUNTS, v.counts || auto(v.name))}
      <p class="small muted" id="ar-c-hint" style="margin:6px 0 0"></p></fieldset>
    ${it.kind === 'rolle' ? `<fieldset class="u-field"><legend class="k">Nur mit <span class="muted">(optional)</span></legend>
      ${arCat().items.filter((x) => x.kind === 'rad' && (!x.retired || (v.onlyWith || []).includes(x.id))).map((x) => `<label class="ar-check"><input type="checkbox" data-ar-only="${esc(x.id)}" ${(v.onlyWith || []).includes(x.id) ? 'checked' : ''}> ${esc(x.name)}${x.retired ? ' <span class="small muted">(ausgemustert)</span>' : ''}</label>`).join('')}
      <p class="small muted" style="margin:0">Zählt nur Fahrten mit diesen Rädern auf der Rolle – z. B. eine Kassette je Schaltung. Ohne Haken: alle Fahrten.</p></fieldset>` : ''}
    <label class="ar-lab"><span>Wechsel bei <span class="muted">(optional, dein Wert, km)</span></span><input id="ar-c-limit" type="number" inputmode="numeric" min="0" step="100" value="${v.limitKm ?? ''}"></label>
    <label class="ar-lab"><span>Notiz <span class="muted">(optional)</span></span><input id="ar-c-note" type="text" maxlength="200" value="${esc(v.note || '')}" placeholder="gewachst"></label>
    <p class="small bad" id="ar-err" hidden></p>
    <div class="modal-actions ${c ? 'u-three' : ''}">${c ? '<button type="button" class="btn btn-ghost" data-ar="delete">Löschen</button>' : ''}
      <button type="button" class="btn btn-ghost" data-ar="cancel">Abbrechen</button><button type="submit" class="btn btn-primary">Speichern</button></div>`, {
    onClick: async (e, b, r, close) => {
      if (arSegClick(b)) { touched = true; hint(); return; }
      if (b?.dataset.ar === 'delete') {
        close();
        if (await confirmModal({ title: 'Komponente löschen?', text: `${c.name} wird ganz entfernt (auch nicht unter „Frühere Komponenten“). ${c.removed ? 'Die Kilometer der Einheiten bleiben am Rad.' : 'Für einen Wechsel „Gewechselt“ nehmen.'}`, ok: 'Löschen', danger: true })) {
          arUpdateItem(itemId, (x) => { x.components = (x.components || []).filter((k) => k.id !== c.id); });
          route({ keepScroll: true });
        } else arCompModal(itemId, compId);
      }
    },
    onSubmit: (r, close) => {
      const name = r.querySelector('#ar-c-name').value.trim();
      const inst = r.querySelector('#ar-c-inst').value;
      if (!name) { arErr(r, '#ar-err', 'Art eingeben, z. B. Kette.'); r.querySelector('#ar-c-name').focus(); return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(inst)) { arErr(r, '#ar-err', 'Einbaudatum wählen.'); return; }
      const rem = c?.removed ? r.querySelector('#ar-c-rem').value : null;
      if (c?.removed && !/^\d{4}-\d{2}-\d{2}$/.test(rem)) { arErr(r, '#ar-err', 'Ausbaudatum wählen.'); return; }
      if (rem && inst > rem) { arErr(r, '#ar-err', 'Einbau liegt nach dem Ausbau.'); return; }
      const fields = { name, model: r.querySelector('#ar-c-model').value.trim(), installed: inst, startKm: arNum(r.querySelector('#ar-c-start').value) || 0,
        counts: arSegVal(r, 'counts') || 'beides', limitKm: arNum(r.querySelector('#ar-c-limit').value), note: r.querySelector('#ar-c-note').value.trim() };
      if (rem) fields.removed = rem;
      if (it.kind === 'rolle') fields.onlyWith = [...r.querySelectorAll('[data-ar-only]:checked')].map((x) => x.dataset.arOnly);
      arUpdateItem(itemId, (x) => {
        x.components = x.components || [];
        if (c) Object.assign(x.components.find((k) => k.id === c.id), fields);
        else x.components.push({ id: arUid('k'), ...fields, removed: null });
      });
      close(true);
    },
  });
  const hint = () => {
    const val = arSegVal(root, 'counts');
    root.querySelector('#ar-c-hint').textContent = val === 'draussen' ? 'Nur Einheiten draußen – auf der Rolle ist das Hinterrad ab.'
      : val === 'drinnen' ? 'Nur Einheiten auf der Rolle.' : 'Einheiten drinnen und draußen.';
  };
  root.querySelector('#ar-c-name').addEventListener('input', (e) => {
    if (touched) return;
    const want = auto(e.target.value);
    root.querySelectorAll('[data-seg="counts"] button').forEach((x) => { const on = x.dataset.v === want; x.classList.toggle('is-on', on); x.setAttribute('aria-checked', String(on)); });
    hint();
  });
  hint();
  if (!c && !preset) setTimeout(() => root.querySelector('#ar-c-name')?.focus({ preventScroll: true }), 50);
}

/** „Gewechselt“: Ausbaudatum setzen → Frühere Komponenten; auf Wunsch gleich die neue Komponente gleicher Art eintragen. */
function arSwapModal(itemId, compId) {
  const it = arItem(itemId);
  const c = it?.components?.find((x) => x.id === compId);
  if (!c) return;
  arModal(`<h2>${esc(c.name)} gewechselt</h2>
    <p class="small muted">${esc(it.name)} · eingebaut ${esc(dateYear(c.installed))} · bisher ${arFmt(arCompKm(c, it.id, arUnits()))} km</p>
    <label class="ar-lab"><span>Ausgebaut am</span><input id="ar-s-date" type="date" value="${arToday()}"></label>
    <label class="ar-check"><input type="checkbox" id="ar-s-new" checked> Danach die neue ${esc(c.name)} eintragen</label>
    <p class="small bad" id="ar-err" hidden></p>
    <div class="modal-actions"><button type="button" class="btn btn-ghost" data-ar="cancel">Abbrechen</button><button type="submit" class="btn btn-primary">Speichern</button></div>`, {
    onSubmit: (r, close) => {
      const d = r.querySelector('#ar-s-date').value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < c.installed) { arErr(r, '#ar-err', 'Ausbaudatum wählen (nicht vor dem Einbau).'); return; }
      const next = r.querySelector('#ar-s-new').checked;
      arUpdateItem(itemId, (x) => { x.components.find((k) => k.id === c.id).removed = d; });
      close(!next);
      if (next) arCompModal(itemId, null, { name: c.name, counts: c.counts, limitKm: c.limitKm, installed: d, onlyWith: c.onlyWith || [] });
    },
  });
}

function arNoteModal(itemId, noteId) {
  const it = arItem(itemId);
  if (!it) return;
  const n = noteId ? (it.notes || []).find((x) => x.id === noteId) : null;
  const root = arModal(`<h2>${n ? 'Notiz bearbeiten' : 'Neue Notiz'}</h2><p class="small muted">${esc(it.name)}</p>
    <label class="ar-lab"><span>Datum</span><input id="ar-n-date" type="date" value="${esc(n?.date || arToday())}"></label>
    <label class="ar-lab"><span>Notiz</span><textarea id="ar-n-text" rows="4" maxlength="1000" placeholder="Sattel 3 mm höher …">${esc(n?.text || '')}</textarea></label>
    <p class="small bad" id="ar-err" hidden></p>
    <div class="modal-actions ${n ? 'u-three' : ''}">${n ? '<button type="button" class="btn btn-ghost" data-ar="delete">Löschen</button>' : ''}
      <button type="button" class="btn btn-ghost" data-ar="cancel">Abbrechen</button><button type="submit" class="btn btn-primary">Speichern</button></div>`, {
    onClick: (e, b, r, close) => {
      if (b?.dataset.ar === 'delete') { arUpdateItem(itemId, (x) => { x.notes = (x.notes || []).filter((k) => k.id !== n.id); }); close(true); }
    },
    onSubmit: (r, close) => {
      const text = r.querySelector('#ar-n-text').value.trim();
      const date = r.querySelector('#ar-n-date').value;
      if (!text) { arErr(r, '#ar-err', 'Text eingeben.'); r.querySelector('#ar-n-text').focus(); return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { arErr(r, '#ar-err', 'Datum wählen.'); return; }
      arUpdateItem(itemId, (x) => {
        x.notes = x.notes || [];
        if (n) Object.assign(x.notes.find((k) => k.id === n.id), { text, date });
        else x.notes.push({ id: arUid('n'), date, text });
      });
      close(true);
    },
  });
  setTimeout(() => root.querySelector('#ar-n-text')?.focus({ preventScroll: true }), 50);
}

function handleArAction(act, el) {
  const id = el.dataset.id;
  if (act === 'ar-item-new') arItemModal(null);
  else if (act === 'ar-item-edit') arItemModal(id);
  else if (act === 'ar-comp-new') arCompModal(id, null);
  else if (act === 'ar-comp-edit') arCompModal(id, el.dataset.c);
  else if (act === 'ar-comp-swap') arSwapModal(id, el.dataset.c);
  else if (act === 'ar-note-new') arNoteModal(id, null);
  else if (act === 'ar-note-edit') arNoteModal(id, el.dataset.n);
  else if (act === 'ar-default') {
    const cat = arCat();
    cat.defaults = { ...(cat.defaults || {}), [el.dataset.k]: id, updatedAt: new Date().toISOString() };
    arSave(cat);
    route({ keepScroll: true });
    toast('Standard geändert – gilt für neue Einheiten.');
  }
}

/* ---------- Abschnitt in „Einheit erfassen“ (einheit.js) ----------
   Rad: Rad (drinnen dazu die Rolle); Lauf: Schuh (Wunsch des Nutzers: bei Rad keine Schuhe und umgekehrt). Vorbelegt mit der
   Ausrüstung der Aufzeichnung (Strava, Regel oder Standard). Gibt es noch keine Aufzeichnung: „Automatisch“ – dann trägt der Abruf
   den Standard ein, so landet nie ein geratenes Rad an einer Einheit. Gespeichert werden nur Abweichungen. */
function arUnitKinds(it, u) {
  if (it.sport === 'run') return ['schuh'];
  if (it.sport === 'bike') return u?.o === 'i' ? ['rad', 'rolle'] : ['rad'];
  return [];
}
function arUnitFor(it) {
  if (!it.activityId) return null;
  const raw = arUnitsRaw().find((x) => String(x.id) === String(it.activityId));
  return raw ? { raw, base: arBase(raw, new Map((arCat()?.items || []).map((i) => [i.id, i.kind]))) } : null;
}
function arSectionHtml(it, old) {
  const cat = arCat();
  if (!cat?.items?.length) return '';
  const uf = arUnitFor(it);
  const kinds = arUnitKinds(it, uf?.raw);
  if (!kinds.length) return '';
  const label = { rad: 'Rad', rolle: 'Rolle', schuh: 'Schuh' };
  const rows = kinds.map((k) => {
    const base = uf ? (uf.base[k] || '') : '__auto';
    const cur = old?.gear && k in old.gear ? old.gear[k] : base;
    const all = cat.items.filter((x) => x.kind === k);
    const opt = (x) => `<option value="${esc(x.id)}" ${cur === x.id ? 'selected' : ''}>${esc(x.name)}${x.retired ? ' (ausgemustert)' : ''}</option>`;
    // Ausgemusterte Teile am Ende wählbar (v87, Wunsch des Nutzers 13.12.2026: alter Schuh aus Versehen angezogen)
    const retired = all.filter((x) => x.retired);
    return `<label class="ar-lab"><span>${label[k]}</span><select class="ar-select" data-ar-kind="${k}" data-base="${esc(base)}">
      ${uf ? '' : `<option value="__auto" ${cur === '__auto' ? 'selected' : ''}>Automatisch (Standard nach der Aufzeichnung)</option>`}
      ${all.filter((x) => !x.retired).map(opt).join('')}
      <option value="" ${cur === '' ? 'selected' : ''}>Ohne</option>
      ${retired.length ? `<optgroup label="Ausgemustert">${retired.map(opt).join('')}</optgroup>` : ''}</select></label>`;
  }).join('');
  return `<fieldset class="u-field ar-unit-gear"><legend class="k">Ausrüstung</legend>${rows}
    <p class="small muted" style="margin:4px 0 0">${uf ? 'Schon eingetragen – nur ändern, wenn du etwas anderes benutzt hast.' : 'Wird nach der Aufzeichnung automatisch eingetragen – oder hier festlegen.'}</p></fieldset>`;
}
/** Wert für einheiten.json → gear: nur Abweichungen von der Aufzeichnung, null wenn keine. */
function arSectionValue(root, old) {
  const sels = root.querySelectorAll('[data-ar-kind]');
  if (!sels.length) return old?.gear ?? null;
  const g = {};
  sels.forEach((s) => { if (s.value !== '__auto' && s.value !== s.dataset.base) g[s.dataset.arKind] = s.value; });
  return Object.keys(g).length ? g : null;
}
