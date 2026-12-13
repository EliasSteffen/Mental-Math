# Plan v18 – Schwerpunkt wählen: Training, Rechenspiele oder Gehirnjogging

Stand: 2026-12-13 · Basis: `develop` nach 2.6.1 · Ziel-Version **2.7.0** (nur Web-Code, auslieferbar als Live-Update)

## Entscheidungen des PO (2026-12-13)

- **Keine zweite App, vorerst.** In Calchead wählt man, worauf man sich konzentriert. Der Split-Plan liegt in
  [PLAN-v18-zwei-apps.md](PLAN-v18-zwei-apps.md) und gilt, wenn die Nutzungsdaten einen Split tragen.
- **Die Workout-Länge ist einstellbar.**
- **Beim Rechnen gibt es wieder das Training wie vor 2.6.0:** einfach rechnen, ohne Spiele.
- **Die Liga bleibt aus.** XP, Shop, Quests und Trick-Karten bleiben ebenfalls aus (`src/core/features.ts` unverändert).

## 0. Kurzfassung

Eine neue Einstellung **Schwerpunkt** mit drei Werten bestimmt, was Heute zeigt und was das Workout mischt:

| Schwerpunkt | Für wen | Heute | Workout |
|---|---|---|---|
| **Training** (Standard für neue Nutzer, die nichts wählen) | „Ich will einfach rechnen.“ | „Dein nächster Schritt“ wie vor 2.6: Säulen, Empfehlung, **Jetzt üben** | – (eine Zeile führt zu den Rechenspielen) |
| **Rechenspiele** | Rechnen, aber abwechslungsreich | Workout-Karte mit Rechenspielen | N Runden aus Sprint, Kette, Schätzen, Stimmt das?, Was ist größer? und Zahlenziel |
| **Gehirnjogging** | den ganzen Kopf trainieren | Workout-Karte wie in 2.6 | N Runden aus allen sechs Bereichen |

Die **Workout-Länge N** ist das Tagesziel in Runden (1–10, Standard 3). Die Einstellung gibt es schon
(`dailyGoalRounds`). Sie bestimmt ab jetzt auch, wie viele Runden das Workout plant.

Der Aufwand bleibt klein, weil fast alles schon da ist:

| Baustein | Wo | Stand |
|---|---|---|
| Heute vor 2.6 (Empfehlung, Säulen, Kategorien- und Mehr-Sheet, Einstufung für Neue) | `git show fc74668:src/views/home.ts` | Alle Helfer existieren noch: `recommendation`, `heroPlan`, `heroKind`, `modeRows`, `masteryColumns`, `masteryLegend`. Die Ansicht wird zurückgeholt, nicht neu gebaut |
| Training (`#/train/<Kategorie>`, Gemischt, Eigene Runde, Einstufung) | `src/views/train/*` | unverändert in Betrieb |
| Tagesziel in Runden (1–10) | `dailyGoalRounds`, Profil → Training | vorhanden |
| Workout mit Ziel (`caseGoal`) und „Weiter mischen“ | `src/core/workout.ts` | muss eine Länge und einen Bereichs-Filter bekommen (§2) |
| Bereiche filtern | `ACTIVE_DOMAINS` | wird zu `domainsFor(schwerpunkt)` |

## 1. Entscheidungen im Detail (Empfehlung, vom PO zu bestätigen)

