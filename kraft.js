'use strict';

/* =========================================================================
   Milon – Fortschritt → Kraft (#/kraft, v114, Wunsch des Nutzers 25.12.2026)
   Vier Übersichten: Kraftverlauf je Übung, Sätze pro Muskelgruppe, Beintraining und Ausdauer, Langzeit.
   Daten: health/kraft.json (Daten-Repository, training/build_gym.py): alles vor Milon, Muskelgruppen, Rad/Laufen, Ereignisse.
   Einheiten aus dem Milon-Protokoll (gym.js) rechnet diese Datei selbst dazu – neue Einheiten erscheinen sofort.
   Wochenwerte Rad/Laufen (TSS) aus health/stats.json (statistik.js). Übungsnamen und Zuordnungen stehen nur in den Daten.
   ========================================================================= */
const KRAFT_PATH = 'health/kraft.json';
const KRAFT_KEY = 'milon.health.kraft.v1';
const KRAFT_EX_KEY = 'milon.kraft.uebung.v1';   // zuletzt gewählte Übung
const KF_WEEKS = 10;
let kfRange = 'all', kfMus = 'w';

const kraftData = () => { const d = store.get(KRAFT_KEY, null); return d && Array.isArray(d.uebungen) && Array.isArray(d.gruppen) ? d : null; };
async function loadKraft() {
  const c = GHSync.getConfig();
  if (!c || navigator.onLine === false) return false;
  try {
    const r = await GHSync.readFile(c, KRAFT_PATH);
    if (!Array.isArray(r?.data?.uebungen)) return false;
    if (JSON.stringify(r.data) === JSON.stringify(store.get(KRAFT_KEY, null))) return false;
    return store.set(KRAFT_KEY, r.data) !== false;
  } catch { return false; }
}
const kfFmt = (v, dec = 1) => (v == null ? '–' : Number(v).toLocaleString('de-DE', { maximumFractionDigits: dec }));
const kfT = (k) => parseDay(k).getTime();
const kfDate = (k) => `${k.slice(8)}.${k.slice(5, 7)}.${k.slice(2, 4)}`;
/** Milon-Einheiten mit Sätzen (ohne ausgesetzte und nur abgehakte). */
const kfSessions = () => getGymSessions().filter((s) => !isSkip(s) && (s.exercises || []).some((e) => e.sets?.length));

/* ---------- Kraftverlauf ---------- */
/** wdh = beste Wiederholungen, kg = schwerster Satz, 1rm = geschätztes Maximum (Epley, nur Sätze mit 1–15 Wdh.) */
function kfArt(id, d = kraftData()) {
  const ex = planExercise(id);
  return d?.arten?.[id] || (ex?.bodyweight || exUnit(ex) === 's' ? 'wdh' : '1rm');
}
function kfValue(sets, art) {
  const n = (v) => Number(v) || 0;
  let v = 0;
  if (art === 'wdh') v = Math.max(0, ...sets.map((s) => n(s.reps)));
  else if (art === 'kg') v = Math.max(0, ...sets.map((s) => n(s.kg)));
  else v = Math.max(0, ...sets.filter((s) => n(s.kg) > 0 && n(s.reps) >= 1 && n(s.reps) <= 15).map((s) => n(s.kg) * (1 + n(s.reps) / 30)));
  return v > 0 ? Math.round(v * 10) / 10 : null;
}
/** Alle Punkte einer Übung: früher (Daten) + Milon. v = Beschriftung einer abweichenden Variante oder null. */
function kfPoints(id, d = kraftData()) {
  const art = kfArt(id, d);
  const old = d?.uebungen.find((u) => u.id === id);
  const pts = (old?.pts || []).map(([date, y, v, txt]) => ({ date, y, v: v == null ? null : d.varianten[v], txt, milon: false }));
  for (const s of kfSessions()) {
    const sets = s.exercises.filter((e) => e.exerciseId === id).flatMap((e) => e.sets || []);
    const y = sets.length ? kfValue(sets, art) : null;
    if (y != null) pts.push({ date: s.date, y, v: null, txt: sets.map((x) => `${Number(x.kg) > 0 ? `${fmtKg(x.kg)} × ` : ''}${x.reps ?? '–'}`).join(', '), milon: true });
  }
  return { art, old, pts: pts.sort((a, b) => a.date.localeCompare(b.date)) };
}
/** Auswahlliste: [{ id, name, now }] – now = in Milon schon erfasst. */
function kfExercises(d) {
  const out = new Map();
  for (const sp of gymPlans()?.splits || []) for (const e of sp.exercises.filter(isTracked)) if (!out.has(e.id)) out.set(e.id, { id: e.id, name: e.name, now: false });
  for (const e of ownExercises()) out.set(e.id, { ...e, now: true });
  for (const s of kfSessions()) for (const e of s.exercises) {
    if (!e.sets?.length) continue;
    if (out.has(e.exerciseId)) out.get(e.exerciseId).now = true;
    else if (!planExercise(e.exerciseId)) out.set(e.exerciseId, { id: e.exerciseId, name: e.name || e.exerciseId, now: true });
  }
  for (const u of d.uebungen) if (!out.has(u.id)) out.set(u.id, { id: u.id, name: u.name, now: false });
  return [...out.values()].filter((x) => new Set(kfPoints(x.id, d).pts.map((p) => p.date)).size >= 2);
}
function kfTicks(a, b, n) {
  const r = (b - a) / n, p = 10 ** Math.floor(Math.log10(r)), s = [1, 2, 2.5, 5, 10].find((x) => x * p >= r - 1e-9) * p, o = [];
  for (let v = Math.ceil(a / s) * s; v <= b + 1e-9; v += s) o.push(v);
  return o;
}
const kfUnit = (art, id) => (art === 'wdh' ? (exUnit(planExercise(id)) === 's' ? ' s' : ' Wdh.') : ' kg');
const kfPtText = (p, unit) => `${kfDate(p.date)}: ${kfFmt(p.y)}${unit} · ${p.txt}${p.v ? ` · ${p.v}` : ''}`;

