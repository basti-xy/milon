'use strict';

/* =========================================================================
   Milon – Gym-Tracking
   Pläne:     gym-plans.json im privaten Daten-Repository (von Hand gepflegt)
   Protokoll: gym.json im Daten-Repository (schreibt die App, Sync + Merge wie dehn.json)
   Nutzt die gemeinsamen Hilfsfunktionen aus app.js (store, esc, dayKey, GHSync, …).
   ========================================================================= */

const GYM_PLANS_PATH = 'gym-plans.json';
const GYM_LOG_PATH = 'gym.json';
const GYM_KEYS = {
  plans: 'milon.gymplans.cache.v1',
  sessions: 'milon.gym.sessions.v1',
  deleted: 'milon.gym.deleted.v1',
  draft: 'milon.gym.draft.v1',
};
const BLOCK_LABEL = { warmup: 'Aufwärmen', ss1: 'Supersatz 1', ss2: 'Supersatz 2', optional: 'Optional', alt: 'Ersatz' };
const COLLAPSED_BLOCKS = ['optional', 'alt'];

/* ---------- Pläne ---------- */
function gymPlans() {
  const p = store.get(GYM_KEYS.plans, null);
  return p && Array.isArray(p.splits) && p.splits.length ? p : null;
}
async function loadGymPlans() {
  const c = GHSync.getConfig();
  if (!c || navigator.onLine === false) return;
  try {
    const r = await GHSync.readFile(c, GYM_PLANS_PATH);
    if (!r || !Array.isArray(r.data?.splits)) return;
    const before = JSON.stringify(gymPlans());
    store.set(GYM_KEYS.plans, r.data);
    if (JSON.stringify(r.data) !== before) rerenderCurrent();
  } catch { /* ohne Datei oder offline bleibt der letzte Stand */ }
}
const weeklyTarget = () => Number(gymPlans()?.settings?.weeklyTarget) || 3;
const splitById = (id) => gymPlans()?.splits.find((s) => s.id === id) || null;
/** Übung aus dem Plan (eine ID kann in mehreren Splits vorkommen, z. B. Face Pulls). */
function planExercise(id, splitId = null) {
  const splits = gymPlans()?.splits || [];
  const pref = splits.find((s) => s.id === splitId);
  return pref?.exercises.find((e) => e.id === id) || splits.flatMap((s) => s.exercises).find((e) => e.id === id) || null;
}
/** "6–8" → [6, 8], "10" → [10, 10], "max −2" → null */
function repsRange(r) {
  const s = String(r ?? '');
  const m = s.match(/(\d+)\s*[–-]\s*(\d+)/);
  if (m) return [Number(m[1]), Number(m[2])];
  const n = s.match(/^\s*(\d+)\s*$/);
  return n ? [Number(n[1]), Number(n[1])] : null;
}
const exUnit = (ex) => (ex?.unit === 's' ? 's' : 'reps');
/* Zusätzliche Übungen in einer Einheit (Wunsch des Nutzers 26.11.2026): Übungen aus anderen Splits behalten ihre ID
   (gemeinsamer Verlauf), eigene Übungen bekommen die ID eigen-<name>. */
const ownExId = (name) => `eigen-${String(name).trim().toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-').replace(/^-|-$/g, '')}`;
/** Eigene Übungen aus dem Verlauf: [{ id, name }], neueste zuerst. */
function ownExercises(list = getGymSessions()) {
  const seen = new Map();
  for (const s of [...list].reverse()) for (const e of s.exercises || []) {
    if (String(e.exerciseId).startsWith('eigen-') && !seen.has(e.exerciseId)) seen.set(e.exerciseId, { id: e.exerciseId, name: e.name });
  }
  return [...seen.values()];
}
/** Übung für das Erfassen: aus dem Plan (irgendein Split) oder eine eigene Übung ohne Ziel. */
function exForLog(id, name = '') {
  return planExercise(id) || { id, name: name || ownExercises().find((x) => x.id === id)?.name || id, own: true };
}
const isTracked = (ex) => ex && ex.block !== 'warmup'; // Aufwärmsätze zählen nicht für Bestwerte/Progression
function planKgForSet(ex, i) {
  if (Array.isArray(ex.kg)) return ex.kg[Math.min(i, ex.kg.length - 1)] ?? null;
  return typeof ex.kg === 'number' ? ex.kg : null;
}
const fmtKg = (kg) => (kg == null || kg === '' ? '–' : `${Number(kg).toLocaleString('de-DE', { maximumFractionDigits: 2 })}`);
const planTarget = (ex) => `${ex.sets} × ${ex.reps}${exUnit(ex) === 's' ? ' s' : ''}`;
function planDose(ex, { withKg = true } = {}) {
  const reps = `${ex.reps}${exUnit(ex) === 's' ? ' s' : ''}${ex.perSide ? ' pro Seite' : ''}`;
  if (!withKg) return `${ex.sets} × ${reps}${ex.bodyweight ? ' · Körpergewicht' : ''}`;
  let kg = '';
  if (ex.bodyweight) kg = 'Körpergewicht';
  else if (Array.isArray(ex.kg)) kg = `${ex.kg.map(fmtKg).join(' / ')} kg`;
  else if (typeof ex.kg === 'number') kg = `${fmtKg(ex.kg)} kg${ex.kgLabel ? ` ${ex.kgLabel}` : ''}`;
  return `${ex.sets} × ${reps}${kg ? ` · ${kg}` : ''}${ex.kgTarget ? ` (Ziel ${fmtKg(ex.kgTarget)} kg)` : ''}`;
}

/* ---------- Protokoll + Abgleich ---------- */
function getGymSessions() {
  const s = store.get(GYM_KEYS.sessions, []);
  return Array.isArray(s) ? s.filter((x) => x && x.id && /^\d{4}-\d{2}-\d{2}$/.test(x.date)) : [];
}
const setGymSessions = (s) => { const ok = store.set(GYM_KEYS.sessions, s); if (typeof queueBadge === 'function') queueBadge(); return ok; }; // Zahl am Icon
function getGymDeleted() { const d = store.get(GYM_KEYS.deleted, []); return Array.isArray(d) ? d : []; }
const gymSnapshot = () => ({ app: 'milon-gym', version: 1, sessions: getGymSessions(), deleted: getGymDeleted() });
const sortSessions = (list) => list.sort((a, b) => a.date.localeCompare(b.date) || String(a.createdAt).localeCompare(String(b.createdAt)));

/** Vereinigung beider Stände: pro Einheit gewinnt die neueste Bearbeitung, Gelöschtes bleibt gelöscht. */
function mergeGym(a, b) {
  const deleted = [...new Set([...(a?.deleted || []), ...(b?.deleted || [])])].sort();
  const gone = new Set(deleted);
  const byId = new Map();
  for (const s of [...(a?.sessions || []), ...(b?.sessions || [])]) {
    if (!s?.id || gone.has(s.id) || !/^\d{4}-\d{2}-\d{2}$/.test(s.date)) continue;
    const cur = byId.get(s.id);
    if (!cur || String(s.updatedAt || '') > String(cur.updatedAt || '')) byId.set(s.id, s);
  }
  return { app: 'milon-gym', version: 1, sessions: sortSessions([...byId.values()]), deleted };
}
const gymKey = (s) => JSON.stringify([(s?.sessions || []).map((x) => `${x.id}@${x.updatedAt}`).sort(), [...(s?.deleted || [])].sort()]);

/** Wird von runSync() in app.js aufgerufen. Gibt true zurück, wenn sich lokal etwas geändert hat. */
async function syncGymLog() {
  const before = gymKey(gymSnapshot());
  const res = await GHSync.syncFile(GYM_LOG_PATH, {
    local: gymSnapshot(),
    merge: mergeGym,
    equals: (x, y) => gymKey(x) === gymKey(y),
    message: `Milon Gym: ${getGymSessions().length} Einheiten`,
  });
  const merged = mergeGym(gymSnapshot(), res.data); // falls während des Abgleichs etwas dazukam
  setGymSessions(merged.sessions);
  store.set(GYM_KEYS.deleted, merged.deleted);
  if (gymKey(merged) !== gymKey(res.data)) sync.again = true;
  return gymKey(merged) !== before;
}
function importGymSnapshot(snap) {
  const before = getGymSessions().length;
  const merged = mergeGym(gymSnapshot(), snap);
  setGymSessions(merged.sessions);
  store.set(GYM_KEYS.deleted, merged.deleted);
  return Math.max(0, merged.sessions.length - before);
}
function saveGymSession(session) {
  const list = getGymSessions().filter((s) => s.id !== session.id);
  list.push(session);
  setGymSessions(sortSessions(list));
  scheduleSync(400);
}
function deleteGymSession(id) {
  setGymSessions(getGymSessions().filter((s) => s.id !== id));
  store.set(GYM_KEYS.deleted, [...new Set([...getGymDeleted(), id])]);
  scheduleSync(400);
}

