# Milon

*Kleine Lasten, täglich getragen, werden zu großer Kraft.* – benannt nach Milon von Kroton, der der Sage nach jeden Tag
ein Kalb trug, bis es ein ausgewachsener Stier war.

Statische Web-App (PWA, HTML/CSS/Vanilla JS, kein Build, kein Backend) für das eigene Training. Offline-fähig,
für iPhone und iPad gemacht, auch am Laptop nutzbar.

Alle **Inhalte und Verläufe liegen nicht in diesem Repository**, sondern in einem privaten Daten-Repository.
Die App liest und schreibt sie über die GitHub-API mit einem persönlichen Token, den man pro Gerät einmal in der App einträgt.
Hier liegt nur der Programmcode.

## Bereiche (schwarze Pille unten mittig, seit v104: Heute · Plan · Fortschritt · Mehr)

| Bereich | Inhalt |
|---|---|
| **Heute** | Seit v106 (Schritt 3 des Umbaus): Kopf (KW · Planwoche · Phase, Datum, auf dem iPad „Daten von …“), **Steht heute an** (Plan-Einheiten, Gym, Dehnen – direkt startbar), **Zu erledigen** (offene Abende und Schwimm-/Rad-/Laufeinheiten der letzten 7 Tage ohne Eintrag, je mit Knopf; nur wenn etwas offen ist), **Einschätzung** (Tagesampel aus `health/daily.json`), **Diese Woche**, **Körper** (8 Kacheln, antippen = Verlauf), **Als Nächstes** (die nächsten 3 geplanten Einheiten ab morgen, antippen = Woche im Plan), **Belastung**, **Wettkämpfe** (nächste 2 + Saisonziel), **Letzte Woche** (Fazit, führt zur Woche im Plan). iPad: links Steht heute an, Zu erledigen, Einschätzung, Als Nächstes, Wettkämpfe; rechts Diese Woche, Körper, Belastung, Letzte Woche |
| **Plan** | Seit v105 Wochenansicht wie bei Pushing Limits: oben Woche/Monat und ‹ › (12 Wochen zurück bis nächste Woche), Kopf mit Stunden erledigt/geplant je Sportart, Gym x/Ziel und Balken Locker/Mittel/Hart (aus der Art der erledigten Einheiten), darunter die Tage (iPad 7 Spalten, iPhone untereinander) mit schlanken Karten; Antippen öffnet ein Fenster mit Erfassen, Vorgaben/Set, Uhrzeit/Tag, Kleidung. Unter den Tagen: vergangene Woche = ihre Auswertung, diese Woche = Kalender abgleichen, nächste Woche = Vorschau. Monat: Kalender mit Punkten aller Sportarten, Stunden je Woche, Tag antippen = Woche (`plan.js`) |
| **Fortschritt** | Unterreiter (jede Seite behält ihre Adresse): **Wochen** (`#/wochen`, seit v107 wie Strava: Laufen/Rad/Schwimmen, Kilometer oder Stunden je Woche als Linie, 12 Wochen / 6 Monate / 1 Jahr, Woche antippen = Wert, Tage und Link in den Plan), **Belastung** (`#/belastung`), **Körper** (`#/koerper`, die 8 Kacheln, antippen = Verlauf), **Kraft** (`#/kraft`, seit v114: Kraftverlauf je Übung, Sätze pro Muskelgruppe, Beintraining neben Rad und Laufen, Einheiten pro Monat; Daten aus `health/kraft.json` + Gym-Protokoll), **Effizienz** (`#/effizienz`, seit v116: Rad Watt pro Herzschlag, Laufen Tempo bei 150 bpm, Leistung/Tempo je Pulsbereich; Filter „Nur lockere“ (Standard) / Alle und Rolle / Draußen), **Energie** (`#/energie`, seit v116: geschätzte kcal, Kohlenhydrate und Fett pro Woche/Monat, Verbrauchskurven Rad und Laufen; beide aus `health/effizienz.json`), **Jahr** (`#/jahr`, seit v121: Heatmap aller Rad- und Laufstrecken des Jahres rund um Zuhause, längste Einheiten, Wettkämpfe, Bestzeiten, Sportarten, Stunden pro Monat; Wettkampf antippen = Karte springt zur Strecke), **Statistik** (`#/statistik`), **Werte** (`#/werte`: Leistungs- und Körperwerte mit Stand-Datum und Verlauf), **Abend** (`#/abend`); `#/fortschritt` öffnet den zuletzt gewählten |
| **Mehr** | **Gym** (`#/gym`) und **Dehnen** (`#/dehnen`) als eigene Seiten, Werkzeuge (Kleidung, Ausrüstung, Radkarte, Galaxy, Schwimm-Sets auf die Uhr), Einstellungen – seit v113 als Kacheln mit Symbol |

