# Plan v14 – Fokus: weniger auf jedem Bildschirm

Stand: 2026-12-03 · Basis: `develop` nach v13 ([PLAN-v13-fundament.md](PLAN-v13-fundament.md)) · Ziel-Version **2.6.0**

Wunsch des Product Owners (2026-12-03): Die App ist zu voll – verschlanken, die Oberfläche auf den Kern ausrichten. Entscheidungen:
- **Erst ausblenden, später löschen.** Einstiege und Anzeigen verschwinden jetzt; Code wird erst gelöscht, wenn die Nutzungsdaten aus v13 es tragen.
- **Sichtbar bleiben**: Serie & Tagesziel, Rang (bis v15 die Liga, danach die Saison), XP/Level & Shop, Orden.
- **Ausgeblendet**: Quests & Truhen, Trick-Karten.
- Die Liga wird in v15 durch die Saison ersetzt ([PLAN-v15-saison.md](PLAN-v15-saison.md)); v14 macht sie nur leiser.

Maßstab bleibt `docs/DESIGN-MOBILE-FIRST.md`: eine Absicht je Bildschirm, ein Hauptknopf und höchstens drei Nebenwege, „Heute zeigt ≤ 4 Entscheidungen ohne Scrollen“ (heute verletzt: Hero + 6 Kacheln).

## 0. Ausgangslage → Ziel

| | heute | nach v14 |
|---|---|---|
| Heute: Entscheidungen ohne Scrollen | Hero + 6 Kacheln (+ Comeback-Karte) | Hero + 3 |
| Ergebnis-Bildschirm | bis zu 12 Blöcke | ≤ 6 |
| Erfolge-Übersicht | 7 Abschnitte | 4 |
| Sichtbare Motivations-Systeme | 8 (XP, Liga, Orden, Karten, Quests, Truhen, Shop, Serie) | 4 (Serie, Rang, XP/Shop, Orden) |
| XP-Anzeige | an 4 Stellen | 3 (Spielerkarte, Shop, Ergebnis-Zeile) |
| Liga-Anzeige | an 6 Stellen | 3 (Emblem, Erfolge, Ergebnis nur bei Stufenwechsel) |
| Einstellungen sichtbar | ≈ 30 | ≤ 12, Rest unter „Erweitert“ |
| Ungefragt beim ersten Start | Willkommen → 9-Kapitel-Rundgang → Abschluss | Willkommen → Einstufungstest → erste Runde |
| Ungefragt danach | What's new, Navigations-Hinweis, Belohnungs-Intro, zwei Update-Hinweise | What's new nur bei großen Versionen, ein Update-Hinweis |

| Paket | Inhalt | Modell | Phase |
|---|---|---|---|
| **0** | `src/core/features.ts` (Schalter) anlegen und mergen | Hauptsession | 0 |
| **H** | Heute: 3 Kacheln + „Mehr“-Sheet, Nächstes-Ziel-Zeile weg | haiku | 1 |
| **R** | Ergebnis-Bildschirm: ≤ 6 Blöcke, eine Fortschrittszeile, Dock mit 3 Knöpfen | sonnet | 1 |
| **E** | Erfolge, Lernen, Belohnungen: Quests/Truhen/Trick-Karten per Schalter aus, Liga leiser, Ausgleich für offene Truhen | sonnet | 1 |
| **P** | Profil und Einblendungen: „Erweitert“, kürzerer erster Start, weniger ungefragte Hinweise | sonnet | 1 |

## 1. Vorab: Daten prüfen (Hauptsession, vor dem Merge)
Nach mindestens 3 Wochen v13-Daten (Umami: Seiten und `tap`) für jedes Element, das ausgeblendet oder verschoben wird, den Anteil der aktiven Nutzer je Woche ansehen:
- **< 5 %** → wie geplant ausblenden.
- **5–15 %** → in „Mehr“ statt ganz weg.
- **> 15 %** → PO fragen, bevor es verschwindet.

Ausgangswerte festhalten, um sie nach v14 zu vergleichen: Zeit bis zur ersten Runde (`onb`-Trichter), Runden je aktivem Tag, D7 je Kohorte, Daily-Teilnahme.