/** Kurve in ein Element zeichnen (Breite wird gemessen, Text bleibt so lesbar). Gibt false zurück, wenn es nichts zu zeigen gibt. */
function kfDrawCurve(box, id, range = 'all') {
  const d = kraftData();
  const { art, old, pts: all } = kfPoints(id, d);
  const pts = range === 'milon' ? all.filter((p) => p.milon) : all;
  const unit = kfUnit(art, id);
  if (!pts.length) { box.innerHTML = '<p class="small muted">In diesem Zeitraum nicht trainiert.</p>'; return false; }
  const main = pts.filter((p) => !p.v), vars = [...new Set(pts.map((p) => p.v).filter(Boolean))];
  const last = main[main.length - 1], best = main.reduce((b, p) => (!b || p.y >= b.y ? p : b), null);
  const stat = (l, p) => `<div><span class="k">${l}</span><strong>${kfFmt(p.y)}${unit}</strong><span class="small muted">${kfDate(p.date)}</span></div>`;
  const W = Math.max(240, box.clientWidth), H = 220, x0 = 32, yb = H - 24;
  let t0 = kfT(pts[0].date), t1 = kfT(pts[pts.length - 1].date);
  if (t1 - t0 < 14 * DAY_MS) { t0 -= 7 * DAY_MS; t1 += 7 * DAY_MS; }
  let lo = Math.min(...pts.map((p) => p.y)), hi = Math.max(...pts.map((p) => p.y));
  const pad = Math.max((hi - lo) * 0.12, 1); lo = Math.max(0, lo - pad); hi += pad;
  const x = (t) => x0 + 8 + ((t - t0) / (t1 - t0)) * (W - x0 - 16);
  const y = (v) => yb - ((v - lo) / (hi - lo)) * (yb - 10);
  const P = pts.map((p) => ({ ...p, X: x(kfT(p.date)), Y: y(p.y) }));
  let svg = kfTicks(lo, hi, 4).map((v) => `<line x1="${x0}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="kf-grid"/><text x="${x0 - 6}" y="${y(v) + 4}" text-anchor="end">${kfFmt(v)}</text>`).join('');
  const days = (t1 - t0) / DAY_MS, step = days > 800 ? 6 : days > 400 ? 3 : 1;
  const m1 = new Date(t0); m1.setMonth(m1.getMonth() + 1, 1);
  if (step === 1 && x(m1.getTime()) - x0 > 60) svg += `<text x="${x0 + 8}" y="${H - 5}">${ST_MON[new Date(t0).getMonth()]}</text>`;
  const c = new Date(t0); c.setDate(1); c.setHours(12, 0, 0, 0); c.setMonth(c.getMonth() + 1);
  for (; c.getTime() <= t1; c.setMonth(c.getMonth() + 1)) if (c.getMonth() % step === 0) svg += `<text x="${x(c.getTime())}" y="${H - 5}" text-anchor="middle">${ST_MON[c.getMonth()]}${days > 330 ? ` ${String(c.getFullYear()).slice(2)}` : ''}</text>`;
  for (const v of [null, ...vars]) {   // Linie je Variante, Lücken über 75 Tage nicht verbinden
    let seg = [];
    const flush = () => { if (seg.length > 1) svg += `<polyline class="kf-line${v ? ' is-var' : ''}" points="${seg.map((p) => `${p.X.toFixed(1)},${p.Y.toFixed(1)}`).join(' ')}"/>`; seg = []; };
    for (const p of P.filter((q) => q.v === v)) { if (seg.length && kfT(p.date) - kfT(seg[seg.length - 1].date) > 75 * DAY_MS) flush(); seg.push(p); }
    flush();
  }
  const r = P.length > 50 ? 2.4 : 3.6;
  svg += P.map((p) => `<circle cx="${p.X.toFixed(1)}" cy="${p.Y.toFixed(1)}" r="${r}" class="kf-pt${p.v ? ' is-var' : ''}"/>`).join('');
  const note = [art === '1rm' ? 'Geschätztes Maximum in kg nach der Epley-Formel aus Gewicht und Wiederholungen (Sätze bis 15 Wdh.) – kein Test.'
    : art === 'kg' ? 'Gewicht im schwersten Satz.' : exUnit(planExercise(id)) === 's' ? 'Sekunden im besten Satz.' : 'Wiederholungen im besten Satz.',
  old?.hinweis, vars.length ? 'Graue Punkte zählen nicht zum Bestwert.' : ''].filter(Boolean).join(' ');
  box.innerHTML = `${main.length ? `<div class="kd-stats">${stat('Zuletzt', last)}${stat('Bestwert', best)}${stat('Erster', main[0])}</div>` : ''}
    <svg class="kf-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Verlauf mit ${P.length} Einheiten">${svg}<circle class="kf-sel" r="6" hidden/></svg>
    <p class="small st-sel" aria-live="polite">Kurve antippen für Datum und Sätze.</p>
    ${vars.length ? `<div class="ld-legend">${main.length ? `<span><i class="kf-key"></i>${esc(old?.haupt || 'normale Ausführung')}</span>` : ''}${vars.map((v) => `<span><i class="kf-key is-var"></i>${esc(v)}</span>`).join('')}</div>` : ''}
    <p class="small muted kf-note">${esc(note)}</p>
    <details class="benefit"><summary>Alle Werte (${P.length})</summary><ul class="kd-list">${[...P].reverse().map((p) => `<li><span>${kfDate(p.date)}${p.v ? `<br><span class="small muted">${esc(p.v)}</span>` : ''}</span><span>${kfFmt(p.y)}${unit}<br><span class="small muted">${esc(p.txt)}</span></span></li>`).join('')}</ul></details>`;
  const svgEl = box.querySelector('svg'), sel = box.querySelector('.kf-sel'), out = box.querySelector('.st-sel');
  const pick = (e) => {
    const b = svgEl.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top;
    const q = P.reduce((a, p) => { const k = Math.abs(p.X - px) + Math.abs(p.Y - py) * 0.25; return k < a.k ? { k, p } : a; }, { k: Infinity }).p;
    sel.removeAttribute('hidden'); sel.setAttribute('cx', q.X); sel.setAttribute('cy', q.Y);
    out.textContent = kfPtText(q, unit);
  };
  svgEl.addEventListener('pointerdown', pick); svgEl.addEventListener('pointermove', pick);
  return true;
}

