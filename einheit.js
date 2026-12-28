'use strict';

/* =========================================================================
   Milon – Einheit erfassen (Wunsch des Nutzers 15.11.2026)
   Antippen einer Einheit (Heute → Steht heute an, Ganze Auswertung) öffnet ein Fenster: Kohlenhydrate (Scoop-Knöpfe für den
   Carb-Mix mit Natrium, Gummibärchen), Getränk, Verträglichkeit, „Wie lief’s?“, Belastungsempfinden 1–10 (optional).
   Ablage: einheiten.json im Daten-Repository (Abgleich wie gym.json: pro Eintrag gewinnt das neueste updatedAt).
   Eintrag-ID: a-<Garmin-ID> (Aufzeichnung) oder p-<Datum>-<Plan-uid> (geplante Einheit, noch ohne Aufzeichnung).
   Die Auswertung (build_db.py) ordnet Plan-Einträge danach der Garmin-Aufzeichnung zu.
   Seit v61 auch gear { rad, rolle, schuh } = geänderte Ausrüstung (ausruestung.js), Abschnitt über der Kleidung.
   Seit v64 (Konzept des Nutzers 01.12.2026) oben Name und Art: name = eigener Name (sonst kommt er aus Strava-Export, Plan
   oder Garmin, siehe einheit_namen.py im Daten-Repository), art = was die Einheit sein sollte (IDs wie einheit_arten.json).
   Gespeichert werden nur eigene Änderungen, nicht die Vorbelegung. Unter dem Namen in den Listen klein die Zeile
   „Was passiert ist“ (ist, wöchentlich aus den Messwerten gerechnet).
   Seit v87 (Wunsch des Nutzers 13.12.2026) Schalter „Nichts gegessen und getrunken“: ohne_verpflegung = true, carbs_g 0, fluid_ml 0.
   Ohne Schalter und ohne Eintrag heißt Verpflegung „unbekannt“ (die Auswertung fragt bei langen Einheiten nach).
   Carb-Mix (Wunsch des Nutzers 18.11.2026, ersetzt die Flaschen-Knöpfe): Scoop-Größe, Kohlenhydrate und Natrium je Gramm Pulver
   stehen nur im privaten Daten-Repository (verpflegung.json → mix, mit Quelle), nicht im Code. Milon lädt die Datei beim Abgleich.
   ========================================================================= */
const UNIT_LOG_PATH = 'einheiten.json';   // Eintrag je Einheit, seit v43 auch Kleidung (clothing, siehe kleidung.js)
const UNIT_KEYS = { entries: 'milon.units.entries.v1', deleted: 'milon.units.deleted.v1' };
const GUMMY_CARBS_PER_100G = 77;   // Gummibärchen: 100 g Produkt ≈ 77 g Kohlenhydrate (Angabe des Nutzers 15.11.2026)
const FLUID_STEPS = [250, 500, 750];   // Getränk-Knöpfe in ml (Angabe des Nutzers 15.11.2026)
const MIX_PATH = 'verpflegung.json';
const MIX_KEY = 'milon.units.mix.v1';
const GUT_OPTIONS = [['gut', 'gut'], ['grenzwertig', 'grenzwertig'], ['probleme', 'Probleme']];
/* Gefühl (v71, Wunsch des Nutzers 07.12.2026): wie ging es dir – getrennt von der Anstrengung. 5 Stufen wie die Selbsteinschätzung
   auf der Garmin-Uhr. Gefühl und Anstrengung sind mit der Bewertung von der Uhr vorbelegt (gestrichelt = Vorschlag, aus
   daily.json/weekly.json → uhr, app-daten bewertung.py); gespeichert wird nur, was hier angetippt wird – sonst gilt die Uhr. */
const FEEL_SCALE = [[1, 'sehr schwach'], [2, 'schwach'], [3, 'normal'], [4, 'stark'], [5, 'sehr stark']];
/** Bewertung von der Uhr für eine Einheit ({feel, rpe}) aus daily.json bzw. weekly.json, sonst null. */
function unitUhr(it) {
  const id = it.activityId ? String(it.activityId) : null;
  if (!id) return null;
  for (const day of (typeof healthData === 'function' ? healthData()?.week?.days : null) || []) {
    const x = (day.done || []).find((z) => String(z.id) === id);
    if (x?.uhr) return x.uhr;
  }
  for (const w of (typeof trainingData === 'function' ? trainingData()?.weeks : null) || []) {
    const u = (w.units || []).find((z) => String(z.id) === id);
    if (u?.uhr) return u.uhr;
  }
  return null;
}
/* Art einer Einheit – muss zu training/einheit_arten.json im Daten-Repository passen (IDs nie ändern). */
const UNIT_ARTEN = [['locker', 'Locker'], ['grundlage', 'Grundlage'], ['long', 'Long'], ['tempo', 'Tempo'], ['kraftausdauer', 'Kraftausdauer'],
  ['schwelle', 'Schwelle'], ['hit', 'HIT/VO2max'], ['sprints', 'Sprints'], ['technik', 'Technik'], ['test', 'Test'], ['wettkampf', 'Wettkampf'], ['frei', 'Frei/Spaß']];