Gym und Dehnen im Einzelnen (bis v103 im Tab *Training*, `#/training` leitet auf Mehr um): **Gym** (Wochenziel mit Aussetzen/Abhaken – Abhaken fragt Split, Dauer und Notiz, für Training ohne Handy –/Erfassen mit „+ Übung hinzufügen“, Splits, letzte Einheiten, Progression pro Übung) und **Dehnen** (Einheit des Tages, Wochen-Routine, Rhythmus, alle Routinen). Erfassen-Ansicht und Dehn-Player sind eigene Vollbild-Ansichten. Knopf **Erfassen** an jeder Einheit (Heute und Ganze Auswertung): Verpflegung (Scoops Carb-Mix → Kohlenhydrate und Natrium), bei Rad/Laufen draußen **Kleidung** (Wetter vorbelegt, Kleidungs-Temperatur und Stufe, Teile je Kategorie, Bewertung je Körperbereich), Kachel **Was ziehe ich an?** (`#/kleidung`: Rechner und Tabelle mit eigenen Regeln, Vorhersage für Plan-Einheiten), Verträglichkeit, „Wie lief’s?“, Belastungsempfinden → `einheiten.json`. Kachel **Jahre & Statistik** (`#/statistik`): Verlauf von Kilometern, Stunden, Einheiten, TSS, Schlaf und Gewicht (Zeitraum wählbar, automatisch gruppiert), Jahresvergleich und Jahresübersicht aus `health/stats.json`.

Unterseiten: `#/auswertung` (bisherige Karte *Trainingswoche*: Stunden → Erkenntnisse → Zahlen, blätterbar, Vorschau *Nächste Woche*),
`#/koerper/<id>` (Detail einer Kachel). Gym erfassen: Satz per Haken (mit Uhrzeit), Leiste unten mit offenen Sätzen, Ø Pause, Restpause
und flüssig laufendem Balken; die erste Eingabe ersetzt die alte Zahl, „Jetzt dran“-Fokus, Bildschirm bleibt an, danach Abschluss-Übersicht.
Vorbelegt: Gewicht vom letzten Mal, Wiederholungen = **Ziel aus dem Plan** (`reps`, Begründung `repsWhy` unter „Warum …?“).

Einstellungen (Zahnrad oben rechts): Übergangszeiten, Töne, Sprachansage, **Gym-Tage** (Standard Mo/Mi/Fr), **Darstellung**
(App hell/dunkel/automatisch, Erfassen hell/schwarz – unabhängig), **Garmin & Plan jetzt abrufen** (startet den Workflow
„Tagesdaten“ im Daten-Repository; Token braucht dafür zusätzlich *Actions: Read and write*), Synchronisierung,
Backup, Einheit nachtragen.

## Design

Druck-Look (Entwurf „D“): Papier, Kacheln mit 1 px Rand, dünne Tintenlinien, keine Schatten/Verläufe. Schriften selbst gehostet
in `fonts/` (Newsreader, IBM Plex Sans, IBM Plex Mono; SIL Open Font License, Lizenzen liegen daneben). Regeln: `CLAUDE.md`.
Layout: iPhone eine Spalte, iPad hochkant 2 Spalten, iPad quer (ab 1180 px) Raster mit 4 Spalten.
Sportarten als Punkte mit Symbol (gefüllt = erledigt, Ring = offen). Beim Erfassen (Dehn-Player, Gym) lässt sich ein
**schwarzes Layout** per Mond-Knopf einschalten; der Rest der App bleibt hell.

