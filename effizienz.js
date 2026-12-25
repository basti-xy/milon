'use strict';

/* =========================================================================
   Milon – Fortschritt → Effizienz (#/effizienz) und Energie (#/energie), v116, Wunsch des Nutzers 25.12.2026
   Daten: health/effizienz.json (Daten-Repository, training/effizienz.py, einmal pro Woche gerechnet), geladen erst beim Öffnen.
   units = Rad/Laufen: d, s bike|run, n, hf, locker, drin, ef (W pro Schlag), p150 (s/km bei 150 bpm), hr [[Puls, W bzw. m/s]],
   kcal, kh/kh_lo/kh_hi, fett (g). modell = Verbrauchskurven, Quellen. Methode und Annahmen stehen nur in den Daten.
   ========================================================================= */
const EFF_PATH = 'health/effizienz.json';
const EFF_KEY = 'milon.health.effizienz.v1';
const EF_RANGES = [['1m', 'Monat', 30], ['3m', '3 Monate', 91], ['1y', 'Jahr', 365], ['all', 'Alles', 0]];
let efSport = 'bike', efRange = '3m', efBack = 0, efOnly = 'locker', efPlace = null, efLoading = false;

const effData = () => { const d = store.get(EFF_KEY, null); return d && Array.isArray(d.units) && d.modell ? d : null; };
async function loadEffizienz() {
  const c = GHSync.getConfig();
  if (!c || navigator.onLine === false) return false;
  try {
    const r = await GHSync.readFile(c, EFF_PATH);
    if (!Array.isArray(r?.data?.units)) return false;
    if (JSON.stringify(r.data) === JSON.stringify(store.get(EFF_KEY, null))) return false;
    return store.set(EFF_KEY, r.data) !== false;
  } catch { return false; }
}
const efPace = (s) => { const t = Math.round(s); return `${Math.floor(t / 60)}:${pad2(t % 60)}`; };
const efMean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const efSeg = (items, cur, act) => `<div class="seg st-seg" role="tablist">${items.map(([id, l]) => `<button role="tab" class="${id === cur ? 'is-on' : ''}" aria-selected="${id === cur}" data-act="${act}" data-v="${id}">${esc(l)}</button>`).join('')}</div>`;

/** Gewählter Zeitraum als { from, to } (Tagesschlüssel, beide inklusive). */
function efPeriod(d, now = new Date()) {
  const days = EF_RANGES.find((r) => r[0] === efRange)[2];
  if (!days) return { from: d.units[0]?.d || d.seit, to: dayKey(now) };
  const to = addDays(now, -days * efBack);
  return { from: dayKey(addDays(to, -(days - 1))), to: dayKey(to) };
}
const efInPeriod = (d) => { const p = efPeriod(d); return d.units.filter((u) => u.d >= p.from && u.d <= p.to); };
function efRangeHtml(d) {
  const p = efPeriod(d), all = efRange === 'all';
  return `${efSeg(EF_RANGES, efRange, 'ef-range')}
    <div class="ef-nav"><button class="icon-btn" data-act="ef-back" aria-label="Früherer Zeitraum" ${all || p.from <= d.seit ? 'disabled' : ''}>‹</button>
      <span class="m small">${esc(kfDate(p.from))} – ${esc(kfDate(p.to))}</span>
      <button class="icon-btn" data-act="ef-fwd" aria-label="Späterer Zeitraum" ${all || !efBack ? 'disabled' : ''}>›</button></div>`;
}
const efFoot = (d) => `<p class="footnote">Einmal pro Woche neu gerechnet. Stand ${esc(kfDate(d.updated))}.</p>`;
/** Seite ohne Daten bzw. Aktualisierung beim ersten Öffnen. */
function efStart(name, render) {
  const d = effData();
  if (!efLoading) {
    efLoading = true;   // einmal pro Sitzung, die Datei ändert sich nur wöchentlich
    loadEffizienz().then((ok) => { if (!effData()) efLoading = false; if (ok && currentRoute().name === name) { const y = window.scrollY; render(); window.scrollTo(0, y); } });
  }
  if (!d) app.innerHTML = `<div class="page page-mid">${fsHead(name)}
      <section class="card"><p class="small muted">Noch keine Daten geladen (<code>health/effizienz.json</code> im Daten-Repository).</p></section></div>`;
  return d;
}
function efTabIntoView() {   // Unterreiter am iPhone in den sichtbaren Bereich holen (wie kraft.js)
  const on = app.querySelector('.fs-nav .is-on');
  if (on) on.parentElement.scrollLeft = Math.max(0, on.offsetLeft - on.parentElement.offsetLeft - 60);
}

