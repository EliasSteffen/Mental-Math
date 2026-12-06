# Plan v14 – Abschluss: Fokus fertigstellen, Screenshots, Release 2.6.0

Stand: 2026-12-06 · Basis: `develop` @ `fd00cb5` (2.6.0, v14 Papier-Design gemergt, noch nicht veröffentlicht) · Ziel-Version **2.6.0**

Vorgaben des Product Owners (2026-12-06):
- **Nichts löschen.** Ausgeschaltetes bleibt im Code und hinter seinem Schalter in `src/core/features.ts`. Der Aufräum-Plan aus [PLAN-v14-fokus.md](PLAN-v14-fokus.md) §8 entfällt.
- **Nicht in diesem Plan:** Ranked-Saison ([PLAN-v15-saison.md](PLAN-v15-saison.md)) und Terraform (PR #52, macht der PO).

## 0. Stand nach dem Merge (geprüft am 2026-12-06)

| PLAN-v14 | Stand | Beleg |
|---|---|---|
| Paket 0 – Schalter | Datei da, wirkt aber nur für `league` und die Umleitungen | `src/views/fortschritt.ts:83`, `src/router.ts:145,169` |
| H – Heute | erledigt: Hero + Kategorien · Mini-Case · Mehr, Daily nur im Wettkampf, `data-n` an Kacheln und Zeilen. `homeNextGoal` ist durch den Umbau erledigt (`src/ui/goals.ts` ungenutzt, bleibt) | `src/views/home.ts:122–151` |
| R – Ergebnis | erledigt, als Papier-Design (Kopf, neu sicher, Zahlenleiste, Fehler, Dock) statt Fortschrittszeile. Belohnungen zeigen weiter Quest- und Karten-Zeilen (→ F) | `src/views/train/result.ts:343` |
| E – Erfolge, Lernen | **offen**: Übersicht zeigt „Quests heute“ und Trick-Karten; Quests werden erzeugt und geben XP; Karten werden weiter freigeschaltet; Karten-Zeile im Lernen-Detail; Ausgleich fehlt | `src/views/achievements-overview.ts:128–129`, `src/features/quests.ts:118`, `src/core/rewards.ts:73`, `src/views/lernen.ts:309` |
| P – Profil, Einblendungen | **offen**: 7 Einstellungsbereiche ohne „Erweitert“; Begrüßung bietet den Rundgang als Hauptknopf; What's new ohne `highlight`; Navigations-Hinweis und Belohnungs-Intro ohne Schalter; Store-Hinweis wiederholt sich alle 72 h | `src/views/settings.ts:563`, `src/ui/onboarding.ts:218`, `src/features/whats-new.ts:59`, `src/router.ts:339`, `src/features/rewards.ts:117`, `src/features/app-update.ts:11` |
| Tests | nur `tests/v14-mastery-map.test.ts`. Screenshot-Referenzen nicht neu aufgenommen → **Visual rot auf jedem PR nach `develop`** (#53–#56: Heute, Lernen, Ergebnis, Erfolge, Wettkampf, Shop …) | `tests/visual/__screenshots__` |
| Release Notes 2.6.0 | nur die Umbenennung, nichts zur Umgestaltung | `src/releases.ts:7–16` |

Unit-Tests (1351 + 111 + 145) und Typecheck sind grün.

| Paket | Inhalt | Phase |
|---|---|---|
| **E1–E3** | Entscheidungen des PO | 0 |
| **F** | Schalter wirksam machen (Quests, Trick-Karten, Rundgang, Hinweise) | 1 |
| **A** | Einmaliger Ausgleich für Quests und Truhen | 1 (nach F) |
| **P** | Einstellungen „Erweitert“, What's new nur bei großen Versionen, Store-Hinweis einmal je Version | 1 |
| **D** | Abhängigkeiten: Dependabot-PRs, `tar` | 1 |
| **V** | Screenshot-Referenzen über CI neu erzeugen | 2 (nach F, A, P, E1) |
| **N** | Release Notes und Release-PR 2.6.0 | 3 |
| **M** | Messen nach dem Release, Schalter ggf. zurück | 4 |

## 1. Entscheidungen des PO (vor Phase 1)

- **E1 – Nutzungsstatistik Opt-in oder Opt-out.** Branch `claude/vigilant-heisenberg-a4nnvv` (`29e3058`) schaltet die anonyme Statistik standardmäßig an und entfernt die Einwilligungsfrage. Das kehrt `8ab0ee2` um (Einwilligung nach § 25 TDDDG). Der Branch puffert Ereignisse auf dem Gerät; Speichern und Auslesen auf dem Endgerät braucht nach § 25 TDDDG eine Einwilligung, wenn es nicht unbedingt erforderlich ist – Art. 6 Abs. 1 lit. f DSGVO deckt das nach Auffassung der Datenschutzkonferenz nicht ab. **Empfehlung:** nicht mergen, bei Opt-in bleiben, bis eine rechtliche Prüfung Opt-out trägt. Folge für M: Kennzahlen nur von Einwilligenden.
- **E2 – Live-Update-Hinweis.** Heute: Fortschritts-Pille beim Laden, danach „Update bereit“ (`src/platform/live-update.ts:104–116`). **Empfehlung:** still laden, nur „bereit“ zeigen, einmal je Version (PLAN-v14 §6 „ein ruhiger Hinweis“).
- **E3 – Schwerpunkt (Schule oder Case Interviews).** `docs/PLAN-schwerpunkt.md` liegt seit 2.4.0 ungemergt auf `claude/charming-rubin-xy2553` und verweist auf Stellen, die v14 umgebaut hat (`PHONE_TILES`, Begrüßung → Rundgang). **Empfehlung:** Plan auf v14-Stand bringen und als Vorschlag nach `develop`; Umsetzung als eigener Release nach 2.6.0.

## 2. Paket F – Schalter wirksam machen

Ziel: Was aus ist, ist nirgends sichtbar und läuft nicht im Hintergrund (keine XP aus unsichtbaren Quellen) – ohne Code zu löschen. Kernfunktionen bekommen den Schalter als Parameter (wie `switchedOffRedirect(parts, isOn)` in `src/core/nav.ts:38`), damit Tests beide Zustände prüfen können; nur Verdrahtung und Ansichten lesen `on(…)`.

- **`quests`**
  - `src/app.ts:97`: `registerQuestHooks` nur bei `on('quests')` → keine Quest-Auswahl, keine Quest-XP, keine Quest-Zeilen im Ergebnis.
  - `src/views/achievements-overview.ts:128`: `questsSection()` nur bei `on('quests')`; Kopfkommentar nachziehen.
  - Shop: Artikel „nur aus Truhen“ (`notForSale`, `src/core/shop.ts:39`) ausblenden, solange aus und nicht im Besitz. Gekauftes und Gewonnenes bleibt wählbar.
  - `#/quests` leitet schon um; Quest-Zeilen verlinken danach nicht mehr dorthin, weil sie nicht entstehen.
- **`trickCards`**
  - `src/core/rewards.ts:73`: `evaluateRewards` bekommt `cards: boolean`; aus → `store.cards` unverändert, `events.cards` leer. Freigeschaltete Karten bleiben gespeichert.
  - Ansichten: `cardsSection` (`achievements-overview.ts:129`), `cardEntry` im Lernen-Detail (`lernen.ts:309`), Karten-Wert der Spielerkarte (`profile-card-data.ts:72`) nur bei `on('trickCards')`.
  - Orden „Sammler“ (`src/core/badges.ts:119`, misst die Kartenzahl) kann ohne neue Karten nicht steigen: Solange aus, nur erreichte Stufen zeigen; ohne erreichte Stufe den Orden ausblenden.
- **`autoTour`** (`src/ui/onboarding.ts:209–234`): Begrüßung → Hauptknopf „Los geht's“ → Einstufungstest (überspringbar) → erste Runde. Der Rundgang wird ein kleiner Link im Dialog und bleibt unter Profil → Hilfe. Bei `on('autoTour')` gilt das heutige Verhalten. `onb`-Trichter um `welcome_start`, `placement_start`, `placement_skip` ergänzen.
- **`navHint`**: `maybeShowNavHint` (`src/router.ts:339`) nur bei `on('navHint')`.
- **`rewardsIntro`**: Toast in `startProgressRewards` (`src/features/rewards.ts:117`) nur bei `on('rewardsIntro')`; die stille Auswertung beim Start bleibt.
- **`homeNextGoal`**: nichts zu tun (siehe §0).
- Tests `tests/v14-schalter.test.ts`: je Schalter aus und an – keine Quest-Auswahl und keine Quest-XP nach einer Runde, keine Karten-Ereignisse, Sammler-Orden eingefroren, Übersicht ohne Quests und Karten, Shop ohne Truhen-Artikel, Umleitungen `#/quests` und `#/erfolge/karten`; an → altes Verhalten.

## 3. Paket A – Ausgleich für Quests und Truhen (einmalig)

- Beim ersten Start mit `quests` aus, für die laufende Woche (`weekStart`, `weekStars`, `readyChest` aus `src/core/quests.ts`):
  - jede bereite, ungeöffnete Truhe → `chestContents(…).xp`; Freeze und Rahmen als XP (`CHEST_FREEZE_SWAP_XP`, `CHEST_FRAME_SWAP_XP`);
  - angefangene nächste Stufe → anteilig: Untergrenze von `CHEST_XP` der nächsten Stufe × Sterne seit der letzten Stufe / Sterne bis zur nächsten, auf 10 gerundet;
  - erledigte Quests sind schon gutgeschrieben (`creditQuests`), offene zählen nicht.
- Gutschrift beim Start; im nächsten Ergebnis eine Belohnungszeile „Quests und Truhen machen Pause – +N XP gutgeschrieben“ (eigener Hook in `addRewardHook`). Bei N = 0 kein Hinweis.
- Merker `questPauseCredited` in den synchronisierten Einstellungen (`src/data/schema.ts`, `src/data/remote/mappers.ts`). **XP und Merker in einem `setSettings`-Aufruf schreiben**: Bei zwei Geräten gewinnt beim Sync ein Stand, eine doppelte Gutschrift entsteht nicht. Mit Konto erst nach dem ersten Abgleich gutschreiben.
- Tests `tests/v14-ausgleich.test.ts`: genau einmal; zweites Gerät nach Sync ohne zweite Gutschrift; ohne Truhen-Fortschritt 0 und kein Hinweis; Schalter wieder an → kein Ausgleich, Quests laufen weiter.

## 4. Paket P – Einstellungen und Hinweise

Der neue erste Start (Begrüßung → Einstufungstest → erste Runde) gehört zu F (`autoTour`). Der Live-Update-Hinweis bleibt, bis E2 entschieden ist.

### P1 – Einstellungen mit „Erweitert“

| Bereich (Menü) | Inhalt nachher | vorher |
|---|---|---|
| Training | Schwierigkeit, Tagesziel, Rundenlänge, Kategorien | dazu Einstufungstest |
| Erinnerungen | unverändert (nur, wenn Push angeboten wird) | – |
| Darstellung & Feedback | Theme, Sprache, Haptik, Ton | dazu Reines Schwarz, Konfetti |
| **Erweitert** (neu) | Gruppen mit Überschrift: **Während der Runde** (8, unverändert) · **Eingabe** (Tastenfeld, Ziffernreihenfolge, auf dem iPad die Position) · **Darstellung** (Reines Schwarz wie bisher nur bei Nacht, System oder OLED; Konfetti) · **Einstufung** (Einstufungstest) | „Während der Runde“ und „Eingabe“ waren eigene Bereiche |
| Daten, Hilfe & Info | unverändert | – |

- Menü 7 → 6 Zeilen, Reihenfolge wie oben. Sichtbar ohne „Erweitert“: 9 Einstellungen (Ziel ≤ 12; einen App-Icon-Schalter gibt es noch nicht). **Keine Option entfällt**, kein gespeicherter Wert ändert sich.
- „Erweitert“: Adresse `#/profil/erweitert`, Icon `gear`, Stand im Menü als feste Zeile („Runde, Eingabe, Konfetti, Einstufungstest“).
- Adressen: neues DOM-freies Modul `src/core/profile-sections.ts` mit der Reihenfolge der Bereiche und `profileSection(id)`; `runde` und `eingabe` → `erweitert`. Der Router schreibt die Adresse um (`canonicalize`) und zeigt „Erweitert“ (`parseRoute`). Die alten `?tab=`-Links bleiben, wie sie sind.
- Reines Schwarz liegt nicht mehr neben dem Theme-Picker: Der Schalter liest das Theme beim Zeichnen (an → `oled`, aus → `night`); der Picker zeigt `oled` weiter als Nacht.
- Texte de/en: `settings.advanced`, `introAdvanced`, `summaryAdvanced`, `groupLook`, `groupPlacement`. `placement.foot` verweist auf „Profil → Erweitert“.
- Rundgang (`src/features/tour-scripts.ts`): Das Kapitel Einstellungen tippt „Erweitert“ statt „Während der Runde“ und „Eingabe“ (ein Text `tour.settingsAdvanced` statt `settingsRound` und `settingsInput`); `V2_IPAD` geht nach `#/profil/erweitert`.
- Tests `tests/v14-einstellungen.test.ts`: Reihenfolge und Aliasse (`core`), Router nutzt `profileSection`, Training ohne Einstufungstest, Darstellung ohne Konfetti und Reines Schwarz, „Erweitert“ mit allen vier Gruppen, Rundgang ohne alte Bereiche.

### P2 – „Was ist neu?“ nur bei großen Versionen

- `Release.highlight?: true` (`src/types.ts`). Groß ist eine Version mit `highlight` oder mit eigenem Rundgang (`tour`).
- `src/core/whats-new.ts` (DOM-frei): `whatsNewAction({ seen, current, attempts, since })` →
  - `none`: schon gesehen; `remember`: neue Person ohne Versuche oder nichts Neues → Version merken;
  - `modal`: unter den neuen Versionen ist eine große → Fenster wie bisher (höchstens 3 Versionen), danach gemerkt;
  - `dot`: nur kleine Versionen → **nichts merken**, ein Punkt zeigt die Neuigkeit, bis sie gelesen ist.
- Punkt (`src/ui/news-dot.ts`) an: Profil-Knopf (Emblem auf dem Telefon), Eintrag „Profil“ der Seitenleiste, Menüzeile „Hilfe & Info“, Zeile „Was ist neu?“. Der Profil-Knopf nennt die Neuigkeit auch im `aria-label`.
- „Was ist neu?“ öffnen (`openChangelog`) merkt die Version und nimmt alle Punkte weg (`markNewsSeen` in `src/features/news.ts`).
- Nach einem Live-Update bleibt der Toast „Aktualisiert“ mit „Was ist neu?“ und merkt die Version wie bisher.
- `src/releases.ts`: 2.6.0 bekommt `highlight: true` (Texte folgen mit N). README, Release-Schritt 2: wann `highlight`.
- Tests `tests/v14-hinweise.test.ts`: alle vier Aktionen, Rundgang zählt als groß, eine große unter mehreren kleinen.

### P3 – Store-Hinweis einmal je Version

- `shouldNotify` (`src/features/app-update.ts`): nur eine neuere Store-Version, die noch nicht gemeldet wurde; dieselbe Version nicht nach 72 h erneut (`RENOTIFY_MS` entfällt). `tests/app-update.test.ts` anpassen.

## 5. Paket D – Abhängigkeiten

- **#54** (glob, rimraf), **#55** (cross-spawn), **#56** (minimatch, rimraf) sind nur wegen Visual rot (alte Referenzen). Nach V: neu aufsetzen lassen (Dependabot-Rebase), Visual grün → Merge nach OK des PO.
- **`tar`**: Das Sicherheitsupdate scheitert („security_update_not_possible“). `tar@7.5.22` kommt über `@capacitor/cli@8.6.0`, behoben ist es erst ab 8.0.2. Nur Werkzeug (`cap sync`), nicht in der App. Versuch: `"overrides": { "tar": "^8.0.2" }` in `package.json`, dann `npm run ios:sync` im iOS-Workflow prüfen. Bricht `cap sync`: Override zurück, auf ein Capacitor-Update warten und den Alarm mit Begründung schließen (PO).

## 6. Paket V – Screenshot-Referenzen über CI

Der letzte Lauf (PR #53) scheiterte an 68 von 95 Bildvergleichen; axe, Konsole und Überlauf waren grün. Es fehlen also nur neue Referenzbilder.

- In der Cloud-Session gibt es keinen Docker-Daemon, lokal auf Apple Silicon ist das Image emuliert und langsam. Daher erzeugt CI die Bilder im selben Image wie der Vergleich.
- `.github/workflows/visual.yml`, `workflow_dispatch` mit Eingabe **`update`** (Ja/Nein, Standard Nein):
  - Ja → statt Bildvergleich und Themes-Lauf `npx playwright test --update-snapshots=changed`: Nur Bilder über der Toleranz (`maxDiffPixelRatio` 0,002) werden neu geschrieben, die übrigen bleiben Byte für Byte gleich. axe, Konsole und Überlauf prüfen weiter und lassen den Lauf scheitern.
  - Die Job-Zusammenfassung listet die geänderten und neuen Bilder (Vergleich mit einer Kopie von vorher per `cmp`; das Image hat kein git).
  - Upload von `tests/visual/__screenshots__/` als Artefakt **`visual-references`** (7 Tage).
  - Rechte bleiben `contents: read`: Der Workflow schreibt nicht ins Repo, committet wird nach dem Ansehen.
  - Nein (Standard) und Zeitplan: wie bisher.
- Ablauf: *Actions → Visual → Run workflow* auf dem Branch mit „update“ (oder `gh api -X POST repos/EliasSteffen/Mental-Math/actions/workflows/visual.yml/dispatches -f ref=<branch> -f 'inputs[update]=true'`) → Artefakt laden und nach `tests/visual/__screenshots__/` entpacken → Bilder ansehen → committen. Die Vorher/Nachher-Bilder im PR sind die Abnahme durch den PO (PLAN-v14 §7).
- Bilder von Bildschirmen, die es nicht mehr gibt, löscht `changed` nicht: von Hand entfernen (z. B. `einwilligung-*` je nach E1).
- **Zeitpunkt:** jetzt einmal nach P (die 68 roten Bilder und das geänderte Profil); nach F, A und E1 noch einmal.
- README bekommt einen Abschnitt „Screenshot-Tests“ mit beiden Wegen (Docker lokal, CI).
- **Stand 2026-12-06:** Option gebaut, erster Lauf auf `claude/keen-hopper-gt52ax` grün (95 von 95, Artefakt hochgeladen). Aus der Cloud-Session lässt sich das Artefakt nicht laden (Proxy sperrt den Speicher-Host `productionresults…blob.core.windows.net`). Dort läuft aber `dockerd`: Die 73 Bilder (68 rote, 5 Profil) sind im selben Image `playwright:v1.65.2-noble` (x86-64) mit `--update-snapshots=changed` entstanden und committet; der Vergleich in CI bestätigt sie.

## 7. Paket N – Release 2.6.0

- `src/releases.ts` 2.6.0 (de/en): Titel etwa „Aufgeräumt: Heute zeigt nur noch, was zählt“ (PLAN-v14 §8); Highlights: Heute mit drei Wegen, neuer Tab Fortschritt, Wischen zwischen den Tabs, ruhigeres Ergebnis, Quests und Trick-Karten pausieren (mit Ausgleich), Einstellungen mit „Erweitert“; die Calchead-Punkte bleiben. `highlight: true`. Dann `npm run changelog`; Store-Texte prüfen (`npm run store:metadata`, Release-Gate).
- Release-PR `develop` → `release` erst nach OK des PO. Er geht zu Apple und wird nach der Freigabe automatisch gemergt (README „Branches, Vorschau & Release“).

## 8. Paket M – Messen nach dem Release (4 Wochen)

- Kennzahlen aus PLAN-v14 §8: Zeit bis zur ersten Runde (`onb`-Trichter), Runden je aktivem Tag, D7 je Kohorte, Daily-Teilnahme, Nutzung von „Mehr“. Die Ausgangswerte aus PLAN-v14 §1 wurden vor dem Merge nicht erhoben → jetzt aus Umami für die Wochen vor 2.6.0 nachholen.
- Wird etwas schlechter → einzelnen Schalter wieder an (ein Wert + Live-Update). **Gelöscht wird nichts.**

## 9. Leitplanken

- Arbeit auf `claude/keen-hopper-gt52ax`. Ein PR nach `develop` für F, A, P und die neuen Referenzbilder; `tar`-Override getrennt. PRs und Merges nur nach OK des PO.
- Zuständigkeiten gegen Konflikte wie PLAN-v14 §7: F/A `core/rewards.ts`, `features/quests.ts`, Erfolge- und Lernen-Ansichten; P `settings*.ts`, Onboarding, What's new, Update-Hinweise.
- Abnahme je Paket: `npm test`, `npm run typecheck`, Visual grün; Screens auf 375 × 667 und 390 × 844 ohne Scrollen bleiben (v14 H).
