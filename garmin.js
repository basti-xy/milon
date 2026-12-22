/* Schwimm-Sets auf die Garmin-Uhr (v78, Wunsch des Nutzers 09.12.2026) – Seite #/garmin.
   Garmin hat für Privatleute keine Schnittstelle zum Schreiben. Deshalb: app-daten wandelt die eigenen Schwimm-Sets in Garmin-Workouts
   um (training/garmin_workout.py → health/garmin-schwimmen.json, läuft mit den Tagesdaten), Milon kopiert sie, und ein Lesezeichen
   auf connect.garmin.com (garmin-lesezeichen.js) legt sie im eingeloggten Browser an und plant sie ein. Die Uhr holt sie über das Handy.
   Daten und Link werden beim Öffnen der Seite vorab geladen: Safari erlaubt Kopieren nur direkt im Tippen, nicht nach einem Abruf. */
const GARMIN_PATH = 'health/garmin-schwimmen.json';
const GARMIN_KEY = 'milon.garmin.sets.v1';
let garminBookmarklet = '';

async function garminLoad() {
  const c = GHSync.getConfig();
  if (c && navigator.onLine !== false) {
    try {
      const r = await GHSync.readFile(c, GARMIN_PATH);
      if (r?.data?.sets) store.set(GARMIN_KEY, r.data);
    } catch { /* offline – letzter Stand */ }
  }
  if (!garminBookmarklet) {
    try {
      const src = await (await fetch('garmin-lesezeichen.js?v=79', { cache: 'no-store' })).text();
      garminBookmarklet = `javascript:${encodeURIComponent(src.replace(/^\/\*[\s\S]*?\*\/\s*/, '').replace(/\n\s+/g, '\n'))}`;
    } catch { /* offline */ }
  }
}
function garminSets() {
  const d = store.get(GARMIN_KEY, null);
  const t = dayKey(new Date());
  return { data: d, sets: (d?.sets || []).filter((s) => s.date >= t) };
}
/** Kachel in Training. */
function garminTileHtml() {
  return mehrTile('#/garmin', 'watch', 'Schwimm-Sets auf die Uhr', 'über Garmin Connect', { cls: 'c-swim' });
}
/** Link aus dem aufgeklappten Schwimm-Set in Heute. */
function garminLinkHtml() { return '<a class="small" href="#/garmin">Auf die Garmin-Uhr ›</a>'; }

function renderGarmin() {
  const draw = () => {
    if (currentRoute().name !== 'garmin') return;
    const { data, sets } = garminSets();
    const rows = sets.map((s) => `<div class="h-row"><div class="h-row-main"><div class="h-row-title">${esc(s.workout.workoutName)}</div>
      <div class="h-row-sub">${esc([`${fmtNum(s.meter, 0)} m`, `${s.workout.poolLength} m Bahn`, s.optional ? 'optional' : ''].filter(Boolean).join(' · '))}</div>
      ${s.ok ? '' : `<div class="h-row-ist bad">Bitte prüfen: Schritte ergeben ${fmtNum(s.meter, 0)} m, das Set ${fmtNum(s.meter_set, 0)} m.</div>`}</div></div>`).join('');
    app.innerHTML = `<div class="page page-mid page-garmin">
      ${topbar({ backHref: '#/mehr', title: 'Schwimm-Sets auf die Uhr' })}
      <section class="tile"><div class="h-todo-head"><span class="k">Sets ab heute</span>${data?.updated ? `<span class="small muted">Stand ${esc(new Date(data.updated).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }))}</span>` : ''}</div>
        ${rows || '<p class="small muted">Keine eigenen Schwimm-Sets ab heute.</p>'}
        <div class="gc-pad gc-btns"><button class="btn" data-act="gc-copy" ${sets.length ? '' : 'disabled'}>Sets kopieren</button></div>
      </section>
      <section class="tile">
        <div class="h-todo-head"><span class="k">So geht’s</span></div>
        <div class="gc-pad">
        <ol class="small">
          <li>„Sets kopieren“ tippen.</li>
          <li>connect.garmin.com öffnen (angemeldet) und das Lesezeichen „Milon → Garmin“ antippen.</li>
          <li>Im Fenster „Aus Zwischenablage“ (oder einfügen), dann „Auf die Uhr“.</li>
          <li>Garmin Connect App am Handy öffnen – die Uhr holt die Workouts beim Abgleich.</li>
        </ol>
        <p class="small muted">Geänderte Sets werden ersetzt, gestrichene gelöscht, unveränderte bleiben. Aufgebaut wie die Workouts von Pushing Limits:
          nach jedem Block eine feste Pause (P:xx aus dem Set, sonst 30 s). Als Übung (Drill, weiter per Rundentaste) laufen Beine, Brett, Sculling,
          Tauchen und einarmig – auch im Wechsel mit Kraul, weil die Uhr am ruhenden Arm nichts erfasst; Abschlag und Faust laufen als Kraul. Kein Zieltempo, das Tempo steht nur im Text.</p>
        </div>
      </section>
      <section class="tile">
        <div class="h-todo-head"><span class="k">Lesezeichen einrichten (einmal)</span></div>
        <div class="gc-pad">
        <p class="small">iPad/iPhone (Safari): irgendeine Seite als Lesezeichen sichern, Namen „Milon → Garmin“, dann „Lesezeichen kopieren“ tippen und beim
          Bearbeiten die Adresse durch den kopierten Text ersetzen.</p>
        <div class="gc-btns"><button class="btn" data-act="gc-bm" ${garminBookmarklet ? '' : 'disabled'}>Lesezeichen kopieren</button></div>
        <p class="small">Am PC (Chrome, Edge): diesen Link in die Lesezeichenleiste ziehen:
          ${garminBookmarklet ? `<a class="btn btn-sm" href="${esc(garminBookmarklet)}" onclick="return false">Milon → Garmin</a>` : '<span class="muted">lädt …</span>'}</p>
        <p class="small muted">Das Lesezeichen läuft nur auf connect.garmin.com in deinem angemeldeten Browser und spricht nur mit Garmin.
          Garmin hat dafür keine offizielle Schnittstelle: baut Garmin die Website um, kann es ausfallen.</p>
        </div>
      </section>
    </div>`;
  };
  draw();
  garminLoad().then(draw);
}

function garminCopy(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text).then(() => true, () => garminCopyOld(text));
  return Promise.resolve(garminCopyOld(text));
}
function garminCopyOld(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

function handleGarminAction(act) {
  if (act === 'gc-copy') {
    const { sets } = garminSets();
    garminCopy(JSON.stringify({ app: 'milon-garmin', version: 1, sets })).then((ok) => toast(ok ? `${sets.length} Sets kopiert.` : 'Kopieren ging nicht.'));
    return true;
  }
  if (act === 'gc-bm') {
    garminCopy(garminBookmarklet).then((ok) => toast(ok ? 'Lesezeichen kopiert.' : 'Kopieren ging nicht.'));
    return true;
  }
  return false;
}
