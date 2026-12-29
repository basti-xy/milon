# Milon – Funktionsliste

Bei jedem größeren Umbau vorher durchgehen und am Ende abhaken. Stand: v35 (Gym-Tage für alle Geräte).
✓ = im Browser angesehen bzw. bedient (390 × 844, 820 × 1180, 1376 × 1032) · ◐ = Logik unverändert übernommen, nur neu gestaltet – am Gerät prüfen.

## Dehnen
- [x] ✓ Einheit des Tages mit Start (Heute „Steht heute an“ und Training → Dehnen)
- [x] ✓ Pausentag, „Heute erledigt“, „Von gestern nachholen“ (fester Rhythmus, Nachholen am Folgetag)
- [x] ✓ Optionale Zusatz-Routine an bestimmten Plan-Tagen
- [x] ◐ Wochen-Routine am festen Wochentag, eigene Wochen-Streak, Cool-down nach der Einheit
- [x] ✓ Streak mit Joker (1 pro Woche), Rekord; Rhythmus-Kalender mit erledigt / nachgeholt / Pause / Joker / verpasst
- [x] ✓ Liste aller Routinen, Übersicht einer Routine
- [x] ◐ Player: Ring, Schritte, Pause (Ring antippen), Zurück, Überspringen, Abbrechen mit Rückfrage, Fortschrittsbalken
- [x] ◐ Wake Lock im Player
- [x] ◐ Ansagen als WAV-Aufnahmen, Pieptöne, Ton-Schalter, `audioSession` einmal beim Start, Rückfall Browser-Stimme
- [x] ◐ Abschluss-Seite (Streak +1, Rekord, Meilenstein, Cool-down)
- [x] ◐ Tastatur im Player (Leertaste, Pfeile, Enter, Esc)

## Gym
- [x] ◐ Wochenziel mit Punkten, Aussetzen (Grund) und Zurücknehmen, Abhaken, Erfassen
- [x] ✓ Gym-Streak (Wochen, Joker pro Monat) – als Kachel auf Training und 12-Wochen-Raster
- [x] ◐ Splits, nächster Split, letzte Einheiten (bearbeiten, löschen)
- [x] ◐ Übungen mit Verlauf und Progressionshinweis „Mehr Gewicht probieren“, Übungsseite
- [x] ◐ Abhaken = „Gym ohne Erfassen“ (v42): Split, Datum, Dauer (Standard 60 min), Notiz – z. B. mit Kumpels; in „Letzte Einheiten“ wieder änderbar, „Sätze nachtragen“ öffnet das Bearbeiten
- [x] ◐ „+ Übung hinzufügen“ (v42) beim Erfassen und Bearbeiten: Übungen anderer Splits (gemeinsamer Verlauf) oder eigene Übung (ID `eigen-…`)
- [x] ◐ Erfassen: Vorbelegung, Entwurf, Haken mit Uhrzeit, Satz hinzufügen/entfernen, Fokus „Jetzt dran“, Leiste „Noch x von y Sätzen“, Pausenbalken
- [ ] ◐ Leiste beim Erfassen (v117, Wunsch des Nutzers 28.12.2026): steht fest, nur der Inhalt darüber scrollt; zeigt zusätzlich „Ø Pause“ der laufenden Einheit (Haken zu Haken, 5 s bis 15 min, gleiche Rechnung wie Abschluss-Übersicht) – am iPhone nach Tastatur-Eingaben prüfen
- [x] ◐ Erste Eingabe ersetzt die alte Zahl (iOS), Wake Lock beim Erfassen, Entwurf beim Sperren des Bildschirms
- [x] ◐ Abschluss-Übersicht
- [x] ✓ Wiederholungsziel aus dem Plan (`reps`) vorbelegt statt der Zahl vom letzten Mal, groß „Ziel“, „Warum …?“ (`repsWhy`)
- [x] ✓ Schwarzes Layout (Mond-Knopf) beim Erfassen, im Player und auf den Abschluss-Seiten; Rest bleibt hell

