# Fokus-Spiele: Zahlen der Reihe nach finden

Stand: 2026-12-07 · Route `#/fokus` · Einstieg: Heute → „Mehr“ → „Fokus“

Drei Spielarten, alle auf Zeit: Die Zahlen 1 … N liegen zufällig verteilt, man tippt sie in aufsteigender Reihenfolge an.
Niemand stellt etwas ein – jede Spielart hat **20 Level**, und das Level passt sich nach jeder Runde von selbst an.

## Spielstart
- Drei Karten (Tafel, Ringe, Flug) mit kleinem Bild, aktuellem Level, Rekord (höchstes geschafftes Level) und einer Linie bis Level 20. **Ein Tipp startet.**
- Im Dock „‹Spielart› spielen · Level N“ für die zuletzt gespielte Spielart (jüngste `focus:*`-Session; ohne Runde die Tafel).
- Vor jeder Runde 3-2-1 (je 650 ms) über dem verdeckten Feld: „25 Zahlen · 50 s“, ohne Ausgrauen zusätzlich „Gefundene Zahlen bleiben stehen“.
- Ergebnis: Kopf, Punkte, Fehlgriffe, dann was mit dem Level passiert (rauf, bleibt, runter – jeweils mit Grund) und ggf. „Neuer Rekord“. Dock: **„Weiter · Level N“** startet sofort die nächste Runde; „Spielart“ führt zurück zu den Karten, „Fertig“ nach Heute. Details aufklappbar.
- Mit „Bewegung reduzieren“ steht auf Ringe und Flug „Bewegt sich ständig“; spielbar bleiben sie.

## Level-Leiter (`focusSpec`)
| Spielart | Level 1 | Level 7 | Level 13 | Level 20 |
|---|---|---|---|---|
| **Tafel** (Schulte-Tabelle) | 3 × 3, 20 s | 4 × 4, 35 s | 6 × 6, 75 s | 7 × 7, 75 s |
| **Ringe**: drei Ringe, benachbarte gegenläufig | 8 Zahlen, 6 °/s, 25 s | 16 Zahlen, 15 °/s, 40 s | 24 Zahlen, 24 °/s, schwanken, 55 s | 34 Zahlen, 34 °/s, schwanken stark, 65 s |
| **Flug**: Zahlen schwirren frei | 6 Zahlen, 20 s | 12 Zahlen, 35 s | 18 Zahlen, 45 s | 25 Zahlen, 50 s, fast 5 × so schnell |

- Tafel: je Größe (3 × 3 bis 7 × 7) vier Stufen – ausgegraut mit viel Zeit (2 s je Zahl), ausgegraut knapp (1,5 s), nicht ausgegraut mit viel Zeit, nicht ausgegraut knapp.
- Ringe und Flug: bis Level 6 werden gefundene Zahlen blass, ab Level 7 bleiben sie stehen. Ringe schwanken ab Level 11 (die Drehgeschwindigkeit pendelt, auf Level 20 kehrt sie zeitweise um).
- Zeit: auf jedem Level mindestens 1,4 s je Zahl, auf 5 s gerundet (Test).

