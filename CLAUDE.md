# Milon – Hinweise für die Entwicklung

Öffentliches Repo `basti-xy/milon` (lokaler Ordner hieß früher `dehn-app`), GitHub Pages: https://basti-xy.github.io/milon/
**Hier liegt nur Code. Nichts Persönliches** (Übungsnamen, Trainingsdaten, Wettkämpfe, Werte, Namen, E-Mail) –
alles Inhaltliche liegt im privaten Repo `app-daten`. Vor jedem Push öffentliche Dateien auf persönliche Begriffe prüfen.

## Regeln
- Vanilla JS, kein Framework, kein Build. Offline-fähig.
- Mobile first (iPhone/iPad, Safe Areas), auch Tablet/Laptop. Offline-fähig (sw.js, Network-first).
- Nach jeder Änderung `?v=…` in `index.html` und `CACHE` in `sw.js` hochzählen; neue Dateien in `ASSETS` von `sw.js`.
- localStorage-Schlüssel heißen `milon.*`. Die alten `dehnapp.*` werden in `app.js` (`migrateStorageKeys`) beim Start
  einmalig kopiert und bleiben vorerst als Rückfall stehen; Ansage-Cache `dehn-ansagen-v1` → `milon-ansagen-v1` (`migrateVoiceCache`).
  Schlüssel **nur mit Migration** umbenennen. Dateinamen in app-daten (`dehn.json`, `dehn-routines.json`, `dehn-audio/`, `gym.json` …)
  **nie umbenennen** – sonst gehen Daten verloren (ältere Geräte würden die alte Datei neu anlegen). Gemeinsamer Token-Schlüssel aller eigenen Apps: `ghsync.config.v1`.
- Lokal testen: `py -m http.server 8010` im Ordner. Echte Daten zum Testen nur nach `.local/` kopieren (gitignored) und danach löschen.
- Kleine Commits, README aktualisieren. Commits laufen unter der GitHub-noreply-Adresse (lokale git config).

## Design (Entwurf „D“, Druck-Look – ersetzt das frühere dunkle Design)
Vorlage: `app-daten/milon-design/D-iPhone.html` und `D-iPad.html` (privat, enthält Beispielwerte – nie hierher kopieren).
- Farben nur über CSS-Variablen in `styles.css`: Papier `--paper` #eeeae1, Kachel `--tile` #f7f4ee, Rand `--line` #d6cfc2,
  Haarlinie `--hair` #e2dbcf, Tinte `--ink` #1e1c19, Text 2 `--text-2` #625c53, Text 3 `--text-3` #8f877b (nur Linien/Symbole –
  für kleinen Text zu wenig Kontrast), gut `--good` #4e7a45, schlecht `--bad` #a9443a.
- Sportarten gedämpft: Schwimmen `--sport-swim` #3d6e8f, Rad `--sport-bike` #4e7a45, Laufen `--sport-run` #a9443a,
  Gym/Kraft `--sport-strength` #6a5a8c, Dehnen `--sport-stretch` #2f7f78, Wettkampf `--sport-race` #a57a1e (als Text `--race-text` #8a6516).
  Punkte: `.sdot.s-<sport>`, in Leisten `.dots i.s-<sport>` (Klasse `o` = Ring/offen). Text-Kontrast ≥ 4,5 : 1 auf `--tile` prüfen.
- Schriften selbst gehostet (`fonts/`, in `sw.js` ASSETS): Newsreader (Überschriften, große Zahlen, `lining-nums tabular-nums`),
  IBM Plex Sans (Text; Labels `.k` in Kapitälchen-Stil, 10,5 px, Sperrung .12em), IBM Plex Mono (kleine Zahlen). Kein Google-Fonts-CDN.
- Kacheln Radius 14 px, 1 px Rand, keine Schatten, keine Verläufe, kein Blur, kein Leuchten, keine Emojis.
  Papierkörnung: kleine gekachelte SVG-Rauschfläche in `body::before` (auf dem iPad auf Performance achten, sonst PNG).
- Alle Knöpfe gleich: Umriss 1,5 px Tinte, Pille, ≥ 44 px hoch – nichts gefüllt Schwarzes, nichts sticht heraus.
  Navigation: schwarze Pille unten mittig (Heute · Training · Werte), Einstellungen über das Zahnrad oben rechts.
- Sport-Punkte mit Symbol (Wellen, Rad, Schuh, Hantel, Figur, Fahne) als CSS-Maske (`--ico` je `.s-<sport>` in `styles.css`):
  gefüllter Kreis = erledigt, Ring (`o`) = offen/geplant. Wochen-Routine eigener Punkt `.s-weekly` (`--sport-weekly`, `weeklyDot()` in `heute.js`). Gilt für `.sdot`, `.tw-dot`, `.dots i`, `.h-leg i`.