/* Belastungsempfinden – feste Bedeutung jeder Zahl, damit alle Einheiten mit demselben Maßstab bewertet werden
   (Wunsch des Nutzers 17.11.2026). Grundlage: Borg-CR10-Skala in der Form von Foster et al. (2001, „Session-RPE“):
   1, 2, 3, 4, 5, 7, 10 nach Foster; Texte für 6, 8, 9 und die Ausdauer-Beispiele (Sprechtest, Bereiche) eigene Ergänzung.
   Bewertet wird die ganze Einheit, nicht der härteste Moment (Foster: ca. 30 min danach). Gleiche Tabelle in
   app-daten/training/ERKENNTNISSE.md – bei Änderungen beide anpassen. */
const RPE_SCALE = {
  1: ['Sehr, sehr leicht', 'Ausrollen, wie Spazierengehen'],
  2: ['Leicht', 'Ganz locker, man könnte ewig weitermachen'],
  3: ['Moderat', 'Lockerer Grundlagenbereich, ganze Sätze gehen problemlos'],
  4: ['Etwas fordernd', 'Lange Grundlage oder oberer Grundlagenbereich, Sätze gehen noch'],
  5: ['Fordernd', 'Tempobereich, nur noch kurze Sätze'],
  6: ['Fordernd+', 'Zwischen Tempo und Schwelle, Konzentration nötig'],
  7: ['Sehr fordernd', 'Schwellenbereich, nur noch einzelne Wörter'],
  8: ['Sehr hart', 'Harte Intervalle, am Ende nur mit Überwindung'],
  9: ['Extrem hart', 'Fast am Limit, kaum länger durchzuhalten'],
  10: ['Maximal', 'Mehr ging nicht, wie ein Wettkampf-Endspurt'],
};
const RPE_MARKS = { 1: 'sehr leicht', 3: 'moderat', 5: 'fordernd', 7: 'sehr fordernd', 10: 'maximal' };   // Kurzwörter unter der Reihe
const rpeText = (n) => (RPE_SCALE[n] ? `${n} – ${RPE_SCALE[n][0]}: ${RPE_SCALE[n][1]}` : 'Zahl antippen – die Bedeutung erscheint hier.');

function getUnitEntries() { const s = store.get(UNIT_KEYS.entries, []); return Array.isArray(s) ? s.filter((x) => x && x.id) : []; }
function getUnitDeleted() { const d = store.get(UNIT_KEYS.deleted, []); return Array.isArray(d) ? d : []; }
const unitSnapshot = () => ({ app: 'milon-einheiten', version: 1, entries: getUnitEntries(), deleted: getUnitDeleted() });
function mergeUnits(a, b) {
  const deleted = [...new Set([...(a?.deleted || []), ...(b?.deleted || [])])].sort();
  const gone = new Set(deleted);
  const byId = new Map();
  for (const e of [...(a?.entries || []), ...(b?.entries || [])]) {
    if (!e?.id || gone.has(e.id)) continue;
    const cur = byId.get(e.id);
    if (!cur || String(e.updatedAt || '') > String(cur.updatedAt || '')) byId.set(e.id, e);
  }
  const entries = [...byId.values()].sort((x, y) => String(x.date).localeCompare(String(y.date)) || String(x.createdAt).localeCompare(String(y.createdAt)));
  return { app: 'milon-einheiten', version: 1, entries, deleted };
}
const unitKey = (s) => JSON.stringify([(s?.entries || []).map((x) => `${x.id}@${x.updatedAt}`).sort(), [...(s?.deleted || [])].sort()]);
/** Von runSync() (app.js) aufgerufen. true = lokal hat sich etwas geändert. */
/* ---------- Uhrzeit geplanter Einheiten (Wunsch des Nutzers 28.11.2026, seit v58) ----------
   Die Action setzt die Uhrzeit nach training/plan_zeiten.py: eigene Änderung (diese Datei) > Standardzeit (plan-zeiten.json,
   nur im Daten-Repository) > Pushing Limits; in daily.json → planned[].time steht schon die Standardzeit. Hier ändert man sie
   pro Einheit: plan-uhrzeiten.json → times[uid] = { date, time, updatedAt } (leere time = zurückgesetzt; gilt nur am selben Tag).
   Je uid gewinnt das neueste updatedAt. Milon nutzt die Änderung sofort (Anzeige, Wetter aus der stündlichen Vorhersage). */
const PZ_PATH = 'plan-uhrzeiten.json';
const PZ_KEY = 'milon.plan.uhrzeiten.v1';
const pzTimes = () => { const t = store.get(PZ_KEY, {}); return t && typeof t === 'object' ? t : {}; };
function mergePz(a, b) {
  const out = { ...(a?.times || {}) };
  for (const [uid, v] of Object.entries(b?.times || {})) if (!out[uid] || String(v?.updatedAt || '') > String(out[uid].updatedAt || '')) out[uid] = v;
  return { app: 'milon-plan-uhrzeiten', version: 1, info: b?.info || a?.info, times: out };
}
const pzKey = (s) => JSON.stringify(Object.entries(s?.times || {}).map(([k, v]) => `${k}@${v?.updatedAt}`).sort());
async function syncPlanZeiten() {
  const local = { app: 'milon-plan-uhrzeiten', version: 1, times: pzTimes() };
  const res = await GHSync.syncFile(PZ_PATH, { local, merge: mergePz, equals: (x, y) => pzKey(x) === pzKey(y), message: 'Milon: Uhrzeiten geplanter Einheiten' });
  const merged = mergePz(local, res.data);
  store.set(PZ_KEY, merged.times);
  if (pzKey(merged) !== pzKey(res.data)) sync.again = true;
}
/* Eigene Änderung einer Plan-Einheit (plan-uhrzeiten.json): times[uid] = { date: Tag in Pushing Limits, time ('' = Standardzeit),
   moveTo?: neuer Tag (seit v66, Wunsch des Nutzers 02.12.2026), src: 'milon' | 'kalender', updatedAt }. Gilt nur, solange Pushing
   Limits die Einheit am Tag `date` führt (plc_date aus daily.json) – sonst gewinnt Pushing Limits (Regel in app-daten plan_zeiten.py). */