## Regeln
- Treffer: „Nächste“ zählt weiter; auf den ersten Leveln wird die Zahl blass. Ohne Ausgrauen ist ein Tipp auf eine schon gefundene Zahl ein Fehlgriff (außer dem Doppeltipp innerhalb von 400 ms). Fehlgriff: kurz ockerfarbener Rand, wird gezählt (kein Shake, kein Ton, keine Alarmfarbe).
- Ende: alle gefunden **oder** Zeit abgelaufen. Hintergrund-Tab pausiert Uhr und Bewegung.
- Auto-Level (`nextLevel`): alle gefunden mit höchstens max(2, ⌊N/8⌋) Fehlgriffen → +1; dazu fehlerfrei in höchstens der halben Zeit bis Level 8 → +2. Alle gefunden mit zu vielen Fehlgriffen oder mindestens 75 % gefunden → bleibt. Sonst −1. Grenzen 1 und 20.
- Fortschritt je Spielart in `settings.focusLevels` (`{ level, top, rounds }`, synchronisiert mit den Einstellungen, keine Server-Änderung). Die Bestwerte der ersten Fassung (`focusBest`, nur kurz auf develop) verwirft die Normalisierung.
- Punkte (`scoreFocus`): (5 + Level) je Treffer − 5 je Fehlgriff (nie unter 0); wer alle findet, bekommt Level × übrige angefangene Sekunden.
- Jede Runde ist eine Session (`focus:grid` / `focus:rings` / `focus:fly`) und zählt fürs Tagesziel wie Ketten und Parallel. Keine Attempts: Skills, Liga-Wertung und XP bleiben unberührt. Die Orden „Fehlerfrei“, „Ohne Netz“ und „Bestzeiten“ zählen nur Rechenrunden.

## Technik
- Logik DOM-frei in `src/core/focus.ts` (Tests: `tests/focus.test.ts`), Ansichten in `src/views/focus/` (`launch.ts`, `play.ts`, `result.ts`), CSS in `public/css/views/focus-games.css`.
- Ringe: Jeder Ring ist ein Punkt in der Mitte des Felds, gedreht per CSS-Variable `--rot` (ein Wert je Ring und Frame); die Zahlen liegen per `cqi` relativ zur Mitte und drehen mit `rotate(-var(--rot))` gegen, bleiben also aufrecht (6 und 9 eindeutig). Das Feld schneidet ab (`overflow: clip`), weil Browser die Scrollfläche eines gedrehten Elements als gedrehtes Rechteck rechnen. Kein Level lässt Zahlen überlappen – weder zwischen den Ringen noch auf einem Ring (Test über alle 20 Level).
- Flug (`createSwarm`/`stepSwarm`): Feld 1 × 1,25 (Breite × Höhe). Jede Zahl wandert mit zufällig driftender Richtung; sanftes Ausweichen voreinander und vor den Wänden, danach harte Trennung (Paare, die sich berühren würden, werden auseinandergeschoben und tauschen den Impuls entlang der Verbindungslinie). Teilschritte ≤ 20 ms, ein Ruckler zählt höchstens 100 ms. Der Test lässt den Schwarm 40 s mit unruhigem Takt laufen: nie Überlappung, nie außerhalb des Felds, deutlich durchmischt, Tempo nahe am Ziel. Die Ansicht setzt je Frame nur `--x`/`--y` (verschoben per `transform`, kein Layout).
- Antippen bei `pointerdown` (bewegte Ziele wären beim Loslassen schon weiter), Tastatur über `click` mit `detail === 0`.
- Zurück-Wisch (iOS): `fokus` steht bewusst nicht in `SESSION_ROOTS` – `#/fokus` öffnet immer den Spielstart, nie eine laufende Runde. So bleibt die Swift-Liste und damit der native Fingerabdruck unverändert.

## Kettenrechnen und Parallel: derselbe schnelle Start
`src/views/play-launch.ts`: eine Karte mit der aktuellen Einstellung und dem Bestwert, im Dock „Anpassen“ (Sheet mit den bisherigen Segmenten) und groß „Start“. Die Wahl wird gemerkt (`settings.playSetup`, synchronisiert; nur bekannte Werte, sonst der Standard je Feld). Bei Parallel schlägt die App die Start-Ketten weiter selbst vor (`nextStart`, passt sich dem Können an); eine eigene Wahl gilt nur für den Besuch.

## Hintergrund: was die Forschung trägt
Kurz: Belegt ist, was solche Aufgaben **messen** (visuelle Suche, Verarbeitungstempo, anhaltende Aufmerksamkeit für bewegte Ziele). Dass Üben dieser Aufgaben sich auf Alltag, Schule oder Intelligenz überträgt, ist **nicht** belegt. Die Texte in der App (`focus.why1–3`) sagen genau das.

