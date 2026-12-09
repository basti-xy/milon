'use strict';

/* =========================================================================
   Milon – Werte (Leistungs- und Körperwerte)
   Quelle: training/values.json im privaten Daten-Repository (von Hand gepflegt, App liest nur).
   Pro Wert eine Liste von Messungen; die letzte gilt als aktuell, ab zwei Einträgen gibt es einen Verlauf.
   Gruppen mit "pr": true sind Bestwerte: statt Trendpfeil steht die Verbesserung zum vorherigen PR daneben.
   ========================================================================= */

const VALUES_PATH = 'training/values.json';
const VALUES_KEY = 'milon.values.cache.v1';

function valuesData() {
  const d = store.get(VALUES_KEY, null);
  return d && Array.isArray(d.groups) ? d : null;
}
async function loadValues() {
  const c = GHSync.getConfig();
  if (!c || navigator.onLine === false) return;
  try {
    const r = await GHSync.readFile(c, VALUES_PATH);
    if (!r || !Array.isArray(r.data?.groups)) return;
    const before = JSON.stringify(valuesData());
    store.set(VALUES_KEY, r.data);
    if (JSON.stringify(r.data) !== before && currentRoute().name === 'werte') rerenderCurrent();
  } catch { /* ohne Datei oder offline bleibt der letzte Stand */ }
}

/** "4:30" → Sekunden; "1:45" mit Einheit h → Stunden:Minuten; "1:45:30" → Sekunden */
function valueToNumber(item, v) {
  if (item.kind === 'number' || typeof v === 'number') return Number(v);
  const parts = String(v).split(':').map(Number);
  if (parts.some((x) => !Number.isFinite(x))) return NaN;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return item.unit === 'h' ? parts[0] * 3600 + parts[1] * 60 : parts[0] * 60 + parts[1];
  return parts[0];
}
function fmtValue(item, v) {
  if (v == null || v === '') return '–';
  return typeof v === 'number' ? v.toLocaleString('de-DE', { maximumFractionDigits: 2 }) : String(v);
}
function fmtStand(date) {
  if (!date) return 'ohne Datum';
  if (/^\d{4}-\d{2}$/.test(date)) {
    const [y, m] = date.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('de-DE', { month: 'short', year: 'numeric' });
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return parseDay(date).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  return String(date);
}
/** Veränderung zur vorherigen Messung, gefärbt nach "better" (höher/niedriger ist besser). */
function trendHtml(item, entries) {
  if (entries.length < 2) return '';
  const a = valueToNumber(item, entries[entries.length - 2].value);
  const b = valueToNumber(item, entries[entries.length - 1].value);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return '';
  const up = b > a;
  const good = item.better ? (item.better === 'higher' ? up : !up) : null;
  const cls = good == null ? 'muted' : good ? 'tw-up' : 'tw-down';
  return `<span class="${cls}" title="ggü. ${esc(fmtValue(item, entries[entries.length - 2].value))}">${up ? '↑' : '↓'}</span>`;
}

/** Datum eines Eintrags als Zeitstempel (JJJJ-MM → Monatsmitte), sonst null. */
function entryTime(e) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(e?.date || '')) return parseDay(e.date).getTime();
  if (/^\d{4}-\d{2}$/.test(e?.date || '')) { const [y, m] = e.date.split('-').map(Number); return new Date(y, m - 1, 15).getTime(); }
  return null;
}
/**
 * Verlaufslinie mit den echten Werten (Zeiten sinken, Watt steigen).
 * Waagerecht nach Datum, wenn alle Einträge eins haben – lange Pausen sieht man als lange Strecke.
 */
