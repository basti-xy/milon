'use strict';

/* =========================================================================
   Milon – Abend & Schlaf (Wunsch des Nutzers 08.12.2026, v75; v76: Uhrzeit Short Form, Menge Süßes; v77: „bis kurz vors Schlafen“)
   Pro Abend kurz festhalten, was den Schlaf beeinflussen könnte; das Daten-Repository wertet es gegen die Nacht danach aus
   (training/abend.py → health/abend.json). So wenig Antippen wie möglich:
   - Immer sichtbar: letzter Bildschirm (Schnellknöpfe), Short Form Content ja/nein + bis wann, spät noch Süßes (nein/wenig/mittel/viel).
   - „Besonderes“ (eingeklappt): Beschwerden, Fenster offen, Alkohol, Koffein, spät gegessen, Nickerchen. Gesund, Fenster zu,
     kein Alkohol usw. muss man nie antippen – fehlt es in einem gespeicherten Eintrag, gilt „nein“.
   - Sonstiges als Text.
   Gespeichert wird nur mit „Speichern“, nichts wird vorausgefüllt gespeichert. Ein Abend ohne Eintrag = keine Angabe
   (zählt in der Auswertung nicht mit). Beschwerden vom Vortag erscheinen gestrichelt als Vorschlag („noch?“), zählen nur angetippt.
   Wann: ab 18 Uhr für heute, gestern den ganzen Tag (Karte auf Heute + einmal am Tag ein Fenster beim ersten Öffnen vor 18 Uhr),
   ältere Abende über #/abend (14 Tage).
   Ablage: abend.json im Daten-Repository, ein Eintrag je Abend (id = Datum), pro Eintrag gewinnt das neueste updatedAt.
   ========================================================================= */
const ABEND_PATH = 'abend.json';
const ABEND_RESULT_PATH = 'health/abend.json';
const ABEND_KEYS = { entries: 'milon.abend.entries.v1', deleted: 'milon.abend.deleted.v1', result: 'milon.abend.result.v1', popup: 'milon.abend.popup.v1' };
const ABEND_EVENING_H = 18;   // ab dieser Stunde gehört die Karte zum heutigen Abend
const ABEND_SCREEN = ['21:30', '22:00', '22:30', '23:00', '23:30'];
const ABEND_TO_SLEEP = 'schlaf';   // v77: „bis kurz vors Schlafen“ – die Auswertung nimmt dafür die Einschlafzeit von Garmin
const abendTimeText = (t) => (t === ABEND_TO_SLEEP ? 'kurz vorm Schlafen' : t);
const ABEND_SYMPTOMS = [['schnupfen', 'Schnupfen'], ['husten', 'Husten'], ['halsweh', 'Halsweh'], ['fieber', 'Fieber'],
  ['kopfschmerzen', 'Kopfschmerzen'], ['migraene', 'Migräne'], ['magen', 'Magen-Darm'], ['verletzung', 'Verletzung']];
const ABEND_ALCOHOL = [[1, '1 Getränk'], [2, '2 Getränke'], [3, '3 oder mehr']];
const ABEND_SWEETS = [[false, 'nein'], ['wenig', 'wenig'], ['mittel', 'mittel'], ['viel', 'viel']];   // v76: Menge statt ja/nein

const abendEntries = () => { const s = store.get(ABEND_KEYS.entries, []); return Array.isArray(s) ? s.filter((x) => x && x.date) : []; };
const abendDeleted = () => { const d = store.get(ABEND_KEYS.deleted, []); return Array.isArray(d) ? d : []; };
const abendEntry = (date) => abendEntries().find((e) => e.date === date) || null;
const abendSnapshot = () => ({ app: 'milon-abend', version: 1, entries: abendEntries(), deleted: abendDeleted() });
function mergeAbend(a, b) {
  const deleted = [...new Set([...(a?.deleted || []), ...(b?.deleted || [])])].sort();
  const gone = new Set(deleted);
  const byId = new Map();
  for (const e of [...(a?.entries || []), ...(b?.entries || [])]) {
    if (!e?.id || gone.has(e.id)) continue;
    const cur = byId.get(e.id);
    if (!cur || String(e.updatedAt || '') > String(cur.updatedAt || '')) byId.set(e.id, e);
  }
  return { app: 'milon-abend', version: 1, entries: [...byId.values()].sort((x, y) => String(x.date).localeCompare(String(y.date))), deleted };
}
const abendKey = (s) => JSON.stringify([(s?.entries || []).map((x) => `${x.id}@${x.updatedAt}`).sort(), [...(s?.deleted || [])].sort()]);