/* ---------- Woche, nächster Split, Streak ---------- */
const sessionsInWeek = (wk, list = getGymSessions()) => list.filter((s) => weekKey(parseDay(s.date)) === wk);
/* Ausgesetzte Einheit: Eintrag mit skipped = true (z. B. Tag nach einem Wettkampf). Zählt nicht als Einheit,
   senkt aber das Wochenziel dieser Woche um 1 (mindestens 1); der ausgesetzte Split gilt für diese Woche als dran gewesen. */
const isSkip = (s) => !!s?.skipped;
const SKIP_REASONS = { recovery: 'Wettkampf / Erholung', sick: 'Krank', travel: 'Reise', other: 'Sonstiges' };
/** Einheiten, Aussetzer und Ziel einer Woche (Schlüssel = Montag). */
function weekCounts(wk, list = getGymSessions(), target = weeklyTarget()) {
  const all = sessionsInWeek(wk, list);
  const done = all.filter((s) => !isSkip(s));
  const skipped = all.length - done.length;
  return { all, done, n: done.length, skipped, target: Math.max(1, target - skipped) };
}
/**
 * Nächster Split – pro Woche (Mo–So), Wunsch des Nutzers 17.11.2026: in der Reihenfolge der Splits aus gym-plans.json
 * (Beine & Core → Brust, Schultern, Bizeps → Rücken & Trizeps) der erste, der diese Woche noch nicht gemacht oder
 * ausgesetzt wurde. Verschobene Tage oder ein getauschter Split bringen so nichts durcheinander; jede Woche beginnt mit
 * dem ersten Split. Sind alle schon dran gewesen (Zusatzeinheit), wieder der erste.
 * Gleiche Regel in app-daten/training/push_send.py (gym_item) – bei Änderungen beide anpassen.
 */
function nextSplit(list = getGymSessions(), now = new Date()) {
  const splits = gymPlans()?.splits || [];
  if (!splits.length) return null;
  const taken = new Set(sessionsInWeek(weekKey(now), list).map((s) => s.splitId));
  return splits.find((x) => !taken.has(x.id)) || splits[0];
}
/** Monat für den Joker: der Monat, in dem der Donnerstag der Woche liegt (ISO-Regel). */
const jokerMonth = (monday) => { const th = addDays(monday, 3); return `${th.getFullYear()}-${pad2(th.getMonth() + 1)}`; };

/**
 * Gym-Streak in Wochen (Mo–So):
 *  - Woche mit ≥ Wochenziel Einheiten → +1 (jede ausgesetzte Einheit senkt das Ziel der Woche um 1, mindestens 1)
 *  - laufende Woche bleibt offen (bricht nichts)
 *  - verpasste Woche → 1 Joker pro Kalendermonat fängt sie ab (Streak bleibt, +0), sonst Reset auf 0
 */
function computeGymStreak(list = getGymSessions(), now = new Date(), target = weeklyTarget()) {
  const res = { current: 0, best: 0, weeks: new Map(), jokerUsedThisMonth: false, startKey: null };
  if (!list.length) return res;
  const thisWeek = weekStart(now);
  let w = weekStart(parseDay(list[0].date));
  res.startKey = dayKey(w);
  const jokers = new Set();
  let cur = 0, best = 0;
  for (; w <= thisWeek; w = addDays(w, 7)) {
    const k = dayKey(w);
    const wc = weekCounts(k, list, target);
    const n = wc.n;
    let status;
    if (n >= wc.target) { cur++; status = 'done'; }
    else if (k === dayKey(thisWeek)) status = 'open';
    else if (cur > 0 && !jokers.has(jokerMonth(w))) { jokers.add(jokerMonth(w)); status = 'joker'; }
    else { cur = 0; status = 'missed'; }
    best = Math.max(best, cur);
    res.weeks.set(k, { n, status, target: wc.target, skipped: wc.skipped });
  }
  return Object.assign(res, { current: cur, best, jokerUsedThisMonth: jokers.has(jokerMonth(thisWeek)) });
}

/** Für die Karte „Trainingswoche“ (app.js): Gym-Einheiten einer Woche plus aktuelle Gym-Streak. */
function gymWeekSummary(from, to) {
  if (!gymPlans()) return null;
  const list = getGymSessions();
  if (!list.length || to < dayKey(weekStart(parseDay(list[0].date)))) return null; // vor der ersten Milon-Einheit
  const st = computeGymStreak(list, new Date(), weeklyTarget());
  const wc = weekCounts(from, list);
  const sessions = wc.done.map((s) => ({ date: s.date, splitName: splitById(s.splitId)?.name || s.splitName || s.splitId }));
  const status = st.weeks.get(from)?.status || (wc.n >= wc.target ? 'done' : 'missed');
  const statusLabel = { done: 'Ziel erreicht', joker: 'Joker eingesetzt', missed: 'Ziel verfehlt', open: 'Woche läuft' }[status] || '';
  return { n: wc.n, target: wc.target, skipped: wc.skipped, sessions, status, statusLabel, streak: st.current, best: st.best };
}

/* ---------- Progression ---------- */
/** Alle erfassten Sätze einer Übung, neueste Einheit zuletzt. */
function exerciseHistory(exId, list = getGymSessions()) {
  const out = [];
  for (const s of list) {
    if (s.quick) continue;
    const e = (s.exercises || []).find((x) => x.exerciseId === exId);
    if (e && e.sets?.length) out.push({ sessionId: s.id, date: s.date, splitId: s.splitId, sets: e.sets });
  }
  return out;
}
/** Schwerster Satz (bei Körpergewicht/Zeit: meiste Wiederholungen/Sekunden). */
function topSet(sets) {
  return [...sets].sort((a, b) => (Number(b.kg) || 0) - (Number(a.kg) || 0) || (Number(b.reps) || 0) - (Number(a.reps) || 0))[0] || null;
}
const setScore = (s) => (Number(s.kg) || 0) * 1000 + (Number(s.reps) || 0);
function fmtSet(s, ex) {
  const unit = exUnit(ex) === 's' ? ' s' : '';
  const kg = s.kg != null && s.kg !== '' && Number(s.kg) > 0 ? `${fmtKg(s.kg)} kg × ` : '';
  return `${kg}${s.reps ?? '–'}${unit}`;
}
function exerciseStats(exId) {
  const hist = exerciseHistory(exId);
  if (!hist.length) return null;
  const last = hist[hist.length - 1];
  let best = null, bestDate = null;
  for (const h of hist) for (const s of h.sets) if (!best || setScore(s) > setScore(best)) { best = s; bestDate = h.date; }
  return { hist, last, best, bestDate, tops: hist.map((h) => ({ date: h.date, top: topSet(h.sets) })) };
}
/** Hinweis, wenn beim letzten Mal alle Sätze das Ziel (bei einer Spanne das obere Ende) erreicht haben. */
function progressionHint(ex, stats) {
  if (!ex || !stats || !isTracked(ex)) return null;
  const range = repsRange(ex.reps);
  if (!range) return null;
  const sets = stats.last.sets;
  if (sets.length < (ex.sets || 1) || !sets.every((s) => Number(s.reps) >= range[1])) return null;
  if (exUnit(ex) === 's') return '+5 s probieren';
  if (ex.bodyweight) return 'Mehr Wdh. oder Zusatzgewicht probieren';
  return 'Mehr Gewicht probieren'; // Hanteln und Kabelturm steigen in unterschiedlichen Stufen – keine feste kg-Zahl
}

/* ---------- kleine Grafiken ---------- */
function sparkline(values, { w = 96, h = 28, cls = 'spark' } = {}) {
  const v = values.filter((x) => Number.isFinite(x));
  if (v.length < 2) return '';
  const min = Math.min(...v), max = Math.max(...v), span = max - min || 1;
  const pts = v.map((x, i) => `${((i / (v.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - ((x - min) / span) * (h - 6)).toFixed(1)}`);
  const lastPt = pts[pts.length - 1].split(',');
  return `<svg class="${cls}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">
    <polyline points="${pts.join(' ')}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${lastPt[0]}" cy="${lastPt[1]}" r="2.6" fill="currentColor"/></svg>`;
}
const topValue = (top, ex) => (ex?.bodyweight || !(Number(top?.kg) > 0) ? Number(top?.reps) : Number(top?.kg));

/* =========================================================================
   Bildschirme
   ========================================================================= */
let gymTimer = null;
function leaveGymPage(r) {
  // Sperre nur freigeben, wenn sie von hier kam (der Dehn-Player nutzt dieselbe)
  if (!(r.name === 'gym' && r.arg === 'log') && gymTimer) { clearInterval(gymTimer); gymTimer = null; releaseWakeLock(); }
}

/* Bildschirm bleibt an, solange eine neue Einheit erfasst wird (requestWakeLock/releaseWakeLock aus app.js, wie im Player) */
document.addEventListener('visibilitychange', () => {
  // iOS/Android geben die Sperre beim Wechsel in den Hintergrund frei – beim Zurückkommen neu anfordern
  if (document.visibilityState === 'visible' && gymTimer && gymDraft && !gymDraft.sessionId) requestWakeLock();
});