function valueLine(item, entries, { w = 96, h = 28 } = {}) {
  const pts = entries.map((e) => ({ x: entryTime(e), y: valueToNumber(item, e.value) })).filter((p) => Number.isFinite(p.y));
  if (pts.length < 2) return '';
  if (!pts.every((p) => p.x != null)) pts.forEach((p, i) => { p.x = i; });
  const x0 = pts[0].x, xs = (pts[pts.length - 1].x - x0) || 1;
  const ys = pts.map((p) => p.y), lo = Math.min(...ys), span = (Math.max(...ys) - lo) || 1;
  const xy = pts.map((p) => [2 + ((p.x - x0) / xs) * (w - 4), h - 3 - ((p.y - lo) / span) * (h - 6)]);
  const [lx, ly] = xy[xy.length - 1];
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">
    <polyline points="${xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    ${xy.slice(0, -1).map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.6" fill="currentColor" opacity=".55"/>`).join('')}
    <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="2.6" fill="currentColor"/></svg>`;
}
/** Verbesserung ggü. dem vorherigen Eintrag: "−0:42", "−9:24", "+18 W". */
function deltaText(item, entries) {
  if (entries.length < 2) return '';
  const a = valueToNumber(item, entries[entries.length - 2].value);
  const b = valueToNumber(item, entries[entries.length - 1].value);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return '';
  const d = b - a, sign = d < 0 ? '−' : '+';
  if (item.kind === 'number') return `${sign}${Math.abs(d).toLocaleString('de-DE', { maximumFractionDigits: 1 })}${item.unit ? ` ${item.unit}` : ''}`;
  const s = Math.round(Math.abs(d));
  return `${sign}${s >= 3600 ? `${Math.floor(s / 3600)}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}` : `${Math.floor(s / 60)}:${pad2(s % 60)}`}`;
}

/** "Wettkampf · Anmerkung" eines Eintrags (event ist optional). */
const entryInfo = (e) => [e.event, e.note].filter(Boolean).join(' · ');
/** v81: Herkunft kurz für die Zeile unter dem Namen – ohne „Herkunft:“, Dateinamen und doppeltes „Stand …“, nur der erste Teil
    (bis „ – “, „; “ oder Satzende außerhalb von Klammern). Der ganze Text steht beim Antippen darunter. */
function shortNote(note, date) {
  let t = String(note || '').replace(/^Herkunft:\s*/, '')
    .replace(/\s*\([^()]*\.(?:json|csv|py)\b[^()]*\)/g, '');
  if (date) {
    const [y, m, d] = date.split('-');
    t = t.replace(new RegExp(`,?\\s*Stand ${d}\\.${m}\\.${y}`, 'g'), '');
  }
  let depth = 0, cut = t.length;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (!depth && (t.startsWith(' – ', i) || t.startsWith('; ', i) || (c === '.' && t[i + 1] === ' ' && /[A-ZÄÖÜ]/.test(t[i + 2] || '') && !/\d/.test(t[i - 1] || '')))) { cut = i; break; }
  }
  t = t.slice(0, cut).trim().replace(/[.,;]$/, '');
  if (t.length > 70) {
    t = t.slice(0, 68).replace(/[\s,]+\S*$/, '');
    if ((t.match(/\(/g) || []).length > (t.match(/\)/g) || []).length) t = t.slice(0, t.lastIndexOf('(')).trim();   // keine halbe Klammer
    t += ' …';
  }
  return t;
}

function valueItemHtml(item, group = {}) {
  const entries = Array.isArray(item.entries) ? item.entries : [];
  const cur = entries[entries.length - 1];
  if (!cur) {
    return `<div class="val-row is-open">
      <div class="val-main"><div class="val-name">${esc(item.name)}</div>${item.note ? `<div class="small muted">${esc(item.note)}</div>` : ''}</div>
      <div class="val-value"><span class="pill">offen</span></div>
    </div>`;
  }
  const spark = valueLine(item, entries);
  const delta = group.pr ? deltaText(item, entries) : '';
  const many = entries.length > 1;
  const info = many ? (cur.event || '') : [cur.event, shortNote(cur.note, cur.date)].filter(Boolean).join(' · ');
  const full = !many && cur.note && shortNote(cur.note, cur.date) !== cur.note.trim() ? cur.note : '';
  return `<details class="val-row" ${many || full ? '' : 'data-single'}>
    <summary>
      <div class="val-main">
        <div class="val-name">${esc(item.name)}</div>
        <div class="small muted">${cur.date ? `Stand ${esc(fmtStand(cur.date))}` : 'aktuell'}${info ? ` · ${esc(info)}` : ''}</div>
      </div>
      ${spark ? `<div class="val-spark">${spark}</div>` : ''}
      <div class="val-value"><strong>${esc(fmtValue(item, cur.value))}</strong> <span class="muted">${esc(item.unit || '')}</span>${group.pr ? '' : trendHtml(item, entries)}${delta ? `<div class="val-delta" title="Verbesserung ggü. dem vorherigen PR">${esc(delta)}</div>` : ''}</div>
    </summary>
    ${entries.length > 1 ? `<ul class="hist-list val-hist">${[...entries].reverse().map((e) => `<li>
      <span class="hist-date">${esc(fmtStand(e.date))}</span>
      <span class="hist-name">${esc(fmtValue(item, e.value))} ${esc(item.unit || '')}${entryInfo(e) ? ` <span class="muted small">· ${esc(entryInfo(e))}</span>` : ''}</span>
    </li>`).join('')}</ul>` : ''}
    ${full ? `<p class="small muted val-full">${esc(full)}</p>` : ''}
  </details>`;
}