## Code

| Datei | Inhalt |
|---|---|
| `index.html`, `styles.css` | Gerüst und Design (Farben als CSS-Variablen, siehe `CLAUDE.md`) |
| `app.js` | Router, Navigation, Dehnen (Streak, Player, Ansagen), Trainingswoche, Einstellungen, Sync, Backup |
| `plan.js` | Tab Plan (Woche mit Tagesspalten, Monat, Fenster je Einheit) |
| `heute.js` | Heute, Mehr, Gym- und Dehnen-Seite, Auswertung, Körper (Übersicht und Details) – liest `health/daily.json` und `health/history.json` |
| `gym.js` | Gym: Pläne, Protokoll mit Sync, Erfassen, Progression, Gym-Streak |
| `werte.js` | Werte |
| `abend.js` | Abend & Schlaf: Karte „Abend“ auf Heute, Fenster zum Eintragen (auch einmal am Tag beim ersten Öffnen), Seite `#/abend` mit Verlauf und Auswertung |
| `push.js` | Push-Mitteilungen (Anmeldung in `push/abos.json` des Daten-Repos) und Zahl am App-Icon (offene Gym- und Dehn-Einheiten) |
| `sync.js` | `GHSync`: Lesen/Schreiben einer Datei im Daten-Repository mit Konflikt-Wiederholung; lädt nur Dateien, die sich geändert haben (Cache `ghsync-data-v1`) |
| `sw.js` | Service Worker (Seite vom Server, nach 3 s oder offline aus dem Cache; Dateien der eigenen Version direkt aus dem Cache; zeigt Push-Mitteilungen und setzt die Zahl am Icon) |
| `fonts/` | Schriften (woff2, lateinisch) |

Nach jeder Änderung die Versionen hochzählen: `?v=…` in `index.html` und `CACHE` in `sw.js`.
localStorage-Schlüssel heißen `milon.*` (früher `dehnapp.*`, beim Start einmalig übernommen – die alten bleiben vorerst als Rückfall).
Schlüssel nur mit Migration umbenennen; Dateinamen im Daten-Repository (`dehn.json` usw. – benannt nach dem Bereich Dehnen) bleiben.
Tagesdaten-Zwischenspeicher: `milon.health.cache.v1` (daily.json), `milon.health.history.v1` (history.json) – offline gilt der letzte Stand.

## Daten-Repository (privat)

