# Plan v19 – Aufgaben aufräumen: nur sinnvolle Spiele, ruhigeres Aufgaben-Design

Stand: 2026-12-13 · Basis: v18 (Schwerpunkt) · noch ohne Versionsnummer und Release Notes

Wunsch des Product Owners: „Zu viel AI Slop in der Gehirnjogging-App. Design der Aufgaben anpassen, nur sinnvolle Aufgaben
verwenden, jede Aufgabe bewerten und beschreiben, wie sich die App je nach Modus verhält.“

Maßstab für jede Aufgabe:

1. **Übt sie etwas, das man außerhalb der App braucht?** Calchead ist eine Kopfrechen-App (Case Interviews, Alltag). Was
   nicht rechnet, muss als Gedächtnis-, Konzentrations- oder Denkaufgabe für sich stehen.
2. **Ist sie eine echte Aufgabe oder ein Labor-Test?** Reaktionszeit-Paradigmen messen auf dem Handy vor allem das Gerät
   (Touch-Latenz, Bildwiederholrate) und werden nach ein paar Runden reine Routine.
3. **Ist die Leiter ehrlich?** Level 1 darf nicht trivial, Level 20 nicht Wissens-Lotterie sein.
4. **Doppelt sie ein anderes Spiel?** Zwei Spiele, die dasselbe üben, verwässern Profil und Workout.

Prinzip wie immer: **erst ausblenden, später löschen**. Ausgemusterte Spiele verschwinden aus Spieleliste, Workout, Profil
und Lernen; ihr Code, ihre Level und alle gespielten Runden bleiben lesbar (Verlauf, Sync, Abzeichen).

---

## 1. Bewertung jeder Aufgabe

### Rechnen – alle bleiben

| Spiel | Was es übt | Urteil |
|---|---|---|
| **Sprint** (13 Kategorien, 60 s) | Kopfrechnen auf Zeit: Kleines 1×1, Multiplikation, Division, Große Zahlen, Prozente, Brüche, Wachstum, Business, Überschlag, Einheiten, Größenordnungen, Rechentricks, Exhibits | **Behalten.** Kern der App. Stichproben aller Generatoren auf allen Leveln: Aufgaben sind interview-tauglich. Zwei Unsauberkeiten behoben (§3). |
| **Kettenrechnen** | Zwischenergebnis im Kopf halten und weiterrechnen | **Behalten.** Arbeitsgedächtnis mit echtem Rechenbezug. |
| **Schätzen** (±5 %) | Größenordnungen schnell richtig treffen | **Behalten.** Genau das, was im Case gefragt ist. Tastatur ohne ± (Ergebnisse sind positiv). |
| **Stimmt das?** | Ergebnis prüfen statt rechnen (Plausibilität) | **Behalten.** Übt Überschlag und Endziffern-Check. |
| **Was ist größer?** | Zwei Rechnungen vergleichen, ohne sie auszurechnen | **Behalten.** Karten waren unnötig groß (§2). |
| **Zahlenziel** | Aus Zahlen ein Ziel bauen | **Behalten.** Einzige Aufgabe mit freiem Lösungsweg. |
| **Parallel** | Mehrere Ketten gleichzeitig | **Behalten**, wie bisher nicht im Workout (zu lang für eine Runde). |

### Gedächtnis

| Spiel | Was es übt | Urteil |
|---|---|---|
| **Zahlen merken** | Ziffernspanne (klassischer Digit Span) | **Behalten.** Zahlen behalten ist im Kopfrechnen Alltag. |
| **Leuchtfolge** | Räumliche Spanne (Corsi) | **Behalten.** Bewährte, klare Aufgabe. |
| **Muster merken** | Räumliches Muster auf einen Blick | **Behalten.** |
| Schimpanse | Zahlen auf dem Feld, nach der 1 verdeckt | **Ausgemustert.** Viraler Test („Schimpansen sind besser als du“), übt dasselbe wie Muster merken und Tafel zusammen; der Rekord zählte ohnehin nicht als Level. |
| Verschwinden | Tafel, deren Beschriftung nach einem Blick verschwindet | **Ausgemustert.** Mischform aus Suchen und Merken, die beides schlechter übt als Tafel bzw. Muster merken. |
| Schon gesehen? | Wortliste: neu oder schon gesehen? | **Ausgemustert.** Labor-Paradigma (Wiedererkennen), sprachabhängig (Wortlisten DE/EN), mit Rechnen nicht verwandt. |

### Fokus