/* ---------- Punktdiagramm ---------- */
/** pts: [{ x, y, o (Deckkraft), txt }], trend: [[x,y],[x,y]], flip: kleinere Werte oben (Pace), xt: [[x, Text]] */
function efDots(box, { pts, x0v, x1v, xt, fmt, flip = false, trend = null, guide = null, label, hint, unit }) {
  if (!pts.length) { box.innerHTML = '<p class="small muted">In diesem Zeitraum gibt es dazu keine Einheiten.</p>'; return; }
  const W = Math.max(240, box.clientWidth), H = 220, L = 40, yb = H - 34;
  let lo = Math.min(...pts.map((p) => p.y)), hi = Math.max(...pts.map((p) => p.y));
  const pad = Math.max((hi - lo) * 0.1, hi * 0.01); lo = Math.max(0, lo - pad); hi += pad;
  const X = (v) => L + 10 + ((v - x0v) / ((x1v - x0v) || 1)) * (W - L - 20);
  const Y = (v) => { const f = (v - lo) / (hi - lo); return flip ? 10 + f * (yb - 10) : yb - f * (yb - 10); };
  const step = flip ? [5, 10, 15, 30, 60, 120].find((s) => (hi - lo) / s <= 5) || 120 : 0;
  const ticks = flip ? Array.from({ length: Math.floor(hi / step) - Math.ceil(lo / step) + 1 }, (_, i) => (Math.ceil(lo / step) + i) * step) : kfTicks(lo, hi, 4);
  let svg = ticks.map((v) => `<line x1="${L}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" class="kf-grid"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${esc(fmt(v))}</text>`).join('');
  svg += `<text x="0" y="${H - 2}">${esc(unit)}</text>`;
  svg += xt.map(([v, t]) => `<text x="${X(v)}" y="${yb + 16}" text-anchor="middle">${esc(t)}</text>`).join('');
  if (guide != null) svg += `<line x1="${X(guide)}" x2="${X(guide)}" y1="4" y2="${yb}" class="kf-ev"/>`;
  if (trend) svg += `<line x1="${X(trend[0][0])}" y1="${Y(trend[0][1])}" x2="${X(trend[1][0])}" y2="${Y(trend[1][1])}" class="ef-trend"/>`;
  const P = pts.map((p) => ({ ...p, X: X(p.x), Y: Y(p.y) }));
  svg += P.map((p) => `<circle cx="${p.X.toFixed(1)}" cy="${p.Y.toFixed(1)}" r="${P.length > 80 ? 2.6 : 3.8}" class="ef-pt" fill-opacity="${(p.o ?? 1).toFixed(2)}"/>`).join('');
  box.innerHTML = `<svg class="kf-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${svg}<circle class="kf-sel" r="6.5" hidden/></svg>
    <p class="small st-sel" aria-live="polite">${esc(hint)}</p>`;
  const el = box.querySelector('svg'), sel = box.querySelector('.kf-sel'), out = box.querySelector('.st-sel');
  const pick = (e) => {
    const b = el.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top;
    const q = P.reduce((a, p) => { const k = Math.hypot(p.X - px, p.Y - py); return k < a.k ? { k, p } : a; }, { k: Infinity }).p;
    sel.removeAttribute('hidden'); sel.setAttribute('cx', q.X); sel.setAttribute('cy', q.Y);
    out.textContent = q.txt;
  };
  el.addEventListener('pointerdown', pick); el.addEventListener('pointermove', pick);
}
/** Lineare Trendlinie über [{x, y}] (ab 5 Punkten). */
function efTrend(pts) {
  if (pts.length < 5) return null;
  const mx = efMean(pts.map((p) => p.x)), my = efMean(pts.map((p) => p.y));
  const v = pts.reduce((a, p) => a + (p.x - mx) ** 2, 0);
  if (!v) return null;
  const k = pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / v;
  const a = Math.min(...pts.map((p) => p.x)), b = Math.max(...pts.map((p) => p.x));
  return [[a, my + k * (a - mx)], [b, my + k * (b - mx)]];
}
/** Datumsbeschriftung: 3 Stellen innerhalb des Zeitraums. */
const efDateTicks = (a, b) => [0.15, 0.5, 0.85].map((f) => { const t = a + (b - a) * f, k = dayKey(new Date(t)); return [t, b - a > 400 * DAY_MS ? `${ST_MON[Number(k.slice(5, 7)) - 1]} ${k.slice(2, 4)}` : `${k.slice(8)}.${k.slice(5, 7)}.`]; });