| Datei | von Hand | App schreibt | Inhalt |
|---|---|---|---|
| `dehn-routines.json` | ✓ | | Dehn-Routinen, Zyklus, Rollen; Rhythmus-Wechsel über `rotation.since` + `sinceIdx` mit dem alten Rhythmus in `rotation.previous` (seit v73: Vergangenheit, Streak und Kalender bleiben unverändert) |
| `dehn.json` | | ✓ | Dehn-Verlauf (Sync + Merge, Löschmarkierungen) |
| `dehn-audio/` | Generator | | Sprachansagen als WAV-Bausteine plus `index.json` (Text → Datei) |
| `gym-plans.json` | ✓ | | Gym-Pläne: Splits mit Übungen (`id`, `block`, `sets`, `reps` = Wiederholungsziel, `repsWhy`, `kg`, `stepKg` …) und `settings.weeklyTarget` |
| `gym.json` | | ✓ | Gym-Protokoll (Merge pro Einheit: neueste Bearbeitung gewinnt, Löschmarkierungen). Sätze mit `at` (Uhrzeit des Abhakens); ausgesetzte Einheiten mit `skipped: true` und `reason`; „ohne Sätze“ abgehakt: `quick: true` mit `durationMin`/`note`; Übungen außerhalb des Splits mit ihrer Plan-ID oder `eigen-<name>` |
| `abend.json` | | ✓ | Abend & Schlaf: ein Eintrag je Abend (`id` = `date`, `screen`, `shortform`, `shortform_time`, `sweets_late` (false/wenig/mittel/viel); nur wenn gesetzt: `symptoms`, `injury`, `window_open`, `alcohol`, `caffeine`, `late_meal`, `nap`, `other`; neuestes `updatedAt` gewinnt, Löschmarkierungen). Fehlende Felder = nein; Abend ohne Eintrag = keine Angabe |
| `health/garmin-schwimmen.json` | GitHub Action | | Eigene Schwimm-Sets ab heute als Garmin-Workouts (Schlüssel statt IDs) für `#/garmin`; das Lesezeichen `garmin-lesezeichen.js` legt sie auf connect.garmin.com an – App liest nur |
| `health/abend.json` | GitHub Action | | Auswertung Abend ↔ Nacht danach (`training/abend.py`) – App liest nur |
| `health/jahr-JJJJ.json`, `health/jahr-karte.json` | GitHub Action (Hintergrund von Hand) | | Strecken je Jahr und Kartenhintergrund für Fortschritt → Jahr (v121) – App liest nur, erst beim Öffnen der Seite |
| `health/galaxy.json` | GitHub Action | | Trainings-Galaxy (`#/galaxy`, v119): alle Einheiten als kurze Zeilen, alle 4 Wochen neu – App liest nur, erst beim Öffnen der Seite |
| `training/weekly.json` | Auswertung | | Trainingswoche (Stunden, Erkenntnisse, Sportarten, Erholung) und `next` = Vorschau auf die nächste Woche aus dem Trainingsplan (Einheiten pro Tag, Abweichungen vom Original) – App liest nur |
| `health/daily.json`, `health/history.json` | GitHub Action | | Tagesdaten für *Heute*: Einschätzung, 8 Kacheln, Woche, Wettkämpfe; Verläufe der letzten 400 Tage. Aufbau im README des Daten-Repositorys – App liest nur |
| `radkarte/strassen.json`, `punkte.json`, `heatmap.json`, `netz/` | Claude / Skript | | Radkarte (`#/radkarte`, v88): bewertete Straßenabschnitte aus der Zeichnung, X/Notizen, Heatmap, Straßennetz (OSM) in Kacheln für Antippen und Wegsuche – App liest nur |
| `radkarte/aenderungen.json` | | ✓ | `stand` (v97): Änderungen bis dahin stecken in strassen.json/punkte.json und werden verworfen; Radkarte bearbeiten (v90): `strassen[]` je Netz-Abschnitt (`id`, `b`, `z`, `n`, `p`, `m`, `deleted`), `punkte[]` (`id`, `k` x/notiz/bergauf bzw. zeichen = gelöschte Handschrift-Gruppe aus der Zeichnung, `lat`, `lon`, `t`, `r`, `deleted`); Zusätze `z` seit v92 auch gravel, verkehr; seit v93 `unsicher[]` (`id` aus radkarte/unsicher.json, `s` ok/anders/weg; v94/v95 für `teil[]`/`misch[]` ganz/lassen/weg); je `id` gewinnt das neueste `updatedAt`, geht vor der Zeichnung |
| `training/values.json` | ✓ | | Werte: `groups[].items[]` mit `unit`, `kind` (`number`/`pace`/`time`), `better`, `entries[]` (`date`, optional `event` = Wettkampf/Einheit und `note`); Gruppe mit `pr: true` = Bestwerte (Verbesserung statt Trendpfeil). Linie mit echten Werten, waagerecht nach Datum |

Die Ansagen werden wie die Countdown-Töne über Web Audio abgespielt. Auf iPhone/iPad gibt es im Player einen
Ton-Schalter: *Ton an* = hörbar auch im Stummmodus (ein Video im Bild-in-Bild hält dabei an), *Ton aus* = die App
gibt keinen Ton aus und das Video läuft ungestört weiter.

Token: *Settings → Developer settings → Fine-grained tokens*. Bei *Repository access* nur das Daten-Repository auswählen,
bei *Contents* **Read and write** setzen. Der Token wird nur im Browser des Geräts gespeichert und nur an `api.github.com` gesendet.
Er gilt für alle eigenen Apps unter derselben `*.github.io`-Adresse.