## 2. Paket 0 – Feature-Schalter
`src/core/features.ts`:
```ts
export const FEATURES = {
  quests: false,          // Quests + Wochentruhen
  trickCards: false,      // Trick-Karten (Sammeln, Anzeigen, Belohnungen)
  homeNextGoal: false,    // „Nächstes Ziel“ auf Heute
  autoTour: false,        // Rundgang startet nicht mehr von selbst
  navHint: false,         // Hinweis-Blase am Profil-Knopf (v11-Altlast)
  rewardsIntro: false,    // Belohnungs-Intro (v10-Altlast)
  league: true,           // v15 schaltet ab
} as const;
export type FeatureId = keyof typeof FEATURES;
export const on = (id: FeatureId): boolean => FEATURES[id];
```
- Ausgeschaltetes **läuft nicht im Hintergrund weiter**: keine Quest-Erzeugung, keine Truhen-XP, keine neuen Trick-Karten. Sonst käme XP aus unsichtbaren Quellen.
- Gekauftes und Gewonnenes bleibt (der Truhen-Rahmen bleibt wählbar, Orden bleiben).
- **Routen bleiben gültig**: `#/quests` und `#/erfolge/karten` leiten auf `#/erfolge` um (Lesezeichen, alte Erinnerungs- und Teilen-Links brechen nicht).
- Wieder einschalten = ein Wert + Live-Update.

## 3. Paket H – Heute
- **Bleibt**: Kopf (Gruß; Status „Runden/Ziel · Serie“ – Freezes nur noch im Serien-Sheet), Comeback-Karte (Ausnahme, sie erscheint selten), Hero (Empfehlung bzw. Einstufungstest für Neue).
- **Kacheln 6 → 3**: **Kategorien** · **Mini-Case** · **Mehr**.
  - *Daily Challenge* → nur noch im Wettkampf-Tab (dort ist sie schon der Hero; v15 stellt sie unter die Saison). Zeigt §1 > 15 % Daily-Starts über die Heute-Kachel → PO fragen.
  - *Gemischt* → erste Zeile im Kategorien-Sheet („Alle gemischt“).
  - *Quests* → weg (Schalter).
  - *Weitere Modi* → heißt **Mehr**: Kettenrechnen, Paralleles Kettenrechnen, Schätzen ±5 %, Eigenes Training, Raketen-Rennen, Einstufungstest.
- *Nächstes Ziel*-Zeile → weg von Heute (Schalter `homeNextGoal`); bleibt als Teil der Fortschrittszeile im Ergebnis.
- iPad ≥ 720 px: Kategorien und Mehr dürfen weiter als Abschnitte unter dem Hero erscheinen, ohne Quests und Daily.
- Jede Kachel und Sheet-Zeile trägt `data-n` (v13 `tap`).
- Abnahme: 375×667 und 390×844 ohne senkrechtes Scrollen (außer Comeback), ≤ 4 Entscheidungen.

## 4. Paket R – Ergebnis-Bildschirm (`src/views/train/result.ts`)
Neue Reihenfolge, höchstens 6 Blöcke:
1. **Kopf**: Punkte (bzw. „Perfekt“), Ø-Zeit, Vergleich zur letzten Runde; neuer Bestwert als **Plakette im Kopf** statt als eigener Block. Die Ergebnis-Segmente als schmale Leiste im Kopf – oder weg, wenn die Screenshots zeigen, dass sie nichts Neues sagen (im Paket entscheiden und melden).
2. **Eine Fortschrittszeile**: „Tagesziel 2/3 · +340 XP · Multiplikation 62 (+3)“. Sie ersetzt Statuszeile, Tagesziel-Block und Rückblick (Skill, Level/XP, Liga-LP-Zeile, Nächstes Ziel). „Tagesziel erreicht“ wird zur Hervorhebung in dieser Zeile (Konfetti bleibt Einstellung).
3. **Belohnungen**: höchstens 2 Zeilen (+N weitere), nur sichtbare Systeme: Aufstieg, Level-up, neuer Orden, Serie repariert. Quests, Truhen, Karten fallen per Schalter weg; der Abstieg erscheint nur noch auf der Liga-Seite.
4. **Fehler**: Fehler-Einsicht und Aufgabenliste in einem Block (falsche zuerst), nur bei Fehlern aufgeklappt.
5. Duell-Vergleich (nur in Duellen).
6. **Dock**: **Nochmal** (Hauptknopf; im Duell „Revanche“) · Fertig · „…“ (Sheet: Fehler üben, Bild teilen, Freund herausfordern).
- Die App-Store-Bewertungsbitte bleibt unverändert (1,5 s, iOS).
- Gilt auch für die Ergebnisse von Kettenrechnen, Parallel, Mini-Case und Rennen (gemeinsamer Belohnungsblock `rewardBlock`).