/* ---------- Sätze, Beine ---------- */
/** Arbeitssätze: Aufwärmsätze (vor dem schwersten Satz und unter 70 % davon) zählen nicht. */
function kfWorkSets(sets) {
  const top = Math.max(0, ...sets.map((s) => Number(s.kg) || 0));
  let reached = false;
  return sets.filter((s) => { const kg = Number(s.kg) || 0; if (kg === top) reached = true; return reached || kg >= 0.7 * top; });
}
/** Je Milon-Einheit: Sätze pro Gruppe, Bein-Übungen, Beinvolumen (kg). */
function kfSessionStats(d) {
  const missing = new Set();
  const list = kfSessions().map((s) => {
    const g = Object.fromEntries(d.gruppen.map((x) => [x, 0]));
    const legs = [];
    let vol = 0;
    for (const e of s.exercises) {
      const ex = planExercise(e.exerciseId, s.splitId);
      if (!e.sets?.length || (ex && !isTracked(ex))) continue;
      const m = d.muskeln[e.exerciseId];
      if (!m) { missing.add(e.name || ex?.name || e.exerciseId); continue; }
      const w = kfWorkSets(e.sets);
      g[m[0]] += w.length;
      if (m[1]) g[m[1]] += w.length / 2;
      if (m[0] === d.gruppen[0]) {   // erste Gruppe = Beine
        const t = topSet(e.sets);
        legs.push(`${ex?.name || e.name} ${Number(t?.kg) > 0 ? `${fmtKg(t.kg)} kg × ` : ''}${t?.reps ?? '–'}`);
        vol += w.reduce((a, x) => a + (Number(x.kg) || 0) * (Number(x.reps) || 0), 0);
      }
    }
    return { date: s.date, wk: dayKey(weekStart(parseDay(s.date))), g, legs, vol };
  });
  return { list, missing: [...missing] };
}
/** Montage der letzten Wochen, frühestens ab der ersten Milon-Woche. */
function kfWeeks(d, now = new Date()) {
  const first = dayKey(weekStart(parseDay(d.milon_ab))), out = [];
  for (let i = KF_WEEKS - 1; i >= 0; i--) { const k = dayKey(addDays(weekStart(now), -7 * i)); if (k >= first) out.push(k); }
  return out;
}
function kfMonths(a, b) {
  const out = []; let [y, m] = a.split('-').map(Number);
  for (;;) { const k = `${y}-${String(m).padStart(2, '0')}`; if (k > b) return out; out.push(k); m += 1; if (m > 12) { m = 1; y += 1; } }
}
const kfMonLabel = (k) => `${ST_MON[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`;