## Training & Auswertung
- [x] ✓ Schwimm-Sets auf die Garmin-Uhr (#/garmin, v78): Sets ab heute aus `health/garmin-schwimmen.json`, „Sets kopieren“, Lesezeichen
  „Milon → Garmin“ (`garmin-lesezeichen.js`) zum Kopieren bzw. Ziehen; Kachel im Training-Tab, Link „Auf die Garmin-Uhr“ im aufgeklappten Set
- [x] ◐ Auswertung (früher Karte Trainingswoche): Stunden, Erkenntnisse, Zahlen, blätterbar (Pfeile, Wischen, Balken)
- [x] ✓ Vorschau „Nächste Woche“ mit Abweichungen vom Original-Plan
- [x] ◐ Gemeinsamer Kalender Gym / Dehnen / Wettkampf, 5 Wochen, blätterbar
- [x] ✓ Jahre & Statistik (#/statistik, Kachel im Training-Tab, v37): Kilometer · Stunden · Einheiten · TSS · Schlaf · Gewicht,
  Sportart wählbar, Zeitraum 1 Monat / 12 Wochen / 6 Monate / 1 Jahr / 2 Jahre / Alles (automatisch nach Tag/Woche/Monat gruppiert),
  Balken antippen = Wert; Jahresvergleich aufsummiert; Jahresübersicht seit v121 eigene Seite
- [x] ◐ Jahresübersicht (#/jahr, v121, Wunsch des Nutzers 28./29.12.2026): Jahr und Sportart wählbar, Heatmap rund um Zuhause (ziehen, zoomen, „Zuhause“), längste Radfahrt/Lauf/Schwimmen mit Strecke, Wettkämpfe und Bestzeiten (antippen = Strecke auf der Karte), Sportarten mit Vorjahr, Stunden pro Monat, größte Woche, Fitness, TSS, Gym, Dehnen; Strecken offline aus dem Gerätespeicher; Jahre ohne Strecken ohne Karte
  - v72: Aufklapper „Wie die Stunden gezählt werden“ unter dem Diagramm; Text kommt aus `stats.json → zeit_info` (Daten-Repository,
    damit aktuelle Werte wie die Pause pro 100 m beim Schwimmen dort an einer Stelle stehen)

## Heute (neu)
- [x] ✓ Kopf mit KW · Planwoche · Phase, Datum, „Daten von …“ (iPad)
- [x] ✓ Einschätzung (Ampel), Letzte Woche mit ✓ / ✗ / →, Link Ganze Auswertung
- [x] ✓ Steht heute an: Plan-Einheiten (Details aufklappbar), Gym an den Gym-Tagen, Dehnen – direkt startbar
- [x] ✓ Eigener Name in „Steht heute an“ (v115, Wunsch des Nutzers 25.12.2026): in „Einheit erfassen“ geänderter Name erscheint sofort auch dort und bei der noch offenen Einheit im Tab Plan, statt des Namens aus dem Plan
- [x] ◐ Startseite (v56): iPad zwei unabhängige Spalten – links Einschätzung, Steht heute an, Belastung, Wettkämpfe; rechts Diese Woche, Körper-Kacheln (2 nebeneinander), Gym & Dehnen; iPhone: Einschätzung → Steht heute an → Diese Woche → Körper → Belastung → Wettkämpfe
- [x] ◐ Alle Einheiten der Woche (v56: Antippen der Karte „Diese Woche“ → Seite `#/woche`): oben „Noch geplant“ (offene Plan-Einheiten ab heute mit Uhrzeit, Ring-Punkt, Link „Kleidung“), darunter „Erledigt“: Schwimmen/Rad/Laufen mit Erfassen/✓ Erfasst, Gym (Ändern/Ansehen), Dehnen, nicht gemachte Plan-Einheiten grau; ‹ › ältere Wochen (weekly.json), aufklappbar
- [x] ◐ Kleidung (v43): Abschnitt im Fenster „Einheit erfassen“ bei Rad/Laufen draußen – Wetter, Intensität und Dauer vorbelegt (Open-Meteo, Pulszonen, Garmin-Dauer), Stufen editierbar, Kleidung je Kategorie als Chips mit Autovervollständigung, Bewertung je Körperbereich, Notiz; Kleidungs-Temperatur und Stufe live
- [x] ◐ Kleidung bei Wettkämpfen (v84, Wunsch des Nutzers 13.12.2026): Lauf-/Rad-Wettkampf wie Laufen/Rad (Sportart aus app-daten `races.json` → `daily.json → planned[].race_sport`), Link „Kleidung“ am Wettkampf; Wettkampf und Garmin-Aufzeichnung sind eine Zeile; Wettkämpfe zählen nicht für „Erprobt“ normaler Einheiten (v85); seit v86 Intensität „Wettkampf“ (selbst wählbar, bei Wettkämpfen vorbelegt) – „Erprobt“ dann nur aus Wettkämpfen, Hinweis Wettkampf; „Ähnliche Einheiten“ zeigt alle (markiert)
- [x] ◐ Uhrzeit geplanter Einheiten (v58): Standardzeiten aus app-daten, Knopf mit Uhrzeit an Plan-Einheiten (Heute, Woche, Kleidung) → Fenster zum Ändern/Zurücksetzen, gestrichelt = eigene Zeit; Wetter passt sich an (stündliche Vorhersage)
- [x] ◐ Erfassen vorbelegt (v58): Wetter auch ohne Garmin-Daten (Vorhersage zur Uhrzeit), Dauer/Intensität aus dem Plan, Kleidung aus eigener Regel/Erprobt vorausgefüllt (diese Pillen grau gestrichelt, Rest schwarz), Antippen = übernehmen (schwarz), „Speichern“ speichert nur schwarze Teile; Vorschläge beim Eintippen nur aus derselben Kategorie und Sportart (Baselayer und Accessoires geteilt) (sonst keine Kleidung an der Einheit), Hinweise je Kategorie zum Antippen; „Erfassen“ in „Woche“ auch für geplante Einheiten des Tages
- [x] ◐ Gym nach Kalender (v69, Wunsch des Nutzers 04.12.2026): offenes Gym (Ring in „Diese Woche“ und im 5-Wochen-Kalender, „Steht heute an“ mit Uhrzeit, Zahl am App-Icon) an den Tagen mit Gym-Termin im Kalender „Sport“ (`daily.json → week.days[].gym`, auch eigene Termine); ohne Kalenderdaten die festen Gym-Tage. Seite „Woche“ zeigt geplantes Gym unter „Noch geplant“ (bis zum Wochenziel)
- [x] ◐ Eigene Schwimm-Sets (v70, Entscheidung des Nutzers 05.12.2026): Wochen mit eigenen Sets (geplant in der Wochenauswertung, app-daten `training/schwimmen/Schwimmplaene.md`) ersetzen das Schwimmen aus Pushing Limits. In „Steht heute an“ und auf der Seite „Woche“ (Noch geplant, nicht gemacht) klappt die Zeile das ganze Set auf: Meter · Bahn · Equipment, dann Zeile für Zeile wie in der Druckversion, Hinweise grau (`swimSetHtml` in `heute.js`, Daten `daily.json → planned[].swim_set`). Vorschau „Nächste Woche“ markiert sie mit „eigenes Schwimm-Set“
- [ ] ◐ Vorgaben aus Pushing Limits (v102, Wunsch des Nutzers 20.12.2026): Rad- und Lauf-Einheiten klappen in „Steht heute an“ und auf der Seite „Woche“ (Noch geplant) die Vorgaben auf – Schritte mit Watt bzw. Tempo und Pulsbereich, Pausen, Kohlenhydrate vorher/währenddessen/danach, optional „Hinweis von Claude“, darunter Stand („abgelesen …“, „evtl. veraltet“, wenn sich die Einheit im Plan seitdem geändert hat) und der Plantext (`vorgabeHtml` in `heute.js`, Daten `daily.json → planned[].vorgabe`). Am iPhone noch nicht geprüft
- [x] ◐ Gefühl beim Erfassen (v71, Wunsch des Nutzers 07.12.2026): „Wie hast du dich gefühlt?“ in 5 Stufen wie auf der Garmin-Uhr (sehr schwach … sehr stark), getrennt vom Belastungsempfinden. Beides ist mit der Selbsteinschätzung von der Uhr vorbelegt (gestrichelt = Vorschlag, Text „von der Uhr“); gespeichert wird nur, was angetippt wird (`einheiten.json → feel`, `rpe`), sonst gilt die Uhr
- [x] ◐ Wetter nachziehen (v68, Wunsch des Nutzers 03.12.2026): Stammt das Wetter beim Erfassen aus der Vorhersage zur geplanten Uhrzeit und wurde nichts von Hand geändert, ersetzt Milon es beim Abgleich durch das Wetter zur echten Startzeit der Garmin-Aufzeichnung (samt Wind/Nässe/Licht, Intensität, Dauer); Kleidung und Bewertungen bleiben. Hinweis darauf unter dem Wetter im Fenster
- [x] ◐ „Was ziehe ich an?“ (v44, `#/kleidung`): Rechner (Sport, Temperatur, Intensität, Dauer, Wind, Nässe, Licht, Abfahrten, persönlicher Ausgleich) → Kleidungs-Temperatur, Stufe, Empfehlung je Kategorie (Eigene Regel / Erprobt / Vorschlag, Varianten, „zu kalt/zu warm“ markiert, Tipp), ähnliche Einheiten, Hinweise; Tabelle je Sportart mit eigenen Regeln; Vorhersage für Plan-Einheiten (Link „Kleidung“ in Heute)
- [x] ◐ Ausrüstung (v61, `#/ausruestung`, Kachel im Training): Räder, Schuhe, Rolle (diese Reihenfolge) mit km, Stunden, Einheiten, drinnen/draußen bzw. Laufband, Standard je Sportart, km pro Jahr, Komponenten (Art frei benennbar, bisherige Namen als Vorschlag; Einbaudatum, schon gefahren, zählt draußen/drinnen/beides, eigene Wechselgrenze, „Gewechselt“ → Frühere Komponenten, neue gleich eintragen; v62: an der Rolle „Nur mit“ bestimmten Rädern, z. B. eine Kassette je Schaltung; v63: Felder „Gekauft am“ und „Größe“ je Rad/Schuh; Balken zur eigenen Wechselgrenze auch in der Übersicht), Notizen, letzte Einheiten, Ausgemustert zum Aufklappen; Hinweis ab 90 % der Wechselgrenze nur in Ausrüstung (Kachel, Liste, Detail); im Fenster „Einheit erfassen“ Abschnitt Ausrüstung über der Kleidung (Rad + Rolle drinnen bzw. Schuh; geplante Einheit: „Automatisch“)
- [ ] ◐ Radkarte (v88; v89 Heatmap Rad rot statt grau, Wunsch des Nutzers 14.12.2026; Idee des Nutzers 14.12.2026, `#/radkarte`, Link im Training): Karte mit bewerteten Straßen in den Farben der Zeichnung des Nutzers, TT gestrichelt, Pflaster/Radweg breit darunter, X = meiden, Bergauf-Pfeile, Notizen (i-Punkte mit Text), Laufstrecken lila ohne Bewertung, Heatmap Rad/Laufen; Ebenen unten an/aus (je Gerät gemerkt, mit km bzw. Anzahl), Karte/Satellit, letzter Ausschnitt gemerkt; Strecke antippen = Bewertung, Zusätze, Länge, Herkunft, ggf. „Zuordnung unsicher“. Leaflet liegt unter `vendor/leaflet` und wird erst auf der Seite geladen. v90 Bearbeiten (Schritt 2b): oben „Ansehen · Strecke · Punkt“; Strecke = Straße antippen (ab Zoom 14 dünnes Straßennetz), zweite Straße antippen = Weg dazwischen entlang der Straßen (Dijkstra über `radkarte/netz/`), markierte antippen = abwählen; unten Feld mit Bewertung, Zusätzen, Notiz, Speichern / Bewertung entfernen; Punkt = X, Notiz (Text nötig) oder Bergauf-Pfeil (Richtung der Straße, umdrehbar), vorhandene Punkte antippen = ändern/löschen; Änderungen je ganzer Netz-Abschnitt in `radkarte/aenderungen.json` (gehen vor der Zeichnung), Abgleich 1,5 s nach dem Speichern, beim Öffnen der Seite und im normalen Abgleich, solange etwas offen ist. v91: Statuszeile unter der Karte (Anzahl, Gerätespeicher, Abgleich), Linie direkt antippbar. v92 (Wunsch des Nutzers 15.12.2026): Zusätze Gravel (sand, gestrichelt) und Mehr Verkehr (gelber Rand), Handschrift aus der Zeichnung im Punkt-Modus antippen = ganze Gruppe löschen („Neuer Punkt hier“ als Ausweg). v93 (Idee 6 des Nutzers): Knopf „Unsichere Stellen prüfen (n offen)“ – nächste Stelle zuerst, gezeichneter Strich gestrichelt, Vorschlag weiß markiert; Passt / Andere Straße (Strecke-Modus mit vorgewählter Farbe, Speichern führt zurück zur Liste) / Weglassen / ‹ Zurück · Später › · Schließen; Fortschritt unter dem Knopf. v94 (Wunsch des Nutzers 15.12.2026): Knopf heißt „Stellen prüfen“ und enthält auch nur teilweise gefärbte Abschnitte (`unsicher.json → teil[]`): ganzer Abschnitt weiß gestrichelt, gefärbter Teil hervorgehoben; Ganz färben / So lassen / Stück entfernen. v95: auch `misch[]` – zwei Bewertungen in einem Abschnitt („Ganz: <Bewertung>“, So lassen; unklarer Zusatz als Schalter) bzw. Zusatz nur auf einem Teil (Zusatz ganz / So lassen / Zusatz entfernen). v96 (Wunsch des Nutzers 15.12.2026): Notiztext ab Zoom 15 dauerhaft neben dem i-Punkt (gekürzt auf 90 Zeichen, ganz im Info-Fenster); Ebene „Ortsnamen“ (an) = Esri-Beschriftung über dem Satellitenbild (Orte über den Linien, Straßen mit Namen darunter). v97 (Wunsch des Nutzers 15.12.2026): neue Grunddatei – strassen.json/punkte.json enthalten ab und zu alle Änderungen bis „stand“; Milon wirft ältere Änderungen weg (auch auf dem Gerät) und holt eine neuere Grunddatei sofort. v98 (Wunsch des Nutzers 15.12.2026): Knopf „Mein Standort“ links unter dem Zoom – blauer Punkt mit Genauigkeitskreis, Karte folgt; Karte verschieben = folgt nicht mehr (Knopf hohl blau), erneut tippen = folgt wieder (gefüllt), tippen beim Folgen = aus; ohne Erlaubnis Hinweis auf die iOS-Einstellung; Ortung endet beim Verlassen der Seite, nichts wird gespeichert oder gesendet. Straßennetz zum Bearbeiten seit 15.12.2026 größer (Gebiet steht nur in den Daten, nicht im Code). v99 (Wunsch des Nutzers 16.12.2026): Heatmap Laufen pink (fehlte vorher, war schwarz); Notiz-Text schon ab Zoom 14; im Strecke-Feld Pille „Laufstrecke“ in der Reihe der Zusätze – setzt bzw. entfernt Laufstrecken je Abschnitt unabhängig von der Bewertung (nur „Laufstrecke“ angetippt = Bewertungen bleiben, auch bei gemischter Auswahl; „(teilweise)“, wenn nur ein Teil der Auswahl Laufstrecke ist), Ebene Laufstrecken schaltet sich beim Setzen ein; nur Wege im Straßennetz v100 (Wunsch des Nutzers 19.12.2026): Feld-/Waldwege und Pfade als eigene Ebene `radkarte/wege/` (nur wo Daten liegen, Gebiet steht in den Daten) – im Strecke-Modus braun gestrichelt, antippbar und bewertbar wie Straßen, Wegsuche auch über Abzweige an Straßen (`ja`/`jb`, ganzer Straßenabschnitt kommt mit); Feld „Untergrund“ unter der Bewertung (Asphalt, Fester Schotter, Loser Schotter, Erde/Waldboden; eine Stufe, nochmal antippen = keine; mit OSM-Belag als Hinweis), gespeichert als `ug`, auch ohne Bewertung; Ebene „Untergrund“ (Punkte über der Linie, Asphalt nur ohne Bewertung als graue Linie). v101 (Wunsch des Nutzers 19.12.2026): Untergrund-Stufen Asphalt, Fester Schotter, Feldweg, Betonplatten, Trail/Cross/MTB; Loser Schotter und Erde/Waldboden aus v100 nur noch angezeigt.
- [x] ◐ Name und Art (v64): oben im Fenster „Einheit erfassen“ (Schwimmen, Rad, Laufen) eigener Name (vorbelegt mit dem Namen aus den Daten) und Art als Auswahl (Locker … Frei/Spaß, vorbelegt aus Plan/Namen); gespeichert wird nur eine Änderung. In „Woche“ und „Einheiten der Woche“ steht der eigene Name sofort, darunter klein die Zeile „Was passiert ist“ (wöchentlich aus den Messwerten)
- [ ] ◐ Mess-Intervall beim Schwimmen (v65): im Fenster „Einheit erfassen“ (nur Schwimmen) Länge 200/300/400 m und Gefühl 1–10 für ein im Schwimmplan markiertes Intervall (ohne Pullbuoy/Flossen, gezielt schnell); nur vollständig gespeichert (`einheiten.json → mess_m`, `mess_rpe`). Daraus schätzt app-daten die CSS ohne Test. Seit v74 ist die gewählte Länge schwarz markiert (vorher ohne sichtbare Rückmeldung) und das Fenster ohne Doppeltipp-Zoom/Durchscrollen auf iOS
- [ ] ◐ Tag verschieben (v66): Uhrzeit-Knopf an Plan-Einheiten öffnet „Tag und Uhrzeit“ – neuer Tag (`plan-uhrzeiten.json → moveTo`) und/oder Uhrzeit; ohne Uhrzeit gilt die Standardzeit des Wochentags; „Zurück auf den Plan“. Die Einheit steht sofort am neuen Tag (`pzApplyMoves` über `healthData`), die Action übernimmt es in daily.json. Verschiebt Pushing Limits die Einheit selbst, gilt Pushing Limits
- [ ] ◐ Kalender abgleichen (v67): Knopf auf „Woche“ und in den Einstellungen startet die Action „Kalender“ (iCloud-Kalender „Sport“): erst Milon abgleichen, dann Verschiebungen/Löschungen aus dem Kalender übernehmen und Termine schreiben, danach Tagesdaten neu laden. Im Kalender gelöschte Plan-Einheiten stehen in „Woche“ als „im Kalender gestrichen“ mit „Zurückholen“
- [x] ✓ Einheit erfassen (v38): Knopf an Plan- und Garmin-Einheiten (Heute) und unter „Einheiten der Woche“ (Auswertung) → Fenster mit
  Kohlenhydraten (v41: Knöpfe +1 / +½ Scoop Carb-Mix → Kohlenhydrate und Natrium, Werte aus dem Daten-Repository; Gummibärchen-Umrechnung; freie Eingabe), Getränk (+250/+500/+750), Verträglichkeit,
  „Wie lief’s?“, Belastungsempfinden 1–10 (feste Bedeutung je Zahl, v40: Kurzwörter unter 1/3/5/7/10, nach dem Antippen der ganze Text); „✓ Erfasst“ am Knopf, Bearbeiten und Löschen
- [ ] ◐ Nichts gegessen und getrunken (v87, Wunsch des Nutzers 13.12.2026): Schalter im Fenster „Einheit erfassen“ über den Kohlenhydraten; an = 0 g und 0 ml (`einheiten.json → ohne_verpflegung`), Kohlenhydrate und Getränk gesperrt; aus = wieder leer. Ohne Schalter und ohne Eintrag gilt die Verpflegung als unbekannt
- [ ] ◐ Abend & Schlaf (v75, Wunsch des Nutzers 08.12.2026): Karte „Abend“ auf Heute (gestern den ganzen Tag, ab 18 Uhr dazu heute), einmal am Tag beim ersten Öffnen vor 18 Uhr ein Fenster, wenn gestern offen ist („Später“ schließt). Fenster: letzter Bildschirm (Schnellknöpfe 21:30–23:30, v77: „bis kurz vors Schlafen“, oder andere Zeit), Short Form Content ja/nein (v76: bei ja „Bis wann?“), spät noch Süßes (v76: nein/wenig/mittel/viel); „Besonderes“ eingeklappt: Beschwerden (Vortag gestrichelt als Vorschlag), Verletzung mit Text, Fenster offen, spät gegessen, Nickerchen, Alkohol 1/2/3+, Koffein (Uhrzeit); Sonstiges als Text. Gespeichert nur mit „Speichern“ (`abend.json`), ohne Eintrag = keine Angabe. Seite `#/abend`: letzte 14 Abende (mit Sport am Abend aus den Daten), Auswertung aus `health/abend.json` (ab je 8 Nächten mit/ohne, Spanne, „G“ beim Tiefschlaf)
- [x] ✓ 8 Kacheln mit Abweichung vom 28-Tage-Schnitt, Verlauf, HRV-Normalbereich, „G“ für Garmin-Schätzwerte
- [x] ✓ Detailseite je Kachel: 2 Wochen / 1 Monat / 6 Monate / 1 Jahr / Alles (ab Garmin-Uhr), Achse ab 1 Jahr mit Jahreszahl (v37)
- [x] ✓ Sport-Punkte mit Symbolen (erledigt gefüllt, offen als Ring), Legende
- [x] ✓ Wochen-Routine als eigener Punkt in Wochenleiste und Kalender (erledigt; Ring am festen Wochentag, solange in der Woche offen)
- [x] ✓ Diese Woche: Stunden, Sportarten, Wochenleiste (gefüllt = erledigt, Ring = offen), 12 Wochen (iPad)
- [x] ✓ Wettkämpfe: nächste 2 + Saisonziel, Tage bis dahin
- [x] ✓ Kachel Belastung: Fitness (mit Anstieg 7 Tage), Ermüdung, Form (Zone), ein Diagramm 12 Wochen mit drei Linien, Band „frisch“, Hinweis bei hohem Puls-Anteil
- [x] ✓ Detailseite #/belastung: Verlauf (2 Wochen / 1 Monat / 6 Monate / 1 Jahr / Saison / Alles, Gesamt · Rad · Laufen · Schwimmen, Form als Balken mit Zonen, Vorschau gestrichelt, Vergleichsrennen grau, Zielkorridor als grünes Band + Satz „im Korridor / darunter / darüber“ (v36), genutzte Schwellen + Schätzung) und Info
- [x] ✓ Auswertung: Text zur Belastung (`load_note`) mit Link zum Verlauf
- [x] ✓ Ohne Tagesdaten: Hinweis statt Fehler

- [x] ✓ Aufräumen (v81, Auswahl des Nutzers 09.12.2026): „Woche“ und „Steht heute an“ innerhalb eines Tages nach Uhrzeit sortiert;
  Körper-Kacheln färben den Pfeil nur, wenn die Abweichung größer ist als die übliche Schwankung (1 Standardabweichung der letzten 28 Tage,
  bei den Schritten durch √7) – sonst grau; Backup-Hinweis nur ohne Sync; Abend-Seite: „Eintragen“ nur für die letzten zwei Abende,
  noch nicht auswertbare Punkte eingeklappt in einer Zeile; Training-Tab: Statistik · Kleidung · Ausrüstung · Garmin als eine Liste,
  „Letzte Einheiten“ 4 + Ältere eingeklappt, Übungen je Split eingeklappt (mit „n× mehr Gewicht“)

## Navigation (v104, Wunsch des Nutzers 20.12.2026 – Schritt 1 des Umbaus nach Vorbild Pushing Limits/Strava)
- [x] ✓ Pille unten: Heute · Plan · Fortschritt · Mehr (390 × 844, 375 × 812, 820 × 1180, 1376 × 1032 angesehen); auch am iPad unten (Entscheidung des Nutzers)
- [x] ✓ Plan (`#/plan`): Einheiten der Woche wie bisher `#/woche` (blätterbar, Erfassen, Kalender abgleichen), Kalender Gym & Dehnen 5 Wochen, Link Ganze Auswertung; iPad zwei Spalten. `#/woche` leitet um
- [x] ✓ Fortschritt: Unterreiter Belastung · Körper · Statistik · Werte · Abend, Leiste sichtbar, zuletzt gewählter gemerkt (`milon.fortschritt.tab.v1`); Körper = die 8 Kacheln (bleiben auch auf Heute, Entscheidung des Nutzers), Detail zurück zur Herkunft
- [x] ✓ Mehr: Gym und Dehnen (eigene Seiten `#/gym`, `#/dehnen` mit Streak, kein eigener Tab – Entscheidung des Nutzers), Werkzeuge (Kleidung, Ausrüstung, Radkarte, Garmin), Einstellungen. `#/training` leitet auf Mehr um
- [x] ✓ Plan als Wochenansicht (v105, Schritt 2, Entscheidungen des Nutzers 20.12.2026): Kopf mit Stunden erledigt/geplant je Sportart, Gym x/Ziel, Balken Locker/Mittel/Hart (Locker = locker/grundlage/long/technik, Mittel = tempo/schwelle/kraftausdauer, Hart = hit/sprints/wettkampf, sonst „ohne Art“); Tage als 7 Spalten (ab 768 px) bzw. untereinander; Karten erledigt ✓ / geplant gestrichelt / verpasst blass / gestrichen durchgestrichen; Antippen = Fenster mit ganzer Zeile (Erfassen aus dem Fenster geprüft); ‹ › bis 12 Wochen zurück und nächste Woche (Vorschau aus weekly.json, ohne Pushing-Limits-Kraft); vergangene Woche mit Auswertung + „Ganze Auswertung“; Monat mit Punkten aller Sportarten, Stunden je Woche (wie Kopf), Tag antippen = Woche; Wettkampf-Name über dem Tag (390, 375, 820, 1376 px angesehen)
- [x] ✓ Startseite neu (v106, Schritt 3, Entscheidungen des Nutzers 20.12.2026): Steht heute an zuerst; neue Karte „Zu erledigen“ (offene Abende – eigene Abend-Karte entfällt, Fenster beim ersten Öffnen bleibt – und Schwimm-/Rad-/Laufeinheiten der letzten 7 Tage ohne Eintrag, ab 5 eingeklappt; ohne Offenes keine Karte; Ausrüstung bewusst nicht); Einschätzung nur Ampel + Text; „Als Nächstes“ (3 geplante Einheiten ab morgen, antippen = Woche im Plan); „Letzte Woche“ als eigene Karte unten (antippen = letzte Woche im Plan); kleiner Gym-&-Dehnen-Kalender entfällt (Monat im Plan); 8 Körper-Kacheln bleiben. iPhone-Reihenfolge per `order`, iPad zwei Spalten (390, 820, 1376 px angesehen; Abend-Fenster und Sprünge in den Plan geprüft)
- [ ] ◐ Am iPhone/iPad prüfen: Uhrzeit/Tag verschieben und Kleidung aus dem Fenster, Silbentrennung in Safari am iPad hochkant
- [ ] ◐ Am iPhone/iPad prüfen: Zurück aus Routine/Gym-Erfassen/Kleidung/Ausrüstung/Radkarte, Kleidung/Ausrüstung/Radkarte in Mehr (lokal ohne Sync nicht sichtbar)

- [x] ✓ Mehr als Kacheln mit Symbol (v113, Wunsch des Nutzers 22.12.2026): 2 nebeneinander am iPhone, 4 am iPad, Einstellungen doppelt breit; Hinweise der Ausrüstung bleiben rot in der Kachel

## Galaxy (Mehr)
- [x] ✓ Trainings-Galaxy (v119, Wunsch des Nutzers 28.12.2026): jede Einheit ein Stern; Jahres-Arme, Spirale, Milchstraße, Sternkarte (390, 820 und 1376 px angesehen); ruhige Farben oder Sportfarben, Sportarten ausblenden, Stern antippen, Zeitraffer, Ansicht je Gerät gemerkt
- [ ] ◐ Am iPhone/iPad prüfen: flüssiges Drehen, Zoomen mit zwei Fingern, Abstand oben und unten

## Wochen (Fortschritt)
- [x] ✓ Wochen-Grafik wie Strava (v107, Wunsch des Nutzers 21.12.2026, Entscheidungen: eigener Reiter in Fortschritt, eine Sportart, km und Zeit, 12 Wochen + länger): Umschalter Laufen/Rad/Schwimmen, Kilometer/Stunden, 12 Wochen / 6 Monate / 1 Jahr; oben Wert der gewählten Woche (Standard laufende) mit km bzw. Zeit und Einheiten; Linie mit Punkten, laufende Woche gestrichelt; Punkt antippen = Woche mit Tageswerten und „Woche im Plan“; Ø Woche und beste Woche aus fertigen Wochen, Summe über den Zeitraum (390 und 1376 px angesehen)

## Kraft (Fortschritt)
- [x] ✓ Kraftverlauf je Übung (v114, Wunsch des Nutzers 25.12.2026): früher und Milon in einer Kurve, abweichende Varianten grau und ohne Bestwert, Kurve antippen = Datum und Sätze, „Alle Werte“; dieselbe Kurve auf der Übungsseite
- [x] ✓ Sätze pro Muskelgruppe je Woche (10 Wochen) und je Monat, Lücken grau; Beinvolumen neben Rad-/Lauf-TSS und Einheiten an den 2 Tagen nach dem Beintag; Einheiten pro Monat mit Ereignissen; erster Plan gegen Bestwert
- [ ] ◐ Am iPhone/iPad prüfen: Antippen und Ziehen auf den Kurven, Drehen des iPads

## Effizienz und Energie (Fortschritt)
- [x] ✓ Effizienz (v116, Wunsch des Nutzers 25.12.2026): Rad Watt pro Schlag, Laufen Tempo bei 150 bpm, Vergleich zweite gegen erste Hälfte des Zeitraums, Verlauf mit Trendlinie, Werte je Pulsbereich (ältere blasser), Punkt antippen = Einheit; Monat / 3 Monate / Jahr / Alles mit Blättern; „Nur lockere“ (Standard) oder Alle; Rolle oder Draußen (Standard: wo im Zeitraum mehr gefahren wurde)
- [x] ✓ Energie (v116): geschätzte kcal, Kohlenhydrate (mit Spanne) und Fett, Balken pro Woche bzw. Monat, Verbrauchskurven Rad und Laufen mit FatMax; Hinweis auf Schätzung, Quellen im Aufklapper (390, 820 und 1376 px angesehen)
- [ ] ◐ Am iPhone/iPad prüfen: Antippen und Ziehen auf den Kurven

## Werte
- [x] ✓ Gruppen, Verlauf als Linie, PR-Verbesserung, Trendpfeile (iPad 2 Spalten)
- [x] ✓ Garmin-Übungen (v83, Wunsch des Nutzers 10.12.2026): Hinweis auf #/garmin – Drill nur für Beine, einarmig, Tauchen, Sculling, Stilwechsel mitten auf der Bahn; Abschlag/Faust als Kraul (Regeln in app-daten `training/garmin_workout.py`)
- [ ] Schwimm-Workouts wie Pushing Limits (v103, Wunsch des Nutzers 20.12.2026): feste Pause nach jedem Block, Drill bei Beinen/Sculling/Tauchen/einarmig auch im Wechsel mit Kraul, kein Zieltempo – Hinweis auf #/garmin angepasst (Umwandlung in app-daten `training/garmin_workout.py`)
- [x] ✓ Herkunft kurz (v82): unter dem Namen nur „Stand · Quelle“ ohne Dateinamen und doppeltes „Stand“, der ganze Text beim Antippen;
  „Genutzte Schwellen“ in Belastung nennt eine gemeinsame Herkunft nur einmal
- [x] ✓ Unter FTP, Schwellentempo und CSS grau die Schätzung aus dem Training (Spanne, Stand, ggf. Vorschlag), Tipp öffnet Belastung (v33)

## Einstellungen & Daten
- [x] ◐ Mitteilungen (v34): erlauben/abmelden, Test-Mitteilung (startet die Action), Karte ohne Sync bzw. außerhalb der Home-Bildschirm-App mit Hinweis – Empfang und Zahl am Icon nur am Gerät prüfbar
- [x] ✓ Zahl am App-Icon = offene Gym- und Dehn-Einheiten (gleiche Zählung wie die Action, geprüft 02.–11.11.)
- [x] ✓ Übergangszeiten, Töne, Sprachansage, Testknöpfe, Auto-Weiter, Zurücksetzen
- [x] ◐ Gym-Tage (Standard Mo/Mi/Fr), seit v35 für alle Geräte über `milon-settings.json` (neueste Änderung gewinnt) – am zweiten Gerät prüfen
- [x] ✓ Darstellung der App: Hell / Dunkel / Automatisch – unabhängig von „Beim Erfassen: Hell / Schwarz“
- [x] ◐ „Garmin & Plan jetzt abrufen“: startet den Workflow Tagesdaten, zeigt Fortschritt, lädt danach neu; Hinweis bei fehlender Token-Berechtigung (mit echter GitHub-Antwort am Gerät prüfen)
- [x] ◐ Abruf beim ersten Öffnen des Tages (v57): nur wenn `daily.json` nicht von heute ist und heute noch kein Lauf des Workflows (von keinem Gerät, auch kein geplanter) gestartet wurde; ein Versuch pro Gerät und Tag (`milon.health.autoRefresh.v1`), ohne Berechtigung still; oben rechts „Wird abgerufen …“ (am Gerät prüfen)
- [x] ◐ Einheit nachtragen, Verlauf mit Löschen
- [x] ◐ Backup speichern / einspielen, Erinnerung
- [x] ◐ Sync verbinden, abgleichen, trennen; Status-Punkt am Zahnrad
- [x] ◐ Über Milon
- [x] ◐ Einrichtung beim ersten Start, Offline-Betrieb (Service Worker), Warnung bei blockiertem Speicher, Migration `dehnapp.*` → `milon.*`
- [x] ✓ Schneller Start (v118, Wunsch des Nutzers 28.12.2026): zeigt sofort die gespeicherten Daten, öffnet auch bei toter Leitung (nach 3 s), lädt nur geänderte Dateien