## 5. Paket E – Erfolge, Lernen, Belohnungen
- **Erfolge-Übersicht 7 → 4**: Spielerkarte (Level, Serie, Rang-Emblem; ohne Quest-Fortschritt) · Rang (Liga, ab v15 Saison) · Orden · Zeilen „Shop“ und „Statistik“. *Quests heute* und *Trick-Karten* entfallen.
- **Trick-Karten** aus: Zeile im Lernen-Detail weg, keine Belohnungen. Der Lern-Fortschritt (Mastery) bleibt unverändert.
- **Liga leiser**: Emblem oben rechts, Erfolge, im Ergebnis nur bei Stufenwechsel. Champions bleiben im Wettkampf-Tab.
- **Ausgleich beim Ausblenden** (einmalig, beim ersten Start von 2.6.0): angefangener Truhen-Fortschritt der laufenden Woche und offene Quest-Belohnungen werden als XP gutgeschrieben – eine Belohnungszeile „Quests und Truhen machen Pause – +N XP gutgeschrieben“. Merker gegen doppelte Gutschrift in den synchronisierten Einstellungen (Mehrgeräte-sicher).
- Tests: Schalter aus → keine Quest-Erzeugung, keine Truhen-XP, keine Karten-Belohnung; Ausgleich genau einmal (auch bei zwei Geräten); Umleitungen.

## 6. Paket P – Profil, Einstellungen, Einblendungen
- **Einstellungen** (`src/views/settings.ts`): sichtbar höchstens 12 – Tagesziel, Rundenlänge, Schwierigkeit, Kategorien, Erinnerungen (eine Zeile → Unterseite), Theme, Sprache, Haptik, Ton, App-Icon (iOS-Extras I). Alles andere unter **„Erweitert“** (zugeklappt): „In der Runde“ (8), Eingabe, Konfetti, reines Schwarz, Einstufungstest. Keine Option entfällt; der vorhandene i18n-Abschnitt „Erweitert“ (`src/i18n/locales/de/settings.ts:148`) wird genutzt.
- **Erster Start**: Willkommen → Einstufungstest (überspringbar) → erste Runde. Der 9-Kapitel-Rundgang startet nicht mehr von selbst (`autoTour`); er bleibt unter Profil → Hilfe und als kleiner Link im Willkommen-Dialog. Wirkung über den `onb`-Trichter messen.
- **What's new**: Modal nur, wenn der Eintrag in `src/releases.ts` `highlight: true` hat; sonst ein Punkt am Profil-Knopf und die Liste unter Profil → Hilfe.
- **Navigations-Hinweis** und **Belohnungs-Intro**: per Schalter aus.
- **Update-Hinweise**: Live-Update-Hinweis und App-Store-Hinweis werden ein ruhiger Hinweis unten, einmal je Version.

## 7. Leitplanken, Tests, Prüfen
- PLAN-v11 §1 gilt. Namensräume: H `home`, R `train`/`rewards`, E `rewards`/`lernen`, P `settings`/`common`. Tests `tests/v14-*.test.ts`. Ports H 5241, R 5242, E 5243, P 5244.
- Zuständigkeiten gegen Konflikte: H besitzt `home*.ts`, R `views/train/result.ts`, E `core/rewards.ts` + Erfolge/Lernen-Ansichten, P `settings*.ts` + Onboarding/Tour/What's new.
- Tests: Heute-Daten (3 Kacheln, Reihenfolge, Daily nicht mehr auf Heute), Fortschrittszeile aus den Rückblick-Daten, Einstellungs-Gruppen, Schalter-Verhalten (§2, §5). Bestehende Tests, die Quests, Karten oder den Rundgang auf Heute/im Ergebnis erwarten, bewusst anpassen und melden.
- **Screenshot-Suite (v13 S)**: Referenzen bewusst neu erzeugen. Die Vorher/Nachher-Bilder im PR sind zugleich die Abnahme durch den PO.

## 8. Nach dem Release (Hauptsession)
- 4 Wochen v13-Kennzahlen gegen die Ausgangswerte aus §1: Zeit bis zur ersten Runde, Runden je aktivem Tag, D7, Nutzung von „Mehr“. Wird etwas schlechter → einzelne Schalter zurück.
- Danach ein **Aufräum-Plan** (Löschen): Quests/Truhen, Trick-Karten, Navigations-Hinweis, Belohnungs-Intro, ggf. Paralleles Kettenrechnen – nur, was ausgeblendet blieb und nicht vermisst wurde (Rückmeldungen, App-Store-Bewertungen, Nutzung von „Mehr“).
- Release Notes **2.6.0** („Aufgeräumt: Heute zeigt nur noch, was zählt“), PR nach `develop` nach Rückfrage.
