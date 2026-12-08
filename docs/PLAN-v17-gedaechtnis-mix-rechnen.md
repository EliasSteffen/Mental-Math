# Plan v17 – Vier Gedächtnis-Spiele, „Weiter mischen“, Rechnen in neuen Formaten

Stand: 2026-12-08 · Basis: `develop` nach v16 und den Denkspielen (Paket B2, [PLAN-v16](PLAN-v16-gehirn-workout.md)) ·
Umsetzung in sechs Paketen (§7), auf Wunsch des PO parallel gebaut und in **einem** Pull Request nach `develop` zusammengeführt (§9).

## 0. Wunsch und Entscheidungen des Product Owners (2026-12-08)

Wunsch: vier Gedächtnistests nach dem Vorbild von humanbenchmark.com (Verbal, Number, Sequence und Visual Memory),
beliebig viele gemischte Runden und Rechnen nicht nur im Sprint-Format.

| Frage | Entscheidung |
|---|---|
| Wie laufen die Gedächtnis-Spiele? | **Ab eigenem Level**: Jede Runde startet bei deiner Spanne, wird nach jedem Treffer länger und endet nach 3 Fehlern oder etwa 90 s. Das Level passt sich an, der Rekord wird gezeigt. Alle vier dürfen ins Workout. |
| Beliebig viele gemischte Runden? | **„Noch eine Runde“**: Nach dem Workout (und auf Heute) hängt „Weiter mischen“ je eine gemischte Runde an, so lange man will. |
| Welche Rechenformate neben dem Sprint? | **Alle vier**: Kette und Schätzen mit Level-Leiter, „Stimmt das?“, „Was ist größer?“, „Zahlenziel“. |
| Bereich des Wort-Spiels | **Gedächtnis**. |

## 1. Überblick

| Was | Bereich | Spiel-ID | Route | Dauer | Workout |
|---|---|---|---|---|---|
| **Zahlen merken** (Zahlenspanne) | Gedächtnis | `digits` | `#/spiel/digits` | bis 3 Fehler, ca. 90 s | ja |
| **Leuchtfolge** (Reihenfolge von Feldern) | Gedächtnis | `lights` | `#/spiel/lights` | bis 3 Fehler, ca. 90 s | ja |
| **Muster merken** (Felder auf einen Blick) | Gedächtnis | `pattern` | `#/spiel/pattern` | bis 3 Fehler, ca. 90 s | ja |
| **Schon gesehen?** (Wörter wiedererkennen) | Gedächtnis | `seen` | `#/spiel/seen` | 60 s oder 3 Fehler | ja |
| **Weiter mischen** | – | – | `#/workout` | beliebig viele Runden | – |
| **Kettenrechnen** mit Leiter | Rechnen | `chain` | `#/spiel/chain` | 90 s | ja (neu) |
| **Schätzen** mit Leiter | Rechnen | `estimate` | `#/spiel/estimate` | 60 s | ja (neu) |
| **Stimmt das?** | Rechnen | `verify` | `#/spiel/verify` | 60 s | ja |
| **Was ist größer?** | Rechnen | `compare` | `#/spiel/compare` | 60 s | ja |
| **Zahlenziel** | Rechnen | `target` | `#/spiel/target` | 90 s | ja |

Danach hat **Gedächtnis** sechs Spiele (Verschwinden, Schimpanse und die vier neuen), **Rechnen** sechs Workout-Spiele
(Sprint plus die fünf Formate; Paralleles Kettenrechnen, Eigenes Training und Mini-Case bleiben außerhalb).

Alle neuen Spiele laufen im Runner der Denkspiele (`src/views/drill/play.ts`: Fokus-Modus, Countdown, ✕ pausiert,
Pause im Hintergrund, Tastatur, Ergebnis mit Level-Leiter). Dafür wird er für Spannen-Spiele erweitert (§6).

## 2. Gedächtnis: vier neue Spiele

### 2.1 Vorbild und Abgrenzung

Vorbild sind die vier Gedächtnistests auf humanbenchmark.com, die der PO genannt hat. Wir bauen die klassischen
Aufgaben dahinter in eigener Form, keine Kopie:

| Vorbild | Klassische Aufgabe | Bei uns |
|---|---|---|
| Number Memory | Zahlenspanne vorwärts (*digit span*) | Zahlen merken |
| Sequence Memory | Corsi-Blöcke (Reihenfolge von Orten) | Leuchtfolge |
| Visual Memory | Muster-Gedächtnis (*visual patterns*) | Muster merken |
| Verbal Memory | Fortlaufendes Wiedererkennen (*continuous recognition*) | Schon gesehen? |

- **Eigenes** sind Namen, Aussehen (Calchead-Design, Bereichsfarbe Gedächtnis, Symbole statt nur Farbe), Leiter
  (Level 1–20, Start beim eigenen Level, Rundenende nach 3 Fehlern oder Zeit) und Texte. Übernommen wird kein Text,
  keine Grafik, keine Farbe und kein Ablauf 1:1.
- Die Seite selbst war aus der Arbeitsumgebung nicht erreichbar (Netz gesperrt). Anzeigezeiten, Leben und Statistik des
  Originals sind deshalb **nicht geprüft**; die Werte unten sind eigene Startwerte.