function renderGymRoute(r) {
  if (!gymPlans()) return renderGymSetup();
  if (r.arg === 'log') return renderGymLog(r.arg2);
  if (r.arg === 'edit') return renderGymLog(null, r.arg2);
  if (r.arg === 'fertig') return renderGymSummary(r.arg2);
  if (r.arg === 'uebung') return renderGymExercise(r.arg2);
  return renderGym();
}

function renderGymSetup() {
  app.innerHTML = `<div class="page">${pageHead({ title: 'Gym' })}
    <section class="card">
      <h2 class="card-title">Noch keine Gym-Pläne</h2>
      <p class="small muted">Lege <code>${GYM_PLANS_PATH}</code> in deinem Daten-Repository an (Splits, Übungen, Sätze, Gewichte).
      ${GHSync.getConfig() ? 'Danach in den Einstellungen „Jetzt abgleichen“.' : 'Verbinde dazu zuerst die Synchronisierung in den Einstellungen.'}</p>
    </section></div>`;
}

/* ---------- Karte „Gym diese Woche“ (Heute und Gym-Tab) ---------- */
function gymWeekHtml(now = new Date(), { compact = false } = {}) {
  if (!gymPlans()) return '';
  const list = getGymSessions();
  const wc = weekCounts(weekKey(now), list);
  const next = nextSplit(list);
  const st = computeGymStreak(list, now, weeklyTarget());
  const today = wc.all.filter((s) => s.date === dayKey(now));
  const dots = [
    ...wc.done.map((s) => `<i class="gw-dot on" title="${esc(`${fmtDate(s.date)} · ${splitById(s.splitId)?.name || ''}`)}"></i>`),
    ...Array.from({ length: Math.max(0, wc.target - wc.n) }, () => '<i class="gw-dot"></i>'),
    ...wc.all.filter(isSkip).map((s) => `<i class="gw-dot skip" title="${esc(`${fmtDate(s.date)} · ausgesetzt`)}"></i>`),
  ].join('');
  const reached = wc.n >= wc.target;
  const label = (s) => `${esc(fmtDate(s.date))} ${esc(splitById(s.splitId)?.name || s.splitName || '')}${isSkip(s) ? ' ausgesetzt' : s.quick ? '' : ' ✓'}`;
  return `<section class="card gym-week ${reached ? 'is-reached' : ''}">
    <div class="gw-top">
      <div>
        <div class="today-label">Gym diese Woche</div>
        <div class="gw-count"><strong>${wc.n}</strong> von ${wc.target}${reached ? ' <span class="gw-ok">Ziel erreicht</span>' : ''}</div>
        ${wc.skipped ? `<div class="small muted">${wc.skipped} ausgesetzt – Ziel diese Woche ${wc.target} statt ${weeklyTarget()}</div>` : ''}
      </div>
      <div class="gw-streak" title="Wochen in Folge mit Wochenziel">${ICONS.tabGym}<span><strong>${st.current}</strong> ${plural(st.current, 'Woche', 'Wochen')}</span></div>
    </div>
    <div class="gw-dots" aria-hidden="true">${dots}</div>
    ${wc.all.length ? `<p class="small muted gw-list">${wc.all.map(label).join(' · ')}</p>` : ''}
    ${next ? `<div class="gw-next">
      <div><span class="muted small">${today.some((s) => !isSkip(s)) ? 'Heute erledigt · Als Nächstes' : today.length ? 'Heute ausgesetzt · Als Nächstes' : 'Als Nächstes'}</span><div class="gw-split">${esc(next.name)}</div></div>
      <div class="gw-actions">
        <button class="btn btn-ghost btn-sm" data-act="gym-skip" data-split="${esc(next.id)}">Aussetzen</button>
        <button class="btn btn-ghost btn-sm" data-act="gym-quick" data-split="${esc(next.id)}">${ICONS.check}<span>Abhaken</span></button>
        <a class="btn btn-primary btn-sm" href="#/gym/log/${encodeURIComponent(next.id)}">Erfassen</a>
      </div>
    </div>` : ''}
    ${!compact && next && savedDraft(next.id) ? '<p class="small muted">Begonnene Einheit gespeichert – „Erfassen“ setzt sie fort.</p>' : ''}
  </section>`;
}
function gymTodayHtml(now = new Date()) { return gymWeekHtml(now, { compact: true }); }

/* ---------- Gym-Streak mit Wochen-Kalender ---------- */
function gymStreakHtml(now = new Date()) {
  const list = getGymSessions();
  const target = weeklyTarget();
  const st = computeGymStreak(list, now, target);
  const thisWeek = weekStart(now);
  const cells = [];
  for (let i = 11; i >= 0; i--) {
    const w = addDays(thisWeek, -7 * i);
    const k = dayKey(w);
    const info = st.weeks.get(k);
    const wc = weekCounts(k, list, target);
    const n = info?.n ?? wc.n;
    const t = info?.target ?? wc.target;
    const status = info?.status || (k === dayKey(thisWeek) ? 'open' : 'none');
    const kw = Number(isoWeek(w));
    cells.push(`<div class="gs-cell st-${status} ${i === 0 ? 'is-now' : ''}" title="KW ${kw}: ${n} von ${t}${wc.skipped ? `, ${wc.skipped} ausgesetzt` : ''}">
      <span class="gs-kw">KW ${kw}</span><strong>${n}/${t}</strong></div>`);
  }
  const nowWc = weekCounts(dayKey(thisWeek), list, target);
  const msg = !st.startKey ? 'Die Gym-Streak zählt Wochen, in denen du dein Wochenziel erreichst.'
    : st.weeks.get(dayKey(thisWeek))?.status === 'done' ? 'Diese Woche geschafft – die Streak wächst.'
      : st.jokerUsedThisMonth ? 'Achtung: Der Joker für diesen Monat ist schon verbraucht.'
        : `Noch ${Math.max(0, nowWc.target - nowWc.n)} bis zum Wochenziel${nowWc.skipped ? ` (${nowWc.skipped} ausgesetzt)` : ''}.`;
  return `<section class="card streak gym-streak">
    <div class="streak-head">
      <div class="flame ${st.current > 0 ? 'lit' : ''}">${ICONS.tabGym}</div>
      <div class="streak-count">
        <div class="streak-num">${st.current}</div>
        <div class="streak-unit">${plural(st.current, 'Woche', 'Wochen')} in Folge</div>
      </div>
      <div class="streak-side">
        <div class="stat"><span class="muted">Rekord</span> <strong>${st.best}</strong></div>
        <div class="joker ${st.jokerUsedThisMonth ? 'used' : ''}" title="1 verpasste Woche pro Monat wird abgefangen">${ICONS.shield}<span>Joker ${st.jokerUsedThisMonth ? 'weg' : 'frei'}</span></div>
      </div>
    </div>
    <p class="streak-msg">${esc(msg)}</p>
    <div class="gs-grid">${cells.join('')}</div>
    <div class="cal-legend">
      <span><i class="lg st-done"></i>Ziel erreicht</span>
      <span><i class="lg st-joker"></i>Joker</span>
      <span><i class="lg st-missed"></i>verpasst</span>
    </div>
  </section>`;
}
/** ISO-Kalenderwoche */
function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - y0) / 86400000 + 1) / 7);
}