/** Spalten antippbar machen: Text der Spalte unter dem Diagramm zeigen. */
function kfBindCols(box, x0, cw, texts) {
  const svg = box.querySelector('svg'), out = box.querySelector('.st-sel'), mark = svg.querySelector('.kf-col');
  const pick = (e) => {
    const i = Math.floor((e.clientX - svg.getBoundingClientRect().left - x0) / cw);
    if (i < 0 || i >= texts.length) return;
    mark.removeAttribute('hidden'); mark.setAttribute('x', x0 + i * cw);
    out.textContent = texts[i];
  };
  svg.addEventListener('pointerdown', pick); svg.addEventListener('pointermove', pick);
}
const kfCol = (cw, h) => `<rect class="kf-col" y="0" width="${cw}" height="${h}" hidden/>`;

function kfDrawMuscles(box, d, st, now = new Date()) {
  const weekly = kfMus === 'w', G = d.gruppen;
  let cols, val, label;
  if (weekly) {
    cols = kfWeeks(d, now);
    val = (g, k) => st.list.filter((s) => s.wk === k).reduce((a, s) => a + s.g[g], 0);
    label = (k) => `KW ${isoWeek(parseDay(k))}`;
  } else {
    const cur = dayKey(now).slice(0, 7);
    cols = kfMonths(Object.keys(d.monate)[0] || d.milon_ab.slice(0, 7), cur);
    val = (g, k) => {
      if (d.luecken.includes(k)) return null;
      const n = new Date(Number(k.slice(0, 4)), Number(k.slice(5)), 0).getDate();
      const sum = (d.monate[k]?.[G.indexOf(g)] || 0) + st.list.filter((s) => s.date.slice(0, 7) === k).reduce((a, s) => a + s.g[g], 0);
      return Math.round((sum / (k === cur ? now.getDate() : n)) * 70) / 10;
    };
    label = kfMonLabel;
  }
  const V = G.map((g) => cols.map((k) => val(g, k)));
  const W = Math.max(240, box.clientWidth), x0 = 74, rh = 52, H = G.length * rh + 24, cw = (W - x0) / cols.length, max = Math.max(1, ...V.flat().map((v) => v || 0));
  let svg = kfCol(cw, G.length * rh);
  G.forEach((g, i) => {
    const b = (i + 1) * rh;
    svg += `<text x="0" y="${b - 6}" class="kf-name">${esc(g)}</text>`;
    V[i].forEach((v, j) => {
      const X = x0 + j * cw, bw = Math.min(cw - 2, 34);
      if (v == null) { svg += `<rect x="${X}" y="${b - rh + 16}" width="${cw + 0.3}" height="${rh - 16}" class="kf-gap"/>`; return; }
      const h = (v / max) * (rh - 20);
      if (h) svg += `<rect x="${X + (cw - bw) / 2}" y="${b - h}" width="${bw}" height="${h}" rx="${Math.min(3, bw / 3)}" class="st-bar s-strength${j === cols.length - 1 ? ' is-sel' : ''}"/>`;
      if (weekly) svg += `<text x="${X + cw / 2}" y="${b - h - 4}" text-anchor="middle">${kfFmt(v)}</text>`;
    });
    svg += `<line x1="${x0}" x2="${W}" y1="${b}" y2="${b}" class="kf-base"/>`;
  });
  const quick = new Set(getGymSessions().filter((s) => !isSkip(s) && !(s.exercises || []).some((e) => e.sets?.length)).map((s) => dayKey(weekStart(parseDay(s.date)))));
  cols.forEach((k, j) => {
    if (weekly) svg += `<text x="${x0 + (j + 0.5) * cw}" y="${H - 5}" text-anchor="middle">${W < 560 ? isoWeek(parseDay(k)) : label(k)}${quick.has(k) ? '*' : ''}</text>`;
    else if (k.endsWith('-01')) svg += `<text x="${x0 + j * cw}" y="${H - 5}">${k.slice(0, 4)}</text>`;
  });
  box.innerHTML = `<svg class="kf-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sätze pro Muskelgruppe">${svg}</svg>
    <p class="small st-sel" aria-live="polite">${weekly ? 'Kalenderwoche antippen für alle Werte.' : 'Monat antippen für alle Werte.'}</p>`;
  kfBindCols(box, x0, cw, cols.map((k, j) => `${label(k)}${weekly ? '' : ', Sätze pro Woche'}: ${V[0][j] == null ? 'nicht vollständig aufgezeichnet' : G.map((g, i) => `${g} ${kfFmt(V[i][j])}`).join(' · ')}`));
  return { quick: weekly && cols.some((k) => quick.has(k)) };
}