- Richtwerte aus der Literatur für die Kalibrierung: Die Corsi-Spanne liegt bei Erwachsenen im Mittel bei etwa 5–6
  ([Corsi block-tapping test](https://en.wikipedia.org/wiki/Corsi_block-tapping_test)); die Zahlenspanne
  vorwärts gilt als etwa 7 ± 2. Quellen für die Lernen-Texte werden bei der Umsetzung geprüft wie in
  [FOKUS-SPIELE.md](FOKUS-SPIELE.md).

### 2.2 Gemeinsame Spannen-Leiter (`src/core/span.ts`, DOM-frei)

Gilt für Zahlen merken, Leuchtfolge und Muster merken. „Länge“ heißt je Spiel: Ziffern, Felder in der Folge,
Felder im Muster.

- **Level 1–20** wie alle Spiele. **Startlänge** `s(L) = 3 + ⌊(L − 1) / 2⌋`, also 3 auf Level 1 bis 12 auf Level 20.
  **Ungerade Level zeigen langsam, gerade schnell** (Tempo je Spiel in §2.3–2.5). So ist jeder Level-Schritt spürbar,
  ohne dass die Länge springt.
- **Ablauf einer Runde**: Der erste Versuch hat die Startlänge. Geschafft → nächster Versuch mit Länge + 1.
  Nicht geschafft → ein Fehler, gleiche Länge noch einmal mit neuer Aufgabe. Die Runde **endet nach 3 Fehlern oder
  wenn 90 s um sind**. Die Uhr unterbricht keinen Versuch: Ein angefangener Versuch wird zu Ende gespielt, dann kommt
  das Ergebnis. Beim Merken gibt es keinen Zeitdruck außer der Anzeigezeit.
- **Ergebnis**: längste geschaffte Länge `b` dieser Runde und `h = b − s(L)` (ohne geschafften Versuch `h = −1`).
- **Level danach**:

  | Ergebnis | Level |
  |---|---|
  | `h ≥ 2` (mindestens zwei Längen über dem Start geschafft) | +2 |
  | `h = 1` | +1 |
  | `h = 0` (nur die Startlänge geschafft) | bleibt |
  | `h = −1` (nichts geschafft) | −2 |

  Grenzen 1 und 20. Weil +2 Level eine Länge mehr bedeuten, pendelt sich der Start bei deiner Spanne ein. Der
  Einstieg geht schnell: Wer 7 Ziffern schafft, steht nach drei, vier Runden dort.
- **Rekord**: längste je geschaffte Länge, neu in `FocusProgress.best` (optional; Normalisierung: ganze Zahl 1–99).
  `top` bleibt „höchstes geschafftes Level“ (geschafft heißt `h ≥ 1`), wie bei allen Leitern.
- **Ergebnis-Bildschirm**: „Bis 9 Ziffern“, darunter Level vorher → nachher mit Grund („Zwei Längen über dem Start:
  zwei Level höher“) und gegebenenfalls „Neuer Rekord: 9“.
- **Session** `drill:<spiel>` mit `n` = Versuche, `correct` = geschaffte Versuche. Keine Attempts, also keine Wirkung
  auf Rechen-Kategorien, Liga oder XP.

### 2.3 Zahlen merken (`digits`)

- Eine Zahl mit n Ziffern erscheint groß in der Mitte (`tabular-nums`). Eine dünne Linie zeigt die restliche
  Anzeigezeit. Danach ist das Feld leer, und man tippt die Zahl: Ziffernblock der App bei `useKeypad`, sonst Tastatur,
  dazu „Löschen“ und „Prüfen“ (Enter).
- **Anzeigezeit**: langsam 1,0 s + 0,5 s je Ziffer, schnell 0,5 s + 0,3 s je Ziffer.
- **Zahlen**: erste Ziffer nie 0, keine Ziffer dreimal hintereinander, keine Läufe wie 1234 oder 9876 ab vier
  Ziffern (zu leicht zu bündeln). Ab 13 Ziffern bricht die Anzeige in zwei Zeilen um; die Schrift passt sich der
  Breite an (375 px: 12 Ziffern in einer Zeile).
- **Rückmeldung**: richtig → kurz „✓ 8 Ziffern“, dann die nächste Länge. Falsch → beide Zahlen untereinander,
  abweichende Ziffern unterstrichen (nicht nur farbig), 1,6 s lang.

### 2.4 Leuchtfolge (`lights`)

- Raster aus Feldern: **3 × 3 auf Level 1–8, 4 × 4 ab Level 9** (fest für die ganze Runde). Die Felder leuchten
  nacheinander auf, danach tippt man sie in derselben Reihenfolge. Jeder Tipp leuchtet kurz zur Bestätigung.
- **Tempo**: langsam 600 ms Leuchten + 250 ms Pause, schnell 400 ms + 150 ms.
- **Folge**: nie zweimal dasselbe Feld direkt hintereinander. Ein Feld darf später noch einmal vorkommen; das ist
  nötig, sobald die Folge länger ist als das Raster.
- **Fehler**: Der erste falsche Tipp beendet den Versuch. Dann zeigt das Raster die Folge mit Nummern 1…n auf den
  Feldern (1,6 s), das falsche Feld markiert mit ✕.
- **Eingabe** bei `pointerdown`. Tastatur: im 3 × 3 die Ziffern 1–9 wie auf dem Ziffernblock der App (1 oben links);
  im 4 × 4 Pfeiltasten und Leertaste. Für Screenreader sind die Felder Knöpfe („Zeile 2, Spalte 3“), und während der
  Vorführung sagt eine Live-Region die Felder an. Das macht die Aufgabe sprachlich statt räumlich; als Ausweg ist es
  in Ordnung.
- Das Leuchten ist ein Farb- und Helligkeitswechsel mit Punkt-Symbol, ohne Bewegung oder Skalierung; „Bewegung
  reduzieren“ braucht daher keine eigene Fassung.

### 2.5 Muster merken (`pattern`)

- k Felder leuchten **gleichzeitig** auf (langsam 1,6 s, schnell 1,0 s), dann sehen alle Felder gleich aus. Man tippt
  die k Felder in beliebiger Reihenfolge an. Gefundene bleiben markiert, falsche bekommen ein ✕.
- **Raster wächst mit k** (auch innerhalb einer Runde): 3–4 Felder 3 × 3, 5–7 Felder 4 × 4, 8–11 Felder 5 × 5,
  ab 12 Feldern 6 × 6.
- Ein Versuch ist geschafft, wenn alle k Felder gefunden sind, bevor 3 falsche getippt sind. Sonst zeigt das Raster
  1,2 s lang die Lösung.
- **Muster**: zufällig, aber nie eine ganze Zeile oder Spalte (zu leicht zu merken).
- Tastatur wie bei der Leuchtfolge (Pfeile und Leertaste; im 3 × 3 auch 1–9).

### 2.6 Schon gesehen? (`seen`)

Hier gibt es keine Länge. Das Spiel nutzt deshalb die **Leiter der Denkspiele** (`core/drill.ts`: 20 Level = 5 Stufen
× 4, Ziel in Richtigen, auf, bleiben, ab). Wie bei den anderen drei endet eine Runde nach 3 Fehlern, spätestens aber
nach 60 s.

- Ein Wort nach dem anderen. Zwei Knöpfe: **„Neu“** (links) und **„Schon gesehen“** (rechts); Tasten ← und →.
  Nach jeder Antwort kommt sofort das nächste Wort.
- **Folge**: Ab dem fünften Wort sind etwa 40 % Wiederholungen eines früheren Worts. Ein Wort kann mehrmals
  wiederkommen.
- **Stufen**:

  | Stufe | Abstand einer Wiederholung (Wörter) | Ähnliche neue Wörter | Zeit je Wort |
  |---|---|---|---|
  | 0 (Level 1–4) | 1–6 | – | frei |
  | 1 (5–8) | 2–12 | – | frei |
  | 2 (9–12) | 4–20 | – | 3 s |
  | 3 (13–16) | 6–30 | 15 % (z. B. „Maus“ nach „Haus“) | 2,5 s |
  | 4 (17–20) | 8–45 | 25 % | 2 s |

  Ein ähnliches Wort ist **neu**; wer „Schon gesehen“ tippt, macht einen Fehler. Zu spät zählt als Fehler.
- **Runde**: 60 s oder 3 Fehler. **Ziel** (Richtige, Startwerte): 18 am Stufenanfang, je Level der Stufe +3
  (18, 21, 24, 27). Aufstieg: Ziel erreicht; bleibt ab 70 % des Ziels; sonst −1.
- **Wortlisten** `src/core/drill/words-seen-de.ts` und `words-seen-en.ts`:
  - je etwa 800 häufige, konkrete Substantive mit 3–8 Buchstaben, ohne Eigennamen und ohne Anstößiges,
  - dazu je etwa 120 Paare, die sich nur in einem Buchstaben unterscheiden.
  - Die Listen schreibt die Umsetzung; der PO sieht sie vor dem Merge durch.
  - Tests: keine Doppelten, Längen, Paare stehen beide in der Liste und unterscheiden sich in genau einem Buchstaben.

### 2.7 Gedächtnis im Profil und im Workout

- **Gedächtnis-Wert** = Mittel aus den Level-Werten (`levelScore`) der gespielten Leiter-Spiele (Verschwinden,
  Zahlen merken, Leuchtfolge, Muster merken, Schon gesehen?) und dem Schimpansen-Wert (`chimpScore`).
- **Im Workout**: Alle vier neuen Spiele sind Workout-Spiele; Verschwinden bleibt es, der Schimpanse bleibt außerhalb.
  Der Bereich wählt wie bisher das am längsten nicht gespielte Spiel.
- **Hinweis**: Neue Spiele beginnen auf Level 1 und ziehen den Mittelwert beim ersten Spielen kurz nach unten. Die
  Spannen-Leiter steigt anfangs um +2 je Runde, deshalb ist das nach wenigen Runden ausgeglichen.

## 3. Weiter mischen: beliebig viele gemischte Runden

### 3.1 Ablauf

1. Das Workout bleibt **3 geplante Runden**. Nach der dritten kommt wie bisher „Workout geschafft“ mit Serie, Runden
   und Profil vorher → nachher.
2. Darunter steht neu groß **„Weiter mischen“** und klein „Fertig“ (bisher „Fertig“ und „Weiterspielen“ zu den
   Spielen).
3. „Weiter mischen“ hängt **eine** Extra-Runde an und zeigt den gewohnten Übergang: „Extra-Runde 1“, Bereich, Spiel,
   Level, Ziel, „Los“, „Dieses Spiel überspringen“. Neu dazu kommt „Fertig“.
4. Nach jeder Extra-Runde zeigt der Übergang das Ergebnis und schon die **nächste** Extra-Runde. Das geht beliebig oft
   weiter.
5. **„Fertig“** (oder ✕) führt zur Bilanz: alle Runden des Tages und das Profil vorher → nachher, gerechnet ab dem
   Start des Workouts. Ab sechs Runden ist die Liste eingeklappt („Alle 9 Runden“).

### 3.2 Wahl der nächsten Extra-Runde (`nextMixRound` in `core/workout.ts`, DOM-frei)

1. **Bereich**: aus allen sechs Bereichen außer dem der letzten Runde. Gewählt wird der mit der **längsten Pause**;
   „zuletzt gespielt“ zählt die Runden dieses Laufs mit. Bei Gleichstand entscheidet der Seed.
2. **Jede dritte Extra-Runde** geht in den **schwächsten Bereich** (Abstand ≥ 8 wie im Workout, `extraDomain`),
   wenn er nicht gerade dran war.
3. **Spiel im Bereich**: das am längsten nicht gespielte Workout-Spiel. Rechnen wechselt so zwischen den sechs
   Formaten (§4.7).
4. **Seed** `mix:<Tag>:<Rundennummer>`. Die Runde wird beim Anhängen gespeichert, also bringt Neuladen dieselbe
   Runde.

So kommen alle sechs Bereiche reihum dran, nie zweimal derselbe hintereinander, und der schwächste öfter.

### 3.3 Daten

- `WorkoutPlan` bekommt `base` (Anzahl geplanter Runden, 3). Ältere gespeicherte Läufe: `base = rounds.length`.
- `appendMixRound(run, round)` hängt an `plan.rounds` an. `workoutDone(run)` = `results.length ≥ base` ersetzt
  `runDone` für „Workout geschafft“. `nextRound` liefert weiter die nächste geplante, noch nicht gespielte Runde.
- `parseRun`: höchstens 100 Runden statt 6; danach bietet die App „Weiter mischen“ nicht mehr an (Schutz vor kaputten
  Daten, kein echtes Limit).
- Gespeichert wird wie bisher geräte-lokal in `mm.workout`, nach jeder Runde. Am nächsten Tag beginnt ein neuer Lauf.

### 3.4 Heute

- **Workout noch offen**: unverändert.
- **Workout geschafft**:
  - Kopfzeile „Workout geschafft · 2 Extra-Runden“.
  - Großer Knopf **„Weiter mischen“** (startet direkt den Übergang zur nächsten Extra-Runde), darunter
    „Lieber selbst wählen“ (Spiele).
- **Rundenleiste**: drei Abschnitte für das Workout; in Extra-Runden ist sie voll und hat daneben einen Zähler „+2“.
  Sie wächst nicht endlos.

### 3.5 Zählen

- Jede gespielte Runde ist wie bisher eine Session und zählt für Serie und Tagesziel. Das Tagesziel (3 Runden) ist
  nach dem Workout erfüllt; Extra-Runden zählen einfach weiter.
- Übersprungene Runden zählen nicht.
- **Nutzungsdaten** (`TAP_IDS`): `workout.more` (Weiter mischen nach dem Workout), `workout.finish` (Fertig in
  Extra-Runden), `today.more` (Weiter mischen auf Heute).

## 4. Rechnen in neuen Formaten

### 4.1 Überblick

| Format | Was man tut | Dauer | Aufgaben aus | Versuche (Attempts) |
|---|---|---|---|---|
| Sprint | so viele Aufgaben wie möglich | 60 s | Kategorie der Runde | ja (wie bisher) |
| **Kette** | Schritte nacheinander verrechnen, Ergebnis tippen | 90 s | eigener Erzeuger (`core/chain.ts`) | nein |
| **Schätzen** | Ergebnis überschlagen, innerhalb der Toleranz | 60 s | `est.*`, `big.*`, `pct.of`, `frac.of`, `mult.*` | ja, mit `estimate: true` wie im Training |
| **Stimmt das?** | „53 × 4 = 212“ stimmt oder stimmt nicht | 60 s | Formel-Typen (§4.4) | nein |
| **Was ist größer?** | zwei Terme vergleichen | 60 s | Formel-Typen und `est.*` | nein |
| **Zahlenziel** | aus Zahlen eine Zielzahl bauen | 90 s | eigener Erzeuger mit Löser | nein |

Alle fünf neuen Formate nutzen die **Leiter der Denkspiele** (20 Level = 5 Stufen × 4; Ziel in Richtigen; Aufstieg
mit höchstens max(2, Ziel/5) Fehlern; bleibt ab 70 %; sonst −1). Alle Ziele unten sind Startwerte und werden mit echten
Spieldaten nachjustiert.

### 4.2 Kette mit Leiter (`chain`, Paket G2 aus v16)

- **Ablauf**: Die Startzahl erscheint, dann die Schritte nacheinander („+ 7“, „× 3“ …). Nach dem letzten Schritt tippt
  man das Ergebnis. Ist es falsch, zeigt die Runde 1,6 s lang die Zwischenergebnisse.
- **Stufen**:

  | Stufe | Schritte | Rechenarten | Zahlen | Zeit je Schritt |
  |---|---|---|---|---|
  | 0 | 4 | + − | bis 60 | 1,6 s |
  | 1 | 5 | + − × | bis 120 | 1,4 s |
  | 2 | 6 | + − × ÷ | bis 200 | 1,2 s |
  | 3 | 7 | + − × ÷ | bis 400 | 1,0 s |
  | 4 | 8 | + − × ÷ | bis 400 | 0,8 s |

- **Ziel**: Richtige Ketten in 90 s, 4 am Stufenanfang, je Level +1.
- Der Erzeuger `chainTask` bekommt eine Spezifikation statt `Level` 1–3; die alten drei Stufen bleiben als Spezialfall.
- Die **freie Kette** (`#/chain` mit Stufe und Tempo, Bestwert-Serie) bleibt erreichbar: über „Eigene Einstellung“ auf
  der Einführung des Leiter-Spiels und unter Spiele → Rechnen → Eigenes Training.

### 4.3 Schätzen mit Leiter (`estimate`)

- Aufgaben wie im Sprint, aber die Antwort zählt innerhalb einer Toleranz.
  - **Toleranz je Stufe**: ±10 %, ±8 %, ±6 %, ±5 %, ±4 %.
  - **Aufgaben je Stufe**: Stufe 0 `est.mult` und `est.pct` (Schwierigkeit Leicht), Stufe 1 dazu `est.div`, Stufe 2
    dazu `big.mult` und `big.div`, Stufe 3 Mittel, Stufe 4 Schwer.
- **Ziel**: 6 am Stufenanfang, je Level +1.
- **Versuche** werden wie im Schätz-Training gespeichert (`estimate: true`) und fließen in die Kategoriewerte.
- Die bisherige Variante „Schätzen ±5 %“ im Training (`#/train/all?est=1`) bleibt.

### 4.4 Stimmt das? (`verify`)

- Eine Gleichung mit einem Ergebnis, zwei Knöpfe: **„Stimmt“** und **„Stimmt nicht“** (Tasten ← →). In der Hälfte
  der Fälle stimmt das Ergebnis.
- **Nur Formel-Typen mit exaktem Ergebnis** (`VERIFY_SUBTYPES`, im Test geprüft: Prompt höchstens 24 Zeichen,
  keine relative Toleranz; die kleine absolute Toleranz von `big.*` und `pct.of` gilt nur fürs Runden der Anzeige).
  - Stufe 0: `table.mul`, `table.div`, `tricks.subround`
  - Stufe 1: `mult.2x1`, `mult.easy`, `div.exact`, `tricks.x11`
  - Stufe 2: `mult.2x2`, `mult.square`, `pct.of`, `frac.of`, `tricks.*`
  - Stufe 3: `big.mult`, `big.div`, `div.decimal`, `pct.of`
  - Stufe 4: alle gemischt
  - Textaufgaben wie Break-even oder Payback eignen sich nicht: Ihr Prompt ist ein Satz.
- **Falsche Ergebnisse sind plausibel**: Stufe 0–1 um 1–10 % daneben oder eine Ziffer anders; Stufe 2–3 mit richtiger
  letzter Ziffer, aber anderem Wert, oder ein Zahlendreher; Stufe 4 nur eine mittlere Stelle um ±1. Kommafehler (× 10)
  sind zu leicht zu erkennen und kommen selten.
- **Ziel**: 14 am Stufenanfang, je Level +2.

### 4.5 Was ist größer? (`compare`)

- Zwei Karten nebeneinander, man tippt die größere (Tasten ← →).
- **Erzeugung**: zwei Aufgaben desselben Typs. Ihr Verhältnis muss im Fenster der Stufe liegen, sonst wird neu
  gewürfelt. Gleich große Werte kommen nie vor.

  | Stufe | Verhältnis größer : kleiner | Typen |
  |---|---|---|
  | 0 | 1,25–2 | `table.mul`, `mult.2x1` |
  | 1 | 1,12–1,4 | dazu `mult.easy`, `div.exact` |
  | 2 | 1,06–1,2 | `pct.of`, `frac.of`, `mult.2x2` |
  | 3 | 1,03–1,1 | dazu `big.*`, `est.*` |
  | 4 | 1,01–1,05 | gemischt, auch verschiedene Typen gegeneinander (Bruch gegen Prozent) |

- **Ziel**: 12 am Stufenanfang, je Level +2.

### 4.6 Zahlenziel (`target`)

- Oben steht die **Zielzahl**, darunter 3–5 **Zahlen-Kärtchen** und die vier Rechenzeichen.
- **Bedienung**: Kärtchen antippen, Rechenzeichen, zweites Kärtchen. Die beiden werden zu einem neuen Kärtchen mit dem
  Zwischenergebnis. „Zurück“ nimmt den letzten Schritt zurück. Sobald ein Kärtchen die Zielzahl zeigt, ist die
  Aufgabe gelöst.
- **Regeln**:
  - Jede Zahl höchstens einmal; nicht alle müssen verwendet werden.
  - Nur ganze Zahlen ab 0: ÷ nur ohne Rest, − nicht unter 0.
  - „Lösung zeigen“ zeigt 2 s lang einen kürzesten Weg und zählt als falsch.
  - Tastatur: 1–5 wählt ein Kärtchen, + − * / das Rechenzeichen, Rücktaste nimmt zurück.
- **Stufen**:

  | Stufe | Zahlen | Rechenarten | Zielzahl | mindestens nötige Schritte |
  |---|---|---|---|---|
  | 0 | 3 aus 1–9 | + − | 5–30 | 1 |
  | 1 | 4 aus 1–10 | + − × | 10–60 | 2 |
  | 2 | 4 aus 1–10 | + − × ÷ | 20–150 | 2 |
  | 3 | 5, eine aus 25/50/75/100 | + − × ÷ | 100–500 | 2 |
  | 4 | 5, eine aus 25/50/75/100 | + − × ÷ | 100–999 | 3 |

- **Erzeuger und Löser** (`core/math/target.ts`):
  - Der Erzeuger baut einen zufälligen Rechenbaum über eine Teilmenge der Zahlen.
  - Der Löser probiert alle Paar-Kombinationen (bei höchstens 5 Zahlen schnell genug) und findet den kürzesten Weg.
  - Verworfen werden Aufgaben, deren Ziel einer Startzahl gleicht oder deren kürzester Weg kürzer ist, als die Stufe
    verlangt.
  - Test über 10.000 Aufgaben: lösbar, Regeln eingehalten, Löser unter 5 ms je Aufgabe.
- **Ziel**: 3 gelöste Aufgaben in 90 s am Stufenanfang, je Level +1.

### 4.7 Rechnen im Workout und beim Mischen

- Rechnen hat sechs Workout-Spiele: Sprint, Kette, Schätzen, Stimmt das?, Was ist größer?, Zahlenziel. Der Bereich
  wählt wie alle das am längsten nicht gespielte; so wechseln die Formate von selbst.
- **Mit Ziel Case Interview** wählt die Rechen-Runde nur zwischen **Sprint** (Business oder Exhibits, wie bisher) und
  **Schätzen**. Die anderen Formate haben keine Case-Aufgaben.
- **Startlevel aus dem Rechenwert**: Spielt man ein Rechenspiel mit Leiter zum ersten Mal und hat schon einen
  Kategoriewert, beginnt es auf dem Level, das diesem Wert entspricht, minus 2 (`levelFromScore`, Umkehrung von
  `levelScore`). Wer gut rechnen kann, fängt nicht bei „2 × 3“ an. Auch der Sprint bekommt das, wenn er noch nie
  gespielt wurde.

### 4.8 Rechnen-Wert im Gehirnprofil

- **Bisher**: Mittel der Kategoriewerte (aus allen Attempts); ohne Attempts das Sprint-Level.
- **Neu**: `(2 × Kategoriewert + Mittel der Level-Werte aller gespielten Rechenspiele mit Leiter) / 3`. Ohne
  Kategoriewert zählen nur die Level-Werte.
- So zählen alle Formate mit, die Kategorien bleiben aber das Hauptgewicht.
- Mit dem Startlevel aus §4.7 sinkt der Wert beim ersten Spielen eines neuen Formats höchstens um ein paar Punkte.
  Beispiel: Kategoriewert 82 → Start auf Level 14 (Wert 70) → (164 + 70) / 3 = 78. Danach gleicht er sich an.
- Die Gewichtung ist ein Vorschlag und lässt sich ohne Datenänderung anpassen; Test mit festen Beispielen.

## 5. Zusammengefasst: was sich an Workout und Profil ändert

- Workout: weiter 3 Runden aus 3 der 6 Bereiche (v16 §3). Neu: mehr Spiele je Bereich (Gedächtnis 5 im Workout,
  Rechnen 6), danach „Weiter mischen“ mit beliebig vielen Extra-Runden.
- Profil Gedächtnis: Mittel über sechs Spiele statt zwei. Profil Rechnen: Formel aus §4.8.
- Spiele-Seite und Bereichsseiten: neue Einträge. Gedächtnis und Rechnen werden länger; Reihenfolge = Workout-Spiele
  zuerst, Sonderformen (Schimpanse, Parallel, Eigenes Training) danach.
- Lernen: je neues Spiel eine Seite (`GUIDED`, Namespace `wissen`: Worum es geht, So spielst du, So steigt das Level,
  Tipp, Was das Spiel übt), ehrlich wie bisher: Geübt wird die Aufgabe selbst; eine Übertragung auf Alltag oder
  Intelligenz ist nicht belegt.

## 6. Technik

- **Typen** (`src/types.ts`):
  - `DrillGame` um `digits`, `lights`, `pattern`, `seen`, `chain`, `estimate`, `verify`, `compare`, `target`
    erweitern. `chain` und `estimate` gibt es als `GameId` schon; ihre `href` wechseln auf `#/spiel/…`.
  - `FocusProgress.best?: number` für den Rekord der Spannen-Spiele (Normalisierung in den Einstellungen,
    Sync unverändert).
- **Kern** (DOM-frei, mit RNG, Tests):
  - `core/span.ts`: Spannen-Leiter mit `spanSpec`, `nextSpanLevel` und Lauf-Zustand.
  - `core/drill.ts`: `DRILL_DOMAIN` um Gedächtnis und Rechnen, Zieltabelle, `kind: 'count' | 'span'`.
  - Erzeuger in `core/drill/`: `digits.ts`, `lights.ts`, `pattern.ts`, `seen.ts` und die Wortlisten.
  - Rechenformate in `core/math/`: `verify.ts`, `compare.ts`, `target.ts` (mit Löser), `estimate.ts`. `core/chain.ts`
    nimmt eine Spezifikation an.
  - `core/workout.ts`: `base`, `appendMixRound`, `nextMixRound`, `workoutDone`, Case-Regel für Rechen-Formate.
  - `core/brain-profile.ts`: Gedächtnis über sechs Spiele, Rechnen nach §4.8, `levelFromScore`.
  - `core/domains.ts`: neue `GAMES`-Einträge.
- **Seiten**:
  - `views/drill/play.ts`: Runner mit selbst getakteten Spannen-Runden (Versuche statt Uhr-Ende; die Uhr endet erst
    nach dem laufenden Versuch).
  - Neue Brettspiel-Dateien: `views/drill/boards-memory.ts` und `views/drill/boards-math.ts`; `boards.ts` bleibt für
    die sechs Denkspiele.
  - `views/drill/index.ts`: Ergebnistexte für Spannen („Bis 9 Ziffern“, Rekord).
  - `views/workout.ts` (Weiter mischen, Bilanz), `views/home.ts` (Karte nach dem Workout), `views/game-info.ts`,
    `views/lernen-games.ts`.
- **Texte**: Namespaces `drill` (Spiele), `brain` (Weiter mischen, Extra-Runde, Bilanz) und `wissen` (Lernen),
  jeweils Deutsch und Englisch.
- **CSS**: `public/css/views/drill.css` um Raster (Leuchtfolge, Muster), Zahlenanzeige, Wortkarte, Vergleichskarten
  und Zahlenziel-Kärtchen; kompakte Regeln für 375 × 667 wie bei den Denkspielen.
- **Zeit**: Anzeige- und Leuchtzeiten über `performance.now()` und `requestAnimationFrame`. Geht die App in den
  Hintergrund, wird der laufende Versuch verworfen und nach der Pause neu gestellt (zählt nicht als Fehler).
- **Tests**:
  - `tests/v17-span.test.ts`: Leiter, Startlänge, Level-Regel, Rekord.
  - `tests/v17-memory.test.ts`: Erzeuger Zahlen, Folge, Muster; Wortfolge mit Abständen und ähnlichen Wörtern; Listen.
  - `tests/v17-math.test.ts`: Verify-Typen exakt und kurz; falsche Kandidaten ≠ richtig; Vergleichsfenster; Zahlenziel
    lösbar; Kette je Stufe; Schätz-Toleranz.
  - `tests/v17-mix.test.ts`: `nextMixRound` (nie derselbe Bereich hintereinander, Rotation, schwächster Bereich jede
    dritte Runde, Determinismus), `parseRun` mit `base` und alten Läufen.
  - Bestehende Tests anpassen: v16-core (Profil, Workout), v11-nav und swipe-back, falls Routen dazukommen.
- **C4-Modell** (je Paket nachziehen):
  - Seite „Denkspiele“ → „Spiele mit Runde“ (Denk-, Gedächtnis- und Rechenspiele in `views/drill/`).
  - Kern „Gehirn-Workout“: `span.ts`, `core/math/`.
  - Ablauf `ablauf-workout`: Schleife „Weiter mischen“.
- **Screenshot-Referenzen**: Heute nach dem Workout, Bilanz mit Extra-Runden, je ein Spiel pro Paket (Actions →
  Visual → update).
- **iOS**: Die Swift-Liste `sessionRoutes` bleibt wie bisher unverändert; `#/spiel/…` steht schon in
  `V16_SESSION_ROOTS`.

## 7. Pakete und Reihenfolge

| Paket | Inhalt | Größe | Warum hier |
|---|---|---|---|
| **P1 Weiter mischen** | §3 komplett, Tests, C4-Ablauf, Visual | klein–mittel | sofort spürbar, unabhängig von neuen Spielen |
| **P2 Spannen-Spiele** | §2.2–2.5: Spannen-Leiter, Zahlen merken, Leuchtfolge, Muster merken, Profil, Lernen | groß | Kern des Wunsches; teilt sich die Leiter |
| **P3 Schon gesehen?** | §2.6 mit Wortlisten DE/EN | mittel | braucht die Durchsicht der Listen durch den PO |
| **P4 Kette und Schätzen** | §4.2, §4.3, Startlevel aus dem Rechenwert, Rechnen-Wert §4.8 | mittel | nutzt Vorhandenes (Paket G2 aus v16) |
| **P5 Stimmt das? und Was ist größer?** | §4.4, §4.5 | mittel | gleiche Typenliste, zwei Knöpfe |
| **P6 Zahlenziel** | §4.6 mit Löser | mittel–groß | eigene Eingabe, Löser |

Jedes Paket umfasst: Kern mit Tests, Seiten, Texte DE/EN, Lernen-Seite, C4, Doku (dieser Plan → Abschnitt
„Umsetzung“), Visual-Referenzen, Browser-Prüfung (375 × 667, 1024 × 768, Tastatur) und einen Pull Request nach
`develop`.

## 8. Risiken und offene Punkte

- **Kalibrierung**: Anzeigezeiten, Ziele und Toleranzen sind Startwerte. Nach zwei Wochen Nutzungsdaten prüfen, wo
  die Spielenden landen (Level-Verteilung je Spiel), und nachjustieren.
- **Wortlisten** (Schon gesehen?) sind Handarbeit und brauchen eine Durchsicht.
- **Rechnen-Wert** ändert sich für bestehende Nutzer leicht (§4.8). Der PO kann die Gewichtung ändern, ohne dass
  Daten wandern.
- **Leuchtfolge mit Screenreader** wird zur Hör-Aufgabe; das ist eine Notlösung, kein gleichwertiges Spiel.
- **Gerätezeit**: Anzeigezeiten von 300–400 ms hängen vom Bildschirm ab (Bildwiederholrate); gemessen wird
  `performance.now()`. Wie bei den Reaktionsspielen wird nur mit sich selbst verglichen.
- **Vorbild**: Mechanik und Paradigmen sind allgemein, Namen und Gestaltung eigen (§2.1). Store-Texte nennen
  humanbenchmark.com nicht.
- **Länge der Bereichslisten**: Gedächtnis und Rechnen haben dann je 6–8 Einträge. Falls das zu lang wirkt: Workout-
  Spiele zuerst, der Rest eingeklappt.

## 9. Umsetzung (2026-12-08)

Auf Wunsch des PO wurden alle sechs Pakete auf einmal umgesetzt: zuerst ein gemeinsames Fundament, dann je Paket ein
eigener Zweig, parallel gebaut, am Ende zusammengeführt, gemeinsam geprüft und in einem Pull Request nach `develop`
gebracht.

### 9.1 Fundament

- **Typen und Registrierung**: neun neue `DrillGame`-Kennungen, `GAMES`-Einträge (alle im Workout), Ziele je Spiel,
  `drillKind` (`count` | `span`), `drillDurationS` (90 s für Spannen-Spiele, Kette und Zahlenziel, sonst 60 s),
  `FocusProgress.best` für den Rekord, Tipp-Ids für Nutzungsdaten.
- **Spannen-Leiter** `core/span.ts` wie in §2.2.
- **Gehirnprofil**: Gedächtnis über sechs Spiele, Rechnen nach §4.8, `mathStartLevel` (§4.7) in Sprint, Denkspielen
  und Spiele-Listen.
- **Runner** (`views/drill/play.ts`): weiches Ende (`board.softEnd`, `timeUp()`; Sicherheitsnetz 60 s nach Ablauf),
  eigene Anzeige oben rechts (`ctx.setScore`, ohne Haken), „Runde vorbei“, wenn ein Spielfeld vor Ablauf der Zeit
  endet, lange Lösungen bleiben bis 2,6 s stehen.
- **Spielfelder je Gruppe** statt `boards-memory.ts`/`boards-math.ts` (§6): `boards-span.ts`, `boards-seen.ts`,
  `boards-calc.ts`, `boards-check.ts`, `boards-target.ts`; gemeinsame Bausteine (Schnittstelle, Zahl-Eingabe mit
  Toleranz) in `boards-kit.ts`. Ebenso Texte (`i18n/locales/*/drill-<gruppe>.ts`, eingemischt in `drill` und
  `wissen`) und CSS (`public/css/views/drill-<gruppe>.css`). So konnten die Pakete ohne Konflikte parallel entstehen.
- **Ergebnis der Spannen-Spiele**: „7 Ziffern“, Rekord oder „Neuer Rekord“, eigene Level-Texte; im Workout
  „Bis Länge 7“.
- **Lernen** erklärt alle Denkspiele, auch Gedächtnis und Rechnen (Spannen-Leiter mit eigenem Level-Text).

### 9.2 Pakete

| Paket | Kern | Spielfeld | Tests |
|---|---|---|---|
| P1 Weiter mischen | `core/workout.ts`: `base`, `nextMixRound`, `appendMixRound`, `workoutDone`, Case-Regel | `views/workout.ts`, `views/home.ts` | `v17-mix` |
| P2 Spannen-Spiele | `core/drill/digits.ts`, `lights.ts`, `pattern.ts` | `boards-span.ts` | `v17-span-games` |
| P3 Schon gesehen? | `core/drill/seen.ts`, Wortlisten `words-seen-de/en.ts` (je gut 900 Wörter, 119 bzw. 189 Paare) | `boards-seen.ts` | `v17-seen` |
| P4 Kette und Schätzen | `core/math/chain-drill.ts`, `core/math/estimate.ts` | `boards-calc.ts` | `v17-calc` |
| P5 Stimmt das?, Was ist größer? | `core/math/verify.ts`, `core/math/compare.ts` | `boards-check.ts` | `v17-check` |
| P6 Zahlenziel | `core/math/target.ts` (Erzeuger, Löser) | `boards-target.ts` | `v17-target` |

Dazu `tests/v17-foundation.test.ts` (Leiter, Profil, Registrierung, Texte).

### 9.3 Abweichungen und Entscheidungen

- **Kette**: Die Leiter-Kette hat einen eigenen Erzeuger (`core/math/chain-drill.ts`); die freie Kette (`#/chain`,
  `core/chain.ts`) bleibt unverändert und ist von der Einführung aus erreichbar („Lieber frei üben“), ebenso das freie
  Schätzen.
- **Leuchtfolge, Tastatur**: Im 3 × 3 liegen die Ziffern wie auf dem Ziffernblock der App (7 8 9 oben). Der Zusatz
  „1 oben links“ in §2.4 widersprach dem Ziffernblock der App; gilt jetzt der Ziffernblock.
- **Zahlen merken**: eigene Eingabe statt der Zahl-Eingabe, weil Zahlen ab 16 Stellen als Zahl ungenau würden.
- **Schon gesehen?**: Die Runde endet nach 3 Fehlern; die erlaubten Fehler der Leiter (3–5) zählen nur für den
  Aufstieg.
- **Weiter mischen**: Seed-Nummer ist die Gesamtzahl der Runden; „Fertig“ verwirft eine angehängte, noch nicht
  gespielte Extra-Runde (sie kommt beim nächsten „Weiter mischen“ wieder). Übersprungene Extra-Runden zählen nicht
  im „+N“.
- **Zahlenziel**: Auf Stufe 3–4 sucht der Erzeuger höchstens drei Schritte tief (schnell, Stufe 4 braucht trotzdem
  mindestens drei). Der Test prüft 1.000 statt 10.000 Aufgaben. Es gibt nur die Rechenzeichen der Stufe.
- **Schätzen** zeigt Aufgabe und Einheit in der App-Sprache (Englisch „M“ statt „Mio.“); gewertet wird wie im
  Training.

### 9.4 Geprüft

- `npm run typecheck`, alle Tests, `npm run build`, `npm run arch:check` (C4: Seite „Spiele mit Runde“, Kern mit
  `span.ts` und `core/math/`, Ablauf „Weiter mischen“).
- Browser (Playwright, iPhone SE/13, 1024 × 768, Deutsch und Englisch): alle neun Spiele von der Einführung über die
  Runde bis zum Ergebnis, Level 1 und 20, Tastatur; Bereichsseiten, Lernen-Seiten; Workout mit „Weiter mischen“,
  Extra-Runden und Bilanz. Keine Konsolenfehler.
- Screenshot-Referenzen neu: Bereiche Gedächtnis und Rechnen, Einführung Zahlenziel.

### 9.5 Offen

- **Wortlisten** von „Schon gesehen?“ durchsehen (PO).
- **Kalibrierung** (Anzeigezeiten, Ziele, Toleranzen, Vergleichsfenster) sind Startwerte; nach zwei Wochen
  Nutzungsdaten prüfen.
- Der **Rechnen-Wert** ändert sich für bestehende Nutzer leicht (§4.8).
- Auf sehr kleinen Telefonen (320 × 568) scrollt die Kette mit Ziffernblock um wenige Pixel; Ziel bleibt 375 × 667.
- Die Swift-Liste `sessionRoutes` bleibt unverändert (`#/spiel/…` ist schon abgedeckt). Kein Test auf einem echten
  iPhone.