/** Von runSync() (app.js). true = lokal hat sich etwas geändert. */
async function syncAbend() {
  const c = GHSync.getConfig();
  let changed = false;
  if (c) {
    try {   // Auswertung (Action, training/abend.py) – nur lesen
      const r = await GHSync.readFile(c, ABEND_RESULT_PATH);
      if (r?.data?.factors && JSON.stringify(r.data) !== JSON.stringify(store.get(ABEND_KEYS.result, null))) { store.set(ABEND_KEYS.result, r.data); changed = true; }
    } catch { /* Datei fehlt noch oder offline */ }
  }
  const before = abendKey(abendSnapshot());
  const res = await GHSync.syncFile(ABEND_PATH, {
    local: abendSnapshot(), merge: mergeAbend, equals: (x, y) => abendKey(x) === abendKey(y),
    message: `Milon: ${abendEntries().length} Abende`,
  });
  const merged = mergeAbend(abendSnapshot(), res.data);
  store.set(ABEND_KEYS.entries, merged.entries);
  store.set(ABEND_KEYS.deleted, merged.deleted);
  if (abendKey(merged) !== abendKey(res.data)) sync.again = true;
  return changed || abendKey(merged) !== before;
}

/* ---------- Texte ---------- */
const abendYesterday = (now = new Date()) => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
const abendDayName = (date, now = new Date()) => (date === dayKey(now) ? 'Heute Abend' : date === abendYesterday(now) ? 'Gestern Abend' : `Abend ${dateShort(date)}`);
/** Kurzfassung eines Eintrags für Listen. */
function abendSummary(e) {
  if (!e) return '';
  const p = [];
  if (e.screen) p.push(`Bildschirm bis ${abendTimeText(e.screen)}`);
  if (e.shortform === true) p.push(`Short Form${e.shortform_time ? ` bis ${abendTimeText(e.shortform_time)}` : ''}`); else if (e.shortform === false) p.push('kein Short Form');
  if (typeof e.sweets_late === 'string') p.push(`spät Süßes: ${e.sweets_late}`); else if (e.sweets_late === true) p.push('spät Süßes'); else if (e.sweets_late === false) p.push('nichts Süßes');
  const sym = (e.symptoms || []).map((s) => ABEND_SYMPTOMS.find((x) => x[0] === s)?.[1] || s);
  if (sym.length) p.push(sym.join(', ') + (e.injury ? ` (${e.injury})` : ''));
  if (e.window_open) p.push('Fenster offen');
  if (e.alcohol) p.push(`Alkohol ${e.alcohol >= 3 ? '3+' : e.alcohol}`);
  if (e.caffeine) p.push(`Koffein ${e.caffeine}`);
  if (e.late_meal) p.push('spät gegessen');
  if (e.nap) p.push('Nickerchen');
  if ((e.other || '').trim()) p.push(e.other.trim());
  return p.join(' · ') || 'nichts Besonderes';
}
/** Sport am Abend aus der Auswertung (health/abend.json → nights), nur Info. */
const abendAutoText = (date) => (store.get(ABEND_KEYS.result, null)?.nights || []).find((n) => n.date === date)?.late_text || '';

/* ---------- Karte auf Heute ---------- */
/** Abende, die die Karte zeigt: gestern (den ganzen Tag), ab 18 Uhr dazu heute. */
function abendDays(now = new Date()) {
  const out = [abendYesterday(now)];
  if (now.getHours() >= ABEND_EVENING_H) out.push(dayKey(now));
  return out;
}
function abendCardHtml(now = new Date()) {
  const days = abendDays(now);
  const rows = days.map((d) => {
    const e = abendEntry(d);
    return `<div class="h-row ${e ? 'is-done' : ''}">
      <div class="h-row-main"><div class="h-row-title">${esc(abendDayName(d, now))}</div><div class="h-row-sub">${esc(e ? abendSummary(e) : 'noch offen')}</div></div>
      <button class="btn btn-sm ${e ? 'btn-ghost' : ''}" data-act="ab-open" data-date="${esc(d)}">${e ? 'Ändern' : 'Eintragen'}</button></div>`;
  });
  return `<section class="tile h-abend">
    <div class="h-todo-head"><span class="k">Abend</span><a class="small" href="#/abend">Verlauf & Auswertung</a></div>
    ${rows.join('')}
  </section>`;
}