const pzOwn = (uid, plc) => { const o = uid ? pzTimes()[uid] : null; return o && o.date === plc ? o : null; };
/** Wirksame Uhrzeit einer Plan-Einheit: eigene Änderung oder die Zeit aus daily.json (Standard des Wochentags). plc = Tag in Pushing Limits. */
function planTimeOf(uid, date, fallback, plc) {
  const o = pzOwn(uid, plc || date);
  return o?.time ? o.time : (fallback && fallback !== '00:00' ? fallback : '');
}
const planTimeOwn = (uid, date, plc) => { const o = pzOwn(uid, plc || date); return !!(o?.time || (o?.moveTo && o.moveTo !== o.date)); };
/** Verschiebungen aus Milon sofort zeigen (bis die Action sie in daily.json übernommen hat): Plan-Einheiten der Woche auf ihren Tag. */
function pzApplyMoves(d) {
  const days = d?.week?.days;
  if (!Array.isArray(days)) return d;
  const out = days.map((x) => ({ ...x, planned: [...(x.planned || [])] }));
  const byDate = new Map(out.map((x) => [x.date, x]));
  let changed = false;
  for (const day of out) {
    for (const p of [...day.planned]) {
      const o = p.sport === 'race' || p.done ? null : pzOwn(p.uid, p.plc_date || day.date);
      const target = o ? (o.moveTo || o.date) : null;
      if (!target || target === day.date) continue;
      day.planned = day.planned.filter((z) => z !== p);
      changed = true;
      // Uhrzeit: eigene oder die Standardzeit des neuen Wochentags – die kennt erst die Action, bis dahin leer
      byDate.get(target)?.planned.push({ ...p, time: o.time || (p.moved ? p.time : ''), moved: o.moveTo ? (o.src || 'milon') : null });
    }
  }
  return changed ? { ...d, week: { ...d.week, days: out } } : d;
}
/** Knopf mit der Uhrzeit (antippen = Tag/Uhrzeit ändern). p = Plan-Einheit aus daily.json (uid, time, title, plc_date). */
function planTimeBtnHtml(p, date) {
  if (!p?.uid) return '';
  const plc = p.plc_date || date;
  const t = planTimeOf(p.uid, date, p.time, plc);
  const own = planTimeOwn(p.uid, date, plc);
  return `<button type="button" class="btn btn-ghost btn-sm pz-btn ${own ? 'is-own' : ''}" data-act="u-time" data-uid="${esc(p.uid)}" data-date="${esc(date)}" data-plc="${esc(plc)}"
    data-std="${esc(p.time && p.time !== '00:00' ? p.time : '')}" data-title="${esc(p.title || '')}" aria-label="${esc(`Uhrzeit ${t || 'festlegen'}: ${p.title || ''} – Tag oder Uhrzeit ändern`)}">${esc(t || 'Uhrzeit')}</button>`;
}
function savePlanTime(uid, plc, time, moveTo) {
  const o = { date: plc, time: time || '', src: 'milon', updatedAt: new Date().toISOString() };
  if (moveTo && moveTo !== plc) o.moveTo = moveTo;
  store.set(PZ_KEY, { ...pzTimes(), [uid]: o });
  scheduleSync(800);
}
function planTimeModal(el) {
  const { uid, date, std, title } = el.dataset;
  const plc = el.dataset.plc || date;
  const own = pzOwn(uid, plc);
  const cur = planTimeOf(uid, date, std, plc);
  modalRoot.innerHTML = `<div class="modal-backdrop">
    <form class="modal" role="dialog" aria-modal="true" aria-labelledby="pz-title" novalidate>
      <h2 id="pz-title">Tag und Uhrzeit</h2>
      <p class="small muted">${esc(title)}${plc !== date ? ` · im Plan am ${esc(dateShort(plc))}` : ''} – gilt nur für diese Einheit; die Wettervorhersage passt sich an.
        Ohne eigene Uhrzeit gilt die Standardzeit des Wochentags.</p>
      <label class="pz-row">Tag <input type="date" id="pz-date" value="${esc(date)}"></label>
      <label class="pz-row">Start <input type="time" id="pz-time" value="${esc(own?.time || '')}" placeholder="${esc(cur)}" step="300"></label>
      ${planTimeOwn(uid, date, plc) ? `<button type="button" class="btn btn-ghost btn-sm" data-pz="reset">Zurück auf den Plan (${esc(dateShort(plc))}, Standardzeit)</button>` : ''}
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-pz="cancel">Abbrechen</button>
        <button type="submit" class="btn btn-primary">Speichern</button>
      </div>
    </form>
  </div>`;
  const root = modalRoot.querySelector('.modal-backdrop');
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  const close = (changed) => { modalRoot.innerHTML = ''; document.removeEventListener('keydown', onKey, true); if (changed) rerenderCurrent(); };
  root.addEventListener('click', (e) => {
    if (e.target === root) { close(); return; }
    const b = e.target.closest('button');
    if (b?.dataset.pz === 'cancel') close();
    else if (b?.dataset.pz === 'reset') { savePlanTime(uid, plc, ''); close(true); }
  });
  root.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = root.querySelector('#pz-time').value;
    const day = root.querySelector('#pz-date').value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) { toast('Bitte einen Tag wählen.'); return; }
    if (v && !/^\d{2}:\d{2}$/.test(v)) { close(); return; }
    // gleicher Tag und Standardzeit = keine eigene Uhrzeit; bei neuem Tag gilt ohne Eingabe dessen Standardzeit
    savePlanTime(uid, plc, day === date && v === std && !own?.time ? '' : v, day);
    close(true);
  });
  document.addEventListener('keydown', onKey, true);
}