/* ---------- Gym-Bereich (auf der Seite Training, heute.js) ---------- */
function renderGym() { renderGymPage(); } // heute.js, seit v104 eigene Seite unter „Mehr“
function gymSectionsHtml(now = new Date()) {
  const plans = gymPlans();
  const list = getGymSessions();
  const recent = [...list].reverse().slice(0, 8);
  const histList = gymHistListHtml;
  return `
    <section class="section">
      <h2 class="section-title">Splits</h2>
      <div class="routine-list">${plans.splits.map((s) => `
        <div class="routine-row split-row">
          <a class="rr-main" href="#/gym/log/${encodeURIComponent(s.id)}">
            <div class="rr-name">${esc(s.name)}</div>
            <div class="rr-meta">${s.exercises.filter((e) => !COLLAPSED_BLOCKS.includes(e.block) && e.block !== 'warmup').length} Übungen${s.weekday != null ? ` · ${esc(weekdayName(s.weekday))}` : ''}</div>
          </a>
          <button class="icon-btn sm" data-act="gym-quick" data-split="${esc(s.id)}" aria-label="${esc(s.name)} abhaken" title="Abhaken">${ICONS.check}</button>
        </div>`).join('')}</div>
    </section>
    ${recent.length ? `<section class="section">
      <h2 class="section-title">Letzte Einheiten</h2>
      ${histList(recent.slice(0, 4))}${recent.length > 4 ? `<details class="benefit gym-hist-more"><summary>Ältere (${recent.length - 4})</summary>${histList(recent.slice(4))}</details>` : ''}
    </section>` : ''}
    <section class="section">
      <h2 class="section-title">Übungen</h2>
      ${plans.splits.map((sp) => {
        const exs = sp.exercises.filter(isTracked);
        const nHint = exs.filter((ex) => progressionHint(ex, exerciseStats(ex.id))).length;
        return `<details class="card ex-progress"><summary><span class="ex-sum"><span class="ex-sum-name">${esc(sp.name)}</span>
          <span class="ex-sum-meta">${exs.length} Übungen${nHint ? ` · ${nHint}× mehr Gewicht` : ''}</span></span></summary>
          ${exs.map((ex) => exerciseRowHtml(ex, sp.id)).join('')}</details>`;
      }).join('')}
    </section>
    ${plans.rules?.length ? `<details class="benefit" style="margin:12px 0"><summary>Grundregeln</summary>${plans.rules.map((t) => `<p class="small muted">${esc(t)}</p>`).join('')}</details>` : ''}`;
}
/** Liste „Letzte Einheiten“ (v81 ausgelagert, damit ältere eingeklappt werden können). */
function gymHistListHtml(items) {
  return `<ul class="hist-list card gym-hist">${items.map((s) => `<li class="${isSkip(s) ? 'is-skip' : ''}">
        <span class="hist-date">${esc(fmtDate(s.date))}</span>
        ${isSkip(s) ? `<span class="hist-name">${esc(splitById(s.splitId)?.name || s.splitName || s.splitId)}
          <span class="muted small">ausgesetzt${s.reason && SKIP_REASONS[s.reason] ? ` · ${esc(SKIP_REASONS[s.reason])}` : ''}</span></span>
          <button class="btn btn-ghost btn-sm" data-act="gym-unskip" data-id="${esc(s.id)}">Zurücknehmen</button>`
        : s.quick ? `<button class="hist-name hist-btn" data-act="gym-quick-edit" data-id="${esc(s.id)}">${esc(splitById(s.splitId)?.name || s.splitName || s.splitId)}
          <span class="muted small">ohne Sätze${s.durationMin ? ` · ${s.durationMin} min` : ''}${s.note ? ` · ${esc(s.note)}` : ''}</span></button>`
        : `<a class="hist-name" href="#/gym/edit/${encodeURIComponent(s.id)}">${esc(splitById(s.splitId)?.name || s.splitName || s.splitId)}
          <span class="muted small">${(s.exercises || []).length} Übungen${s.durationMin ? ` · ${s.durationMin} min` : ''}</span></a>`}
      </li>`).join('')}</ul>`;
}
function exerciseRowHtml(ex, splitId) {
  const st = exerciseStats(ex.id);
  const hint = progressionHint(ex, st);
  const spark = st ? sparkline(st.tops.slice(-12).map((t) => topValue(t.top, ex))) : '';
  return `<a class="exp-row" href="#/gym/uebung/${encodeURIComponent(ex.id)}">
    <div class="exp-main">
      <div class="exp-name">${esc(ex.name)}${ex.block && BLOCK_LABEL[ex.block] && ex.block !== 'ss1' && ex.block !== 'ss2' ? ` <span class="chip">${esc(BLOCK_LABEL[ex.block])}</span>` : ''}</div>
      <div class="exp-meta">${st
        ? `Zuletzt ${esc(st.last.sets.map((s) => fmtSet(s, ex)).join(', '))} · Bestwert ${esc(fmtSet(st.best, ex))}`
        : `Plan: ${esc(planDose(ex))}`}</div>
      ${hint ? `<div class="exp-hint">${ICONS.flame}<span>${esc(hint)}</span></div>` : ''}
    </div>
    <div class="exp-spark">${spark}</div>
  </a>`;
}

/* ---------- Einheit erfassen / bearbeiten ---------- */
/** Wiederholungsziel aus dem Plan (bei einer Spanne das obere Ende), "max −2" → leer. */
function repTarget(ex) {
  const range = repsRange(ex?.reps);
  return range ? range[1] : '';
}
/** Vorbelegung: Gewicht vom letzten Mal (sonst aus dem Plan), Wiederholungen immer das Ziel aus dem Plan. */
function prefillSets(ex) {
  const st = exerciseStats(ex.id);
  if (ex.own) return (st?.last.sets.length ? st.last.sets : [{}]).map((x) => ({ kg: x.kg ?? '', reps: x.reps ?? '', done: false }));
  const n = Math.max(1, ex.sets || 1);
  const out = [];
  for (let i = 0; i < n; i++) {
    const lastSet = st?.last.sets[Math.min(i, st.last.sets.length - 1)];
    out.push({
      kg: ex.bodyweight ? '' : (lastSet?.kg ?? planKgForSet(ex, i) ?? ''),
      reps: repTarget(ex),
      done: false,
    });
  }
  return out;
}
function newDraft(splitId) {
  const sp = splitById(splitId);
  const exercises = {};
  for (const ex of sp.exercises) exercises[ex.id] = { sets: prefillSets(ex) };
  return { splitId, sessionId: null, date: todayKey(), startedAt: Date.now(), durationMin: null, note: '', exercises, showMore: false, added: [] };
}
function draftFromSession(s) {
  const sp = splitById(s.splitId);
  const exercises = {};
  for (const ex of sp?.exercises || []) {
    const logged = (s.exercises || []).find((e) => e.exerciseId === ex.id);
    exercises[ex.id] = { sets: logged ? logged.sets.map((x) => ({ kg: x.kg ?? '', reps: x.reps ?? '', done: true, at: x.at ? Date.parse(x.at) || null : null })) : prefillSets(ex) };
  }
  // Übungen außerhalb des Splits (andere Splits, eigene Übungen)
  const added = [];
  for (const e of s.exercises || []) {
    if (sp?.exercises.some((x) => x.id === e.exerciseId)) continue;
    added.push({ id: e.exerciseId, name: e.name });
    exercises[e.exerciseId] = { sets: (e.sets || []).map((x) => ({ kg: x.kg ?? '', reps: x.reps ?? '', done: true, at: x.at ? Date.parse(x.at) || null : null })) };
  }
  return { splitId: s.splitId, sessionId: s.id, date: s.date, startedAt: null, durationMin: s.durationMin ?? null, note: s.note || '', exercises, showMore: false, quick: !!s.quick, createdAt: s.createdAt, added };
}
/* Begonnene Einheiten pro Split zwischenspeichern – App schließen, Bildschirm sperren: nichts geht verloren */
let gymDraft = null;
const DRAFT_MAX_AGE_MS = 12 * 3600 * 1000;
function getDrafts() { const d = store.get(GYM_KEYS.draft, {}); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; }
function savedDraft(splitId) {
  const d = getDrafts()[splitId];
  return d && !d.sessionId && Date.now() - (d.startedAt || 0) < DRAFT_MAX_AGE_MS ? d : null;
}
function saveDraft() {
  if (!gymDraft || gymDraft.sessionId) return; // Bearbeiten einer gespeicherten Einheit braucht keinen Entwurf
  const all = getDrafts();
  all[gymDraft.splitId] = gymDraft;
  store.set(GYM_KEYS.draft, all);
}
function clearDraft() {
  if (!gymDraft) return;
  const all = getDrafts();
  delete all[gymDraft.splitId];
  store.set(GYM_KEYS.draft, all);
  gymDraft = null;
}

function renderGymLog(splitId, sessionId = null) {
  if (sessionId) {
    const s = getGymSessions().find((x) => x.id === sessionId);
    if (!s || isSkip(s) || !splitById(s.splitId)) { redirect('#/gym'); return; }
    if (!gymDraft || gymDraft.sessionId !== sessionId) gymDraft = draftFromSession(s);
  } else {
    if (!splitById(splitId)) { redirect('#/gym'); return; }
    const saved = savedDraft(splitId);
    if (gymDraft?.splitId === splitId && !gymDraft.sessionId) { /* weiter */ }
    else if (saved) gymDraft = saved; // begonnene Einheit fortsetzen
    else gymDraft = newDraft(splitId);
    saveDraft();
  }
  drawGymLog();
  clearInterval(gymTimer);
  if (!gymDraft.sessionId) {
    gymTimer = setInterval(updateGymClock, 1000);
    requestWakeLock();
    if (gymRaf == null) restBarLoop();
  }
}

/** Abgehakte Sätze des Entwurfs mit Uhrzeit, zeitlich sortiert. */
function draftSetTimes(d = gymDraft) {
  const out = [];
  for (const [exId, e] of Object.entries(d?.exercises || {})) {
    (e.sets || []).forEach((s) => { if (s.done && s.at) out.push({ exId, at: s.at }); });
  }
  return out.sort((a, b) => a.at - b.at);
}
/** Ø Pause in Sekunden (von Haken zu Haken, also inkl. Satz) aus sortierten Zeitstempeln in ms; null ohne Pause.
    Unter 5 s (mehrere Haken auf einmal) und ab 15 min zählt nicht. Leiste beim Erfassen und Abschluss-Seite rechnen gleich. */
function avgRestSec(times) {
  const gaps = times.slice(1).map((t, i) => (t - times[i]) / 1000).filter((g) => g > 5 && g < 900);
  return gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null;
}
const fmtElapsed = (sec) => `${Math.floor(sec / 60)}:${pad2(Math.floor(sec % 60))}`; // abgerundet (fmtClock in app.js rundet auf)

