# Plan v16 – Gehirn-Workout: ein Training aus sechs Bereichen

Stand: 2026-12-07 · Basis: `develop` nach den Fokus-Spielen ([FOKUS-SPIELE.md](FOKUS-SPIELE.md)) · Ziel-Version **3.0.0**
(neue Navigation, neuer Kern der App)

Entwürfe (Design-Fläche, private Vorschau des PO): [Calchead – Gehirn-Workout: UX-Entwürfe](https://claude.ai/artifact/AjpzTL6bhkoHMz9NCBzXnz).
Neun Bildschirme: Heute, Workout (Übergang, Rechenspiel, Ergebnis), Spiele, Bereich Fokus, Lernen, Profil und die
Übersicht „Bereiche & Farben“. **Versioniert** in [`docs/design/gehirn-workout/`](design/gehirn-workout/) (Boards,
`canvas.json`, README mit Zuordnung Board → Code und den bewussten Abweichungen). Architektur: LikeC4-Ablauf
`ablauf-workout` in [`docs/architecture/flows.c4`](architecture/flows.c4), Seiten und Kern-Baustein „Gehirn-Workout“ in
`model-web.c4` und `model-core.c4`.

## 0. Entscheidungen des Product Owners (Fragerunde vom 2026-12-07)

Die App entwickelt sich vom Kopfrechentrainer zum **Gehirnjogging**. Der PO hat zwölf Fragen in drei Runden beantwortet:

| Frage | Entscheidung |
|---|---|
| Zielgruppe in einem Jahr | **Erwachsene, Gehirnjogging**: täglich ein paar Minuten den Kopf fit halten; Rechnen ist ein Teil davon |
| Kern der App | **Tägliches Gehirn-Workout**: jeden Tag ca. 5 Minuten Rechnen, Fokus und Gedächtnis im Wechsel; die App stellt es zusammen |
| Ideale Sitzung | **Ein Tipp, fertiges Workout**: 3 kurze Spiele aus verschiedenen Bereichen, danach ist das Tagesziel erfüllt |
| Neue Bereiche später | **Gedächtnis, Logik, Sprache, Reaktion & Wahrnehmung** (alle vier) |
| Rolle der Fokus-Spiele | **Nach Profil gemischt**: die App wählt nach Stärken und Schwächen, mal mehr Fokus, mal mehr Rechnen |
| Rechnen im Workout | **Rechnen als Spiele**: Sprint, Ketten, Schätzen, Parallel als eigene Spiele mit Level 1–20, wie die Fokus-Spiele |
| Fortschritt (höchstens zwei) | **Gehirnprofil** (Wert 0–100 je Bereich) und **Vergleich mit anderen** (Perzentil) |
| Case-Interview-Inhalte | **Bleiben prominent**: eigenes Ziel „Case Interview“ ganz oben in Spiele, eine Zeile auf Heute |
| Navigation | **Heute · Spiele · Lernen · Profil** (vier Tabs) |
| Look | **Ruhig, eine Farbe je Bereich** („Ruhiger Fokus“ bleibt, jeder Bereich bekommt Farbe und Symbol) |
| Sichtbare Motivation | **Serie & Tagesziel** und **Freunde** (Duell, Rennen) |
| Länge des Workouts | **Etwa 5 Minuten** |

Daraus folgt, was **wegfällt oder leiser wird** (Prinzip aus v14: erst ausblenden, später löschen):
- **Liga, Saison und Daily-Rangliste** sind kein eigener Ort mehr. Der Vergleich mit anderen wandert ins Profil
  (Perzentil je Bereich). Der Liga-Schalter steht auf aus; [PLAN-v15-saison.md](PLAN-v15-saison.md) ist damit
  zurückgestellt.
- **XP, Level-Punkte und Shop** sind nicht mehr sichtbar (Schalter `xp`, `shop`). Gekauftes bleibt.
- Der **Tab Wettkampf entfällt**. Duell, Raketen-Rennen und Wettbewerbe stehen unter *Spiele → Mit Freunden*,
  offene Einladungen auf *Heute*.
- **Fortschritt** ist kein Tab mehr: Statistik und Erfolge sind Unterseiten des Profils.

## 1. Informationsarchitektur

| Tab | Route | Inhalt |
|---|---|---|
| **Heute** | `#/` | Begrüßung, Serie, Gehirnprofil-Wert; Karte **„Dein Workout heute“** (3 Spiele, Grund, ein Knopf); Zeilen *Case Interview* und offene Einladungen |
| **Spiele** | `#/spiele` | Ziel *Case Interview*; die sechs Bereiche mit ihren Spielen (Level, Linie bis 20); *Mit Freunden*; *Bald dabei* nur, solange ein Bereich noch keine Spiele hat |
| | `#/spiele/<bereich>` | Bereich: Wert, Verlauf, Spiele mit Level-Leiter, ehrlicher Hinweis „Was Training kann“ |
| **Lernen** | `#/lernen` | Methoden; je Fokus- und Gedächtnisspiel eine Erklärseite (`#/lernen/spiel/<spiel>`) und „Was Gehirntraining kann – und was nicht“ (`#/lernen/wissen/training`); Case-Wissen offen |
| **Profil** | `#/profil` | Gehirnprofil, Serie, Freunde, darunter Einstellungen; Unterseiten Statistik (`#/fortschritt`), Erfolge (`#/erfolge`), Bereiche (`#/profil/<bereich>`) |
| (ohne Tab) | `#/workout` | Ablauf des Workouts im Fokus-Modus: Übergang → Spiel → Übergang → … → Ergebnis |
| (ohne Tab) | `#/sprint` | Rechenspiel Sprint einzeln (Spielstart → Spiel → Ergebnis) |

Alte Adressen bleiben gültig: `#/wettbewerbe`, `#/rangliste`, `#/duell`, `#/rennen`, `#/challenge/…` gehören jetzt
zum Tab **Spiele**; `#/fortschritt` und `#/erfolge` zum Tab **Profil**; `#/fokus`, `#/chain`, `#/parallel`,
`#/custom`, `#/train/…` laufen weiter im Fokus-Modus. Waagerechtes Wischen wechselt zwischen den vier Tab-Startseiten
(`''`, `spiele`, `lernen`, `profil`).

Das Profil ist ab v16 ein **normaler Tab** und keine Modal-Seite mehr (v11). Der Profil-Knopf oben rechts entfällt
dafür auf allen Tab-Seiten.

## 2. Bereiche, Spiele und Farben

Ein **Bereich** (`DomainId`) bündelt Spiele, die dieselbe Fähigkeit üben. Jeder Bereich hat eine Farbe und ein Symbol.
Die Reihenfolge ist fest (Farbenblindheit geprüft mit dem Palette-Validator, hell und dunkel, alle Prüfungen bestanden;
Sprache ↔ Reaktion im dunklen Satz im Bereich 6–8 und daher immer mit Text und Symbol).

| Bereich | Status | Spiele | Hell | Dunkel | Fläche hinter Weiß | Symbol |
|---|---|---|---|---|---|---|
| Rechnen | aktiv | Sprint, Ketten, Schätzen, Parallel; Ziel Case Interview | `#7B3FD0` | `#A57BEB` | = hell | Rechenzeichen + × − = |
| Gedächtnis | aktiv | Verschwinden, Schimpanse | `#2A8540` | `#5BB06C` | = hell | 2 × 2 Felder, eines gefüllt |
| Fokus | aktiv | Tafel, Ringe, Flug | `#1C80C9` | `#4FA3E3` | = hell | Zielscheibe |
| Logik | aktiv | Zahlenfolgen, Waage | `#C77A00` | `#C4862A` | `#A86600` | Würfel |
| Sprache | aktiv | Wortsalat, Gegenteil | `#C93D73` | `#E8689A` | = hell | Sprechblase |
| Reaktion | aktiv | Pfeile, Los / Stopp | `#009CB5` | `#16A7B8` | `#00869C` | Blitz |

Regeln für Farbe:
- Farbe zeigt nur, **wohin etwas gehört**: Symbol-Fläche, Balken, Level-Linie, Abschnitt der Workout-Leiste.
  **Text bleibt immer in Textfarbe** (Kontrast), nie in Bereichsfarbe.
- Hauptknöpfe sind in Paper **schwarz** (`--primary`), in Night **hell**; andere Themes behalten ihre Akzentfarbe.
  Blau gehört jetzt dem Bereich Fokus und ist deshalb kein Knopf mehr.
- Tokens: `--d-<bereich>` (Marke), `--d-<bereich>-fill` (Fläche hinter weißem Symbol), `--d-<bereich>-tint`
  (heller Grund) in `public/css/tokens.css`; Klassen `.dom-<bereich>` setzen `--dom`, `--dom-fill`, `--dom-tint`.

## 3. Das Workout (`src/core/workout.ts`, DOM-frei)

- **3 Runden, ca. 3 Minuten**, aus **drei verschiedenen** der sechs Bereiche (`WORKOUT_ROUNDS`, `pickDomains`).
  Gewählt wird in dieser Reihenfolge:
  1. **der schwächste Bereich**, wenn er mindestens 8 Punkte hinter dem stärksten liegt (`EXTRA_ROUND_GAP`); die
     Karte sagt warum („Heute mit Logik: Da hast du am meisten Luft nach oben.“),
  2. **Rechnen**, wenn das Ziel *Case Interview* ist,
  3. sonst **die Bereiche mit der längsten Pause** (nie gespielte zuerst; Gleichstand löst der Seed des Tages).

  Die Reihenfolge der drei Runden wechselt mit dem Tag (Seed aus dem Berliner Tag). So kommen über zwei Tage alle
  sechs Bereiche dran. Ohne Daten (neue Nutzer) ist es ein Kennenlern-Workout aus drei zufälligen Bereichen.
- **Spielwahl im Bereich**: das am längsten nicht gespielte Workout-Spiel des Bereichs. Im Workout: Sprint
  (Rechnen), Tafel/Ringe/Flug (Fokus), Verschwinden (Gedächtnis) und alle Denkspiele (Logik, Sprache, Reaktion).
  Der Schimpansen-Test hat keine Uhr und bleibt außerhalb des Workouts; Ketten, Schätzen und Parallel kommen dazu,
  sobald sie eine Level-Leiter haben (Paket G2).
- **Sprint im Workout** übt die schwächste Rechen-Kategorie („Prozent-Sprint“); mit Ziel *Case Interview* eine
  Case-Kategorie (Business oder Exhibits).
- **Level**: jedes Spiel startet auf seinem aktuellen Level und passt es nach jeder Runde an (wie bisher bei Fokus).
- **Fortschritt des Laufs** liegt geräte-lokal in `localStorage` (`mm.workout`): Wer das Workout unterbricht, macht
  am selben Tag dort weiter. Jede Runde ist eine normale Session (zählt für Serie und Tagesziel wie bisher).
- **Tagesziel**: Ein Workout erzeugt mindestens 3 Runden und erfüllt damit das Standard-Tagesziel (3 Runden).
  Umstellung der Einheit auf „1 Workout“ → Paket W2.

## 4. Gehirnprofil (`src/core/brain-profile.ts`, DOM-frei)

- **Wert je Bereich 0–100**:
  - Rechnen: Mittel der Kategorie-Scores (`categoryStats`, aus Genauigkeit und Tempo der letzten Versuche) über die
    aktiven Kategorien mit Daten; ohne Versuche aus dem Sprint-Level.
  - Fokus: Mittel der Level-Werte von Tafel, Ringe, Flug (nur gespielte); Level 1 → 5, Level 20 → 100.
  - Gedächtnis: Mittel aus Verschwinden (Level-Wert) und Schimpanse (Rekord 4 → 5 … 25 → 100).
  - Logik, Sprache, Reaktion: Mittel der Level-Werte ihrer Denkspiele (nur gespielte), wie bei Fokus.
- **Gesamtwert** = Mittel der Bereiche mit Wert; „Profil 68“ auf Heute.
- **Schwächster Bereich** steuert das Workout (§3).
- **Vergleich mit anderen (Perzentil)** braucht Werte aller Spielenden und kommt vom Server (Paket P2:
  anonyme Verteilung je Bereich, wöchentlich aggregiert, nur mit Einwilligung gesendet). Bis dahin zeigt die App
  **keine erfundenen Perzentile**: Die Zeile „besser als N %“ erscheint erst, wenn der Server sie liefert.

## 5. Rechnen als Spiele: Sprint (`src/core/sprint.ts`)

- 60 Sekunden, so viele Aufgaben wie möglich (Aufgabenstrom und Bildschirm des Raketen-Rennens, ohne Gegner).
- **20 Level**: Stufe Leicht (1–7), Mittel (8–14), Schwer (15–20); innerhalb einer Stufe steigt das Ziel
  (Richtige in 60 s). Aufstieg: Ziel erreicht und höchstens max(2, Ziel/5) Fehler. Bleibt: mindestens 70 % des
  Ziels. Sonst eine Stufe runter. Grenzen 1 und 20.
- Fortschritt in `settings.gameLevels.sprint` (`{ level, top, rounds }`, synchronisiert wie `focusLevels`).
- Session `sprint` (zählt für Serie und Tagesziel). Jede beantwortete Aufgabe wird als Attempt der gespielten
  Kategorie gespeichert (`mode` = Kategorie): So fließt der Sprint in die Kategoriewerte und damit ins Gehirnprofil.
- **Kategorie** (`sprintCategory` in `src/core/workout.ts`): zuerst ungespielte Kategorien in Katalog-Reihenfolge
  (neue Nutzer beginnen mit Multiplikation), dann die mit dem niedrigsten Wert; mit Case-Ziel nur Business und
  Exhibits. Außerhalb des Workouts wählt man sie im Sprint selbst.

## 6. Pakete

| Paket | Inhalt | Stand |
|---|---|---|
| **D1** | Kern: `domains.ts`, `sprint.ts`, `brain-profile.ts`, `workout.ts`, `settings.gameLevels`, Tests | v16 |
| **N1** | Navigation Heute · Spiele · Lernen · Profil, Routen, Wischen, Profil als Tab, Tests | v16 |
| **V1** | Heute mit Workout-Karte, Spiele, Bereich, Workout-Ablauf, Sprint, Gehirnprofil im Profil, Bereichsfarben | v16 |
| **M1** | Schalter: Liga, XP, Shop aus | v16 |
| **G2** | Level-Leitern für Ketten, Schätzen, Parallel; dann ins Workout | danach |
| **P2** | Perzentile vom Server (Verteilung je Bereich), Anzeige „besser als N %“ | danach |
| **W2** | Tagesziel in Workouts statt Runden, Erinnerung „Dein Workout wartet“, Onboarding ohne Rundgang → erstes Workout | danach |
| **B2** | Neue Bereiche Logik, Sprache, Reaktion (je 2 Spiele mit Leiter), im Workout, Profil und Lernen | v16 |
| **R2** | Aufräumen: Code von Liga, XP, Shop, Quests löschen, wenn die Nutzungsdaten es tragen | später |

## 6a. Umsetzung im Detail (v16)

- **Schalter** (`src/core/features.ts`): `league`, `xp`, `shop` stehen auf `false`. Die Daten laufen weiter (keine
  Migration); `#/erfolge/liga` und `#/erfolge/shop` leiten auf `#/erfolge` um (`switchedOffRedirect`).
- **Nutzungsdaten** (`TAP_IDS` in `src/core/nutzung.ts`): neu `today.workout`, `today.pick`, `today.case`,
  `games.<spiel>`, `games.case|free|custom|placement|duel|race|compete` und `domain.play`; `/workout`, `/sprint` und
  `/spiel` zählen als Spielseiten (`PLAY_PAGES`).
- **Zurück-Wisch** (`src/core/swipe-back.ts`): Workout, Sprint, Fokus-Spiele (`#/fokus?spiel=` startet direkt) und
  Denkspiele (`#/spiel/<id>`) sind laufende Runden (nie dorthin zurück), Profil und Spiele Tab-Startseiten, Fortschritt und Wettbewerbe
  Unterseiten. Die feste Swift-Liste (`sessionRoutes`) zieht mit dem nächsten nativen Release nach; bis dahin
  entscheidet die App über das Plugin.
- **Verlauf** (`src/core/nav-mode.ts`, `navigate()` in `src/router.ts`): Ein Tab-Wechsel legte bisher einen
  Verlaufseintrag an; „Zurück“ (Browser, Wisch vom Rand) lief dann durch alte Tabs oder aus der App. Jetzt gilt:
  Tab-Startseiten ersetzen den Eintrag (der Verlauf fällt auf den untersten zurück), Unterseiten legen einen an, ein
  Link zum direkten Vorgänger geht per `history.back()`, Sitzungen werden beim Verlassen ersetzt. Zurück führt so
  immer eine Ebene hinauf. Interne Links laufen über einen Klick-Abfänger im Router.
- **Wischen mit Vorschau** (`src/ui/tab-swipe.ts`, `src/ui/tab-peek.ts`): Beim Verlassen einer Tab-Startseite merkt
  sich der Router eine Momentaufnahme (DOM-Klon mit Scroll-Position). Beim Ziehen liegt der Nachbar-Tab daneben
  (ohne Aufnahme ein Skelett mit Titel), statt einer leeren Fläche. Auf Unterseiten mit Zurück-Link führt ein Wisch
  nach rechts eine Ebene hinauf, die übergeordnete Seite liegt darunter.
- **Lernen** (`src/views/lernen-games.ts`, Namespace `wissen`): je Bereich die Spiele mit Seite (Worum es geht, So
  spielst du, Level bzw. Serie, Tipp, Was das Spiel übt) und der Artikel mit Quellen. Neue Bereiche erscheinen dort,
  sobald ihre Spiele in `GUIDED` stehen und Texte haben.
- **Profil**: unter dem Gehirnprofil Gruppen mit Überschrift – Serie & Fortschritt, Konto, Einstellungen, Daten &
  Hilfe (`PROFILE_GROUPS` in `src/core/profile-sections.ts`).
- **Rundgang** (`src/features/tour-scripts.ts`): neues Kapitel „Spiele“, Profil über den Tab statt über das Emblem,
  Erfolge ohne Spielerkarte und Shop.
- **Fokus-Spiele direkt**: `#/fokus?spiel=<id>` startet ein Spiel ohne Auswahl; „Fertig“ führt dann zur Bereichsseite.

## 6b. Erste Spiele für Logik, Sprache, Reaktion (Paket B2)

Jedes Spiel wie die Fokus-Spiele: Kern DOM-frei mit RNG (Tests), Level-Leiter 1–20, feste Dauer, damit es ins
Workout passt, und eine Erklärseite in Lernen. **Fett = umgesetzt** (v16); die übrigen bleiben Vorschläge für später.

| Bereich | Spiel | Idee | Leiter | Anmerkung |
|---|---|---|---|---|
| Logik | **Zahlenfolgen** | „2, 6, 12, 20, ?“ – die nächste Zahl | +k → ×k → abwechselnd → zweite Differenzen → zwei verschränkte Folgen | passt zur Marke, Eingabe wie im Training, Aufgaben erzeugbar |
| Logik | **Waage** | Zwei, drei Waagen mit Formen; welche Form gleicht die letzte aus? | mehr Formen und Waagen, Gleichungen statt Vergleiche | schließendes Denken, SVG |
| Logik | Muster-Matrix | 3 × 3 Formen, eine fehlt (Raven-ähnlich) | Regeln: Drehung, Anzahl, Füllung, kombiniert | mehr Grafikarbeit, später |
| Sprache | **Wortsalat** | Buchstaben ordnen zu einem Wort | Wortlänge 4 → 8, weniger Zeit, Ablenk-Buchstaben | kuratierte Wortlisten je Sprache (de, en) |
| Sprache | **Gegenteil** | „warm → ?“ aus vier Wörtern wählen, auf Zeit | seltenere Wörter, Synonym statt Gegenteil, ähnliche Ablenker | kuratierte Paare je Sprache |
| Sprache | Wortflüssigkeit | Wörter mit „St…“ in 60 s | – | braucht ein Wörterbuch zum Prüfen, später |
| Reaktion | **Pfeile (Flanker)** | „<< > <<“ – wohin zeigt der mittlere Pfeil? | weniger Zeit, mehr widersprüchliche Pfeile, mehr Nachbarn | Eriksen-Flanker; ohne Farben, also farbenblind-sicher |
| Reaktion | **Los / Stopp** | Grün → tippen, Rot → nicht tippen | kürzere Fenster, mehr Stopp, ähnliche Ablenk-Farben | Go/No-Go; Farben mit Symbol, Zeit per `performance.now()` |
| Reaktion | Stroop | Farbwort in anderer Farbe, die Farbe tippen | – | Farbenblindheit und Bereichsfarben, später |

Ehrlich bleiben: Die Spiele messen und üben genau diese Aufgaben. Reaktionszeiten hängen vom Gerät ab (Bildschirm,
Touch-Latenz); verglichen wird daher nur mit dir selbst, bis es Werte je Gerät gibt.

### Umsetzung (v16)

- **Kern** `src/core/drill.ts` (Leiter) und `src/core/drill/*.ts` (Aufgaben je Spiel), Tests in
  `tests/v16-drill.test.ts`. Jede Runde dauert **60 s**. **20 Level = 5 Stufen × 4 Level**: Die Stufe macht die
  einzelne Aufgabe schwerer, innerhalb der Stufe steigt das Ziel (Richtige in 60 s). Aufstieg: Ziel erreicht und
  höchstens max(2, Ziel/5) Fehler; bleibt ab 70 % des Ziels; sonst ein Level zurück (wie der Sprint).

  | Spiel | Ziel (Stufenanfang + je Level) | Stufen |
  |---|---|---|
  | Zahlenfolgen | 5 + 1 | gleicher Abstand → Verdoppeln → wachsende Abstände, Wechsel → Quadrat, Fibonacci, ×k + c → zwei verschränkte Folgen; Glieder 0–9999 |
  | Waage | 4 + 1 | eine Waage → Kette über zwei → Summe und Teiler → drei Waagen → zwei Gleichungen mit zwei Unbekannten; Gewichte 1–20, Antwort eindeutig |
  | Wortsalat | 5 + 1 | Wörter mit 4 → 8 Buchstaben; jedes Wort der Liste mit denselben Buchstaben zählt |
  | Gegenteil | 10 + 2 | leichte → mittlere → schwere Wörter; ab Stufe 3 eine Falle mit ähnlicher Bedeutung („warm → heiß“) |
  | Pfeile | 22 + 3 | 3 → 5 → 7 Pfeile, mehr störende Nachbarn; ohne Farben |
  | Los / Stopp | alle Durchgänge bis auf ein Zehntel (mind. 2 Fehler erlaubt) | fester Takt; Anzeige 950 → 500 ms, mehr Stopps; ab Stufe 2 nur die Form (Kreis/Quadrat) unterscheidet |

- **Stand** in `settings.gameLevels[<spiel>]` (`{ level, top, rounds }`, wie der Sprint), Session `drill:<spiel>`
  (zählt für Serie und Tagesziel, nicht für Rechen-Bestwerte und -Orden).
- **Seiten** `src/views/drill/`: `#/spiel/<id>` mit Einführung (Ziel des Levels) → Countdown → Runde → Ergebnis mit
  Level-Leiter. Fokus-Modus ohne Tab; ✕ pausiert die Uhr; die Uhr hält auch, wenn die App in den Hintergrund geht.
  Tastatur: Ziffern und Enter, Buchstaben und Rücktaste (Wortsalat), 1–4 (Gegenteil), ← → (Pfeile), Leertaste
  (Los / Stopp). Bei einem Fehler zeigt die Runde kurz die richtige Antwort.
- **Workout** spielt sie über `playDrillRound()` (`src/views/workout.ts`). **Lernen** erklärt jedes Spiel
  (`GUIDED` in `src/views/lernen-games.ts`, Texte im Namespace `wissen`). Texte der Runden im Namespace `drill`.

## 7. Offene Punkte

- **Name**: „Calchead“ heißt „Rechenkopf“. Mit Gedächtnis, Logik und Sprache passt er weniger; Store-Texte
  („Tägliches Kopfrechentraining“) und [MARKE.md](MARKE.md) müssen vor dem Store-Release 3.0.0 neu geprüft werden.
- **Ehrlichkeit**: Gehirnjogging verbessert belegt die geübten Aufgaben, nicht allgemein Alltag oder Intelligenz
  ([FOKUS-SPIELE.md](FOKUS-SPIELE.md), „Nicht behaupten“). Das gilt auch für Store-Texte zum Workout.
- **Screenshot-Tests**: Nach Änderungen an Seiten die Referenzbilder in `tests/visual/__screenshots__` über
  *Actions → Visual → „Referenzbilder neu erzeugen“* erneuern (zuletzt mit den Denkspielen).