| Quelle | Aussage | Spielart |
|---|---|---|
| Sánchez-Cubillo et al. (2009), *JINS* 15(3), 438–450, [doi:10.1017/S1355617709090626](https://doi.org/10.1017/S1355617709090626) | Trail Making Test A (Zahlen der Reihe nach verbinden) misst v. a. visuelle Suche und psychomotorisches Tempo – das nächste gut validierte Gegenstück. | alle |
| Khramova et al. (2021), *Sensors* 21(18), 6021, [doi:10.3390/s21186021](https://doi.org/10.3390/s21186021) | 5 × 5-Schulte-Tabelle als Aufmerksamkeitsaufgabe (EEG); kleine Stichprobe, misst statt trainiert. | Tafel |
| Pylyshyn & Storm (1988), *Spatial Vision* 3(3), 179–197, [PDF](https://ruccs.rutgers.edu/images/personal-zenon-pylyshyn/docs/storm88.pdf) | Grundlage des „Multiple Object Tracking“: mehrere bewegte Ziele gleichzeitig verfolgen. | Ringe, Flug |
| Meyerhoff, Papenmeier & Huff (2017), *Atten. Percept. Psychophys.* 79, 1255–1274, [doi:10.3758/s13414-017-1338-1](https://doi.org/10.3758/s13414-017-1338-1) | Übersicht: MOT als Modell dynamischer, anhaltender Aufmerksamkeit. | Ringe, Flug |
| Vater, Gray & Holcombe (2021), *Psychon. Bull. Rev.* 28, 1458–1483, [doi:10.3758/s13423-021-01892-2](https://doi.org/10.3758/s13423-021-01892-2) | Kritische Übersicht zu NeuroTracker (3D-MOT-Training): kaum belastbare Belege für Transfer. | Ringe, Flug (Vorbehalt) |
| Harenberg et al. (2022), *Sci. Med. Football* 6(3), 355–362, [doi:10.1080/24733938.2021.1965201](https://doi.org/10.1080/24733938.2021.1965201) | RCT: 3D-MOT-Training verbesserte nur die trainierte Aufgabe, nicht Entscheidungen im Fußball. | Ringe, Flug (Vorbehalt) |
| Ball et al. (2002), *JAMA* 288(18), 2271–2281, [doi:10.1001/jama.288.18.2271](https://doi.org/10.1001/jama.288.18.2271) | ACTIVE: Tempotraining unter Zeitdruck brachte große, dauerhafte Gewinne im Tempo – ohne Effekt auf Alltagsfunktionen nach 2 Jahren. | alle (Zeitlimit) |
| Caviola et al. (2017), *Front. Psychol.* 8, 1488, [doi:10.3389/fpsyg.2017.01488](https://doi.org/10.3389/fpsyg.2017.01488) | Zeitdruck und Mathe-Angst verändern Strategien → großzügige Zeit (≥ 1,4 s je Zahl), knappe Runden senken das Level automatisch. | alle (Vorbehalt) |
| Simons et al. (2016), *Psychol. Sci. Public Interest* 17(3), 103–186, [doi:10.1177/1529100616661983](https://doi.org/10.1177/1529100616661983) | Brain-Training: starke Belege für die trainierte Aufgabe, wenig für Alltag. | alle |
| Sala & Gobet (2019), *Trends Cogn. Sci.* 23(1), 9–20, [doi:10.1016/j.tics.2018.10.004](https://doi.org/10.1016/j.tics.2018.10.004) | Meta-Analysen: Ferntransfer von kognitivem Training ≈ 0. | alle |

Geprüft per Websuche gegen Verlags- und PubMed-Central-Einträge (Scite war ohne Abo nicht nutzbar); keine Rückzugsmeldung gefunden.

**Nicht behaupten:** „macht schlauer“, „steigert den IQ“, „verbessert die Konzentration in Schule/Beruf“, „hilft bei ADHS“, „erhöht das Lesetempo“, „beugt Demenz vor“, „wissenschaftlich bewiesen“, „wie bei Profisportlern“.