/**
 * Übung, die als Nächstes dran ist: die erste (sichtbare) Übung mit offenen Sätzen.
 * Im Supersatz abwechselnd: die Übung der Gruppe mit den wenigsten erledigten Sätzen (A1 → A2 → A1 …).
 */
function focusExercise(groups) {
  const d = gymDraft;
  for (const g of groups) {
    const open = g.items.filter((ex) => ex.block !== 'alt' && (d.exercises[ex.id]?.sets || []).some((s) => !s.done));
    if (!open.length) continue;
    const doneCount = (ex) => (d.exercises[ex.id]?.sets || []).filter((s) => s.done).length;
    return open.reduce((a, b) => (doneCount(b) < doneCount(a) ? b : a)).id;
  }
  return null;
}
let gymFocusId = null;

/** Offene Sätze der Einheit. Optional und Ersatz zählen erst, wenn dort ein Satz abgehakt ist. */
function setsLeft() {
  const d = gymDraft;
  let total = 0, done = 0;
  for (const ex of [...(splitById(d.splitId)?.exercises || []), ...(d.added || []).map((a) => exForLog(a.id, a.name))]) {
    const sets = d.exercises[ex.id]?.sets || [];
    const n = sets.filter((s) => s.done).length;
    if (COLLAPSED_BLOCKS.includes(ex.block) && !n) continue;
    total += sets.length;
    done += n;
  }
  return { total, left: total - done };
}

/* Leiste unten: offene Sätze, Ø Pause der Einheit, Zeit seit dem letzten Satz, Restpause. Das Gerüst steht fest,
   updateRestBar() füllt es bei jedem Bildaufbau – so läuft der Balken flüssig statt im Sekundentakt. */
function restBarHtml() {
  const { total, left } = setsLeft();
  const avg = avgRestSec(draftSetTimes().map((t) => t.at)); // ändert sich nur mit einem Haken, dann wird neu gezeichnet
  return `<div class="gl-rest" id="gl-rest">
    <div class="gl-rest-sets"><span>${left ? `Noch <strong>${left}</strong> von ${total} Sätzen` : 'Alle Sätze geschafft'}</span><span>Ø Pause <strong>${avg ? fmtElapsed(avg) : '–'}</strong></span></div>
    <div class="gl-rest-row"><span><span id="gl-rest-label"></span><strong id="gl-rest-since"></strong></span><span class="gl-rest-plan" id="gl-rest-plan"></span></div>
    <i class="gl-rest-bar" id="gl-rest-bar"></i>
  </div>`;
}
function updateRestBar() {
  const box = document.getElementById('gl-rest');
  if (!box) return;
  const put = (id, text) => { const el = document.getElementById(id); if (el.textContent !== text) el.textContent = text; };
  const times = draftSetTimes();
  const last = times[times.length - 1];
  const sec = last ? Math.max(0, (Date.now() - last.at) / 1000) : 0;
  const restSec = last ? Number((splitById(gymDraft.splitId)?.exercises.find((e) => e.id === last.exId) || planExercise(last.exId))?.restSec) || 0 : 0;
  const ready = restSec > 0 && sec >= restSec;
  put('gl-rest-label', last ? 'Letzter Satz vor ' : 'Haken bei einem Satz startet die Pausenuhr');
  put('gl-rest-since', last ? fmtElapsed(sec) : '');
  put('gl-rest-plan', ready ? 'Pause um · weiter' : restSec ? `noch ${fmtElapsed(Math.ceil(restSec - sec))} von ${fmtElapsed(restSec)}` : '');
  box.classList.toggle('is-ready', ready);
  document.getElementById('gl-rest-bar').style.transform = `scaleX(${restSec ? Math.min(1, sec / restSec).toFixed(4) : 0})`;
}
let gymRaf = null;
function restBarLoop() {
  if (!gymTimer) { gymRaf = null; return; } // Seite verlassen
  updateRestBar();
  gymRaf = requestAnimationFrame(restBarLoop);
}

function drawGymLog() {
  const d = gymDraft;
  const sp = splitById(d.splitId);
  const groups = [];
  for (const ex of sp.exercises) {
    const hidden = COLLAPSED_BLOCKS.includes(ex.block) && !d.showMore && !(d.exercises[ex.id]?.sets || []).some((s) => s.done);
    if (hidden) continue;
    const g = groups[groups.length - 1];
    if ((ex.block === 'ss1' || ex.block === 'ss2') && g?.block === ex.block) g.items.push(ex);
    else groups.push({ block: ex.block, items: [ex] });
  }
  const hiddenCount = sp.exercises.filter((ex) => COLLAPSED_BLOCKS.includes(ex.block)).length;
  gymFocusId = d.sessionId ? null : focusExercise(groups); // beim Bearbeiten alter Einheiten kein Fokus
  // Nur .gl-scroll scrollt, die Leiste steht darunter fest im Layout. Mit position: fixed auf der scrollenden Seite
  // verrutschte sie auf iOS, nachdem die Tastatur offen war (WebKit-Fehler, visualViewport bleibt versetzt).
  app.innerHTML = `<div class="gl-screen"><div class="gl-scroll"><div class="page page-gymlog">
    ${topbar({ backHref: '#/gym', title: esc(d.sessionId ? 'Einheit bearbeiten' : 'Einheit erfassen'), right: themeBtnHtml() })}
    <h1 class="ov-title">${esc(sp.name)}</h1>
    <div class="gl-meta">
      <label>Datum <input type="date" data-gym-field="date" value="${esc(d.date)}" max="${todayKey()}"></label>
      <label>Dauer <input type="number" inputmode="numeric" min="0" max="300" data-gym-field="durationMin" value="${d.durationMin ?? ''}" placeholder="${d.startedAt ? '' : '–'}"> min</label>
      ${d.startedAt ? `<span class="gl-clock" id="gl-clock">${gymClockText()}</span>` : ''}
    </div>
    ${groups.map((g) => `<section class="gl-group ${g.items.length > 1 ? 'is-superset' : ''}">
      ${BLOCK_LABEL[g.block] ? `<div class="gl-block">${esc(BLOCK_LABEL[g.block])}${g.items.length > 1 ? ' · direkt hintereinander' : ''}</div>` : ''}
      ${g.items.map(exerciseLogHtml).join('')}
    </section>`).join('')}
    ${hiddenCount && !d.showMore ? `<button class="btn btn-ghost gl-more" data-act="gym-more">Optional und Ersatz anzeigen (${hiddenCount})</button>` : ''}
    ${(d.added || []).length ? `<section class="gl-group"><div class="gl-block">Weitere Übungen</div>${d.added.map((a) => exerciseLogHtml(exForLog(a.id, a.name))).join('')}</section>` : ''}
    <button class="btn btn-ghost gl-more" data-act="gym-add-ex">+ Übung hinzufügen</button>
    <label class="gl-note">Notiz<textarea data-gym-field="note" rows="2" placeholder="z. B. wie es lief, Technik, Gefühl">${esc(d.note)}</textarea></label>
    ${d.sessionId ? `<button class="btn btn-ghost gl-delete" data-act="gym-delete">${ICONS.trash}<span>Einheit löschen</span></button>` : ''}
    </div></div>
    <div class="start-bar">
      ${d.sessionId ? '' : restBarHtml()}
      <button class="btn btn-primary btn-xl" data-act="gym-save">${ICONS.check}<span>Speichern</span></button>
    </div>
  </div>`;
  updateRestBar();
}
function exerciseLogHtml(ex) {
  const d = gymDraft;
  const sets = d.exercises[ex.id]?.sets || [];
  const st = exerciseStats(ex.id);
  const hint = progressionHint(ex, st);
  const unit = exUnit(ex) === 's' ? 's' : 'Wdh.';
  const isFocus = gymFocusId === ex.id;
  const complete = !d.sessionId && sets.length && sets.every((s) => s.done);
  return `<article class="gl-ex ${isFocus ? 'is-focus' : ''} ${complete ? 'is-complete' : ''}" data-ex="${esc(ex.id)}">
    <div class="gl-ex-head">
      <div>
        ${isFocus ? '<div class="gl-now">Jetzt dran</div>' : ''}
        <div class="gl-ex-name">${complete ? `${ICONS.check} ` : ''}${esc(ex.name)}</div>
        ${ex.own ? '<div class="small muted">Eigene Übung</div>' : `<div class="gl-target"><span class="gl-target-k">Ziel</span>${esc(planTarget(ex))}${exUnit(ex) === 's' ? '' : ' <span>Wdh.</span>'}${ex.perSide ? ' <span>pro Seite</span>' : ''}</div>`}
        <div class="small muted">${[ex.bodyweight ? 'Körpergewicht' : '', ex.kgTarget ? `Ziel ${fmtKg(ex.kgTarget)} kg` : '', ex.restSec ? `Pause ${Math.floor(ex.restSec / 60)}:${pad2(ex.restSec % 60)}` : ''].filter(Boolean).map(esc).join(' · ')}</div>
      </div>
      <button class="btn btn-ghost btn-sm" data-act="gym-all-done" data-ex="${esc(ex.id)}">Alle ✓</button>
    </div>
    ${hint ? `<div class="exp-hint">${ICONS.flame}<span>${esc(hint)}</span></div>` : ''}
    ${ex.repsWhy ? `<details class="benefit gl-why"><summary>Warum ${esc(ex.reps)}${exUnit(ex) === 's' ? ' s' : ''}?</summary><p>${esc(ex.repsWhy)}</p></details>` : ''}
    ${st ? `<div class="small muted">Letztes Mal (${esc(fmtDate(st.last.date))}): ${esc(st.last.sets.map((s) => fmtSet(s, ex)).join(', '))}</div>` : ''}
    ${ex.note || ex.alt ? `<details class="benefit"><summary>Hinweis</summary>${ex.note ? `<p>${esc(ex.note)}</p>` : ''}${ex.alt ? `<p><strong>Alternative:</strong> ${esc(ex.alt)}</p>` : ''}${ex.why ? `<p class="muted">${esc(ex.why)}</p>` : ''}</details>` : ex.why ? `<details class="benefit"><summary>Nutzen</summary><p>${esc(ex.why)}</p></details>` : ''}
    <div class="gl-sets">
      ${sets.map((s, i) => `<div class="gl-set ${s.done ? 'is-done' : ''}">
        <button class="gl-check" data-act="gym-set-done" data-ex="${esc(ex.id)}" data-set="${i}" aria-label="Satz ${i + 1} erledigt" aria-pressed="${s.done}">${s.done ? ICONS.check : `<span>${i + 1}</span>`}</button>
        ${ex.bodyweight ? '<span class="gl-bw">KG</span>' : `<label class="gl-in"><input type="text" inputmode="decimal" data-gym-field="kg" data-ex="${esc(ex.id)}" data-set="${i}" value="${esc(String(s.kg ?? '').replace('.', ','))}" aria-label="Satz ${i + 1} Gewicht"><span>kg</span></label>`}
        <span class="gl-x">×</span>
        <label class="gl-in"><input type="text" inputmode="numeric" data-gym-field="reps" data-ex="${esc(ex.id)}" data-set="${i}" value="${esc(s.reps ?? '')}" aria-label="Satz ${i + 1} ${unit}"><span>${unit}</span></label>
      </div>`).join('')}
      <div class="gl-set-btns">
        <button class="btn btn-ghost btn-sm" data-act="gym-add-set" data-ex="${esc(ex.id)}">+ Satz</button>
        ${sets.length > 1 ? `<button class="btn btn-ghost btn-sm" data-act="gym-del-set" data-ex="${esc(ex.id)}">− Satz</button>` : ''}
        ${(gymDraft.added || []).some((a) => a.id === ex.id) ? `<button class="btn btn-ghost btn-sm" data-act="gym-remove-ex" data-ex="${esc(ex.id)}">Entfernen</button>` : ''}
      </div>
    </div>
  </article>`;
}
/** Dauer ab dem ersten abgehakten Satz (vorher läuft noch nichts). */
function gymClockText() {
  if (!gymDraft?.startedAt) return '';
  const first = draftSetTimes()[0];
  if (!first) return 'noch nicht begonnen';
  return `läuft seit ${Math.max(0, Math.floor((Date.now() - first.at) / 60000))} min`;
}
function updateGymClock() {
  const el = document.getElementById('gl-clock');
  if (el) el.textContent = gymClockText();
}

