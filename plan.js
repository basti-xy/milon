'use strict';

/* =========================================================================
   Milon – Tab „Plan“ (#/plan), v105 (Schritt 2 des Navigations-Umbaus, Wunsch des Nutzers 20.12.2026, Vorbild Pushing Limits)
   - Woche: Kopf mit Stunden erledigt/geplant je Sportart und Balken Locker/Mittel/Hart (aus der Art der erledigten Einheiten,
     Zuordnung PL_LEVEL – Entscheidung des Nutzers), darunter die Tage (iPad 7 Spalten, iPhone untereinander) mit schlanken Karten.
     Antippen einer Karte öffnet ein Fenster mit der ganzen Zeile von früher (Erfassen, Vorgaben/Set, Uhrzeit/Tag, Kleidung).
     Unter den Tagen: vergangene Woche = ihre Auswertung, diese Woche = Kalender abgleichen, nächste Woche = Vorschau.
   - Monat: Kalender mit Punkten aller Sportarten, Stunden je Woche; Tag antippen = diese Woche.
   Daten: unitsWeekBuild (heute.js) → items; nächste Woche aus training/weekly.json → next (Kraft aus Pushing Limits wird wie
   überall ignoriert, Gym kommt nur aus Milon bzw. dem Kalender „Sport“).
   ========================================================================= */

/** Art → Intensität (Entscheidung des Nutzers 20.12.2026). Einheiten ohne Art zählen als „ohne Art“ – nie raten. */
const PL_LEVEL = {
  locker: 'locker', grundlage: 'locker', long: 'locker', technik: 'locker',
  tempo: 'mittel', schwelle: 'mittel', kraftausdauer: 'mittel',
  hit: 'hart', sprints: 'hart', wettkampf: 'hart',
};
const PL_LEVEL_LABEL = { locker: 'Locker', mittel: 'Mittel', hart: 'Hart', none: 'ohne Art' };
const PL_SPORTS = ['swim', 'bike', 'run'];
let plView = 'woche';   // 'woche' | 'monat'
let plMonth = 0;        // 0 = laufender Monat, 1 = Vormonat …
let plItems = [];       // Karten der angezeigten Woche (für das Fenster)

/** Nächste Woche aus weekly.json → next, falls sie wirklich die Woche nach der laufenden ist. */
function plNext(now) {
  const n = trainingData()?.next;
  return n?.days && n.from === dayKey(addDays(weekStart(now), 7)) ? n : null;
}
/** Wochen-Daten für offset (0 = laufende Woche, 1 = letzte, −1 = nächste). */
function plWeek(now, offset) {
  const mon = addDays(weekStart(now), -7 * offset);
  const from = dayKey(mon), to = dayKey(addDays(mon, 6));
  if (offset < 0) {
    const n = offset === -1 ? plNext(now) : null;
    const items = [];
    for (const d of n?.days || []) {
      for (const i of d.items || []) {
        if (i.sport === 'strength') continue;   // Kraft aus Pushing Limits wird ignoriert (Gym nur aus Milon/Kalender)
        const sub = [i.time || '', i.min ? `${fmtHM(i.min / 60)} h` : '', i.change?.text || ''].filter(Boolean).join(' · ');
        const html = `<div class="h-row is-planned"><span class="sdot s-${esc(i.sport)} o" aria-hidden="true"></span><div class="h-row-main">
          <div class="h-row-title">${esc(SPORT_NAME[i.sport] || 'Einheit')} · ${esc(i.title)}</div>${sub ? `<div class="h-row-sub">${esc(sub)}</div>` : ''}
          ${i.desc ? `<p class="small pl-desc">${esc(i.desc)}</p>` : ''}</div></div>`;
        items.push({ date: d.date, sport: i.sport, title: i.title, time: i.time || '', min: i.min || null, status: 'planned', html });
      }
    }
    return { from, to, items, next: n, src: n ? 'next' : '' };
  }
  const w = unitsWeekBuild(healthData(), now, offset);
  return { from, to, items: w?.items || [], src: w?.src || '', oldest: w?.oldest || from };
}
const plOldest = (now) => (trainingData()?.weeks || []).reduce((m, w) => (w.from < m ? w.from : m), weekKey(now));
const plMaxOffset = (now) => Math.round((weekStart(now) - parseDay(plOldest(now))) / (7 * DAY_MS));