/* ---------- Effizienz ---------- */
function renderEffizienz() {
  const d = efStart('effizienz', renderEffizienz);
  if (!d) return;
  const bike = efSport === 'bike';
  const inP = efInPeriod(d).filter((u) => u.s === efSport && (bike ? u.ef : u.p150 || u.hr) != null);
  const nIn = inP.filter((u) => u.drin).length;
  const place = bike ? efPlace || (nIn >= inP.length - nIn ? 'drin' : 'raus') : null;   // ohne Auswahl: wo er in dem Zeitraum mehr gefahren ist
  const us = inP.filter((u) => (!bike || !!u.drin === (place === 'drin')) && (efOnly === 'alle' || u.locker));
  const key = bike ? 'ef' : 'p150';
  const pts = us.filter((u) => u[key] != null).map((u) => ({ x: kfT(u.d), y: u[key], u }));
  const p = efPeriod(d), mid = (kfT(p.from) + kfT(p.to)) / 2;
  const a = pts.filter((q) => q.x < mid).map((q) => q.y), b = pts.filter((q) => q.x >= mid).map((q) => q.y);
  let delta = 'Zu wenige Einheiten für einen Vergleich';
  if (a.length >= 3 && b.length >= 3) {
    const diff = bike ? (efMean(b) / efMean(a) - 1) * 100 : efMean(b) - efMean(a);
    const v = Math.abs(diff) < 0.05 ? '±0' : `${diff > 0 ? '+' : '−'}${stFmt(Math.abs(diff), bike ? 1 : 0)}`;
    delta = `${v} ${bike ? '%' : 's/km'} ggü. vor dem ${kfDate(dayKey(new Date(mid))).slice(0, 6)}`;
  }
  const val = pts.length ? (bike ? stFmt(efMean(pts.map((q) => q.y)), 2) : efPace(efMean(pts.map((q) => q.y)))) : '–';
  const hfs = us.map((u) => u.hf).filter(Boolean);
  app.innerHTML = `<div class="page page-mid page-eff s-${efSport}">
    ${fsHead('effizienz')}
    <div class="ld-ctrl st-ctrl">
      ${efSeg([['bike', 'Rad'], ['run', 'Laufen']], efSport, 'ef-sport')}
      ${efSeg([['locker', 'Nur lockere'], ['alle', 'Alle']], efOnly, 'ef-only')}
      ${bike ? efSeg([['drin', 'Rolle'], ['raus', 'Draußen']], place, 'ef-place') : ''}
      ${efRangeHtml(d)}
    </div>
    <section class="tile ld-detail"><h2 class="card-title">Dieser Zeitraum</h2>
      <div class="kd-stats">
        <div><span class="k">${bike ? 'Watt pro Schlag' : 'Tempo bei 150 bpm'}</span><strong>${val}${bike || !pts.length ? '' : '<small>/km</small>'}</strong><span class="small muted">${esc(delta)}</span></div>
        <div><span class="k">${bike ? 'Fahrten' : 'Läufe'}</span><strong>${us.length}</strong></div>
        <div><span class="k">Ø Puls</span><strong>${hfs.length ? Math.round(efMean(hfs)) : '–'}</strong></div>
      </div>
      ${efOnly === 'alle' ? `<p class="small muted">Mit Intervallen: Mehr harte Einheiten heben ${bike ? 'die Watt pro Schlag' : 'auch das Tempo'}, ohne dass du fitter bist.</p>` : ''}
    </section>
    <div class="ef-grid">
      <section class="tile ld-detail"><h2 class="card-title">${bike ? 'Effizienz im Verlauf' : 'Tempo bei 150 bpm im Verlauf'}</h2><div id="ef-trend"></div></section>
      <section class="tile ld-detail"><h2 class="card-title">${bike ? 'Leistung' : 'Tempo'} je Pulsbereich</h2><div id="ef-hr"></div></section>
    </div>
    <details class="benefit st-info"><summary>Wie das gerechnet wird</summary><ul class="small">
      ${bike ? '<li>Watt pro Schlag = Normalized Power geteilt durch den Durchschnittspuls. Höher ist besser. Nur Fahrten mit Wattmessung.</li>'
    : '<li>Tempo der Zeit mit Puls 145–154, umgerechnet auf 150. Mindestens 2 Minuten in diesem Bereich, ohne Laufband und Trail.</li>'}
      <li>Pulsbereiche: Der Puls folgt der Belastung verzögert, deshalb zählt der Schnitt der letzten 60 Sekunden. Die ersten 5 Minuten fehlen.</li>
      <li>Locker = Art Locker oder Grundlage. Long und Einheiten ohne Art nur ${bike ? 'bis 75 % der FTP' : 'bis Durchschnittspuls 155'}.</li>
      <li>Hitze, Höhenmeter, Kleidung und Müdigkeit verändern den Puls. Einzelne Punkte sagen wenig, die Linie über Wochen mehr.</li></ul></details>
    ${efFoot(d)}
  </div>`;
  const t0 = pts.length ? kfT(p.from) : 0, t1 = kfT(p.to);
  efDots(document.getElementById('ef-trend'), {
    pts: pts.map((q) => ({ ...q, txt: `${kfDate(q.u.d)}: ${bike ? `${stFmt(q.y, 2)} W pro Schlag` : `${efPace(q.y)}/km bei 150 bpm`} · ${q.u.n || ''}` })),
    x0v: t0, x1v: t1, xt: efDateTicks(t0, t1), fmt: bike ? (v) => stFmt(v, 2) : efPace, flip: !bike, trend: efTrend(pts),
    unit: bike ? 'W pro Schlag' : 'min/km, schneller = oben', label: 'Verlauf', hint: 'Punkt antippen für die Einheit.' });
  const span = Math.max(1, t1 - kfT(p.from));
  const hp = us.flatMap((u) => (u.hr || []).filter(([h, v]) => h >= 100 && v > 0).map(([h, v]) => ({ x: h, y: bike ? v : 1000 / v, o: 0.25 + 0.75 * ((kfT(u.d) - kfT(p.from)) / span), txt: `${kfDate(u.d)}: ${bike ? `${Math.round(v)} W` : `${efPace(1000 / v)}/km`} bei ${h - 5}–${h + 4} bpm · ${u.n || ''}` })));
  const hx = hp.map((q) => q.x), h0 = Math.min(...hx), h1 = Math.max(...hx);
  efDots(document.getElementById('ef-hr'), {
    pts: hp, x0v: h0 === h1 ? h0 - 10 : h0, x1v: h0 === h1 ? h1 + 10 : h1, xt: [...new Set(hx)].sort((m, n) => m - n).map((v) => [v, String(v)]),
    fmt: bike ? (v) => stFmt(v) : efPace, flip: !bike, guide: !bike && h0 <= 150 && h1 >= 150 ? 150 : null,
    unit: `${bike ? 'Watt' : 'min/km, schneller = oben'} · unten Puls (bpm)`, label: 'Werte je Pulsbereich', hint: 'Jeder Punkt ist ein Pulsbereich einer Einheit. Ältere sind blasser.' });
  efTabIntoView();
}