| # | Frage | Empfehlung | Warum |
|---|---|---|---|
| S1 | Workout-Länge = Tagesziel, oder eine eigene Einstellung? | **Dieselbe Zahl** | Eine Zahl statt zwei, und es gibt keinen Zustand „Workout fertig, Tagesziel nicht“ und umgekehrt. Die Serie hält wie bisher schon mit **einer** Runde, eine lange Einstellung bestraft also niemanden. Im Training bedeutet die Zahl dasselbe wie vor 2.6: Runden am Tag |
| S2 | Bestandsnutzer ohne Wahl | **Aus der Nutzung ableiten, dann einmal fragen** | Wer in 2.6 Spiele außerhalb von Rechnen gespielt hat, startet mit Gehirnjogging. Wer nur Rechenspiele im Workout gespielt hat, mit Rechenspielen. Alle anderen starten mit Training, das sind vor allem Nutzer aus der Zeit vor 2.6. Eine einmalige Karte auf Heute bietet die drei Schwerpunkte an |
| S3 | Kommt man ohne Umstellen an den anderen Modus? | **Ja, mit einem Tipp** | Im Training führt die Zeile „Rechenspiele“ zum Rechen-Workout. Im Workout führt die Zeile „Training“ zu *Jetzt üben*. Der Schwerpunkt legt nur fest, was zuerst kommt |
| S4 | Case Interview | **bleibt wie heute** (`caseGoal`, Zeile Case Interview) | Im Training kommt die Empfehlung aus Business und Exhibits, in den Workouts gilt die Regel aus v17 |

## 2. Workout mit einstellbarer Länge (`src/core/workout.ts`, DOM-frei)

Heute plant `planWorkout` genau `WORKOUT_ROUNDS = 3` Runden aus drei **verschiedenen** Bereichen. Neu sind zwei Eingaben:
`rounds` (N aus `dailyGoalRounds`) und `domains` (aus dem Schwerpunkt: `['rechnen']` oder alle sechs).

**Auswahl, in dieser Reihenfolge:**
1. Gehirnjogging wie bisher: der Extra-Bereich, mit Ziel Case Interview Rechnen, dann die Bereiche mit der längsten
   Pause, jeder Bereich einmal.
2. **Neu:** Sind mehr Runden als Bereiche geplant, folgt die nächste Runde durch die Bereiche, wieder nach Pause.
   Jede Runde nimmt ein Spiel, das im Plan noch nicht vorkommt, das am längsten nicht gespielte zuerst. Erst wenn ein
   Bereich keine neuen Spiele mehr hat, darf sich ein Spiel wiederholen.
3. Die Reihenfolge wechselt mit dem Tag (Seed wie bisher). Zwei Runden aus demselben Bereich stehen möglichst nicht
   direkt hintereinander.

Im Schwerpunkt Rechenspiele (ein Bereich) ergeben N Runden also N verschiedene Rechenspiele, solange N ≤ 6. Mit Ziel
Case Interview wechseln sich Sprint (Business), Sprint (Exhibits) und Schätzen ab. Diese Regel ist eine Erweiterung
der Regel aus v17, die bisher nur Sprint oder Schätzen erlaubte. `nextMixRound` („Weiter mischen“) nutzt dieselben
`domains`.

**Lauf** (`mm.workout`):
- Der Plan merkt sich Schwerpunkt und Länge.
- Wechselt am selben Tag der **Schwerpunkt**, entsteht ein neuer Plan. Gespielte Runden zählen weiter fürs Tagesziel,
  denn sie sind normale Sessions.
- Wird die **Länge** größer, kommen Runden mit derselben Auswahl dazu. Wird sie kleiner, fallen ungespielte Runden
  weg, nie gespielte.
- `parseRun` verwirft Pläne, die nicht zu Schwerpunkt oder Länge passen.

**Tests** (`tests/v16-core.test.ts` erweitern): Länge 1, 3, 6 und 10 in beiden Workout-Schwerpunkten. Jedes Spiel
kommt höchstens einmal vor, solange es genug Spiele gibt. Keine zwei gleichen Bereiche hintereinander, wo vermeidbar.
Dazu Case-Ziel, Längenwechsel mitten am Tag und alte Läufe aus 2.6 ohne die neuen Felder.

**Anzeige:**
- Die Workout-Karte zeigt „5 Runden · ca. 6 min“.
- Unter Profil → Training heißt der Regler „Workout-Länge“, mit Minuten und dem Hinweis „Das ist auch dein Tagesziel.
  Deine Serie hält schon mit einer Runde.“
- Auf der Workout-Karte führt ein kleiner Link „Länge ändern“ dorthin.

## 3. Heute je Schwerpunkt (`src/views/home.ts`)