/* Gewicht/Wdh.: Die erste Eingabe nach dem Antippen ersetzt die alte Zahl (siehe input-Handler), ohne Eingabe bleibt sie stehen.
   select() allein reicht nicht, weil iOS die Markierung beim Antippen oft wieder aufhebt. */
app.addEventListener('focusin', (e) => {
  const f = e.target.dataset?.gymField;
  if (f !== 'kg' && f !== 'reps') return;
  e.target.dataset.fresh = '1';
  e.target.select();
});

/** Eingaben auf der Erfassen-Seite übernehmen (ohne Neuzeichnen, damit der Fokus bleibt). */
app.addEventListener('input', (e) => {
  const f = e.target.dataset?.gymField;
  if (!f || !gymDraft) return;
  if (f === 'date') gymDraft.date = e.target.value || todayKey();
  else if (f === 'note') gymDraft.note = e.target.value;
  else if (f === 'durationMin') gymDraft.durationMin = e.target.value === '' ? null : Number(e.target.value);
  else {
    const set = gymDraft.exercises[e.target.dataset.ex]?.sets[Number(e.target.dataset.set)];
    if (!set) return;
    if (e.target.dataset.fresh) {
      // Erst nach dem Einfügen ersetzen: Leert man das Feld vorher (beforeinput), verwirft iOS das erste Zeichen
      delete e.target.dataset.fresh;
      if (e.data != null) e.target.value = e.data;
    }
    const raw = e.target.value.trim().replace(',', '.');
    set[f] = raw === '' ? '' : raw; // abgehakt wird nur per Haken – sonst stimmt die Pausenuhr nicht
  }
  saveDraft();
});

function toNum(v) { const n = Number(String(v ?? '').replace(',', '.')); return v === '' || v == null || !Number.isFinite(n) ? null : n; }