/** Drei Reihen übereinander mit gleicher Wochenachse: Beinvolumen, Rad-TSS, Lauf-TSS (keine doppelte y-Achse). */
function kfDrawLoad(box, d, st, now = new Date()) {
  const cols = kfWeeks(d, now), s = statsData();
  const tss = (sport, k) => {
    const i = s ? s.days.dates.indexOf(k) : -1;
    return i < 0 ? 0 : Math.round((s.days[`${sport}_tss`] || []).slice(i, i + 7).reduce((a, v) => a + (v || 0), 0));
  };
  const rows = [['Beine: bewegtes Gewicht in Tonnen', cols.map((k) => Math.round(st.list.filter((x) => x.wk === k).reduce((a, x) => a + x.vol, 0) / 100) / 10), 's-strength', ' t']];
  if (s) rows.push(['Rad: Trainingslast (TSS)', cols.map((k) => tss('bike', k)), 's-bike', ' TSS'], ['Laufen: Trainingslast (TSS)', cols.map((k) => tss('run', k)), 's-run', ' TSS']);
  const W = Math.max(240, box.clientWidth), cw = W / cols.length, rh = 106, H = rows.length * rh + 24;
  const tMax = Math.max(1, ...rows.slice(1).flatMap((r) => r[1]));   // Rad und Laufen im gleichen Maßstab
  let svg = kfCol(cw, rows.length * rh);
  rows.forEach(([name, v, cls], i) => {
    const b = (i + 1) * rh, max = i ? tMax : Math.max(1, ...v);
    svg += `<text x="0" y="${b - rh + 18}" class="kf-name">${name}</text>`;
    v.forEach((q, j) => {
      const h = (q / max) * (rh - 48), bw = Math.min(cw - 2, 44);
      if (h) svg += `<rect x="${(j + 0.5) * cw - bw / 2}" y="${b - h}" width="${bw}" height="${h}" rx="3" class="st-bar ${cls}${j === cols.length - 1 ? ' is-sel' : ''}"/>`;
      svg += `<text x="${(j + 0.5) * cw}" y="${b - h - 5}" text-anchor="middle">${kfFmt(q)}</text>`;
    });
    svg += `<line x1="0" x2="${W}" y1="${b}" y2="${b}" class="kf-base"/>`;
  });
  cols.forEach((k, j) => { svg += `<text x="${(j + 0.5) * cw}" y="${H - 5}" text-anchor="middle">${W < 560 ? '' : 'KW '}${isoWeek(parseDay(k))}</text>`; });
  box.innerHTML = `<svg class="kf-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Beinvolumen, Rad und Laufen pro Woche">${svg}</svg><p class="small st-sel" aria-live="polite">Kalenderwoche antippen für alle Werte.</p>`;
  kfBindCols(box, 0, cw, cols.map((k, j) => `KW ${isoWeek(parseDay(k))}: ${rows.map((r) => `${r[0].split(':')[0]} ${kfFmt(r[1][j])}${r[3]}`).join(' · ')}`));
}
/** Beintage (mindestens 2 Bein-Übungen) mit Rad/Laufen an den zwei Tagen danach. */
function kfLegDaysHtml(d, st) {
  const days = st.list.filter((s) => s.legs.length >= 2).reverse();
  if (!days.length) return '';
  const row = (s) => {
    const next = [1, 2].flatMap((n) => d.ausdauer.filter((a) => a[0] === dayKey(addDays(parseDay(s.date), n))).map((a) => ({ n, a })));
    return `<li class="kf-leg"><div><strong>${esc(kfDate(s.date))}</strong> <span class="small muted">${kfFmt(s.vol / 1000)} t · ${esc(s.legs.slice(0, 2).join(' · '))}</span></div>
      ${next.map(({ n, a }) => `<div class="kf-next"><i class="sdot s-${a[1]}"></i><div><span class="small">${n === 1 ? 'Tag danach' : '2 Tage danach'}: <b>${esc(a[2] || '')}</b>${a[4] != null ? ` · Anstrengung ${kfFmt(a[4])} von 10` : ''}</span>${a[3] ? `<br><span class="small muted">${esc(a[3])}</span>` : ''}</div></div>`).join('')
      || '<div class="small muted">An den zwei Tagen danach kein Rad oder Laufen aufgezeichnet.</div>'}</li>`;
  };
  return `<h3 class="kf-h3">Was nach dem Beintag kam</h3>
    <p class="small muted">Rad und Laufen an den zwei Tagen danach.${days.length < 12 ? ` ${days.length === 1 ? 'Ein Beintag reicht' : `${days.length} Beintage reichen`} noch nicht für einen Schluss.` : ''}</p>
    <ul class="kf-legs">${days.slice(0, 4).map(row).join('')}</ul>
    ${days.length > 4 ? `<details class="benefit"><summary>Ältere (${days.length - 4})</summary><ul class="kf-legs">${days.slice(4, 26).map(row).join('')}</ul></details>` : ''}`;
}