/* ---------- Seite ---------- */
function renderPlan() {
  const now = new Date();
  if (plView === 'monat') { renderPlanMonth(now); return; }
  const off = hUnitsWeek;
  const wk = plWeek(now, off);
  const sortKey = (x) => `${x.time || '99:99'}`;
  plItems = wk.items.slice().sort((a, b) => (a.date === b.date ? sortKey(a).localeCompare(sortKey(b)) : a.date.localeCompare(b.date)));
  const tKey = dayKey(now);
  const races = (healthData()?.races?.list || []).filter((r) => r.date >= wk.from && r.date <= wk.to);
  const days = Array.from({ length: 7 }, (_, i) => dayKey(addDays(parseDay(wk.from), i)));
  const dayHtml = (k) => {
    const list = plItems.map((x, i) => ({ x, i })).filter(({ x }) => x.date === k);
    const d = parseDay(k);
    const race = races.filter((r) => r.date === k);
    return `<div class="pl-day ${k === tKey ? 'is-today' : ''} ${k < tKey ? 'is-past' : ''}">
      <div class="pl-day-h"><span class="pl-wd">${WD_SHORT[(d.getDay() + 6) % 7]}</span><span class="pl-dn">${d.getDate()}.${k === tKey ? '' : `<span class="pl-mo">${d.getMonth() + 1}.</span>`}</span>${k === tKey ? '<span class="pl-today">heute</span>' : ''}</div>
      <div class="pl-day-b">
        ${race.map((r) => `<div class="pl-race">${esc(r.name)}</div>`).join('')}
        ${list.length ? list.map(({ x, i }) => plCardHtml(x, i)).join('') : '<div class="pl-free">frei</div>'}
      </div>
    </div>`;
  };
  const label = off === 0 ? 'Diese Woche' : off === 1 ? 'Letzte Woche' : off === -1 ? 'Nächste Woche' : `KW ${isoWeek(parseDay(wk.from))}`;
  const canNext = off > 0 || (off === 0 && !!plNext(now));
  const canPrev = off < plMaxOffset(now);
  app.innerHTML = `<div class="page page-wide page-plan">
    ${pageHead({ title: 'Plan', now })}
    ${plCtrlHtml(`<div class="k">${esc(label)}</div><div>KW ${isoWeek(parseDay(wk.from))} · ${esc(fmtRange(wk.from, wk.to))}</div>`, canPrev, canNext, off !== 0)}
    ${plSummaryHtml(wk, off, now)}
    <div class="pl-days">${days.map(dayHtml).join('')}</div>
    ${plBelowHtml(wk, off)}
  </div>`;
}

/** Umschalter Woche/Monat + Blättern. */
function plCtrlHtml(rangeHtml, canPrev, canNext, showToday) {
  return `<div class="pl-ctrl">
    <div class="seg" role="tablist">${[['woche', 'Woche'], ['monat', 'Monat']].map(([id, l]) => `<button role="tab" class="${plView === id ? 'is-on' : ''}" aria-selected="${plView === id}" data-act="h-pl-view" data-v="${id}">${l}</button>`).join('')}</div>
    <div class="pl-nav">
      <button class="icon-btn" data-act="h-pl-prev" aria-label="${plView === 'monat' ? 'Monat davor' : 'Woche davor'}" ${canPrev ? '' : 'disabled'}>‹</button>
      <div class="pl-range">${rangeHtml}</div>
      <button class="icon-btn" data-act="h-pl-next" aria-label="${plView === 'monat' ? 'Monat danach' : 'Woche danach'}" ${canNext ? '' : 'disabled'}>›</button>
    </div>
    ${showToday ? '<button class="btn btn-sm pl-heute" data-act="h-pl-today">Heute</button>' : ''}
  </div>`;
}

/** Schlanke Karte: Uhrzeit/Status, Name, Dauer · km. */
function plCardHtml(x, i) {
  const st = { done: '✓', planned: 'geplant', missed: 'verpasst', skipped: 'gestrichen' }[x.status] || '';
  const meta = [x.min ? `${fmtHM(x.min / 60)} h` : '', x.km ? `${fmtNum(x.km, x.sport === 'bike' ? 0 : 1)} km` : ''].filter(Boolean).join(' · ');
  const sport = x.sport === 'gym' ? 'strength' : x.sport;
  return `<button type="button" class="pl-u s-${esc(sport)} is-${esc(x.status)}" data-act="h-pl-open" data-i="${i}" aria-label="${esc(`${SPORT_NAME[sport] || ''} ${x.title}, ${st}`)}">
    <span class="pl-u-top"><span class="sdot s-${esc(sport)}${x.status === 'done' ? '' : ' o'}" aria-hidden="true"></span>${x.time ? `<span class="m">${esc(x.time)}</span>` : ''}<span class="pl-st">${esc(st)}</span></span>
    <span class="pl-u-t">${esc(x.title)}</span>
    ${meta ? `<span class="pl-u-m">${esc(meta)}</span>` : ''}
  </button>`;
}