/* ---------- Schätzung aus dem Training (health/daily.json → load.estimates, täglich von der Action) ----------
   Nur Info unter dem gültigen Wert – eingetragen wird in values.json erst nach der Regel (zwei Methoden, zwei Wochen ≥ 3 %).
   Tipp öffnet den Verlauf auf der Belastungs-Seite. */
const EST_ITEMS = { ftp: 'ftp', 'lauf-schwelle-pace': 'run_pace', css: 'css' };
function estimateHtml(item) {
  const key = EST_ITEMS[item.id];
  const est = key && typeof healthData === 'function' ? healthData()?.load?.estimates : null;
  if (!est) return '';
  let txt = '';
  if (key === 'css') {
    const v = [est.css, est.css_sessions].filter(Boolean).sort((x, y) => valueToNumber(item, x) - valueToNumber(item, y));
    if (!v.length) return '';
    txt = `${v[0]}${v.length > 1 && v[1] !== v[0] ? `–${v[1]}` : ''} (vorläufig)`;
  } else {
    const e = est[key];
    if (!e?.value) return '';
    const unit = item.kind === 'number' && item.unit ? ` ${item.unit}` : '';   // W ja, min/km nicht (steht beim Wert darüber)
    txt = `${e.value}${unit}${e.low && e.high ? ` (${e.low}–${e.high})` : ''}`;
  }
  const prop = est.proposal?.[key];
  const stand = est.date ? `Stand ${fmtStand(est.date).slice(0, 6)}` : '';
  return `<a class="val-est" href="#/belastung">
    <span>Schätzung aus dem Training: ${esc(txt)}${stand ? ` · <span class="nw">${esc(stand)}</span>` : ''}${prop ? `<br><b>Vorschlag: neuer Wert ${esc(String(prop.value))}${esc(item.kind === 'number' && item.unit ? ` ${item.unit}` : '')}</b>` : ''}</span>
    <span aria-hidden="true">›</span></a>`;
}

const groupHtml = (g) => `<section class="card values-group">
  <div class="today-label">${esc(g.name)}</div>
  ${(g.items || []).map((it) => valueItemHtml(it, g) + estimateHtml(it)).join('')}
</section>`;

function renderWerte() {
  const d = valuesData();
  app.innerHTML = `<div class="page page-mid">
    ${pageHead({ title: 'Werte' })}
    ${d ? `<div class="values-grid"><div>${d.groups.map((g, i) => i % 2 ? '' : groupHtml(g)).join('')}</div><div>${d.groups.map((g, i) => i % 2 ? groupHtml(g) : '').join('')}</div></div>` : `<section class="card">
      <h2 class="card-title">Noch keine Werte</h2>
      <p class="small muted">Lege <code>${VALUES_PATH}</code> in deinem Daten-Repository an.
      ${GHSync.getConfig() ? 'Danach in den Einstellungen „Jetzt abgleichen“.' : 'Verbinde dazu zuerst die Synchronisierung in den Einstellungen.'}</p>
    </section>`}
    ${d ? '<p class="footnote">Antippen zeigt Verlauf und Herkunft. Neue Werte kommen in der Wochenauswertung dazu.</p>' : ''}
  </div>`;
}