async function syncUnitLog() {
  await loadMix();
  try { await syncPlanZeiten(); } catch { sync.again = true; }
  if (typeof loadKleidung === 'function') await loadKleidung();   // kleidung.js: Modell + Wetter je Einheit
  if (typeof syncKleidungRegeln === 'function') { try { await syncKleidungRegeln(); } catch { sync.again = true; } }   // kleidung-seite.js
  let arChanged = false;
  if (typeof syncAusruestung === 'function') { try { arChanged = await syncAusruestung(); } catch { sync.again = true; } }   // ausruestung.js
  const before = unitKey(unitSnapshot());
  const res = await GHSync.syncFile(UNIT_LOG_PATH, {
    local: unitSnapshot(), merge: mergeUnits, equals: (x, y) => unitKey(x) === unitKey(y),
    message: `Milon: ${getUnitEntries().length} erfasste Einheiten`,
  });
  const merged = mergeUnits(unitSnapshot(), res.data);
  const fresh = typeof klRefreshWx === 'function' ? klRefreshWx(merged.entries) : null;   // kleidung.js: Vorhersage → Wetter zur echten Startzeit
  if (fresh) merged.entries = fresh;
  store.set(UNIT_KEYS.entries, merged.entries);
  store.set(UNIT_KEYS.deleted, merged.deleted);
  if (unitKey(merged) !== unitKey(res.data)) sync.again = true;
  return unitKey(merged) !== before || arChanged;
}

/* ---------- Zuordnung Einheit ↔ Eintrag ---------- */
/** item: { date, sport, title, activityId?, planUid? } */
const unitIds = (it) => [it.activityId ? `a-${it.activityId}` : null, it.planUid ? `p-${it.date}-${it.planUid}` : null].filter(Boolean);
function unitEntryFor(it) {
  const ids = unitIds(it);
  const list = getUnitEntries();
  const byIds = list.find((e) => ids.includes(e.id));
  if (byIds) return byIds;
  if (it.activityId) { const byAid = list.find((e) => String(e.activityId) === String(it.activityId)); if (byAid) return byAid; }
  if (it.planUid) { const byPlan = list.find((e) => e.planUid === it.planUid && e.date === it.date); if (byPlan) return byPlan; }
  // Aufzeichnung ohne bekannte Plan-Zuordnung (z. B. ältere Wochen aus weekly.json): ein vorher zur Plan-Einheit erfasster Eintrag
  // desselben Tages und derselben Sportart ohne Garmin-ID – nur wenn es genau einen gibt. Beim Speichern bekommt er die Garmin-ID.
  if (it.activityId) {
    // Wettkampf: Eintrag zur Plan-Einheit „race“ gehört zur Aufzeichnung seiner Sportart (v84)
    const cand = list.filter((e) => !e.activityId && e.planUid && e.date === it.date && (e.sport === it.sport || e.sport === 'race'));
    if (cand.length === 1) return cand[0];
  }
  return null;
}
/** Name einer Einheit in Listen: eigener Name aus Milon (sofort, auch vor dem nächsten Abruf), sonst der aus den Daten. */
const unitName = (it) => (unitEntryFor(it)?.name || '').trim() || it.title || '';
/** Zeile „Was passiert ist“ unter dem Namen (nur Messwerte, kommt wöchentlich aus einheit_ist.py). */
const unitIstHtml = (ist) => (ist ? `<div class="h-row-ist">${esc(ist)}</div>` : '');
const unitHasData = (e) => !!e && (!!e.clothing || !!e.ohne_verpflegung || e.carbs_g != null || e.sodium_mg != null || e.fluid_ml != null || e.gut || (e.note || '').trim() || e.rpe != null || e.feel != null || e.mess_rpe != null);
// Mess-Intervall beim Schwimmen (v65, Wunsch des Nutzers 01.12.2026): ein im Schwimmplan markiertes Intervall ohne Pullbuoy und
// Flossen, gezielt schnell – Länge und Gefühl genau dieses Intervalls. Daraus schätzt app-daten die Schwimm-Schwelle (CSS) ohne Test.
const MESS_LENGTHS = [200, 300, 400];
/** Knopf für eine Einheit (Zeilen in Heute und Auswertung). */
function unitBtnHtml(it) {
  const e = unitEntryFor(it);
  const done = unitHasData(e);
  return `<button class="btn btn-sm u-btn ${done ? 'is-done' : ''}" data-act="u-open" data-u="${esc(JSON.stringify(it))}" aria-label="${esc(`${it.title}: ${done ? 'Erfasstes ansehen' : 'Verpflegung und Notiz erfassen'}`)}">${done ? '✓ Erfasst' : 'Erfassen'}</button>`;
}