/* ---------- Fenster beim ersten Öffnen am Tag (vor 18 Uhr, nur wenn gestern offen) ---------- */
let abendPopupTimer = null;
function abendMaybePopup(tries = 0) {
  clearTimeout(abendPopupTimer);
  abendPopupTimer = setTimeout(() => {
    const now = new Date();
    const today = dayKey(now);
    if (now.getHours() < 4 || now.getHours() >= ABEND_EVENING_H) return;
    if (store.get(ABEND_KEYS.popup, null) === today) return;
    if (currentRoute().name !== 'home' || modalOpen() || (typeof run !== 'undefined' && run)) return;
    // erst nach dem Abgleich – vielleicht ist gestern schon auf einem anderen Gerät eingetragen
    if (GHSync.getConfig() && (sync.busy || sync.status === 'busy') && tries < 10) { abendMaybePopup(tries + 1); return; }
    store.set(ABEND_KEYS.popup, today);
    if (abendEntry(abendYesterday(now))) return;
    openAbendSheet(abendYesterday(now), { popup: true });
  }, tries ? 1500 : 1200);
}

function handleAbendAction(act, el) {
  if (act === 'ab-open') { openAbendSheet(el.dataset.date); return true; }
  return false;
}

/* ---------- Fenster ---------- */
function openAbendSheet(date, { popup = false } = {}) {
  const old = abendEntry(date);
  const prevDay = dayKey(new Date(parseDay(date).getTime() - DAY_MS / 2));   // Vortag (Sommerzeit-sicher)
  const prev = abendEntry(prevDay);
  const st = {
    screen: old?.screen || null, shortform: old?.shortform ?? null, sfTime: old?.shortform_time || null, sweets: old?.sweets_late === true ? null : (old?.sweets_late ?? null),
    window: !!old?.window_open, alcohol: Number(old?.alcohol) || 0, caffeine: old?.caffeine || '', meal: !!old?.late_meal, nap: !!old?.nap,
    sym: new Set(old?.symptoms || []), injury: old?.injury || '', other: old?.other || '',
  };
  // Vorschlag aus dem Vortag (nur bei neuem Eintrag): Beschwerden gestrichelt, zählen erst angetippt
  const sugg = !old && prev ? new Set(prev.symptoms || []) : new Set();
  const special = () => st.sym.size || st.window || st.alcohol || st.caffeine || st.meal || st.nap || st.injury;
  const yn = (key, val) => `<div class="seg u-seg" role="radiogroup">${[[true, 'ja'], [false, 'nein']].map(([v, l]) => `<button type="button" role="radio" data-ab-yn="${key}" data-v="${v}" class="${val === v ? 'is-on' : ''}" aria-checked="${val === v}">${l}</button>`).join('')}</div>`;
  const chip = (attr, v, label, on, extra = '') => `<button type="button" class="u-chip ${on ? 'is-on' : ''} ${extra}" ${attr}="${esc(String(v))}" aria-pressed="${on}">${esc(label)}</button>`;
  const otherTime = st.screen && !ABEND_SCREEN.includes(st.screen) && st.screen !== ABEND_TO_SLEEP;
  const sfOther = st.sfTime && !ABEND_SCREEN.includes(st.sfTime) && st.sfTime !== ABEND_TO_SLEEP;
  const auto = abendAutoText(date);
  modalRoot.innerHTML = `<div class="modal-backdrop u-backdrop">
    <form class="modal u-sheet ab-sheet" role="dialog" aria-modal="true" aria-labelledby="ab-title" novalidate>
      <div class="u-head"><div><div class="k">Abend · ${esc(dateShort(date))}</div><h2 id="ab-title">${esc(abendDayName(date))}</h2></div>
        <button type="button" class="icon-btn sm" data-ab-close aria-label="Schließen">×</button></div>
      ${popup ? '<p class="small muted">Kurz für die Schlaf-Auswertung – „Später“ schließt, die Karte bleibt auf Heute.</p>' : ''}
      <fieldset class="u-field"><legend class="k">Letzter Bildschirm</legend>
        <div class="u-chips">${ABEND_SCREEN.map((t) => chip('data-ab-screen', t, t, st.screen === t)).join('')}${chip('data-ab-screen', ABEND_TO_SLEEP, 'bis kurz vors Schlafen', st.screen === ABEND_TO_SLEEP)}${chip('data-ab-screen', 'andere', 'andere Zeit', otherTime)}</div>
        <div class="u-inrow" ${otherTime ? '' : 'hidden'} id="ab-screen-row"><input id="ab-screen" type="time" step="300" value="${esc(otherTime ? st.screen : '')}" aria-label="Uhrzeit letzter Bildschirm"></div>
      </fieldset>
      <fieldset class="u-field"><legend class="k">Short Form Content vor dem Schlafen</legend>${yn('shortform', st.shortform)}
        <div class="ab-sf" ${st.shortform ? '' : 'hidden'}><p class="small muted">Bis wann?</p>
          <div class="u-chips">${ABEND_SCREEN.map((t) => chip('data-ab-sf', t, t, st.sfTime === t)).join('')}${chip('data-ab-sf', ABEND_TO_SLEEP, 'bis kurz vors Schlafen', st.sfTime === ABEND_TO_SLEEP)}${chip('data-ab-sf', 'andere', 'andere Zeit', sfOther)}</div>
          <div class="u-inrow" ${sfOther ? '' : 'hidden'} id="ab-sf-row"><input id="ab-sf" type="time" step="300" value="${esc(sfOther ? st.sfTime : '')}" aria-label="Uhrzeit Short Form Content"></div></div>
      </fieldset>
      <fieldset class="u-field"><legend class="k">Spät noch Süßes</legend>
        <div class="seg u-seg" role="radiogroup">${ABEND_SWEETS.map(([v, l]) => `<button type="button" role="radio" data-ab-sweets="${v}" class="${st.sweets === v ? 'is-on' : ''}" aria-checked="${st.sweets === v}">${l}</button>`).join('')}</div>
      </fieldset>
      <details class="ab-special" ${special() || sugg.size ? 'open' : ''}>
        <summary class="k">Besonderes <span class="muted">(nur wenn etwas war)</span></summary>
        <div class="ab-special-body">
          <fieldset class="u-field"><legend class="k">Beschwerden</legend>
            ${sugg.size ? `<p class="small muted">Gestrichelt = am Vortag eingetragen. Noch da? Antippen.</p>` : ''}
            <div class="u-chips">${ABEND_SYMPTOMS.map(([v, l]) => chip('data-ab-sym', v, l, st.sym.has(v), !st.sym.has(v) && sugg.has(v) ? 'is-sugg' : '')).join('')}</div>
            <input id="ab-injury" class="u-name" type="text" maxlength="200" placeholder="Verletzung: wo, was?" value="${esc(st.injury)}" ${st.sym.has('verletzung') ? '' : 'hidden'}>
          </fieldset>
          <fieldset class="u-field"><legend class="k">Sonst noch</legend>
            <div class="u-chips">${chip('data-ab-flag', 'window', 'Fenster offen', st.window)}${chip('data-ab-flag', 'meal', 'Spät gegessen', st.meal)}${chip('data-ab-flag', 'nap', 'Nickerchen', st.nap)}</div>
          </fieldset>
          <fieldset class="u-field"><legend class="k">Alkohol</legend>
            <div class="u-chips">${ABEND_ALCOHOL.map(([n, l]) => chip('data-ab-alc', n, l, st.alcohol === n)).join('')}</div>
          </fieldset>
          <fieldset class="u-field"><legend class="k">Koffein <span class="muted">(letztes, Uhrzeit)</span></legend>
            <div class="u-inrow"><input id="ab-caffeine" type="time" step="900" value="${esc(st.caffeine)}" aria-label="Uhrzeit letztes Koffein">
              <button type="button" class="btn btn-ghost btn-sm" data-ab-caf-clear ${st.caffeine ? '' : 'hidden'}>Leeren</button></div>
          </fieldset>
        </div>
      </details>
      <fieldset class="u-field"><legend class="k">Sonstiges</legend>
        <textarea id="ab-other" rows="2" maxlength="1000" placeholder="z. B. Reise, Sauna, spät heimgekommen …">${esc(st.other)}</textarea>
      </fieldset>
      ${auto ? `<p class="small muted ab-auto">Sport am Abend (automatisch aus den Daten): ${esc(auto)}</p>` : ''}
      <div class="modal-actions ${old ? 'u-three' : ''}">
        ${old ? '<button type="button" class="btn btn-ghost" data-ab-delete>Löschen</button>' : ''}
        <button type="button" class="btn btn-ghost" data-ab-close>${popup ? 'Später' : 'Abbrechen'}</button>
        <button type="submit" class="btn btn-primary">Speichern</button>
      </div>
    </form>
  </div>`;
  const root = modalRoot.querySelector('.u-backdrop');
  const $ = (id) => root.querySelector(`#${id}`);
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  const close = () => { modalRoot.innerHTML = ''; document.removeEventListener('keydown', onKey, true); };
  const setOn = (sel, fn) => root.querySelectorAll(sel).forEach((b) => { const on = fn(b); b.classList.toggle('is-on', on); b.setAttribute(b.getAttribute('role') === 'radio' ? 'aria-checked' : 'aria-pressed', String(on)); });
  $('ab-caffeine').addEventListener('input', (e) => { st.caffeine = e.target.value; root.querySelector('[data-ab-caf-clear]').hidden = !st.caffeine; });
  $('ab-screen').addEventListener('input', (e) => { st.screen = e.target.value || null; });
  $('ab-sf').addEventListener('input', (e) => { st.sfTime = e.target.value || null; });
  $('ab-injury').addEventListener('input', (e) => { st.injury = e.target.value; });
  $('ab-other').addEventListener('input', (e) => { st.other = e.target.value; });
  root.addEventListener('click', async (e) => {
    if (e.target === root) { close(); return; }
    const t = e.target.closest('button');
    if (!t) return;
    if (t.hasAttribute('data-ab-close')) { close(); return; }
    const d = t.dataset;
    if (d.abScreen) {
      if (d.abScreen === 'andere') {
        const row = $('ab-screen-row');
        row.hidden = false;
        st.screen = $('ab-screen').value || null;
        setOn('[data-ab-screen]', (b) => b.dataset.abScreen === 'andere');
        $('ab-screen').focus();
      } else {
        st.screen = st.screen === d.abScreen ? null : d.abScreen;
        $('ab-screen-row').hidden = true;
        setOn('[data-ab-screen]', (b) => b.dataset.abScreen === st.screen);
      }
      return;
    }
    if (d.abYn) {   // Short Form ja/nein
      const v = d.v === 'true';
      st.shortform = st.shortform === v ? null : v;
      setOn('[data-ab-yn="shortform"]', (b) => (b.dataset.v === 'true') === st.shortform && st.shortform !== null);
      root.querySelector('.ab-sf').hidden = !st.shortform;
      return;
    }
    if (d.abSf) {   // Uhrzeit Short Form
      if (d.abSf === 'andere') {
        $('ab-sf-row').hidden = false;
        st.sfTime = $('ab-sf').value || null;
        setOn('[data-ab-sf]', (b) => b.dataset.abSf === 'andere');
        $('ab-sf').focus();
      } else {
        st.sfTime = st.sfTime === d.abSf ? null : d.abSf;
        $('ab-sf-row').hidden = true;
        setOn('[data-ab-sf]', (b) => b.dataset.abSf === st.sfTime);
      }
      return;
    }
    if (d.abSweets) {
      const v = d.abSweets === 'false' ? false : d.abSweets;
      st.sweets = st.sweets === v ? null : v;
      setOn('[data-ab-sweets]', (b) => (b.dataset.abSweets === 'false' ? false : b.dataset.abSweets) === st.sweets);
      return;
    }
    if (d.abSym) {
      if (st.sym.has(d.abSym)) st.sym.delete(d.abSym); else st.sym.add(d.abSym);
      t.classList.remove('is-sugg');
      setOn('[data-ab-sym]', (b) => st.sym.has(b.dataset.abSym));
      $('ab-injury').hidden = !st.sym.has('verletzung');
      return;
    }
    if (d.abFlag) { st[d.abFlag] = !st[d.abFlag]; setOn(`[data-ab-flag="${d.abFlag}"]`, () => st[d.abFlag]); return; }
    if (d.abAlc) { const n = Number(d.abAlc); st.alcohol = st.alcohol === n ? 0 : n; setOn('[data-ab-alc]', (b) => Number(b.dataset.abAlc) === st.alcohol); return; }
    if (t.hasAttribute('data-ab-caf-clear')) { st.caffeine = ''; $('ab-caffeine').value = ''; t.hidden = true; return; }
    if (t.hasAttribute('data-ab-delete')) {
      close();
      if (await confirmModal({ title: 'Eintrag löschen?', text: `${abendDayName(date)} gilt danach wieder als „keine Angabe“.`, ok: 'Löschen', danger: true })) {
        store.set(ABEND_KEYS.entries, abendEntries().filter((x) => x.id !== old.id));
        store.set(ABEND_KEYS.deleted, [...new Set([...abendDeleted(), old.id])]);
        scheduleSync(400);
        rerenderCurrent();
      } else openAbendSheet(date);
    }
  });
  root.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (st.screen && st.screen !== ABEND_TO_SLEEP && !/^\d{2}:\d{2}$/.test(st.screen)) { toast('Bildschirm: bitte eine Uhrzeit wählen.'); return; }
    if (st.sfTime && st.sfTime !== ABEND_TO_SLEEP && !/^\d{2}:\d{2}$/.test(st.sfTime)) { toast('Short Form: bitte eine Uhrzeit wählen.'); return; }
    const now = new Date().toISOString();
    const sym = ABEND_SYMPTOMS.map(([v]) => v).filter((v) => st.sym.has(v));
    // Nur Gesetztes speichern – fehlende Felder bedeuten nein/gesund/zu
    const entry = { id: old?.id || date, date, screen: st.screen, shortform: st.shortform, sweets_late: st.sweets };
    if (st.shortform && st.sfTime) entry.shortform_time = st.sfTime;
    if (old?.sweets_late === true && st.sweets === null) entry.sweets_late = true;   // alte Angabe ohne Menge behalten
    if (sym.length) entry.symptoms = sym;
    if (sym.includes('verletzung') && st.injury.trim()) entry.injury = st.injury.trim();
    if (st.window) entry.window_open = true;
    if (st.alcohol) entry.alcohol = st.alcohol;
    if (st.caffeine) entry.caffeine = st.caffeine;
    if (st.meal) entry.late_meal = true;
    if (st.nap) entry.nap = true;
    if (st.other.trim()) entry.other = st.other.trim();
    entry.createdAt = old?.createdAt || now;
    entry.updatedAt = now;
    // nach dem Löschen neu erfasst: eigene ID, sonst versteckt die Löschmarkierung den Eintrag
    if (!old && abendDeleted().includes(entry.id)) entry.id = `${date}-${Date.now().toString(36)}`;
    store.set(ABEND_KEYS.entries, [...abendEntries().filter((x) => x.date !== date), entry]);
    scheduleSync(400);
    close();
    toast('Gespeichert.');
    rerenderCurrent();
  });
  document.addEventListener('keydown', onKey, true);
}