/* ---------- Energie ---------- */
function renderEnergie() {
  const d = efStart('energie', renderEnergie);
  if (!d) return;
  const us = efInPeriod(d).filter((u) => u.kcal != null), p = efPeriod(d);
  const sum = (k) => us.reduce((a, u) => a + (u[k] || 0), 0);
  const gone = d.ohne_kcal.filter((k) => k >= p.from && k <= p.to).length;
  const stat = (cls, l, v, unit, sub) => `<div><span class="k">${cls ? `<i class="ef-key ${cls}"></i>` : ''}${l}</span><strong>${v}<small> ${unit}</small></strong><span class="small muted">${sub}</span></div>`;
  const card = (s, title) => {
    const m = d.modell[s], f = s === 'bike' ? (v) => `${stFmt(v)}<small> W</small>` : (v) => `${efPace(1000 / v)}<small>/km</small>`;
    return `<section class="tile ld-detail"><h2 class="card-title">Verbrauch ${title}</h2>
      <div class="kd-stats"><div><span class="k">Schwelle</span><strong>${f(m.thr)}</strong></div><div><span class="k">FatMax</span><strong>${f(m.fatmax)}</strong></div><div><span class="k">KH Schwelle</span><strong>${stFmt(m.kh_thr)}<small> g/h</small></strong></div></div>
      <div id="ef-mod-${s}"></div></section>`;
  };
  app.innerHTML = `<div class="page page-mid page-eff">
    ${fsHead('energie')}
    <div class="ld-ctrl st-ctrl">${efRangeHtml(d)}</div>
    <section class="tile ld-detail"><h2 class="card-title">Rad und Laufen, geschätzt</h2>
      <div class="kd-stats">
        ${stat('', 'Gesamt', stFmt(sum('kcal')), '', `kcal · ${us.length} Einheiten`)}
        ${stat('is-kh', 'Kohlenhydrate', stFmt(sum('kh') / 1000, 1), 'kg', `${stFmt(sum('kh_lo') / 1000, 1)}–${stFmt(sum('kh_hi') / 1000, 1)} kg`)}
        ${stat('is-fett', 'Fett', stFmt(sum('fett') / 1000, 1), 'kg', `${stFmt(sum('fett') * 9)} kcal`)}
      </div>
      <div id="ef-bars"></div>
      <p class="small muted">Ohne Schwimmen und Gym${gone ? `, dazu ${gone === 1 ? 'fehlt 1 Einheit' : `fehlen ${gone} Einheiten`} ohne Wattmessung` : ''}.</p>
    </section>
    <div class="ef-grid">${card('bike', 'Rad')}${card('run', 'Laufen')}</div>
    <details class="benefit st-info"><summary>Wie das gerechnet wird</summary><ul class="small">
      <li>Alles hier ist eine Schätzung, kein Messwert. Genau misst das nur eine Atemgasmessung.</li>
      <li>FatMax (gestrichelte Linie) ist die Belastung mit der höchsten Fettverbrennung. KH Schwelle = Kohlenhydrate pro Stunde an der Schwelle.</li>
      <li>Die helle Fläche zeigt, wie stark sich Sportler unterscheiden (eine Standardabweichung der Studie).</li>
      ${(d.modell.quellen || []).map((q) => `<li>${esc(q)}</li>`).join('')}
      <li>Gewicht ${stFmt(d.modell.kg, 1)} kg (${esc(kfDate(d.modell.kg_datum))}). Schwellen: ${esc(d.modell.bike.src)}.</li></ul></details>
    ${efFoot(d)}
  </div>`;
  efBars(document.getElementById('ef-bars'), us, p);
  efCurve(document.getElementById('ef-mod-bike'), d.modell.bike, 'bike');
  efCurve(document.getElementById('ef-mod-run'), d.modell.run, 'run');
  efTabIntoView();
}
/** Gestapelte Balken pro Woche (bis 3 Monate) bzw. Monat, in kcal. */
function efBars(box, us, p) {
  const group = efRange === '1m' || efRange === '3m' ? 'week' : 'month';
  const keys = [];
  for (let t = parseDay(p.from); dayKey(t) <= p.to; t = addDays(t, 1)) { const k = stGroupKey(dayKey(t), group); if (keys[keys.length - 1] !== k) keys.push(k); }
  const sums = new Map(keys.map((k) => [k, { kh: 0, fett: 0, kcal: 0, g: 0, f: 0, n: 0 }]));
  for (const u of us) { const s = sums.get(stGroupKey(u.d, group)); if (!s) continue; s.kcal += u.kcal; s.kh += u.kh * 4; s.fett += u.fett * 9; s.g += u.kh; s.f += u.fett; s.n += 1; }
  const W = Math.max(240, box.clientWidth), H = 210, L = 46, yb = H - 22;
  const hi = Math.max(1, ...[...sums.values()].map((s) => s.kh + s.fett)) * 1.05;
  const Y = (v) => yb - (v / hi) * (yb - 10), cw = (W - L) / keys.length, bw = Math.min(40, cw * 0.72);
  let svg = kfTicks(0, hi, 3).map((v) => `<line x1="${L}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" class="kf-grid"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${stFmt(v)}</text>`).join('');
  const every = Math.ceil(keys.length / Math.max(2, Math.floor((W - L) / 52)));
  svg += '<rect class="kf-col" y="0" hidden/>';
  keys.forEach((k, i) => {
    const s = sums.get(k), X = L + i * cw + (cw - bw) / 2;
    svg += `<rect x="${X}" y="${Y(s.kh)}" width="${bw}" height="${Math.max(0, yb - Y(s.kh))}" class="ef-kh"/><rect x="${X}" y="${Y(s.kh + s.fett)}" width="${bw}" height="${Math.max(0, Y(s.kh) - Y(s.kh + s.fett) - 1)}" class="ef-fett"/>`;
    if (i % every === 0) svg += `<text x="${X + bw / 2}" y="${H - 5}" text-anchor="middle">${group === 'week' ? `${k.slice(8)}.${k.slice(5, 7)}.` : `${ST_MON[Number(k.slice(5, 7)) - 1]}${efRange === 'all' ? ` ${k.slice(2, 4)}` : ''}`}</text>`;
  });
  box.innerHTML = `<svg class="kf-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Energie pro ${group === 'week' ? 'Woche' : 'Monat'} in kcal">${svg}</svg>
    <p class="small st-sel" aria-live="polite">kcal pro ${group === 'week' ? 'Woche (Montag)' : 'Monat'}. Balken antippen für die Werte.</p>`;
  const el = box.querySelector('svg'), mark = box.querySelector('.kf-col'), out = box.querySelector('.st-sel');
  const pick = (e) => {
    const i = Math.max(0, Math.min(keys.length - 1, Math.floor((e.clientX - el.getBoundingClientRect().left - L) / cw))), s = sums.get(keys[i]);
    mark.removeAttribute('hidden'); mark.setAttribute('x', L + i * cw); mark.setAttribute('width', cw); mark.setAttribute('height', yb);
    out.textContent = `${group === 'week' ? `Woche ab ${kfDate(keys[i])}` : `${ST_MON[Number(keys[i].slice(5, 7)) - 1]} ${keys[i].slice(0, 4)}`}: ${stFmt(s.kcal)} kcal · ${stFmt(s.g)} g Kohlenhydrate · ${stFmt(s.f)} g Fett · ${s.n} ${s.n === 1 ? 'Einheit' : 'Einheiten'}`;
  };
  el.addEventListener('pointerdown', pick); el.addEventListener('pointermove', pick);
}
/** Verbrauchskurve: pts = [[W bzw. m/s, KH g/h, Fett g/h, KH wenig, KH viel]] */
function efCurve(box, m, s) {
  const pts = m.pts, W = Math.max(240, box.clientWidth), H = 220, L = 34, yb = H - 22;
  const a = pts[0][0], b = pts[pts.length - 1][0], hi = Math.max(...pts.map((q) => q[4])) * 1.05;
  const X = (v) => L + ((v - a) / (b - a)) * (W - L - 6), Y = (v) => yb - (v / hi) * (yb - 14);
  const name = (v) => (s === 'bike' ? `${Math.round(v)} W` : `${efPace(1000 / v)}/km`);
  const xt = s === 'bike' ? kfTicks(a, b, 5).map((v) => [v, stFmt(v)]) : [420, 300, 240, 210].map((q) => [1000 / q, efPace(q)]).filter(([v]) => v >= a && v <= b);
  let svg = kfTicks(0, hi, 3).map((v) => `<line x1="${L}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" class="kf-grid"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${stFmt(v)}</text>`).join('');
  svg += xt.map(([v, t]) => `<text x="${X(v)}" y="${H - 4}" text-anchor="middle">${t}</text>`).join('');
  svg += `<polygon class="ef-band" points="${pts.map((q) => `${X(q[0])},${Y(q[4])}`).concat([...pts].reverse().map((q) => `${X(q[0])},${Y(q[3])}`)).join(' ')}"/>`;
  svg += `<line x1="${X(m.fatmax)}" x2="${X(m.fatmax)}" y1="8" y2="${yb}" class="kf-ev"/>`;
  for (const [i, c] of [[1, 'is-kh'], [2, 'is-fett']]) svg += `<polyline class="ef-line ${c}" points="${pts.map((q) => `${X(q[0]).toFixed(1)},${Y(q[i]).toFixed(1)}`).join(' ')}"/>`;
  svg += `<line class="ef-cur" y1="8" y2="${yb}" hidden/>`;
  box.innerHTML = `<svg class="kf-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Kohlenhydrate und Fett in Gramm pro Stunde">${svg}</svg>
    <div class="ld-legend"><span><i class="ef-key is-kh"></i>Kohlenhydrate</span><span><i class="ef-key is-fett"></i>Fett, g pro Stunde</span></div>
    <p class="small st-sel" aria-live="polite">Kurve antippen für ${s === 'bike' ? 'eine Leistung' : 'ein Tempo'}.</p>`;
  const el = box.querySelector('svg'), cur = box.querySelector('.ef-cur'), out = box.querySelector('.st-sel');
  const pick = (e) => {
    const px = e.clientX - el.getBoundingClientRect().left, q = pts.reduce((o, r) => (Math.abs(X(r[0]) - px) < Math.abs(X(o[0]) - px) ? r : o));
    cur.removeAttribute('hidden'); cur.setAttribute('x1', X(q[0])); cur.setAttribute('x2', X(q[0]));
    out.textContent = `${name(q[0])}: ${q[1]} g/h Kohlenhydrate${q[3] !== q[4] ? ` (${q[3]}–${q[4]})` : ''} · ${q[2]} g/h Fett`;
  };
  el.addEventListener('pointerdown', pick); el.addEventListener('pointermove', pick);
}

function handleEffAction(act, el) {
  const v = el.dataset.v;
  if (act === 'ef-sport') efSport = v;
  else if (act === 'ef-range') { efRange = v; efBack = 0; }
  else if (act === 'ef-back') efBack += 1;
  else if (act === 'ef-fwd') efBack = Math.max(0, efBack - 1);
  else if (act === 'ef-only') efOnly = v;
  else if (act === 'ef-place') efPlace = v;
  else return;
  efRedraw();
}
function efRedraw() {
  const n = currentRoute().name, y = window.scrollY;
  if (n === 'effizienz') renderEffizienz(); else if (n === 'energie') renderEnergie(); else return;
  window.scrollTo(0, y);
}
/* Drehen am iPad: Diagramme sind in echter Breite gebaut (wie kraft.js) */
let efWidth = window.innerWidth, efTimer = null;
window.addEventListener('resize', () => {
  if (window.innerWidth === efWidth) return;
  efWidth = window.innerWidth;
  clearTimeout(efTimer);
  efTimer = setTimeout(efRedraw, 150);
});