| | Training | Rechenspiele | Gehirnjogging |
|---|---|---|---|
| Kopf | Begrüßung, Datum, Runden heute · Serie (wie bisher) | wie Training | wie bisher, mit „Profil 68“ |
| Karte | „Dein nächster Schritt“: Säulen der Aufgabentypen, Grund, **Jetzt üben** (Empfehlung, `sessionLength` Aufgaben). Neue Nutzer ohne Einstufung sehen stattdessen den Einstufungstest | „Dein Workout heute“ mit N Rechenspielen | „Dein Workout heute“ mit N Runden aus allen Bereichen |
| Zeilen | Kategorien (Sheet mit Gemischt), Mini-Case, **Rechenspiele** (→ Rechen-Workout), Mehr (Sheet: Kette, Parallel, Schätzen, Eigene Runde, Raketen-Rennen, Einstufung) | **Training** (→ Jetzt üben), Case Interview | Case Interview |

- Die Trainings-Karte und beide Sheets kommen aus `fc74668:src/views/home.ts`.
  - Seit v16 steht „Fokus-Spiele“ nicht mehr im Mehr-Sheet; dafür gibt es den Spiele-Tab.
  - Die Liga-, XP- und Quest-Teile von damals bleiben draußen.
- „Rechenspiele“ startet das Rechen-Workout auch im Schwerpunkt Training. Dafür bekommt `#/workout` einen Parameter
  `?mix=rechnen`, der den Schwerpunkt für diesen Lauf überschreibt.
- Die Seite passt weiterhin auf einen Bildschirm (`is-today`), höchstens vier Entscheidungen ohne Scrollen
  (DESIGN-MOBILE-FIRST).

## 4. Spiele, Lernen und Profil

- **Spiele-Tab:** In Training und Rechenspiele steht Rechnen oben, mit Case Interview und Mit Freunden. Darunter folgt
  die Gruppe „Mehr fürs Gehirn“ mit den anderen fünf Bereichen; nichts verschwindet. Bei Gehirnjogging bleibt alles wie
  in 2.6.
- **Lernen:** unverändert (Methoden und die Erklärseiten der Spiele).
- **Profil:** In Training und Rechenspiele zeigt die erste Karte das **Rechenprofil**: die Säulen (`masteryColumns`) und
  die Kategorien mit ihrem Wert; ein Tipp führt zur Statistik. Das Gehirnprofil steht darunter als Zeile. Bei
  Gehirnjogging ist es umgekehrt.
- **Profil → Training:** Hier stehen neu ganz oben **Schwerpunkt** (drei Optionen, jede mit einem Satz Erklärung) und
  **Workout-Länge**. Darunter folgen Schwierigkeit, Aufgaben pro Runde und Case-Ziel wie bisher.

## 5. Wahl und Umstieg

- **Einstellung** `emphasis: 'training' | 'math' | 'brain'`: eine synchronisierte Vorliebe (LWW), in `schema.ts` und
  `types.ts` mit Normalisierung. Fehlt sie, gilt der abgeleitete Wert (S2). Ältere Clients (2.6.x) behalten das
  unbekannte Feld, denn `normalizeSettings` übernimmt unbekannte Felder der obersten Ebene.
- **Einführung** (`ONBOARDING_STEPS`): Ein neuer Schritt „Worauf willst du dich konzentrieren?“ bietet drei Knöpfe. Sie
  nutzen denselben Platz für Zusatzknöpfe wie der Konto-Knopf in `ui/onboarding.ts`. Danach kommt der Einstufungstest,
  aber nur bei Training und Rechenspiele.
- **Umstiegs-Karte:** Bestandsnutzer sehen sie einmal auf Heute, über der Hauptkarte: „Neu: Wähle deinen Schwerpunkt“.
  - Sie zeigt die drei Optionen, der abgeleitete Wert ist vorausgewählt.
  - Ein Tipp speichert die Wahl, ✕ behält den abgeleiteten Wert.
  - Den Merker legt sie geräte-lokal ab, wie den App-Hinweis.