/* ---------- Seite #/abend: Verlauf (14 Abende) und Auswertung ---------- */
function abendLineHtml(m) {
  return `<li class="${m.clear ? `is-${m.verdict === 'besser' ? 'good' : 'bad'}` : ''}">
    <span>${esc(m.label)}${m.garmin ? ` ${gBadge('Schlafphasen von Garmin geschätzt')}` : ''}</span><span class="m">${esc(m.value)}</span><span class="m small muted">${esc(m.range)}</span></li>`;
}
function abendFactorHtml(f) {
  if (!f.ready) return `<div class="ab-f"><div class="ab-f-h"><span>${esc(f.label)}</span><span class="m small muted">${esc(f.n_text || '')}</span></div>
    <div class="small muted">${esc(f.summary || 'Noch zu wenig Nächte.')}</div></div>`;
  const ms = f.lines || [];
  const good = ms.some((m) => m.clear) || f.cut;
  return `<details class="ab-f"><summary><div class="ab-f-h"><span>${esc(f.label)}</span><span class="m small muted">${esc(f.n_text || '')}</span></div>
    <div class="small ${good ? '' : 'muted'}">${esc(f.summary || '')}</div></summary>
    <ul class="ab-metrics">${ms.map(abendLineHtml).join('')}</ul>
    ${f.cut ? `<p class="small ab-cut">Klarste Grenze aus den Daten: <strong>${esc(f.cut.at)}</strong> (${esc(f.cut.n_text)}, strenge 99-%-Spanne)</p><ul class="ab-metrics">${abendLineHtml(f.cut.metric)}</ul>` : ''}
  </details>`;
}
function renderAbend() {
  const now = new Date();
  const res = store.get(ABEND_KEYS.result, null);
  const days = Array.from({ length: 14 }, (_, i) => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)))
    .filter((d) => d !== dayKey(now) || now.getHours() >= ABEND_EVENING_H);
  // v81: Nachtragen nur für die letzten zwei Abende (danach erinnert man sich nicht mehr verlässlich), Ändern immer
  const lastOpen = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2));
  const rows = days.map((d) => {
    const e = abendEntry(d);
    const auto = abendAutoText(d);
    const btn = e || d >= lastOpen
      ? `<button class="btn btn-sm ${e ? 'btn-ghost' : ''}" data-act="ab-open" data-date="${esc(d)}">${e ? 'Ändern' : 'Eintragen'}</button>` : '';
    return `<div class="h-row ${e ? 'is-done' : ''}"><div class="h-row-main"><div class="h-row-title">${esc(abendDayName(d, now))}</div>
      <div class="h-row-sub">${esc(e ? abendSummary(e) : 'keine Angabe')}</div>${auto ? `<div class="h-row-ist">Sport am Abend: ${esc(auto)}</div>` : ''}</div>
      ${btn}</div>`;
  }).join('');
  const facs = res?.factors || [];
  // v81: noch nicht auswertbare Punkte gesammelt in einer eingeklappten Zeile statt je eine Karte
  const grp = (src) => {
    const fs = facs.filter((f) => f.source === src);
    const ready = fs.filter((f) => f.ready), wait = fs.filter((f) => !f.ready);
    return ready.map(abendFactorHtml).join('') + (wait.length ? `<details class="ab-f"><summary><div class="ab-f-h"><span>Noch zu wenig Nächte (${wait.length})</span></div>
      <div class="small muted">${esc(wait.map((f) => f.label).join(' · '))}</div></summary>${wait.map(abendFactorHtml).join('')}</details>` : '');
  };
  const nTxt = (n) => `${n} ${n === 1 ? 'Abend' : 'Abende'}`;
  app.innerHTML = `<div class="page page-mid page-abend">
    ${topbar({ backHref: '#/', title: 'Abend & Schlaf' })}
    <section class="tile"><div class="h-todo-head"><span class="k">Letzte 14 Abende</span></div>${rows}</section>
    <h2 class="section-title">Auswertung</h2>
    ${res ? `<p class="small muted">${esc(`${nTxt(res.n_entries)} eingetragen${res.first_entry ? ` seit ${dateShort(res.first_entry)}` : ''} · Stand ${new Date(res.updated).toLocaleDateString('de-DE')}`)}.
      Verglichen wird die Nacht danach: Abweichung vom eigenen Normalwert, Trainingslast des Tages herausgerechnet. Keine vorher festgelegten
      Grenzen – bei Uhrzeiten und Mengen zeigt die Auswertung den Effekt je Stunde bzw. Stufe und sucht die Grenze in den Daten.
      Grün/rot nur, wenn die Spanne nicht über 0 geht. Zusammenhänge, keine Beweise.</p>
    <section class="tile ab-group"><div class="h-todo-head"><span class="k">Eingetragen</span></div>${grp('eingetragen')}</section>
    <section class="tile ab-group"><div class="h-todo-head"><span class="k">Sport am Abend (automatisch)</span></div>
      <p class="small muted ab-pad">Abstand vom Ende der letzten Einheit bis zum Einschlafen. Zählt alle Nächte mit Garmin-Uhr, auch ohne Eintrag.</p>${grp('automatisch')}</section>`
    : '<p class="small muted">Die Auswertung erscheint nach dem nächsten Abruf der Tagesdaten.</p>'}
  </div>`;
}