/** Kopf: Stunden erledigt/geplant, je Sportart, Gym, Balken Locker/Mittel/Hart. */
function plSummaryHtml(wk, off, now) {
  const d = healthData();
  const done = wk.items.filter((x) => x.status === 'done');
  const sumH = (list, f = () => true) => list.filter(f).reduce((a, x) => a + (x.min || 0), 0) / 60;
  let total = '', per = [];
  const weekly = trainingData()?.weeks.find((w) => w.from === wk.from);
  if (off === 0 && d?.week?.from === wk.from) {
    const w = d.week;
    total = `${fmtHM(w.done_total_h)} <small>von ${fmtHM(w.planned_total_h)} h</small>`;
    per = PL_SPORTS.map((k) => [k, `${fmtHM(w.done_h?.[k] || 0)} / ${fmtHM(w.planned_h?.[k] || 0)}`]);
  } else if (off === -1 && wk.next) {
    total = `${fmtHM(wk.next.hours)} <small>h geplant</small>`;
    per = PL_SPORTS.filter((k) => wk.next.totals?.[k]).map((k) => [k, fmtHM(wk.next.totals[k])]);
  } else if (weekly) {
    total = `${fmtHM(weekly.hours)} <small>h</small>`;
    per = PL_SPORTS.filter((k) => weekly.sports?.[k]).map((k) => [k, fmtHM(weekly.sports[k].h)]);
  } else if (done.length) {
    total = `${fmtHM(sumH(done))} <small>h</small>`;
    per = PL_SPORTS.map((k) => [k, fmtHM(sumH(done, (x) => x.sport === k))]).filter(([, v]) => v !== '0:00');
  }
  if (typeof gymPlans === 'function' && gymPlans() && off >= 0) {
    const wc = weekCounts(wk.from);
    per.push(['strength', `${wc.n} / ${wc.target}`]);
  }
  // Intensität aus der Art der erledigten Rad-/Lauf-/Schwimm-Einheiten, nach Zeit
  const lv = { locker: 0, mittel: 0, hart: 0, none: 0 };
  for (const x of done.filter((z) => PL_SPORTS.includes(z.sport))) lv[PL_LEVEL[x.art] || 'none'] += x.min || 0;
  const lvSum = lv.locker + lv.mittel + lv.hart + lv.none;
  const pct = (v) => Math.round((v / lvSum) * 100);
  const bar = lvSum ? `<div class="pl-bar" role="img" aria-label="${esc(Object.keys(lv).filter((k) => lv[k]).map((k) => `${PL_LEVEL_LABEL[k]} ${pct(lv[k])} %`).join(', '))}">
      ${Object.keys(lv).filter((k) => lv[k]).map((k) => `<i class="lv-${k}" style="width:${(lv[k] / lvSum) * 100}%"></i>`).join('')}</div>
    <div class="pl-leg">${Object.keys(lv).filter((k) => lv[k]).map((k) => `<span><i class="lv-${k}"></i>${PL_LEVEL_LABEL[k]} ${pct(lv[k])} %</span>`).join('')}</div>` : '';
  const p = off === 0 ? d?.week?.plan : off === -1 ? wk.next?.plan : null;
  if (!total && !per.length) return '';
  return `<section class="tile pl-sum">
    <div class="pl-sum-h"><div class="pl-total">${total || '–'}</div>${p?.week ? `<div class="small muted">Planwoche ${p.week}${p.of ? ` von ${p.of}` : ''}${p.phase ? ` · ${esc(p.phase)}` : ''}</div>` : ''}</div>
    ${per.length ? `<div class="pl-per">${per.map(([k, v]) => `<span><span class="sdot s-${k}" aria-hidden="true"></span>${esc(v)}</span>`).join('')}</div>` : ''}
    ${bar}
  </section>`;
}