/* ---------- Carb-Mix (Scoops) ---------- */
function getMix() {
  const m = store.get(MIX_KEY, null)?.mix;
  return m && Number(m.scoop_g) > 0 && Number(m.carbs_per_g) > 0 ? m : null;
}
/** verpflegung.json aus dem Daten-Repository holen (in syncUnitLog); offline bleibt der letzte Stand. */
async function loadMix() {
  const c = GHSync.getConfig();
  if (!c || navigator.onLine === false) return;
  try {
    const r = await GHSync.readFile(c, MIX_PATH);
    if (r?.data?.mix) store.set(MIX_KEY, r.data);
  } catch { /* Datei fehlt oder offline */ }
}
/** Kohlenhydrate und Natrium für eine Anzahl Scoops (gerundet). */
function scoopValues(scoops, m = getMix()) {
  const powder = scoops * Number(m.scoop_g);
  return { g: Math.round(powder * Number(m.carbs_per_g)), na_mg: Math.round(powder * (Number(m.sodium_mg_per_g) || 0)) };
}
const fmtScoops = (x) => { const w = Math.floor(x + 1e-9); const h = x - w >= 0.25; return `${w || ''}${h ? '½' : ''}` || '0'; };
/** Aktionen im Seiteninhalt (data-act="u-…"). */
function handleUnitAction(act, el) {
  if (act === 'u-open') { try { openUnitSheet(JSON.parse(el.dataset.u)); } catch { /* defekte Daten am Knopf */ } return true; }
  if (act === 'u-time') { planTimeModal(el); return true; }
  return false;
}

