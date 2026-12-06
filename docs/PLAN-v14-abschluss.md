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
| **P** | Einstellungen „Erweitert“, erster Start, What's new, Update-Hinweise | 1 |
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
- **`autoTour`** (`src/ui/onboarding.ts:207–235`): Begrüßung → Hauptknopf „Los geht's“ → Einstufungstest (überspringbar) → erste Runde. Der Rundgang wird ein kleiner Link im Dialog und bleibt unter Profil → Hilfe. Bei `on('autoTour')` gilt das heutige Verhalten. `onb`-Trichter um `welcome_start`, `placement_start`, `placement_skip` ergänzen.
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

## 4. Paket P – Einstellungen, erster Start, Hinweise

- **Einstellungen** (`src/views/settings.ts:563`): Bereiche 7 → 6. **Training** (Schwierigkeit, Tagesziel, Rundenlänge, Kategorien) · **Erinnerungen** · **Darstellung** (Theme, Sprache, Haptik, Ton) · **Erweitert** (In der Runde mit 8 Optionen, Eingabe, Konfetti, reines Schwarz, Einstufungstest) · **Daten** · **Hilfe & Info**. Sichtbar ohne „Erweitert“: 9 (Ziel ≤ 12; ein App-Icon-Schalter existiert noch nicht). **Keine Option entfällt.** Alte Adressen `#/profil/runde` und `#/profil/eingabe` führen nach `#/profil/erweitert` zur passenden Gruppe. Texte de/en unter dem vorhandenen Abschnitt „Erweitert“ in `src/i18n/locales/*/settings.ts`.
- **What's new** (`src/features/whats-new.ts:59`): `Release` bekommt `highlight?: boolean` (`src/types.ts`). Modal nur, wenn eine der neuen Versionen `highlight` hat; sonst `lastSeenVersion` setzen und einen Punkt am Profil-Knopf zeigen, bis Profil → Hilfe → „Was ist neu?“ geöffnet wurde. Der Toast nach einem Live-Update bleibt.
- **Update-Hinweise**: Store-Hinweis nur einmal je Version (statt alle 72 h, `src/features/app-update.ts:11,30`). Live-Update je nach E2.
- Tests `tests/v14-einstellungen.test.ts` (Gruppen, Anzahl sichtbar, Umleitungen) und `tests/v14-hinweise.test.ts` (What's new mit und ohne `highlight`, Store-Hinweis einmal je Version, Begrüßungsablauf).

## 5. Paket D – Abhängigkeiten

- **#54** (glob, rimraf), **#55** (cross-spawn), **#56** (minimatch, rimraf) sind nur wegen Visual rot (alte Referenzen). Nach V: neu aufsetzen lassen (Dependabot-Rebase), Visual grün → Merge nach OK des PO.
- **`tar`**: Das Sicherheitsupdate scheitert („security_update_not_possible“). `tar@7.5.22` kommt über `@capacitor/cli@8.6.0`, behoben ist es erst ab 8.0.2. Nur Werkzeug (`cap sync`), nicht in der App. Versuch: `"overrides": { "tar": "^8.0.2" }` in `package.json`, dann `npm run ios:sync` im iOS-Workflow prüfen. Bricht `cap sync`: Override zurück, auf ein Capacitor-Update warten und den Alarm mit Begründung schließen (PO).

## 6. Paket V – Screenshot-Referenzen über CI

- In der Cloud-Session gibt es keinen Docker-Daemon, lokal auf Apple Silicon ist das Image emuliert und langsam. Daher bekommt `.github/workflows/visual.yml` beim `workflow_dispatch` eine Eingabe `update`: dann `playwright test --update-snapshots` im selben Image und Upload von `tests/visual/__screenshots__` als Artefakt `visual-references`. Rechte bleiben `contents: read`.
- Ablauf: Workflow auf dem Arbeits-Branch starten → Artefakt laden → Bilder prüfen und committen. Die Vorher/Nachher-Bilder im PR sind die Abnahme durch den PO (PLAN-v14 §7).
- Erst nach F, A, P und E1: Alle ändern Bildschirme, und E1 entscheidet über die `einwilligung-*`-Bilder.
- README „Screenshot-Tests“ um den Weg über CI ergänzen.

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