async function handleGymAction(act, el) {
  const exId = el.dataset.ex;
  const ex = gymDraft?.exercises[exId];
  switch (act) {
    case 'gym-quick': case 'gym-quick-edit': {
      const old = act === 'gym-quick-edit' ? getGymSessions().find((x) => x.id === el.dataset.id) : null;
      const sp = splitById(old ? old.splitId : el.dataset.split);
      if (!sp) return;
      const r = await quickModal(sp, old);
      if (!r) return;
      if (r.edit) { location.hash = `#/gym/edit/${encodeURIComponent(old.id)}`; return; }
      const now = new Date().toISOString();
      const nsp = splitById(r.splitId) || sp;
      saveGymSession({ ...(old || {}), id: old?.id || genId(), date: r.date, splitId: nsp.id, splitName: nsp.name, quick: true, durationMin: r.durationMin,
        note: r.note, exercises: old?.exercises || [], createdAt: old?.createdAt || now, updatedAt: now });
      toast(`${old ? 'Gespeichert' : 'Abgehakt'}: ${nsp.name}${r.durationMin ? ` · ${r.durationMin} min` : ''}`);
      rerenderCurrent();
      break;
    }
    case 'gym-add-ex': {
      const pick = await addExerciseModal();
      if (!pick || !gymDraft) return;
      if (splitById(gymDraft.splitId)?.exercises.some((x) => x.id === pick.id)) { toast('Die Übung steht schon in diesem Split.'); return; }
      if (!(gymDraft.added ||= []).some((a) => a.id === pick.id)) {
        gymDraft.added.push(pick);
        gymDraft.exercises[pick.id] = { sets: prefillSets(exForLog(pick.id, pick.name)) };
      }
      saveDraft(); drawGymLogKeepScroll();
      app.querySelector(`.gl-ex[data-ex="${CSS.escape(pick.id)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      break;
    }
    case 'gym-remove-ex': {
      gymDraft.added = (gymDraft.added || []).filter((a) => a.id !== exId);
      delete gymDraft.exercises[exId];
      saveDraft(); drawGymLogKeepScroll();
      break;
    }
    case 'gym-skip': {
      const sp = splitById(el.dataset.split);
      if (!sp) return;
      const reason = await skipModal(sp);
      if (!reason) return;
      const now = new Date().toISOString();
      saveGymSession({ id: genId(), date: todayKey(), splitId: sp.id, splitName: sp.name, skipped: true, reason, quick: true, durationMin: null, note: '', exercises: [], createdAt: now, updatedAt: now });
      toast(`${sp.name} ausgesetzt – als Nächstes: ${nextSplit()?.name || ''}`);
      rerenderCurrent();
      break;
    }
    case 'gym-unskip': {
      const s = getGymSessions().find((x) => x.id === el.dataset.id);
      if (!s) return;
      const ok = await confirmModal({ title: 'Aussetzen zurücknehmen?', text: `${s.splitName || ''} am ${fmtDate(s.date)} – das Wochenziel gilt dann wieder voll.`, ok: 'Zurücknehmen' });
      if (!ok) return;
      deleteGymSession(s.id);
      rerenderCurrent();
      break;
    }
    case 'gym-set-done': {
      const s = ex?.sets[Number(el.dataset.set)];
      if (!s) return;
      s.done = !s.done;
      s.at = s.done ? Date.now() : null;
      const before = gymFocusId;
      saveDraft(); drawGymLogKeepScroll();
      if (s.done && gymFocusId && gymFocusId !== before) scrollToFocus();
      break;
    }
    case 'gym-all-done': if (ex) {
      const now = Date.now();
      ex.sets.forEach((s) => { if (!s.done) { s.done = true; s.at = now; } });
      saveDraft(); drawGymLogKeepScroll(); if (gymFocusId) scrollToFocus();
    } break;
    case 'gym-add-set': if (ex) { const l = ex.sets[ex.sets.length - 1] || { kg: '', reps: '' }; ex.sets.push({ kg: l.kg, reps: l.reps, done: false }); saveDraft(); drawGymLogKeepScroll(); } break;
    case 'gym-del-set': if (ex && ex.sets.length > 1) { ex.sets.pop(); saveDraft(); drawGymLogKeepScroll(); } break;
    case 'gym-more': gymDraft.showMore = true; saveDraft(); drawGymLogKeepScroll(); break;
    case 'gym-save': await saveGymDraft(); break;
    case 'gym-delete': {
      const ok = await confirmModal({ title: 'Einheit löschen?', text: 'Sie verschwindet auf allen Geräten.', ok: 'Löschen', danger: true });
      if (!ok) return;
      deleteGymSession(gymDraft.sessionId);
      gymDraft = null;
      toast('Einheit gelöscht.');
      location.hash = '#/gym';
      break;
    }
  }
}
function drawGymLogKeepScroll() {
  const y = app.querySelector('.gl-scroll')?.scrollTop || 0;
  if (document.activeElement?.dataset?.gymField) document.activeElement.blur(); // Tastatur sauber schließen, bevor das Feld verschwindet
  drawGymLog();
  app.querySelector('.gl-scroll').scrollTop = y;
}
/* iOS schiebt für die Tastatur die ganze Seite hoch und lässt sie danach manchmal so stehen → zurücksetzen. */
app.addEventListener('focusout', (e) => {
  if (!e.target.dataset?.gymField) return;
  setTimeout(() => {
    if (app.querySelector('.gl-screen') && !document.activeElement?.dataset?.gymField) window.scrollTo(0, 0);
  }, 100);
});
function scrollToFocus() {
  const el = app.querySelector('.gl-ex.is-focus');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/**
 * Gym ohne Erfassen (Wunsch des Nutzers 26.11.2026: mit Kumpels trainieren, am Ende nur „1 h Rücken & Trizeps“ eintragen).
 * Split, Datum, Dauer, Notiz. Gibt { splitId, date, durationMin, note } zurück, { edit: true } für „Sätze nachtragen“ oder null.
 */
function quickModal(sp, old = null) {
  const splits = gymPlans()?.splits || [];
  let splitId = sp.id;
  return new Promise((resolve) => {
    modalRoot.innerHTML = `<div class="modal-backdrop">
      <form class="modal" role="dialog" aria-modal="true" aria-labelledby="m-title" novalidate>
        <h2 id="m-title">${old ? 'Einheit ohne Sätze' : 'Gym ohne Erfassen'}</h2>
        <p class="small muted">Für Training ohne Handy, z. B. mit Kumpels. Zählt für Wochenziel und Streak.</p>
        <div class="seg q-splits" role="radiogroup" aria-label="Split">${splits.map((s) => `<button type="button" role="radio" data-split="${esc(s.id)}" class="${s.id === splitId ? 'is-on' : ''}" aria-checked="${s.id === splitId}">${esc(s.name)}</button>`).join('')}</div>
        <div class="q-row">
          <label>Datum <input type="date" id="q-date" value="${esc(old?.date || todayKey())}" max="${todayKey()}"></label>
          <label>Dauer <input type="number" id="q-dur" inputmode="numeric" min="1" max="300" value="${old?.durationMin ?? 60}"> min</label>
        </div>
        <label class="q-note">Notiz <input type="text" id="q-note" maxlength="300" value="${esc(old?.note || '')}" placeholder="z. B. mit Kumpels, frei trainiert"></label>
        ${old ? '<button type="button" class="btn btn-ghost btn-sm" data-q="edit">Sätze nachtragen</button>' : ''}
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-q="cancel">Abbrechen</button>
          <button type="submit" class="btn btn-primary">${old ? 'Speichern' : 'Abhaken'}</button>
        </div>
      </form>
    </div>`;
    const root = modalRoot.querySelector('.modal-backdrop');
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(null); } };
    const close = (v) => { modalRoot.innerHTML = ''; document.removeEventListener('keydown', onKey, true); resolve(v); };
    root.addEventListener('click', (e) => {
      if (e.target === root) { close(null); return; }
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.split) {
        splitId = b.dataset.split;
        root.querySelectorAll('[data-split]').forEach((x) => { const on = x.dataset.split === splitId; x.classList.toggle('is-on', on); x.setAttribute('aria-checked', String(on)); });
      } else if (b.dataset.q === 'cancel') close(null);
      else if (b.dataset.q === 'edit') close({ edit: true });
    });
    root.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      const date = root.querySelector('#q-date').value;
      const dur = Math.round(Number(root.querySelector('#q-dur').value));
      close({ splitId, date: /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= todayKey() ? date : todayKey(),
        durationMin: dur > 0 && dur <= 300 ? dur : null, note: root.querySelector('#q-note').value.trim() });
    });
    document.addEventListener('keydown', onKey, true);
    root.querySelector('#q-dur').focus();
  });
}

/** Übung hinzufügen: Suche über alle Übungen aller Splits und eigene Übungen; freier Name legt eine eigene Übung an. */
function addExerciseModal() {
  const splits = gymPlans()?.splits || [];
  // schon in der Einheit: Übungen des Splits und bereits hinzugefügte
  const seen = new Set([...(splitById(gymDraft?.splitId)?.exercises || []).map((x) => x.id), ...(gymDraft?.added || []).map((a) => a.id)]);
  const all = [];
  for (const sp of splits) for (const ex of sp.exercises) {
    if (!isTracked(ex) || seen.has(ex.id)) continue;
    seen.add(ex.id);
    all.push({ id: ex.id, name: ex.name, sub: sp.name });
  }
  for (const o of ownExercises()) if (!seen.has(o.id)) all.push({ id: o.id, name: o.name, sub: 'Eigene Übung' });
  const norm = (t) => String(t).toLowerCase();
  return new Promise((resolve) => {
    modalRoot.innerHTML = `<div class="modal-backdrop">
      <div class="modal ax-modal" role="dialog" aria-modal="true" aria-labelledby="m-title">
        <h2 id="m-title">Übung hinzufügen</h2>
        <input type="search" id="ax-q" placeholder="Suchen oder eigenen Namen eingeben" autocomplete="off">
        <ul class="ax-list" id="ax-list"></ul>
        <div class="modal-actions single"><button class="btn btn-ghost" data-ax="cancel">Abbrechen</button></div>
      </div>
    </div>`;
    const root = modalRoot.querySelector('.modal-backdrop');
    const q = root.querySelector('#ax-q');
    const draw = () => {
      const t = norm(q.value.trim());
      const hits = all.filter((x) => !t || norm(x.name).includes(t) || norm(x.sub).includes(t)).slice(0, 40);
      const exact = t && all.some((x) => norm(x.name) === t);
      root.querySelector('#ax-list').innerHTML = (t && !exact ? `<li><button class="ax-item" data-ax-new="1"><strong>„${esc(q.value.trim())}“</strong><span class="muted small">als eigene Übung</span></button></li>` : '')
        + hits.map((x) => `<li><button class="ax-item" data-ax-id="${esc(x.id)}"><span>${esc(x.name)}</span><span class="muted small">${esc(x.sub)}</span></button></li>`).join('')
        + (!hits.length && !t ? '<li class="muted small">Keine Übungen.</li>' : '');
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(null); } };
    const close = (v) => { modalRoot.innerHTML = ''; document.removeEventListener('keydown', onKey, true); resolve(v); };
    q.addEventListener('input', draw);
    root.addEventListener('click', (e) => {
      if (e.target === root) { close(null); return; }
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.ax === 'cancel') close(null);
      else if (b.dataset.axNew) { const name = q.value.trim(); close({ id: ownExId(name), name }); }
      else if (b.dataset.axId) { const x = all.find((y) => y.id === b.dataset.axId); close({ id: x.id, name: x.name }); }
    });
    document.addEventListener('keydown', onKey, true);
    draw();
    q.focus();
  });
}

/** Aussetzen: Grund wählen. Gibt den Schlüssel aus SKIP_REASONS zurück oder null. */
function skipModal(sp) {
  const wc = weekCounts(weekKey(new Date()));
  const after = Math.max(1, weeklyTarget() - wc.skipped - 1);
  const splits = gymPlans()?.splits || [];
  const following = splits[(splits.findIndex((s) => s.id === sp.id) + 1) % splits.length];
  return new Promise((resolve) => {
    modalRoot.innerHTML = `<div class="modal-backdrop">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="m-title">
        <h2 id="m-title">${esc(sp.name)} aussetzen?</h2>
        <p>Zählt nicht als Einheit, senkt aber dein Wochenziel diese Woche auf ${after}. Die Streak bleibt erhalten.
        ${following && following.id !== sp.id ? `Als Nächstes kommt dann ${esc(following.name)}.` : ''}</p>
        <div class="skip-reasons">${Object.entries(SKIP_REASONS).map(([k, v]) => `<button class="btn btn-ghost" data-r="${k}">${esc(v)}</button>`).join('')}</div>
        <div class="modal-actions single"><button class="btn btn-ghost" data-r="">Abbrechen</button></div>
      </div>
    </div>`;
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(null); } };
    const close = (v) => { modalRoot.innerHTML = ''; document.removeEventListener('keydown', onKey, true); resolve(v); };
    modalRoot.querySelector('.modal-backdrop').addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]');
      if (b) close(b.dataset.r || null);
      else if (e.target.classList.contains('modal-backdrop')) close(null);
    });
    document.addEventListener('keydown', onKey, true);
    modalRoot.querySelector('[data-r=""]').focus();
  });
}

async function saveGymDraft() {
  const d = gymDraft;
  const sp = splitById(d.splitId);
  const exercises = [];
  for (const exPlan of [...sp.exercises, ...(d.added || []).map((a) => exForLog(a.id, a.name))]) {
    const sets = (d.exercises[exPlan.id]?.sets || []).filter((s) => s.done)
      .map((s) => ({ kg: exPlan.bodyweight ? null : toNum(s.kg), reps: toNum(s.reps), ...(s.at ? { at: new Date(s.at).toISOString() } : {}) }))
      .filter((s) => s.reps != null || s.kg != null);
    if (sets.length) exercises.push({ exerciseId: exPlan.id, name: exPlan.name, sets });
  }
  if (!exercises.length) {
    const ok = await confirmModal({ title: 'Keine Sätze abgehakt', text: 'Trotzdem als erledigt speichern (ohne Sätze)?', ok: 'Speichern', cancel: 'Zurück' });
    if (!ok) return;
  }
  const now = new Date().toISOString();
  // Dauer: eingetragen > vom ersten bis zum letzten abgehakten Satz > seit Öffnen der Seite
  const times = draftSetTimes(d);
  const duration = d.durationMin != null && d.durationMin !== '' ? Number(d.durationMin)
    : times.length > 1 ? Math.max(1, Math.round((times[times.length - 1].at - times[0].at) / 60000))
      : d.startedAt ? Math.max(1, Math.round((Date.now() - d.startedAt) / 60000)) : null;
  const session = {
    id: d.sessionId || genId(),
    date: /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? d.date : todayKey(),
    splitId: sp.id, splitName: sp.name,
    quick: !exercises.length,
    durationMin: duration,
    note: d.note.trim(),
    exercises,
    createdAt: d.createdAt || now,
    updatedAt: now,
  };
  saveGymSession(session);
  const wasEdit = !!d.sessionId;
  if (!wasEdit) clearDraft(); else gymDraft = null;
  if (wasEdit || !exercises.length) {
    toast(wasEdit ? 'Einheit aktualisiert.' : `Gespeichert: ${sp.name}${duration ? ` · ${duration} min` : ''}`);
    location.hash = '#/gym';
  } else location.hash = `#/gym/fertig/${encodeURIComponent(session.id)}`;
}

/* ---------- Abschluss-Übersicht nach dem Speichern ---------- */
function renderGymSummary(sessionId) {
  const list = getGymSessions();
  const s = list.find((x) => x.id === sessionId);
  if (!s) { redirect('#/gym'); return; }
  const before = list.filter((x) => x.id !== s.id && (x.date < s.date || (x.date === s.date && String(x.createdAt) < String(s.createdAt))));
  let nSets = 0, volume = 0;
  const bests = [], next = [];
  const times = [];
  for (const e of s.exercises || []) {
    const ex = planExercise(e.exerciseId, s.splitId);
    nSets += e.sets.length;
    for (const st of e.sets) {
      if (exUnit(ex) !== 's' && Number(st.kg) > 0 && Number(st.reps) > 0) volume += Number(st.kg) * Number(st.reps);
      if (st.at) times.push(Date.parse(st.at));
    }
    if (!isTracked(ex)) continue;
    const prev = exerciseHistory(e.exerciseId, before).flatMap((h) => h.sets);
    const top = topSet(e.sets);
    const prevBest = prev.reduce((b, x) => (!b || setScore(x) > setScore(b) ? x : b), null);
    if (top && prevBest && setScore(top) > setScore(prevBest)) bests.push({ ex, top, prevBest });
    const hint = progressionHint(ex, exerciseStats(e.exerciseId));
    if (hint) next.push({ ex, hint });
  }
  times.sort((a, b) => a - b);
  const avgRest = avgRestSec(times);
  const st = computeGymStreak();
  const wc = weekCounts(weekKey(parseDay(s.date)));
  app.innerHTML = `<div class="page page-gymdone">
    ${topbar({ backHref: '#/gym', title: '' })}
    <div class="gs-done-head">
      <div class="gs-done-icon">${ICONS.check}</div>
      <h1 class="ov-title">${esc(splitById(s.splitId)?.name || s.splitName || '')} geschafft</h1>
      <p class="muted">${esc(fmtDate(s.date))} · Woche ${wc.n} von ${wc.target}${wc.n >= wc.target ? ' – Ziel erreicht' : ''} · Streak ${st.current} ${plural(st.current, 'Woche', 'Wochen')}</p>
    </div>
    <section class="card gs-stats">
      <div><span class="muted small">Dauer</span><strong>${s.durationMin ? `${s.durationMin} min` : '–'}</strong></div>
      <div><span class="muted small">Sätze</span><strong>${nSets}</strong></div>
      <div><span class="muted small">Volumen</span><strong>${volume ? `${Math.round(volume).toLocaleString('de-DE')} kg` : '–'}</strong></div>
      <div><span class="muted small">Ø Pause</span><strong>${avgRest ? fmtElapsed(avgRest) : '–'}</strong></div>
    </section>
    ${bests.length ? `<section class="card">
      <h2 class="card-title">Neue Bestwerte</h2>
      <ul class="gs-list">${bests.map((b) => `<li><span class="gs-best">${ICONS.flame}</span><span><strong>${esc(b.ex.name)}</strong>: ${esc(fmtSet(b.top, b.ex))} <span class="muted small">(vorher ${esc(fmtSet(b.prevBest, b.ex))})</span></span></li>`).join('')}</ul>
    </section>` : ''}
    ${next.length ? `<section class="card">
      <h2 class="card-title">Nächstes Mal steigern</h2>
      <ul class="gs-list">${next.map((n) => `<li><span class="gs-up">↑</span><span><strong>${esc(n.ex.name)}</strong>: ${esc(n.hint)}</span></li>`).join('')}</ul>
    </section>` : ''}
    ${!bests.length && !next.length ? '<p class="small muted">Keine neuen Bestwerte und noch kein Signal zum Steigern – sauber weitermachen.</p>' : ''}
    <div class="start-bar"><a class="btn btn-primary btn-xl" href="#/gym">Fertig</a></div>
  </div>`;
}

/* ---------- Übung im Detail ---------- */
function renderGymExercise(exId) {
  const ex = planExercise(exId);
  if (!ex) { redirect('#/gym'); return; }
  const st = exerciseStats(exId);
  const hint = progressionHint(ex, st);
  app.innerHTML = `<div class="page">
    ${topbar({ backHref: '#/gym', title: '' })}
    <h1 class="ov-title">${esc(ex.name)}</h1>
    <p class="muted">Plan: ${esc(planDose(ex, { withKg: !st }))}</p>
    ${hint ? `<div class="exp-hint big">${ICONS.flame}<span>${esc(hint)}</span></div>` : ''}
    ${st ? `<section class="card">
      <div class="ex-stats">
        <div><span class="muted small">Zuletzt (${esc(fmtDate(st.last.date))})</span><strong>${esc(st.last.sets.map((s) => fmtSet(s, ex)).join(', '))}</strong></div>
        <div><span class="muted small">Bestwert (${esc(fmtDate(st.bestDate))})</span><strong>${esc(fmtSet(st.best, ex))}</strong></div>
      </div>
    </section>
    ${kfPoints(exId).pts.length > 1 ? `<section class="card"><h2 class="card-title">Kraftverlauf</h2><div id="kf-ex-curve" data-ex="${esc(exId)}"></div></section>` : ''}
    <section class="card">
      <h2 class="card-title">Verlauf</h2>
      <ul class="hist-list">${[...st.hist].reverse().slice(0, 30).map((h) => `<li>
        <span class="hist-date">${esc(fmtDate(h.date))}</span>
        <span class="hist-name">${esc(h.sets.map((s) => fmtSet(s, ex)).join(', '))}</span>
      </li>`).join('')}</ul>
    </section>` : '<section class="card"><p class="muted">Noch nicht erfasst. Beim ersten „Erfassen“ wird der Plan vorausgefüllt.</p></section>'}
    ${ex.note || ex.why || ex.alt ? `<section class="card">
      ${ex.note ? `<p>${esc(ex.note)}</p>` : ''}
      ${ex.alt ? `<p><strong>Alternative:</strong> ${esc(ex.alt)}</p>` : ''}
      ${ex.why ? `<p class="small muted">${esc(ex.why)}</p>` : ''}
    </section>` : ''}
  </div>`;
  const box = document.getElementById('kf-ex-curve');
  if (box) kfDrawCurve(box, exId); // kraft.js
}