- Dunkel: `body.is-dark` überschreibt die Variablen (echtes Schwarz, Sportfarben aufgehellt). Zwei **unabhängige** Einstellungen
  (Wunsch des Nutzers – App kann hell bleiben, während das Erfassen schwarz ist): `captureDark` für Erfassen (Dehn-Player,
  Gym erfassen/bearbeiten, Abschluss-Seiten; Mond/Sonne-Knopf `themeBtnHtml()` dort und in den Einstellungen) und `appTheme`
  (`light` | `dark` | `auto` = wie das Gerät) für alle übrigen Seiten. Logik in `applyTheme()` (`app.js`).
- Diagramme selbst als SVG: dünne Tintenlinien (1,3 px, `vector-effect: non-scaling-stroke`), Garmin-Schätzwerte grau, „G“-Kästchen.
- Layout: iPhone (ab 375 px) eine Spalte, ab 768 px 2 Spalten, ab 1180 px (iPad 13″ quer) 4 Spalten. Testen bei 390 × 844,
  820 × 1180, 1376 × 1032. Safe Areas beachten.
- Tagesdaten aus `health/daily.json` / `history.json` über `GHSync.readFile`, Cache `milon.health.cache.v1` / `milon.health.history.v1`.
  Garmin-Schätzwerte (Body Battery, Stress, Schlafscore, HRV-Normalbereich) immer als „von Garmin berechnet“ kennzeichnen.