| Spiel | Was es übt | Urteil |
|---|---|---|
| **Tafel** (Schulte-Tafel) | Zahlen der Reihe nach finden, Blickführung | **Behalten.** Einfach, ehrlich, Leiter über Feldgröße und Zeit. Startet jetzt direkt, ohne Auswahlseite. |
| Ringe | Tafel auf drei drehenden Ringen | **Ausgemustert.** Dieselbe Suche mit Bewegungs-Effekt; die Studien zu bewegten Zielen (MOT) zeigen keinen Nutzen außerhalb der Aufgabe – die alte Wissensseite hat das selbst eingeräumt. |
| Flug | Tafel mit fliegenden Zahlen | **Ausgemustert.** Wie Ringe. |

### Logik

| Spiel | Was es übt | Urteil |
|---|---|---|
| **Zahlenfolgen** | Regel hinter einer Zahlenreihe | **Behalten.** Zahlenlogik, passt zur App. Tastatur ohne Komma und ±. |
| **Waage** | Gewichte aus Waagen erschließen (Gleichungen) | **Behalten.** Gleichungssysteme ohne Formeln. |

### Sprache – ganzer Bereich ausgemustert

| Spiel | Urteil |
|---|---|
| Wortsalat | **Ausgemustert.** Buchstabenrätsel ohne Bezug zu Rechnen oder Denken mit Zahlen; Schwierigkeit hängt an Wortschatz und Sprache. |
| Gegenteil | **Ausgemustert.** Vokabelquiz: Level 1 trivial („groß → klein“), hohe Level Fremdwort-Lotterie, falsche Antworten oft offensichtlich falsch. |

### Reaktion – ganzer Bereich ausgemustert

| Spiel | Urteil |
|---|---|
| Pfeile (Flanker) | **Ausgemustert.** Labor-Paradigma; auf dem Handy misst es Touch-Latenz und Bildwiederholrate mit, und nach wenigen Runden ist es Routine. |
| Los / Stopp (Go/No-Go) | **Ausgemustert.** Wie Pfeile. |

**Ergebnis:** 13 von 22 Spielen bleiben, in vier Bereichen (Rechnen 7, Gedächtnis 3, Fokus 1, Logik 2).

---

## 2. Aufgaben-Design

| Problem (vorher) | Jetzt |
|---|---|
| Ganzzahl-Aufgaben (Zahlenfolgen, Waage, Kettenrechnen) zeigten die volle Trainings-Tastatur mit ±, Komma und 000 | `numpad({ keys })`: `'whole'` (Standard für Zahleneingaben in Spielen) nur Ziffern mit breiter 0; `'positive'` (Schätzen) Komma, 0, 000 ohne ±. Prüfen-Taste über drei Zeilen. |
| Kopfzeile „Zahlen merken · Le…“ abgeschnitten | Kopfzeile nur mit dem Spielnamen; das Level steht auf der Startseite. |
| Generische Karte „Dein Ziel“ mit Symbol auf jeder Startseite | Eine Zeile unter der Beschreibung (`.play-goal`): „Für Level 2: 5 richtig, höchstens 2 Fehler.“ |
| „Was ist größer?“: riesige leere Karten | Kartenhöhe `clamp(130px, 24vh, 200px)` statt bis 260 px. |
| Fokus: Auswahlseite mit fünf Spielen, davon vier Varianten | Tafel startet direkt; Ergebnis nur mit „Fertig“. |
| Füllsätze („Heute diese Bereiche, morgen die nächsten – so lernt die App dich kennen“, „Lust auf mehr?“, „Der Vergleich mit anderen Spielenden kommt bald“) | Texte gekürzt und sachlich („Ein erster Durchgang durch die Bereiche.“); das Versprechen „Vergleich kommt bald“ entfällt. Bereichstexte, Begrüßung und Wissensseite nennen nur noch, was es gibt (z. B. nicht mehr „bewegten Zielen folgen“). |

Nicht geändert (bewusst klein gehalten): der leere Bereich unter dem Feld, während Leuchtfolge und Muster merken die Folge
zeigen.

---

## 3. Aufgaben-Inhalte

- **Brüche, „Bruchteil von“:** Zähler nur noch teilerfremd zum Nenner (`reducedNumerators`). Vorher kamen Aufgaben wie
  „8/12 von 192“ – im Interview sagt das niemand, man sagt „2/3 von 192“.
- **Kleines 1×1:** kein Faktor 1 mehr („1 × 2“ ist keine Aufgabe), Faktoren 2–10 auch auf Level 1 und im Grundtraining.

---

## 4. Wie sich die App je Schwerpunkt verhält

Der Schwerpunkt (Profil → Training, sonst aus der Nutzung abgeleitet) steuert Heute, Workout, Spiele und Profil.