/* ---------- Fenster ---------- */
function openUnitSheet(it) {
  const old = unitEntryFor(it);
  const st = {
    carbs: old?.carbs_g ?? null, parts: Array.isArray(old?.carbs_parts) ? old.carbs_parts.map((p) => ({ ...p })) : [], manual: false,
    fluid: old?.fluid_ml ?? null, gut: old?.gut || null, note: old?.note || '', rpe: old?.rpe ?? null, sodium: old?.sodium_mg ?? null,
    art: old?.art || it.art || null, messM: old?.mess_m ?? null, messRpe: old?.mess_rpe ?? null, feel: old?.feel ?? null,
    none: !!old?.ohne_verpflegung,   // Schalter „Nichts gegessen und getrunken“ (v87): leer = unbekannt, Schalter = sicher nichts
  };
  const uhr = unitUhr(it) || {};   // Vorschlag von der Uhr – zählt nur, solange hier nichts angetippt ist
  const rpeDesc = () => (st.rpe ? rpeText(st.rpe) : uhr.rpe ? `${rpeText(uhr.rpe)} · von der Uhr` : rpeText(null));
  const feelDesc = () => (st.feel ? (uhr.feel && uhr.feel !== st.feel ? `Auf der Uhr: ${FEEL_SCALE[uhr.feel - 1][1]}.` : '') : uhr.feel ? `Von der Uhr: ${FEEL_SCALE[uhr.feel - 1][1]} – antippen zum Ändern.` : 'Wie ging es dir – unabhängig davon, wie hart es war?');
  const nameStart = old?.name || it.title || '';   // Vorbelegung – gespeichert wird nur eine Änderung
  const sportName = (typeof SPORT_NAME !== 'undefined' && SPORT_NAME[it.sport]) || 'Einheit';
  const mix = getMix();
  // Kleidung (kleidung.js): nur Rad/Laufen draußen
  const klSt = typeof klApplies === 'function' && klApplies(it, old) ? klInitialState(it, old) : null;
  const partText = (p) => {
    if (p.kind === 'gummi') return `Gummibärchen ${p.product_g} g (≈ ${p.g} g)`;
    if (p.kind === 'scoop') return `${fmtScoops(p.scoops)} Scoop${p.scoops > 1 ? 's' : ''} ${p.label || 'Carb-Mix'} (≈ ${p.g} g)`;
    return `${p.label || (p.kind === 'frei' ? 'frei' : 'Flasche')} ${p.g} g`;
  };
  const partsText = () => st.parts.map(partText).join(' + ') + (st.manual ? ' · von Hand geändert' : '');
  const sodiumText = () => (st.sodium != null ? `Natrium: ${st.sodium} mg` : '');
  const scoopBtn = (n) => `<button type="button" class="u-chip" data-u-scoop="${n}">+${fmtScoops(n)} Scoop <span class="m">${scoopValues(n, mix).g} g</span></button>`;
  modalRoot.innerHTML = `<div class="modal-backdrop u-backdrop">
    <form class="modal u-sheet" role="dialog" aria-modal="true" aria-labelledby="u-title" novalidate>
      <div class="u-head"><div><div class="k">${esc(sportName)} · ${esc(dateShort(it.date))}</div><h2 id="u-title">${esc(it.title || sportName)}</h2></div>
        <button type="button" class="icon-btn sm" data-u-close aria-label="Schließen">×</button></div>
      ${['swim', 'bike', 'run'].includes(it.sport) ? `<fieldset class="u-field"><legend class="k">Name</legend>
        <input id="u-name" class="u-name" type="text" maxlength="120" autocomplete="off" value="${esc(nameStart)}" placeholder="${esc(it.title || sportName)}">
        ${it.ist ? `<p class="small muted u-ist">${esc(it.ist)}</p>` : ''}
      </fieldset>
      <fieldset class="u-field"><legend class="k">Art <span class="muted">(was es sein sollte)</span></legend>
        <div class="u-chips u-arts" role="radiogroup">${UNIT_ARTEN.map(([v, l]) => `<button type="button" role="radio" class="u-chip ${st.art === v ? 'is-on' : ''}" data-u-art="${v}" aria-checked="${st.art === v}">${l}</button>`).join('')}</div>
      </fieldset>` : ''}
      <div class="u-none-row"><label for="u-none" class="u-none-label">Nichts gegessen und getrunken</label>
        <label class="switch"><input id="u-none" type="checkbox" role="switch" ${st.none ? 'checked' : ''}><span class="slider"></span></label></div>
      <fieldset class="u-field u-food" ${st.none ? 'disabled' : ''}><legend class="k">Kohlenhydrate</legend>
        <div class="u-inrow"><input id="u-carbs" type="number" inputmode="numeric" min="0" max="2000" placeholder="0" value="${st.carbs ?? ''}"><span class="u-unit">g</span>
          <button type="button" class="btn btn-ghost btn-sm" data-u-carbs-reset ${st.carbs == null ? 'hidden' : ''}>Leeren</button></div>
        <div class="u-chips">${mix ? `<span class="small u-mixname">${esc(mix.name || 'Carb-Mix')}</span>${scoopBtn(1)}${scoopBtn(0.5)}`
          : '<span class="small muted">Scoop-Knöpfe erscheinen nach dem nächsten Abgleich (Carb-Mix aus dem Daten-Repository).</span>'}</div>
        <div class="u-inrow u-gummy"><span class="small">Gummibärchen</span><input id="u-gummy" type="number" inputmode="numeric" min="0" max="1000" placeholder="g Produkt"><button type="button" class="btn btn-sm" data-u-gummy>+ hinzufügen</button></div>
        <p class="small muted u-parts" id="u-parts">${esc(partsText())}</p>
        <p class="small u-sodium" id="u-sodium">${esc(sodiumText())}</p>
      </fieldset>
      <fieldset class="u-field u-food" ${st.none ? 'disabled' : ''}><legend class="k">Getränk</legend>
        <div class="u-inrow"><input id="u-fluid" type="number" inputmode="numeric" min="0" max="10000" step="50" placeholder="0" value="${st.fluid ?? ''}"><span class="u-unit">ml</span>
          ${FLUID_STEPS.map((ml) => `<button type="button" class="u-chip" data-u-fluid="${ml}">+${ml}</button>`).join('')}</div>
      </fieldset>
      <fieldset class="u-field"><legend class="k">Verträglichkeit</legend>
        <div class="seg u-seg" role="radiogroup">${GUT_OPTIONS.map(([v, l]) => `<button type="button" role="radio" data-u-gut="${v}" class="${st.gut === v ? 'is-on' : ''}" aria-checked="${st.gut === v}">${l}</button>`).join('')}</div>
      </fieldset>
      <fieldset class="u-field"><legend class="k">Wie lief’s?</legend>
        <textarea id="u-note" rows="3" maxlength="2000" placeholder="Gefühl, Beine, Bauch, Wetter …">${esc(st.note)}</textarea>
      </fieldset>
      <fieldset class="u-field"><legend class="k">Gefühl <span class="muted">(optional)</span></legend>
        <div class="seg u-seg u-feel" role="radiogroup">${FEEL_SCALE.map(([n, l]) => `<button type="button" role="radio" data-u-feel="${n}" class="${st.feel === n ? 'is-on' : (!st.feel && uhr.feel === n ? 'is-sugg' : '')}" aria-checked="${st.feel === n}">${l}</button>`).join('')}</div>
        <p class="u-rpe-hint muted u-feel-desc" aria-live="polite">${esc(feelDesc())}</p>
      </fieldset>
      <fieldset class="u-field"><legend class="k">Belastungsempfinden <span class="muted">(optional)</span></legend>
        <p class="u-rpe-hint muted">Ganze Einheit bewerten, nicht den härtesten Moment.</p>
        <div class="u-rpe" role="radiogroup">${Array.from({ length: 10 }, (_, i) => i + 1).map((n) => `<button type="button" role="radio" data-u-rpe="${n}" class="${st.rpe === n ? 'is-on' : (!st.rpe && uhr.rpe === n ? 'is-sugg' : '')}" aria-checked="${st.rpe === n}" aria-label="${n} – ${RPE_SCALE[n][0]}">${n}</button>`).join('')}</div>
        <div class="u-rpe-marks" aria-hidden="true">${Object.entries(RPE_MARKS).map(([n, w]) => `<span style="grid-column:${n}" class="m${n}">${w}</span>`).join('')}</div>
        <p class="u-rpe-desc ${st.rpe ? '' : 'muted'}" aria-live="polite">${esc(rpeDesc())}</p>
      </fieldset>
      ${it.sport === 'swim' ? `<fieldset class="u-field"><legend class="k">Mess-Intervall <span class="muted">(nur wenn im Plan markiert)</span></legend>
        <p class="u-rpe-hint muted">Ohne Pullbuoy und Flossen, gezielt schnell. Nur dieses eine Intervall bewerten, nicht die ganze Einheit.</p>
        <div class="u-chips" role="radiogroup" aria-label="Länge">${MESS_LENGTHS.map((m) => `<button type="button" role="radio" class="u-chip ${st.messM === m ? 'is-on' : ''}" data-u-mess-m="${m}" aria-checked="${st.messM === m}">${m} m</button>`).join('')}</div>
        <div class="u-rpe u-mess-rpe" role="radiogroup" aria-label="Gefühl">${Array.from({ length: 10 }, (_, i) => i + 1).map((n) => `<button type="button" role="radio" data-u-mess-rpe="${n}" class="${st.messRpe === n ? 'is-on' : ''}" aria-checked="${st.messRpe === n}" aria-label="${n} – ${RPE_SCALE[n][0]}">${n}</button>`).join('')}</div>
        <div class="u-rpe-marks" aria-hidden="true">${Object.entries(RPE_MARKS).map(([n, w]) => `<span style="grid-column:${n}" class="m${n}">${w}</span>`).join('')}</div>
        <p class="u-rpe-desc u-mess-desc ${st.messRpe ? '' : 'muted'}" aria-live="polite">${esc(rpeText(st.messRpe))}</p>
      </fieldset>` : ''}
      ${typeof arSectionHtml === 'function' ? arSectionHtml(it, old) : ''}
      ${klSt ? klSectionHtml(it, old, klSt) : ''}
      <div class="modal-actions ${old ? 'u-three' : ''}">
        ${old ? '<button type="button" class="btn btn-ghost" data-u-delete>Löschen</button>' : ''}
        <button type="button" class="btn btn-ghost" data-u-close>Abbrechen</button>
        <button type="submit" class="btn btn-primary">Speichern</button>
      </div>
    </form>
  </div>`;
  const root = modalRoot.querySelector('.u-backdrop');
  const form = root.querySelector('form');
  const kl = klSt ? klBind(root, klSt) : null;
  const $ = (id) => root.querySelector(`#${id}`);
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  const close = () => { modalRoot.innerHTML = ''; document.removeEventListener('keydown', onKey, true); };
  const syncCarbs = () => {
    $('u-carbs').value = st.carbs ?? '';
    $('u-parts').textContent = partsText();
    $('u-sodium').textContent = sodiumText();
    root.querySelector('[data-u-carbs-reset]').hidden = st.carbs == null && st.sodium == null;
  };
  const addCarbs = (part) => { st.parts.push(part); st.carbs = (Number(st.carbs) || 0) + part.g; syncCarbs(); };
  /** Scoops sammeln sich in einem Teil (1 + ½ = 1½ Scoops), Kohlenhydrate und Natrium aus der Summe neu gerechnet. */
  const addScoops = (n) => {
    let p = st.parts.find((x) => x.kind === 'scoop');
    const prev = p ? { g: p.g, na_mg: p.na_mg || 0 } : { g: 0, na_mg: 0 };
    if (!p) { p = { kind: 'scoop', scoops: 0, label: mix.name || 'Carb-Mix', mix: mix.id || null }; st.parts.push(p); }
    p.scoops += n;
    Object.assign(p, scoopValues(p.scoops, mix));
    st.carbs = (Number(st.carbs) || 0) + p.g - prev.g;
    st.sodium = (Number(st.sodium) || 0) + p.na_mg - prev.na_mg;
    syncCarbs();
  };
  $('u-carbs').addEventListener('input', (e) => {
    const v = e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value)));
    st.carbs = Number.isFinite(v) ? v : null;
    st.manual = st.parts.length > 0;
    $('u-parts').textContent = partsText();
  });
  $('u-fluid').addEventListener('input', (e) => { st.fluid = e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value))); });
  // Schalter „Nichts gegessen und getrunken“ (v87, Wunsch des Nutzers 13.12.2026): an = 0 g und 0 ml, Eingaben gesperrt; aus = wieder leer
  $('u-none').addEventListener('change', (e) => {
    st.none = e.target.checked;
    st.carbs = st.none ? 0 : null; st.fluid = st.none ? 0 : null; st.sodium = null; st.parts = []; st.manual = false;
    syncCarbs();
    $('u-fluid').value = st.fluid ?? '';
    root.querySelectorAll('.u-food').forEach((f) => { f.disabled = st.none; });
  });
  $('u-note').addEventListener('input', (e) => { st.note = e.target.value; });
  root.addEventListener('click', async (e) => {
    if (e.target === root) { close(); return; }
    const t = e.target.closest('button');
    if (!t) return;
    if (t.hasAttribute('data-u-close')) { close(); return; }
    if (t.dataset.uScoop && mix) { addScoops(Number(t.dataset.uScoop)); return; }
    if (t.hasAttribute('data-u-carbs-reset')) { st.carbs = null; st.sodium = null; st.parts = []; st.manual = false; syncCarbs(); return; }
    if (t.hasAttribute('data-u-gummy')) {
      const pg = Math.round(Number($('u-gummy').value));
      if (!(pg > 0 && pg <= 1000)) { $('u-gummy').focus(); toast('Gummibärchen: Produktmenge in g eingeben.'); return; }
      addCarbs({ kind: 'gummi', product_g: pg, g: Math.round((pg * GUMMY_CARBS_PER_100G) / 100) });
      $('u-gummy').value = '';
      return;
    }
    if (t.dataset.uArt) {
      st.art = st.art === t.dataset.uArt ? null : t.dataset.uArt;
      root.querySelectorAll('[data-u-art]').forEach((b) => { const on = b.dataset.uArt === st.art; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); });
      return;
    }
    if (t.dataset.uFluid) { st.fluid = (Number(st.fluid) || 0) + Number(t.dataset.uFluid); $('u-fluid').value = st.fluid; return; }
    if (t.dataset.uGut) {
      st.gut = st.gut === t.dataset.uGut ? null : t.dataset.uGut;
      root.querySelectorAll('[data-u-gut]').forEach((b) => { b.classList.toggle('is-on', b.dataset.uGut === st.gut); b.setAttribute('aria-checked', String(b.dataset.uGut === st.gut)); });
      return;
    }
    if (t.dataset.uRpe) {
      const n = Number(t.dataset.uRpe);
      st.rpe = st.rpe === n ? null : n;
      root.querySelectorAll('[data-u-rpe]').forEach((b) => { const v = Number(b.dataset.uRpe); const on = v === st.rpe; b.classList.toggle('is-on', on); b.classList.toggle('is-sugg', !st.rpe && uhr.rpe === v); b.setAttribute('aria-checked', String(on)); });
      const d = root.querySelector('.u-rpe-desc');
      d.textContent = rpeDesc();
      d.classList.toggle('muted', !st.rpe);
      return;
    }
    if (t.dataset.uFeel) {
      const n = Number(t.dataset.uFeel);
      st.feel = st.feel === n ? null : n;
      root.querySelectorAll('[data-u-feel]').forEach((b) => { const v = Number(b.dataset.uFeel); const on = v === st.feel; b.classList.toggle('is-on', on); b.classList.toggle('is-sugg', !st.feel && uhr.feel === v); b.setAttribute('aria-checked', String(on)); });
      root.querySelector('.u-feel-desc').textContent = feelDesc();
      return;
    }
    if (t.dataset.uMessM) {
      const m = Number(t.dataset.uMessM);
      st.messM = st.messM === m ? null : m;
      root.querySelectorAll('[data-u-mess-m]').forEach((b) => { const on = Number(b.dataset.uMessM) === st.messM; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); });
      return;
    }
    if (t.dataset.uMessRpe) {
      const n = Number(t.dataset.uMessRpe);
      st.messRpe = st.messRpe === n ? null : n;
      root.querySelectorAll('[data-u-mess-rpe]').forEach((b) => { const on = Number(b.dataset.uMessRpe) === st.messRpe; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); });
      const d = root.querySelector('.u-mess-desc');
      d.textContent = rpeText(st.messRpe);
      d.classList.toggle('muted', !st.messRpe);
      return;
    }
    if (t.hasAttribute('data-u-delete')) {
      close();
      if (await confirmModal({ title: 'Eintrag löschen?', text: 'Verpflegung, Verträglichkeit und Notiz zu dieser Einheit werden entfernt.', ok: 'Löschen', danger: true })) {
        store.set(UNIT_KEYS.entries, getUnitEntries().filter((x) => x.id !== old.id));
        store.set(UNIT_KEYS.deleted, [...new Set([...getUnitDeleted(), old.id])]);
        scheduleSync(400);
        rerenderCurrent();
      } else openUnitSheet(it);
    }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const now = new Date().toISOString();
    // Name/Art: nur speichern, was der Nutzer geändert hat (sonst bleibt die automatische Herkunft: Strava, Plan, Garmin)
    const nameIn = ($('u-name')?.value ?? nameStart).trim();
    const name = nameIn === nameStart.trim() ? (old?.name || null) : (nameIn || null);
    const art = st.art === (old?.art || it.art || null) ? (old?.art || null) : (st.art || null);
    const entry = {
      id: old?.id || unitIds(it)[0], date: it.date, sport: it.sport, title: it.title || '',
      activityId: it.activityId ? String(it.activityId) : (old?.activityId || null), planUid: it.planUid || old?.planUid || null,
      carbs_g: st.none ? 0 : st.carbs, carbs_parts: st.none ? [] : st.parts, sodium_mg: st.none ? null : st.sodium, fluid_ml: st.none ? 0 : st.fluid,
      ohne_verpflegung: st.none || undefined,
      clothing: kl ? kl.value() : (old?.clothing ?? null), gut: st.gut, note: st.note.trim(), rpe: st.rpe, feel: st.feel,
      gear: typeof arSectionValue === 'function' ? arSectionValue(root, old) : (old?.gear ?? null),   // ausruestung.js: nur Abweichungen
      name, art,
      createdAt: old?.createdAt || now, updatedAt: now,
    };
    if (it.sport === 'swim') {   // Mess-Intervall nur vollständig (Länge und Gefühl) speichern
      if ((st.messM == null) !== (st.messRpe == null)) { toast('Mess-Intervall: Länge und Gefühl antippen – oder beides leer lassen.'); return; }
      entry.mess_m = st.messM; entry.mess_rpe = st.messRpe;
    }
    if (!entry.id) { toast('Diese Einheit lässt sich noch nicht zuordnen.'); return; }
    // Nach dem Löschen neu erfasst: eigene ID, sonst würde die Löschmarkierung (auch von anderen Geräten) den Eintrag verstecken
    if (!old && getUnitDeleted().includes(entry.id)) entry.id = `${entry.id}-${Date.now().toString(36)}`;
    store.set(UNIT_KEYS.entries, [...getUnitEntries().filter((x) => x.id !== entry.id), entry]);
    scheduleSync(400);
    close();
    toast('Gespeichert.');
    rerenderCurrent();
  });
  document.addEventListener('keydown', onKey, true);
  setTimeout(() => { if (!st.none) $('u-carbs')?.focus({ preventScroll: true }); }, 50);
}

// „Einheiten der Woche“ in der Auswertung: Auf-/Zuklappen merken, damit es nach dem Speichern offen bleibt
document.addEventListener('toggle', (e) => {
  if (e.target?.classList?.contains('tw-units')) trainingUnitsOpen = e.target.open;
}, true);