- **Nutzungsdaten:**
  - Neue `TAP_IDS` für die Wahl (Einführung, Karte, Profil) und für die Wechsel-Zeilen (`today.training`, `today.mathMix`).
  - `PLAY_PAGES` unterscheidet schon `/train` und `/workout`.
  - So zeigt sich nach einigen Wochen, wie viele welchen Schwerpunkt wählen. Das ist die Grundlage für die Frage, ob
    sich ein Split lohnt.

## 6. Pakete

| Paket | Inhalt | Größe | Abhängig von |
|---|---|---|---|
| **K** | Kern: `emphasis` (Schema, Typen, Normalisierung, Ableitung S2), `planWorkout` mit `rounds` und `domains`, Lauf-Anpassung, `nextMixRound`, Tests | M | – |
| **H** | Heute in drei Varianten; Trainings-Karte und Sheets aus `fc74668` zurückholen; Wechsel-Zeilen; `#/workout?mix=rechnen` | M | K |
| **P** | Profil → Training (Schwerpunkt, Workout-Länge), Rechenprofil-Karte, Spiele-Tab mit „Mehr fürs Gehirn“ | S–M | K |
| **W** | Einführung mit Wahl, Umstiegs-Karte, Nutzungsdaten | M | K |
| **T** | Texte de/en, Rundgang (Kapitel Heute je Schwerpunkt), Release-Notes 2.7.0, Screenshot-Tests (Heute in drei Varianten, Profil → Training), README, Architekturmodell (`flows.c4`: Ablauf Heute) | S–M | H, P, W |
| **S** | Store-Texte zurück aufs Kopfrechnen, mit einem Satz zu Gedächtnis- und Fokus-Spielen; `docs/MARKE.md` (die offene Namensfrage aus v16 ist erledigt) | S | – |

Reihenfolge: **K** zuerst, dann **H**, **P** und **W** parallel, zum Schluss **T**. **S** kommt mit dem nächsten
Store-Release, denn Store-Texte reisen nicht per Live-Update.

## 7. Abnahme

- **Neu installiert:** Die Einführung fragt nach dem Schwerpunkt. Bei Training und Rechenspiele folgt der
  Einstufungstest. Danach zeigt Heute den gewählten Schwerpunkt.
- **Update von 2.6:** Der abgeleitete Schwerpunkt stimmt. Die Karte erscheint genau einmal, und die Wahl ist nach dem
  Sync auch auf dem zweiten Gerät aktiv.
- **Länge:** Bei 1, 3, 6 und 10 Runden ist das Workout in beiden Workout-Schwerpunkten spielbar. „Workout geschafft“ fällt
  mit „Tagesziel erreicht“ zusammen. Die Serie hält mit einer Runde, und „Weiter mischen“ bleibt im Schwerpunkt.
- **Wechsel:** Den Schwerpunkt oder die Länge mitten am Tag zu ändern, verliert keine gespielte Runde und erzeugt
  keinen kaputten Lauf.
- **Training:** *Jetzt üben*, Kategorien, Gemischt, Mini-Case und Einstufung verhalten sich wie in 2.5.
- **Unsichtbar:** Liga, XP, Shop, Quests und Trick-Karten.
- **Tests:** alle Tests grün; Screenshot-Referenzen neu erzeugt (*Actions → Visual*).

## 8. Später

- **Split in zwei Apps** ([PLAN-v18-zwei-apps.md](PLAN-v18-zwei-apps.md)): wenn nach 4–6 Wochen ein großer Teil
  Gehirnjogging wählt und dabei bleibt, oder wenn der Store-Auftritt als Rechen-App messbar leidet. Die Arbeit aus
  diesem Plan bleibt nutzbar: Der Schwerpunkt wird dann beim Bauen festgelegt statt gewählt.
- **Eine Trainingsrunde im Workout:** zehn Aufgaben der Empfehlung als eigene Runde im Rechen-Workout. Erst, wenn
  Nutzer danach fragen.
- **Perzentile** (Paket P2 aus v16).