## Aufbau
`app.js` (Router, Navigation, Dehnen, Player, Ansagen, Trainingswoche, Einstellungen, Sync, Backup) ·
`belastung.js` (Kachel Belastung und `#/belastung`: Fitness/Ermüdung/Form aus `daily.json → load` und `history.json → load`; berechnet aus Watt, Pace und Puls, daher kein „G“; Zielkorridor als grünes Band aus `history.json → load.corr_lo/corr_hi` und `daily.json → load.corridor` – die Werte nur in app-daten; Diagramme mit HTML-Achsenbeschriftung, weil Text im gestreckten SVG verzerrt) ·
`heute.js` (Heute: auf dem iPad zwei unabhängige Spalten `.h-col-a`/`.h-col-b`, auf dem iPhone eine Spalte mit fester Reihenfolge per `order`; eigene Schwimm-Sets seit v70 zum Aufklappen über `swimSetHtml` aus `daily.json → planned[].swim_set` – ersetzen in ihrer Woche das Schwimmen aus Pushing Limits, Regel in app-daten `training/schwimm_plan.py`; Karte „Diese Woche“ ist ein Link auf `#/woche` (`renderWoche`, Daten aus `unitsWeekBuild`: laufende Woche aus `daily.json → week.days` inkl. noch geplanter Einheiten, ältere aus `weekly.json → units`, dazu Gym und Dehnen aus Milon, blätterbar), Auswertung, Körper-Details, Training, „Garmin & Plan jetzt abrufen“ per `workflow_dispatch` des Workflows `taeglich.yml` – Token braucht dafür Actions: Read and write; seit v57 startet `autoRefreshFirstOpen` diesen Abruf einmal am Tag beim ersten Öffnen, wenn `daily.json → data_date` nicht heute ist und heute noch kein Lauf existiert – Grund: GitHub startet geplante Läufe seit 21.11.2026 oft Stunden zu spät, `workflow_dispatch` sofort) · `gym.js` (Gym; offene Gym-Tage seit v69 über `isGymDay`/`gymCalDay` in `heute.js`: Gym-Termine aus dem Kalender „Sport“ in `daily.json → week.days[].gym` – `week.gym_kalender` true –, sonst die festen Gym-Tage; gleiche Regel in app-daten `push_send.py`) · `push.js` (Mitteilungen + Zahl am App-Icon: zählt offene Gym- und Dehn-Einheiten wie `todoHtml`, ohne Plan – Wunsch des Nutzers; Abo je Gerät in `push/abos.json`, Versand durch die Action „Tagesdaten“ mit `training/push_send.py`, dort dieselbe Zählung in Python → bei Änderungen an Streak/Gym-Regeln beide anpassen. Öffentlicher VAPID-Schlüssel steht im Code, der private nur als Secret) · `einheit.js` (Einheit erfassen: Fenster mit Kohlenhydraten (Knöpfe +1 / +½ Scoop Carb-Mix mit Natrium, Gummibärchen × 0,77), Getränk, Verträglichkeit, „Wie lief’s?“, Gefühl (v71, 5 Stufen wie auf der Garmin-Uhr) und Belastungsempfinden – beide aus der Uhr-Selbsteinschätzung vorbelegt (`unitUhr`: `daily.json → done[].uhr` / `weekly.json → units[].uhr`, gestrichelt = Vorschlag, gespeichert wird nur Angetipptes); Knöpfe in Heute → Steht heute an und in der Auswertung; Ablage `einheiten.json`, Abgleich `syncUnitLog` in `runSync`; Mix-Werte (Scoop-Größe, KH und Natrium je g) nur in app-daten `verpflegung.json`, geladen von `loadMix`, Cache `milon.units.mix.v1` – nie in den Code) · Uhrzeit geplanter Einheiten (in `einheit.js`, seit v58): Knopf mit der Uhrzeit an Plan-Einheiten (Steht heute an, Woche, Kleidung) öffnet ein Fenster; Ablage `plan-uhrzeiten.json` (`syncPlanZeiten` in `syncUnitLog`, Cache `milon.plan.uhrzeiten.v1`), `planTimeOf` gibt die wirksame Zeit (eigene Änderung > `daily.json → planned[].time`, dort schon die Standardzeit aus app-daten); seit v66 auch Tag verschieben (`moveTo`, Abgleich mit `planned[].plc_date` = Tag in Pushing Limits; `pzApplyMoves` in `healthData` zeigt Verschiebungen sofort) · `kleidung-logik.js` (Kleidung nach Wetter: reine Rechenlogik ohne DOM, dazu `klWxFromHourly` = Wetter aus `einheit-wetter.json → hourly` für jede Uhrzeit, gleiche Rechnung wie `wetter.py → summarize`; – Wind/Nässe/Licht/Dauer/Intensität aus Wetter und Pulszonen, Kleidungs-Temperatur, Stufe; alle Zahlen aus app-daten `kleidung-modell.json`; Tests mit den echten Fällen liegen in app-daten `werkzeuge/test_kleidung.mjs`) · `kleidung.js` (Abschnitt „Kleidung“ im Fenster „Einheit erfassen“, nur Rad/Laufen draußen; vorbelegt mit Wetter der Aufzeichnung, sonst Vorhersage zur Uhrzeit; konkrete Teile aus eigener Regel/Erprobt vorausgefüllt – nur diese Pillen grau gestrichelt (`.kl-chip.is-sugg` = Vorschlag), alles andere normal schwarz; Antippen macht ein Teil schwarz, „Speichern“ speichert nur schwarze Teile (v60, Wunsch des Nutzers 29.11.2026; den Knopf „Kleidung speichern“ gibt es nicht mehr); Autovervollständigung je Kategorie und Sportart (`klNames`), nur `modell.gemeinsameKategorien` (Baselayer, Accessoires & Extras) zwischen Rad und Laufen geteilt; allgemeine Vorschläge nur als Hinweis zum Antippen; Ablage `einheiten.json → clothing`; seit v68 `klRefreshWx` in `syncUnitLog`: Einträge mit `wxSrc` 'vorhersage' (nichts von Hand geändert – jede Änderung macht 'nutzer') bekommen das Wetter der Garmin-Aufzeichnung (über `activityId`, sonst `einheit-wetter.json → items[].plan_uid` + Tag), `wxSrc` 'open-meteo', `wxUpdated`; lädt `kleidung-modell.json` und `health/einheit-wetter.json` in `syncUnitLog`, Caches `milon.kleidung.modell.v1` / `.wetter.v1`) · `kleidung-seite.js` (`#/kleidung` „Was ziehe ich an?“: Rechner mit Empfehlung je Kategorie – Eigene Regel > Erprobt > Vorschlag –, ähnliche Einheiten, Hinweise; `#/kleidung/plan/<uid>` mit Vorhersage aus `health/einheit-wetter.json → plan`; Tabelle je Sportart, Zelle antippen = eigene Regel in `kleidung-regeln.json` (Abgleich `syncKleidungRegeln` in `syncUnitLog`, leerer Text = entfernt); Kachel in Training, Link „Kleidung“ an Plan-Einheiten in Heute) · `ausruestung.js` (seit v61, Wunsch des Nutzers 29.11.2026: `#/ausruestung` Räder → Schuhe → Rolle, Detailseite mit Standard je Sportart, km pro Jahr, Komponenten (freier Name, Vorbelegung „zählt für“ je Art, km = Einheiten des Rads ab Einbau bis vor dem Ausbau je drinnen/draußen + schon gefahren; an der Rolle optional `onlyWith` = nur Fahrten mit diesen Rädern, seit v62; je Rad/Schuh `purchased` und `size`, seit v63), Notizen; Abschnitt „Ausrüstung“ im Fenster „Einheit erfassen“ über der Kleidung – Rad (drinnen + Rolle) bzw. Schuh, nie beides; ohne Aufzeichnung „Automatisch“, gespeichert nur Abweichungen in `einheiten.json → gear`; Daten `ausruestung.json` (Abgleich `syncAusruestung` in `syncUnitLog`, je Teil neuestes `updatedAt`, Cache `milon.ausruestung.v1`) und `health/ausruestung.json` (Action, `training/ausruestung.py`, Cache `milon.ausruestung.einheiten.v1`); keine Ausrüstungsnamen in den Code – nur in app-daten) · `abend.js` (v75, Wunsch des Nutzers 08.12.2026: Abend & Schlaf – Karte „Abend“ in Heute (`abendCardHtml`, gestern ganztägig, ab 18 Uhr auch heute), Fenster `openAbendSheet` (Hauptfragen immer sichtbar, „Besonderes“ eingeklappt; nur Gesetztes wird gespeichert, fehlend = nein; gespeichert nur mit „Speichern“, nie vorausgefüllt), einmal am Tag beim ersten Öffnen vor 18 Uhr automatisch, wenn gestern offen (`abendMaybePopup`, wartet den Abgleich ab, Schlüssel `milon.abend.popup.v1`); Ablage `abend.json` (`syncAbend` in `runSync`), Auswertung `health/abend.json` von app-daten `training/abend.py`; Seite `#/abend`) · `statistik.js` (Jahre & Statistik `#/statistik` aus `health/stats.json`, Cache `milon.health.stats.v1`, geladen mit `loadHealth`; gruppiert selbst nach Tag/Woche/Monat je Zeitraum) · `werte.js` (Werte; unter FTP/Schwellentempo/CSS die Schätzung aus `daily.json → load.estimates`, nur Info – gültig bleibt `values.json`) · `sync.js` (GHSync) ·
`audio-test/` (Testseite für Audio auf dem iPad). Funktionsliste zum Abhaken bei Umbauten: `FUNKTIONEN.md`.
Sync-Muster: `GHSync.syncFile(path, { local, merge, equals })` + Löschmarkierungen; Merge pro Eintrag nach `id`
(Gym: neueste `updatedAt` gewinnt). Gemeinsame Einstellungen aller Geräte (Gym-Tage; Flaschen bis v40, seit v41 ungenutzt) in `milon-settings.json`
(`syncSharedSettings` in `app.js`, je Teil gewinnt die neueste Änderung: `gymDaysUpdatedAt`, `bottlesUpdatedAt`); alle übrigen Einstellungen bleiben pro Gerät. Unterseiten mit Eingaben nicht durch `rerenderCurrent()` neu zeichnen.