| | **Training** | **Rechenspiele** | **Gehirnjogging** |
|---|---|---|---|
| **Heute** | „Dein nächster Schritt“ (empfohlene Kategorie aus dem Rechenprofil) → Jetzt üben; das Rechen-Workout steht im Sheet „Mehr“ | Karte „Dein Workout heute“ aus Rechenspielen, darunter Case Interview | Karte „Dein Workout heute“ aus allen vier Bereichen, darunter Case Interview |
| **Workout mischt aus** | Rechnen: Sprint, Kettenrechnen, Schätzen, Stimmt das?, Was ist größer?, Zahlenziel | wie Training | Rechnen, Gedächtnis, Fokus, Logik |
| **Runden** | 1–10 (Einstellung), jede Runde ein anderes Spiel, bis alle sechs dran waren; mit Case-Ziel wechseln Sprint (Business/Exhibits) und Schätzen | wie Training | jede Runde ein anderer Bereich; der schwächste ist sicher dabei, wenn er ≥ 8 Punkte hinter dem stärksten liegt. Mehr Runden als Bereiche: Bereiche wiederholen sich mit dem nächsten Spiel, Fokus wiederholt die Tafel |
| **Weiter mischen** | weitere Rechenspiele | weitere Rechenspiele | nie zweimal derselbe Bereich hintereinander, jede dritte Extra-Runde der schwächste |
| **Spiele-Tab** | Case Interview, Rechnen, Mit Freunden, darunter „Mehr fürs Gehirn“ (Gedächtnis, Fokus, Logik) | wie Training | Case Interview, dann alle vier Bereiche gleichrangig, Mit Freunden am Ende |
| **Profil** | Rechenprofil oben, Gehirnprofil als Zeile (öffnet ein Sheet) | wie Training | Gehirnprofil (4 Bereiche) oben, Rechenprofil als Zeile |

Was sich mit v19 für Nutzer ändert:

- **Gehirnjogging:** Workouts mit drei Runden kommen aus drei der **vier** statt sechs Bereiche; Gedächtnis und Fokus
  tauchen öfter auf, Wortsalat, Gegenteil, Pfeile und Los / Stopp nie mehr. Der Profilwert ist der Mittelwert über vier
  Bereiche.
- **Training / Rechenspiele:** Inhaltlich gleich; neu sind die ruhigere Startseite, die passende Tastatur und die
  bereinigten Brüche und 1×1-Aufgaben.
- **Bestehende Läufe:** Ein heute begonnenes Workout mit einem ausgemusterten Spiel behält gespielte Runden; offene
  Runden mit ausgemusterten Spielen werden durch passende ersetzt (`replaceRetiredRounds`).
- **Alte Links** (`#/spiel/anagram`, `#/fokus?spiel=rings` …) führen zur Spieleliste bzw. zur Tafel.
- **Verlauf und Abzeichen:** Gespielte Runden ausgemusterter Spiele bleiben mit Namen im Verlauf; wer sie gespielt hat,
  gilt bei der Ableitung des Schwerpunkts weiter als Gehirnjogger.

---

## 5. Umsetzung

| Baustein | Datei |
|---|---|
| Ausgemusterte Bereiche/Spiele | `src/core/domains.ts`: `RETIRED_DOMAINS`, `ACTIVE_DOMAINS`, `GameInfo.retired`, `LISTED_GAMES`, `isRetiredGame`; `gamesOf` liefert nur gelistete Spiele |
| Profil | `src/core/brain-profile.ts`: Gedächtnis aus Zahlen merken, Leuchtfolge, Muster merken; Fokus aus der Tafel (`FOCUS_SCORED`) |
| Alte Läufe | `src/core/workout.ts` `replaceRetiredRounds`, aufgerufen in `src/features/workout.ts` vor `resizeRun` |
| Router | `src/router.ts`: ausgemusterte Spiele → Spieleliste bzw. Tafel |
| Fokus | `src/views/focus/index.ts` startet direkt; `launch.ts` und `chimp.ts` bleiben bis zum Löschen liegen |
| Tastatur | `src/ui/keypad.ts` (`keys`), `src/views/drill/boards-kit.ts`, `boards-calc.ts` |
| Startseiten | `src/views/drill/index.ts`, `src/views/sprint.ts`, `public/css/views/play.css` (`.play-goal`) |
| Generatoren | `src/core/generators/frac.ts`, `src/core/generators/table.ts` |
| Tests | `tests/v19-aufgaben.test.ts`; angepasst: `v16-core`, `v17-foundation`, `v17-mix`, `v18-schwerpunkt` |

Offen:

- Visuelle Referenzen neu erzeugen (Actions → Visual), weil Startseiten, Tastaturen und Spieleliste anders aussehen.
- Version, Release Notes und Store-Texte, die sechs Bereiche nennen.
- Später löschen: Views und Logik der ausgemusterten Spiele, sobald die Daten nicht mehr gebraucht werden.