## Routinen-Datei (Dehnen)

- `settings`: `transitionSeconds`, `sideSwitchSeconds`, `defaultSecondsPerRep`, `defaultRestBetweenSetsSeconds`, `autoAdvanceRepExercises`
- `rotation.cycle`: fester Zyklus aus Routinen-IDs und `"pause"`
- `roles.weekly`: `{ routine, weekday (0 = Sonntag), hint, cooldown }`, eine Routine mit eigener Wochen-Streak und Hinweis an ihrem Wochentag
- `roles.extra`: `{ routine, onPlanDays }`, optionales Extra, das an bestimmten Plan-Tagen vorgeschlagen wird
- `routines[].exercises[]`: `type` (`time`/`reps`), `seconds`, `reps`, `secondsPerRep`, `perSide`, `alternating`, `sets`,
  `restSeconds`, `phase`, `cue`, `important`, `benefit`, `note`, `repsRange`, `secondsRange`, optional `image`, `say`

Änderungen direkt im Daten-Repository bearbeiten. Die App holt sie beim nächsten Öffnen oder über *Jetzt abgleichen*.
Offline nutzt sie die zuletzt geladene Version.

## Streaks

- **Dehnen:** fester Kalender – der Zyklus läuft ab der ersten Einheit Tag für Tag weiter und verschiebt sich nie.
  Geplante Einheit erledigt = +1, geplanter Pausentag zählt automatisch mit. Eine verpasste Einheit kann am Folgetag
  nachgeholt werden und zählt dann für den verpassten Tag (an einem Dehntag ist dessen eigene Einheit zusätzlich fällig).
  Nicht nachgeholt: ein Joker pro Kalenderwoche fängt den Tag ab, danach beginnt die Streak neu. Die Wochen-Routine hat eine eigene Wochen-Streak.
- **Gym:** Wochen (Mo–So) in Folge mit mindestens `weeklyTarget` Einheiten (abgehakt oder ausführlich). Die laufende Woche
  bleibt offen. Ein Joker pro Kalendermonat (Monat des Donnerstags der Woche) fängt eine verpasste Woche ab, die Streak
  bleibt dann stehen; die zweite verpasste Woche im selben Monat setzt sie auf 0. **Aussetzen** (z. B. Tag nach einem
  Wettkampf): zählt nicht als Einheit, senkt aber das Wochenziel dieser Woche um 1 (mindestens 1); der ausgesetzte Split
  gilt für die Woche als dran gewesen; lässt sich in „Letzte Einheiten“ zurücknehmen.
- **Nächster Split:** pro Woche (Mo–So) in der Reihenfolge aus `gym-plans.json` der erste, der diese Woche noch nicht gemacht
  oder ausgesetzt wurde – jede Woche beginnt mit dem ersten Split; verschobene Tage oder ein getauschter Split stören nicht.
- **Progression:** Haben beim letzten Mal alle Sätze das obere Ende der Wiederholungsspanne erreicht, zeigt die App
  „+`stepKg` kg probieren“ (bei Körpergewicht: mehr Wdh./Zusatzgewicht, bei Zeit: +5 s). Aufwärmsätze zählen nicht.

## Lokal starten

`py -m http.server 8010` im Ordner, dann `http://localhost:8010`. Eine lokale `routines.json` wird als Rückfall genutzt.
Für Tests mit echten Daten Kopien in `.local/` legen – `routines.json`, Backups und `.local/` sind per `.gitignore`
ausgeschlossen.

## Bedienung

Tippen auf den Ring = Pause. Tastatur: **Leertaste** Pause, **→** überspringen, **←** zurück, **Enter** „Fertig“, **Esc** abbrechen.
Auswertung: Pfeile, Wischen oder Tippen auf einen Wochenbalken blättert durch ältere Wochen. Bei der neuesten Woche steht
darunter die Vorschau *Nächste Woche* (geplante Stunden je Sportart, Einheiten pro Tag zum Aufklappen, Markierung
verschoben / geändert / neu / entfällt).