## Ton auf iPhone/iPad – Erfahrungen (wichtig!)
Ziel war: Ansagen hörbar **und** ein Video aus einer anderen App im Bild-in-Bild läuft weiter, auch im Stummmodus.
Ergebnis nach vielen Tests auf dem echten iPad: **Für Web-Apps nicht möglich.** Safari setzt nie `mixWithOthers`.

| Technik | Video (andere App) | Stummmodus |
|---|---|---|
| `speechSynthesis` | stoppt bei jeder Ansage, läuft nicht von selbst weiter | hörbar (schaltet die Seite auf „Medienwiedergabe“) |
| Web Audio ohne `audioSession` | läuft weiter (mischt sich) | **stumm** |
| `navigator.audioSession.type = 'ambient'` / `'transient'` | läuft weiter, Lautstärke unverändert (`transient` = in WebKit auch Ambient) | stumm |
| `'playback'` (einmal beim Start gesetzt) | **pausiert** | hörbar, Medienlautstärke |
| `transient-solo`, `play-and-record` | unterbrechen laut WebKit-Quellcode ebenfalls | – |

- `audioSession.type` **nur einmal beim Start setzen, bevor ein Ton läuft.** Umstellen vor jeder Ansage hat jeglichen Ton abgewürgt.
- „Erste Ansage per `speechSynthesis`, Rest per Web Audio“ hat nicht funktioniert (kein Ton im Stummmodus, Video stoppte trotzdem).
- Umgesetzte Lösung: Ansagen sind **vorab erzeugte WAV-Bausteine** (in app-daten/`dehn-audio/`, Windows-Stimme Katja),
  abgespielt über Web Audio wie die Pieptöne; auf Apple-WebKit `audioSession.type = 'playback'` einmal in `init()`.
  Im Player **Ton-Schalter**: *Ton an* = hörbar im Stummmodus, Video pausiert; *Ton aus* = kein AudioContext, Video läuft ungestört.
- AudioContext nach 1,5 s Ruhe `suspend()`, vor dem nächsten Ton `resume()`; Zustand `interrupted` beachten.
- Ein Video im **selben** Kontext (z. B. eigener Player in der App) würde mit `playback` parallel laufen – nicht umgesetzt.
- Testseite `audio-test/` probiert alle Kombinationen auf dem Gerät durch. Der Claude-Browser kann Service Worker nur über
  Vorschau-Server zuverlässig laden – Audio-Verhalten lässt sich dort nicht prüfen, nur am echten Gerät.
