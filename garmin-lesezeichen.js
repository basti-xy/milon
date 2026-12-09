/* Milon → Garmin Connect: Lesezeichen (Bookmarklet) für eigene Schwimm-Sets (v78).
   Läuft nur auf connect.garmin.com im eingeloggten Browser – mit derselben Schnittstelle (/gc-api/workout-service), die Garmins
   eigener Workout-Editor benutzt. Kein Passwort, kein Token, nichts verlässt die Seite außer zu Garmin.
   Milon (#/garmin) macht aus dieser Datei den „javascript:“-Link und kopiert die Sets (app-daten health/garmin-schwimmen.json).
   Ablauf: Sets einfügen → Garmin-IDs aus /workout-service/workout/types → vorhandene Milon-Workouts suchen („Milon <uid> #<hash>“
   in der Beschreibung) → gleich: nichts tun · geändert: altes löschen, neu anlegen · neu: anlegen; danach am Tag einplanen.
   Künftige Milon-Workouts, deren Set es nicht mehr gibt, werden gelöscht. Vergangene bleiben.
   Milon lässt diesen Kopf-Kommentar für den Link weg; im Code nur Block-Kommentare verwenden. */
(function () {
  if (location.hostname !== 'connect.garmin.com') { alert('Milon: Bitte zuerst connect.garmin.com öffnen und anmelden, dann das Lesezeichen antippen.'); return; }
  var old = document.getElementById('milon-garmin');
  if (old) old.remove();
  var box = document.createElement('div');
  box.id = 'milon-garmin';
  box.style.cssText = 'position:fixed;z-index:2147483647;inset:auto 12px 12px 12px;max-width:560px;margin:0 auto;max-height:85vh;overflow:auto;background:#f7f4ee;color:#1e1c19;border:1px solid #d6cfc2;border-radius:14px;padding:14px;font:15px/1.4 -apple-system,system-ui,sans-serif;box-shadow:0 4px 30px rgba(0,0,0,.25)';
  box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><strong>Milon → Garmin: Schwimm-Sets</strong><button data-x="close" style="border:0;background:none;font-size:22px;cursor:pointer">×</button></div>'
    + '<p style="margin:6px 0">In Milon „Sets kopieren“ tippen, dann hier einfügen.</p>'
    + '<textarea data-x="in" rows="3" placeholder="Hier einfügen" style="width:100%;box-sizing:border-box;font:12px monospace;border:1px solid #d6cfc2;border-radius:8px;padding:6px"></textarea>'
    + '<div style="display:flex;gap:8px;margin:8px 0;flex-wrap:wrap"><button data-x="paste" style="' + btn() + '">Aus Zwischenablage</button><button data-x="go" style="' + btn() + '">Auf die Uhr</button></div>'
    + '<div data-x="list"></div><pre data-x="log" style="white-space:pre-wrap;font:12px/1.4 monospace;margin:8px 0 0"></pre>';
  document.body.appendChild(box);
  function btn() { return 'border:1.5px solid #1e1c19;background:none;border-radius:999px;padding:8px 14px;font:inherit;cursor:pointer;min-height:40px'; }
  function $(k) { return box.querySelector('[data-x="' + k + '"]'); }
  function log(t) { $('log').textContent += t + '\n'; }
  var csrf = (document.querySelector('meta[name="csrf-token"]') || {}).content;

  function api(method, path, body) {
    return fetch('/gc-api/' + path, {
      method: method, credentials: 'include',
      headers: Object.assign({ 'connect-csrf-token': csrf || '', Accept: 'application/json' }, body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined,
    }).then(function (r) {
      return r.text().then(function (t) {
        if (!r.ok) throw new Error(method + ' ' + path.split('?')[0] + ' → ' + r.status + (t ? ': ' + t.slice(0, 300) : ''));
        try { return t ? JSON.parse(t) : null; } catch (e) { return t; }
      });
    });
  }

  /* Garmin-IDs aus /workout/types: jedes Objekt mit „xyzId“ + „xyzKey“ → map.xyz[key] = Objekt. Rückfall: feste Werte. */
  var FALLBACK = {
    sportType: { swimming: { sportTypeId: 4, sportTypeKey: 'swimming', displayOrder: 3 } },
    stepType: { warmup: 1, cooldown: 2, interval: 3, recovery: 4, rest: 5, repeat: 6 },
    conditionType: { 'lap.button': 1, time: 2, distance: 3, iterations: 7, 'fixed.rest': 8 },
    workoutTargetType: { 'no.target': 1 },
    strokeType: { any_stroke: 1, backstroke: 2, breaststroke: 3, drill: 4, fly: 5, free: 6, individual_medley: 7 },
    equipmentType: { fins: 1, kickboard: 2, paddles: 3, pull_buoy: 4, snorkel: 5 },
  };
  var types = {};
  function scan(o) {
    if (Array.isArray(o)) { o.forEach(scan); return; }
    if (!o || typeof o !== 'object') return;
    Object.keys(o).forEach(function (k) {
      var m = /^(.*)Key$/.exec(k);
      if (m && typeof o[k] === 'string' && (m[1] + 'Id') in o) (types[m[1]] = types[m[1]] || {})[o[k]] = o;
      else if (o[k] && typeof o[k] === 'object') scan(o[k]);
    });
  }
  function T(kind, key) {
    if (key == null) return null;
    var hit = types[kind] && types[kind][key];
    if (hit) { var c = {}; c[kind + 'Id'] = hit[kind + 'Id']; c[kind + 'Key'] = key; if ('displayOrder' in hit) c.displayOrder = hit.displayOrder; if ('displayable' in hit) c.displayable = hit.displayable; return c; }
    var f = FALLBACK[kind] && FALLBACK[kind][key];
    if (f == null) return null;
    if (typeof f === 'object') return f;
    var o = {}; o[kind + 'Id'] = f; o[kind + 'Key'] = key; return o;
  }
  function step(s) {
    var o = { type: s.type, stepOrder: s.stepOrder, stepType: T('stepType', s.stepTypeKey), endCondition: T('conditionType', s.conditionTypeKey), endConditionValue: s.endConditionValue == null ? null : s.endConditionValue };
    if (s.type === 'RepeatGroupDTO') {
      o.numberOfIterations = s.numberOfIterations; o.smartRepeat = false; o.workoutSteps = s.workoutSteps.map(step);
      return o;
    }
    o.targetType = T('workoutTargetType', 'no.target');
    if (s.strokeTypeKey) o.strokeType = T('strokeType', s.strokeTypeKey);
    if (s.equipmentTypeKey) o.equipmentType = T('equipmentType', s.equipmentTypeKey);
    if (s.description) o.description = s.description;
    return o;
  }
  function workout(w) {
    var sport = T('sportType', 'swimming');
    return {
      workoutName: w.workoutName, description: w.description, sportType: sport,
      poolLength: w.poolLength, poolLengthUnit: { unitId: 1, unitKey: 'meter', factor: 100 },
      estimatedDurationInSecs: w.estimatedDurationInSecs, estimatedDistanceInMeters: w.estimatedDistanceInMeters,
      workoutSegments: w.workoutSegments.map(function (g) { return { segmentOrder: g.segmentOrder, sportType: sport, workoutSteps: g.workoutSteps.map(step) }; }),
    };
  }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  var TAG = /Milon (swim:(\d{4}-\d{2}-\d{2})-\d+) #(\w+)/;

  async function run() {
    $('log').textContent = '';
    var data;
    try { data = JSON.parse($('in').value.trim()); } catch (e) { log('Das ist kein Text aus Milon („Sets kopieren“).'); return; }
    var sets = (data.sets || []).filter(function (s) { return s.date >= today(); });
    if (!csrf) { log('Garmin-Seite nicht vollständig geladen (kein Sicherheits-Token). Seite neu laden, anmelden, nochmal antippen.'); return; }
    try {
      scan(await api('GET', 'workout-service/workout/types'));
    } catch (e) { log('Hinweis: Garmin-Typen nicht lesbar, nehme feste Werte (' + e.message + ')'); }
    var mine = {};
    try {
      var list = await api('GET', 'workout-service/workouts?start=0&limit=999&myWorkoutsOnly=true&sharedWorkoutsOnly=false');
      list = Array.isArray(list) ? list : (list && list.workouts) || [];
      for (var i = 0; i < list.length; i++) {
        var w = list[i];
        if (!/^(Mo|Di|Mi|Do|Fr|Sa|So) \d\d\.\d\d\. /.test(w.workoutName || '')) continue;
        var desc = w.description;
        if (desc == null) { try { desc = (await api('GET', 'workout-service/workout/' + w.workoutId)).description; } catch (e) { desc = ''; } }
        var m = TAG.exec(desc || '');
        if (m) (mine[m[1]] = mine[m[1]] || []).push({ id: w.workoutId, date: m[2], hash: m[3] });
      }
    } catch (e) { log('Workouts nicht lesbar: ' + e.message); return; }
    var n = { neu: 0, ersetzt: 0, gleich: 0, entfernt: 0, fehler: 0 };
    for (var j = 0; j < sets.length; j++) {
      var s = sets[j];
      var have = mine[s.uid] || [];
      delete mine[s.uid];
      var name = s.workout.workoutName;
      try {
        if (have.length === 1 && have[0].hash === s.hash) { n.gleich++; log('= ' + name); continue; }
        for (var k = 0; k < have.length; k++) await api('DELETE', 'workout-service/workout/' + have[k].id);
        var made = await api('POST', 'workout-service/workout', workout(s.workout));
        await api('POST', 'workout-service/schedule/' + made.workoutId, { date: s.date });
        if (have.length) { n.ersetzt++; log('↻ ' + name + ' (geändert, ersetzt)'); } else { n.neu++; log('+ ' + name); }
        if (!s.ok) log('  Achtung: Meter passen nicht zur Kopfzeile – Set in Milon prüfen.');
      } catch (e) { n.fehler++; log('✗ ' + name + ': ' + e.message); }
    }
    var t = today();
    for (var uid in mine) {
      for (var q = 0; q < mine[uid].length; q++) {
        var x = mine[uid][q];
        if (x.date < t) continue;
        try { await api('DELETE', 'workout-service/workout/' + x.id); n.entfernt++; log('− ' + uid + ' (Set gibt es nicht mehr)'); } catch (e) { n.fehler++; log('✗ Löschen ' + uid + ': ' + e.message); }
      }
    }
    log('\nFertig: ' + n.neu + ' neu, ' + n.ersetzt + ' ersetzt, ' + n.gleich + ' unverändert' + (n.entfernt ? ', ' + n.entfernt + ' entfernt' : '') + (n.fehler ? ', ' + n.fehler + ' Fehler (Text an Claude schicken)' : '') + '.');
    if (!n.fehler) log('Die Uhr holt die Workouts beim nächsten Abgleich mit dem Handy (Garmin Connect App öffnen).');
  }

  box.addEventListener('click', function (e) {
    var x = e.target.getAttribute && e.target.getAttribute('data-x');
    if (x === 'close') box.remove();
    if (x === 'go') run().catch(function (err) { log('Fehler: ' + err.message); });
    if (x === 'paste' && navigator.clipboard && navigator.clipboard.readText) {
      navigator.clipboard.readText().then(function (t) { $('in').value = t; }).catch(function () { log('Zwischenablage nicht lesbar – bitte von Hand einfügen.'); });
    }
  });
})();