/** Unter den Tagen: Auswertung (vergangene Woche), Kalender abgleichen (diese Woche), Vorschau (nächste Woche). */
function plBelowHtml(wk, off) {
  if (off === 0) return `<div class="pl-below">${typeof kalBtnHtml === 'function' ? kalBtnHtml() : ''}</div>`;
  if (off === -1) {
    const n = wk.next;
    if (!n) return '';
    const removed = (n.removed || []).map((r) => `<li><span class="tw-dot s-${esc(r.sport)}" aria-hidden="true"></span>${esc(fmtDate(r.date))} ${esc(r.title)} <span class="small muted">${esc(r.text || '')}</span></li>`).join('');
    return `<section class="tile pl-below pl-text">
      <div class="k">Vorschau</div>
      ${n.note ? `<p>${esc(n.note)}</p>` : ''}
      ${removed ? `<p class="small muted">Gegenüber dem Original-Plan entfallen:</p><ul class="tw-removed small">${removed}</ul>` : ''}
      ${n.fetched ? `<p class="small muted">Plan-Stand vom ${esc(fmtDate(n.fetched))}</p>` : ''}
    </section>`;
  }
  const t = trainingData();
  const i = (t?.weeks || []).findIndex((w) => w.from === wk.from);
  const w = i >= 0 ? t.weeks[i] : null;
  if (!w) return '';
  const r = w.recovery || {};
  const rec = [r.hrv != null ? `HRV ${Math.round(r.hrv)}` : '', r.rhr != null ? `Ruhepuls ${Math.round(r.rhr)}` : '', r.sleep_h != null ? `Schlaf ${fmtNum(r.sleep_h)} h` : ''].filter(Boolean).join(' · ');
  const ins = (w.insights || []).map((x) => `<li class="tw-ins t-${esc(x.type)}"><span class="tw-mark" aria-hidden="true">${INSIGHT_MARK[x.type] || '•'}</span><span>${x.type === 'next' ? '<strong>Folgerung:</strong> ' : ''}${esc(x.text)}</span></li>`).join('');
  return `<section class="tile pl-below pl-text">
    <div class="k">Auswertung · KW ${Number(w.week.split('-W')[1])}</div>
    ${w.headline ? `<p class="tw-headline">${esc(w.headline)}</p>` : ''}
    ${w.load_note ? `<p class="small"><span class="k">Belastung</span> ${esc(w.load_note)} <a class="link" href="#/belastung">Verlauf</a></p>` : ''}
    ${ins ? `<ul class="tw-list">${ins}</ul>` : ''}
    ${rec ? `<p class="small muted">${esc(rec)}</p>` : ''}
    <button class="btn btn-sm" data-act="h-pl-ausw" data-i="${i}">Ganze Auswertung</button>
  </section>`;
}

/** Erledigte Stunden Schwimmen/Rad/Laufen wie in Kopf und Auswertung (ohne Gym/Dehnen): laufende Woche aus daily.json,
 *  ältere aus weekly.json (dort zählt beim Schwimmen die Pausenregel), sonst Summe der Karten. */
function plDoneHours(wk, off) {
  const d = healthData();
  if (off === 0 && d?.week?.from === wk.from) return d.week.done_total_h || 0;
  const w = trainingData()?.weeks.find((x) => x.from === wk.from);
  if (w) return w.hours || 0;
  return wk.items.filter((x) => x.status === 'done' && PL_SPORTS.includes(x.sport)).reduce((a, x) => a + (x.min || 0), 0) / 60;
}

/* ---------- Monat ---------- */
function renderPlanMonth(now) {
  const m0 = new Date(now.getFullYear(), now.getMonth() - plMonth, 1);
  const mEnd = new Date(m0.getFullYear(), m0.getMonth() + 1, 0);
  const tKey = dayKey(now);
  const curMon = weekStart(now);
  const rows = [];
  for (let mon = weekStart(m0); mon <= mEnd; mon = addDays(mon, 7)) {
    const off = Math.round((curMon - mon) / (7 * DAY_MS));
    const wk = off >= -1 ? plWeek(now, off) : { items: [] };
    const hours = off >= 0 ? plDoneHours(wk, off) : 0;
    const cells = Array.from({ length: 7 }, (_, i) => {
      const k = dayKey(addDays(mon, i));
      const inMonth = parseDay(k).getMonth() === m0.getMonth();
      const dots = wk.items.filter((x) => x.date === k).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'))
        .map((x) => `<i class="s-${esc(x.sport === 'gym' ? 'strength' : x.sport)}${x.status === 'done' ? '' : ' o'}"></i>`).join('');
      return `<button type="button" class="pl-mc ${inMonth ? '' : 'is-out'} ${k === tKey ? 'is-today' : ''}" data-act="h-pl-day" data-off="${off}" ${off >= -1 && off <= plMaxOffset(now) ? '' : 'disabled'}>
        <span class="pl-mc-n">${parseDay(k).getDate()}</span><span class="dots">${dots}</span></button>`;
    }).join('');
    rows.push(`<div class="pl-mrow">${cells}<div class="pl-mh m">${hours ? fmtHM(hours) : ''}</div></div>`);
  }
  const title = m0.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  app.innerHTML = `<div class="page page-wide page-plan">
    ${pageHead({ title: 'Plan', now })}
    ${plCtrlHtml(`<div class="k">Monat</div><div>${esc(title)}</div>`, plMonth < 12, plMonth > 0, plMonth !== 0)}
    <section class="tile pl-month">
      <div class="pl-mrow pl-mhead">${WD_SHORT.map((w) => `<div>${w}</div>`).join('')}<div class="m">h</div></div>
      ${rows.join('')}
    </section>
    <div class="h-leg pl-mleg"><span><i class="s-swim"></i>Schwimmen</span><span><i class="s-bike"></i>Rad</span><span><i class="s-run"></i>Laufen</span><span><i class="s-strength"></i>Gym</span><span><i class="s-stretch"></i>Dehnen</span>${typeof weeklyLegend === 'function' ? weeklyLegend() : ''}<span><i class="s-swim o"></i>Ring = geplant</span></div>
    <p class="footnote">Tag antippen öffnet die Woche. Stunden rechts = erledigt.</p>
  </div>`;
}