/* ---------- Langzeit ---------- */
function kfDrawLong(box, d, now = new Date()) {
  const cnt = new Map(d.einheiten.map(([m, a, b]) => [m, [a, b]]));
  const cols = kfMonths(d.einheiten[0][0], dayKey(now).slice(0, 7));
  for (const s of getGymSessions()) if (!isSkip(s)) { const k = s.date.slice(0, 7); const v = cnt.get(k) || [0, 0]; cnt.set(k, [v[0] + 1, v[1]]); }
  const V = cols.map((k) => cnt.get(k) || [0, 0]);
  const W = Math.max(240, box.clientWidth), x0 = 22, cw = (W - x0) / cols.length, H = 236, b = H - 22, top = 66, max = Math.max(5, ...V.map((v) => v[0] + v[1]));
  const y = (v) => b - (v / max) * (b - top);
  let svg = kfCol(cw, b) + kfTicks(0, max, 4).filter((v) => v > 0).map((v) => `<line x1="${x0}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="kf-grid"/><text x="${x0 - 5}" y="${y(v) + 4}" text-anchor="end">${kfFmt(v)}</text>`).join('');
  V.forEach(([a, s], j) => {
    const X = x0 + j * cw + 0.75, w = Math.max(1, cw - 1.5);
    if (a) svg += `<rect x="${X}" y="${y(a)}" width="${w}" height="${b - y(a)}" rx="1.5" class="st-bar s-strength"/>`;
    if (s) svg += `<rect x="${X}" y="${y(a + s)}" width="${w}" height="${Math.max(1, y(a) - y(a + s) - (a ? 1 : 0))}" rx="1.5" class="st-bar s-strength kf-soft"/>`;
    if (cols[j].endsWith('-01')) svg += `<text x="${x0 + j * cw}" y="${H - 5}">${cols[j].slice(0, 4)}</text>`;
  });
  const ends = [-Infinity, -Infinity, -Infinity, -Infinity];   // Beschriftungen auf freie Zeilen verteilen
  for (const [date, name] of d.ereignisse) {
    const j = cols.indexOf(date.slice(0, 7)); if (j < 0) continue;
    const X = x0 + (j + (Number(date.slice(8)) - 1) / 31) * cw, w = name.length * 6.4, left = X + w > W, a = left ? X - w : X, z = left ? X : X + w;
    let r = ends.findIndex((e) => e < a - 6); if (r < 0) r = 3;
    ends[r] = z;
    svg += `<line x1="${X}" x2="${X}" y1="${r * 15 + 14}" y2="${b}" class="kf-ev"/><text x="${X}" y="${r * 15 + 11}" text-anchor="${left ? 'end' : 'start'}" class="kf-name">${esc(name)}</text>`;
  }
  svg += `<line x1="${x0}" x2="${W}" y1="${b}" y2="${b}" class="kf-base"/>`;
  box.innerHTML = `<svg class="kf-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gym-Einheiten pro Monat">${svg}</svg><p class="small st-sel" aria-live="polite">Monat antippen für den Wert.</p>`;
  kfBindCols(box, x0, cw, cols.map((k, j) => { const n = V[j][0] + V[j][1]; return `${kfMonLabel(k)}: ${n ? `${n} ${plural(n, 'Einheit', 'Einheiten')}${V[j][1] ? `, davon ${V[j][1]} nur aus Strava` : ''}` : 'nichts aufgezeichnet'}`; }));
}
function kfFirstPlanHtml(d) {
  const e = d.erster_plan;
  if (!e?.geraete?.length) return '';
  const rows = e.geraete.map((g) => {
    let best = g.best;   // Übungen, die es in Milon noch gibt: neuer Bestwert zählt sofort
    for (const s of kfSessions()) for (const x of s.exercises) if (x.exerciseId === g.uebung) for (const q of x.sets || []) if (Number(q.reps) >= 10 && Number(q.kg) > best[1]) best = [s.date, Number(q.kg)];
    return `<tr><td>${esc(g.name)}</td><td>${kfFmt(g.plan)}</td><td>${kfFmt(g.erst[1])}<span class="small muted">${kfDate(g.erst[0])}</span></td><td><b>${kfFmt(best[1])}</b><span class="small muted">${kfDate(best[0])}</span></td></tr>`;
  }).join('');
  return `<h3 class="kf-h3">Vom ersten Plan bis zum Bestwert</h3>
    <p class="small muted">kg, erster Trainingsplan vom ${kfDate(e.date)}. Erster Eintrag und Bestwert nur aus Sätzen mit mindestens 10 Wiederholungen.</p>
    <table class="kf-table"><thead><tr><th>Gerät</th><th>Plan</th><th>Erster Eintrag</th><th>Bestwert</th></tr></thead><tbody>${rows}</tbody></table>`;
}