/* ---------- Fenster einer Einheit ---------- */
function plOpen(i) {
  const x = plItems[i];
  if (!x) return;
  const html = (x.html || '').replace(/<details>/g, '<details open>');
  modalRoot.innerHTML = `<div class="modal-backdrop u-backdrop pl-backdrop">
    <div class="modal u-sheet pl-sheet" role="dialog" aria-modal="true" aria-labelledby="pl-title">
      <div class="u-head"><div><div class="k">${esc(dateShort(x.date))}</div><h2 id="pl-title">${esc(SPORT_NAME[x.sport] || 'Einheit')}</h2></div>
        <button type="button" class="icon-btn sm" data-pl-close aria-label="Schließen">×</button></div>
      <div class="pl-sheet-body h-uw">${html}</div>
    </div>
  </div>`;
  const root = modalRoot.querySelector('.pl-backdrop');
  const close = () => { if (modalRoot.contains(root)) modalRoot.innerHTML = ''; document.removeEventListener('keydown', onKey, true); window.removeEventListener('hashchange', close); };
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  root.addEventListener('click', (e) => {
    if (e.target === root || e.target.closest('[data-pl-close]')) { close(); return; }
    // Knöpfe der Zeile (Erfassen, Uhrzeit, Zurückholen …) hören auf Klicks in #app (app.js) – das Fenster liegt in #modal-root.
    // Darum: Fenster schließen und denselben Knopf unsichtbar in #app antippen; dessen Fenster öffnet sich dann wie gewohnt.
    const a = e.target.closest('[data-act]');
    if (!a) return;
    e.preventDefault();
    close();
    const clone = a.cloneNode(true);
    clone.hidden = true;
    app.appendChild(clone);
    clone.click();
    clone.remove();
  });
  document.addEventListener('keydown', onKey, true);
  window.addEventListener('hashchange', close);
}

/* ---------- Aktionen (data-act="h-pl-…", über handleHeuteAction) ---------- */
function handlePlanAction(act, el) {
  if (!act.startsWith('h-pl-')) return false;
  const now = new Date();
  if (act === 'h-pl-open') { plOpen(Number(el.dataset.i)); return true; }
  if (act === 'h-pl-view') { plView = el.dataset.v === 'monat' ? 'monat' : 'woche'; renderPlan(); return true; }
  if (act === 'h-pl-today') { hUnitsWeek = 0; plMonth = 0; renderPlan(); return true; }
  if (act === 'h-pl-prev' || act === 'h-pl-next') {
    const dir = act === 'h-pl-prev' ? 1 : -1;
    if (plView === 'monat') plMonth = Math.max(0, Math.min(12, plMonth + dir));
    else hUnitsWeek = Math.max(plNext(now) ? -1 : 0, Math.min(plMaxOffset(now), hUnitsWeek + dir));
    renderPlan();
    return true;
  }
  if (act === 'h-pl-goto') {   // von Heute (Als Nächstes, Letzte Woche): Woche im Plan öffnen (v106)
    hUnitsWeek = Math.max(-1, Number(el.dataset.off) || 0); plView = 'woche'; location.hash = '#/plan'; return true;
  }
  if (act === 'h-pl-day') { hUnitsWeek = Number(el.dataset.off) || 0; plView = 'woche'; renderPlan(); window.scrollTo(0, 0); return true; }
  if (act === 'h-pl-ausw') { trainingIdx = Number(el.dataset.i) || 0; location.hash = '#/auswertung'; return true; }
  return false;
}