/* ---------- Seite ---------- */
function renderKraft() {
  const d = kraftData();
  if (!d) {
    app.innerHTML = `<div class="page page-mid">${fsHead('kraft')}
      <section class="card"><p class="small muted">Noch keine Kraft-Daten geladen (<code>health/kraft.json</code> im Daten-Repository).</p></section></div>`;
    loadKraft().then((ok) => { if (ok && currentRoute().name === 'kraft') renderKraft(); });
    return;
  }
  const list = kfExercises(d);
  let cur = store.get(KRAFT_EX_KEY, null);
  if (!list.some((x) => x.id === cur)) cur = (list.find((x) => x.now) || list[0])?.id;
  const st = kfSessionStats(d);
  const seg = (items, val, act) => `<div class="seg st-seg" role="tablist">${items.map(([id, l]) => `<button role="tab" class="${id === val ? 'is-on' : ''}" aria-selected="${id === val}" data-act="${act}" data-v="${id}">${l}</button>`).join('')}</div>`;
  const opts = (now) => list.filter((x) => x.now === now).map((x) => `<option value="${esc(x.id)}" ${x.id === cur ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  app.innerHTML = `<div class="page page-mid page-kraft">
    ${fsHead('kraft')}
    <section class="tile ld-detail"><h2 class="card-title">Kraftverlauf je Übung</h2>
      <div class="ld-ctrl st-ctrl"><select id="kf-ex" class="kf-select" aria-label="Übung">${[['Aktuell', true], ['Früher', false]].map(([l, n]) => { const o = opts(n); return o ? `<optgroup label="${l}">${o}</optgroup>` : ''; }).join('')}</select>
      ${seg([['all', `Seit ${d.einheiten[0][0].slice(0, 4)}`], ['milon', 'Seit Milon']], kfRange, 'kf-range')}</div>
      <div id="kf-curve"></div></section>
    <section class="tile ld-detail"><h2 class="card-title">Sätze pro Muskelgruppe</h2>
      <div class="ld-ctrl st-ctrl">${seg([['w', 'Pro Woche'], ['m', 'Je Monat']], kfMus, 'kf-mus')}</div>
      <div id="kf-mus"></div><p class="small muted kf-note" id="kf-mus-note"></p></section>
    <section class="tile ld-detail"><h2 class="card-title">Beintraining und Ausdauer</h2><div id="kf-load"></div>${kfLegDaysHtml(d, st)}</section>
    <section class="tile ld-detail"><h2 class="card-title">Einheiten pro Monat</h2><div id="kf-long"></div>
      <div class="ld-legend"><span><i class="st-key s-strength"></i>aufgezeichnet</span><span><i class="st-key s-strength kf-soft"></i>nur aus Strava, evtl. unvollständig</span></div>
      ${kfFirstPlanHtml(d)}</section>
    <p class="footnote">${esc(d.src || '')}. Stand ${esc(dateShort(d.updated))}.</p>
  </div>`;
  document.getElementById('kf-ex')?.addEventListener('change', (e) => { store.set(KRAFT_EX_KEY, e.target.value); kfDrawCurve(document.getElementById('kf-curve'), e.target.value, kfRange); });
  kfDrawAll(d, st, cur);
  const on = app.querySelector('.fs-nav .is-on');   // 7 Unterreiter: gewählten am iPhone in den sichtbaren Bereich holen
  if (on) on.parentElement.scrollLeft = Math.max(0, on.offsetLeft - on.parentElement.offsetLeft - 60);
}
function kfDrawAll(d, st, cur) {
  const $ = (id) => document.getElementById(id);
  if (cur) kfDrawCurve($('kf-curve'), cur, kfRange);
  const m = kfDrawMuscles($('kf-mus'), d, st);
  $('kf-mus-note').textContent = `Hauptmuskel zählt 1 Satz, mitarbeitender Muskel ½. Aufwärmsätze zählen nicht (vor dem schwersten Satz und unter 70 % davon). ${kfMus === 'w' ? `Heller = laufende Woche.${m.quick ? ' * Einheit nur abgehakt, ihre Sätze fehlen.' : ''}`
    : 'Durchschnitt pro Woche. Graue Flächen: nicht vollständig aufgezeichnet.'}${st.missing.length ? ` Noch ohne Muskelgruppe: ${st.missing.join(', ')}.` : ''}`;
  kfDrawLoad($('kf-load'), d, st);
  kfDrawLong($('kf-long'), d);
}
function handleKraftAction(act, el) {
  if (act === 'kf-range') kfRange = el.dataset.v; else if (act === 'kf-mus') kfMus = el.dataset.v; else return;
  const y = window.scrollY; renderKraft(); window.scrollTo(0, y);
}
/* Drehen am iPad / Fenstergröße: neu zeichnen, weil die Diagramme in echter Breite gebaut werden */
let kfResize = null, kfWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === kfWidth) return;   // iOS meldet auch beim Ein-/Ausblenden der Leiste „resize“
  kfWidth = window.innerWidth;
  clearTimeout(kfResize);
  kfResize = setTimeout(() => {
    const box = document.getElementById('kf-ex-curve');
    if (currentRoute().name === 'kraft' && kraftData()) { const y = window.scrollY; renderKraft(); window.scrollTo(0, y); }
    else if (box) kfDrawCurve(box, box.dataset.ex);
  }, 150);
});
