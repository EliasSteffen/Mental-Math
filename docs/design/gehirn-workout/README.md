# Design „Gehirn-Workout“ (v16)

Entwürfe zur Neuausrichtung der App als tägliches Gehirn-Workout (Boards: Rechnen, Fokus, Gedächtnis; heute sechs
Bereiche, siehe unten). Die Entscheidungen dahinter stehen in
[PLAN-v16-gehirn-workout.md](../../PLAN-v16-gehirn-workout.md), die Architektur im LikeC4-Modell
([docs/architecture](../../architecture/), Ablauf `ablauf-workout`).

- **Ansicht:** [Claude-Design-Fläche „Calchead – Gehirn-Workout: UX-Entwürfe“](https://claude.ai/artifact/AjpzTL6bhkoHMz9NCBzXnz)
  (privat, zum Anschauen und Kommentieren).
- **Versioniert hier:** Die Dateien in diesem Ordner sind die Boards der Fläche, Byte für Byte (Stand 2026-12-07,
  Version `1796629491-77c4`). Wer ein Board auf der Fläche ändert, legt die Datei hier mit gleichem Namen neu ab und
  committet sie: So steht jede Änderung am Design im Git-Verlauf neben dem Code, der sie umsetzt.
- **Format:** Jedes `*.dc.html` ist ein eigenständiges Board (390 px breit, iPhone 14). `canvas.json` legt Lage, Titel
  und Notizen der Boards auf der Fläche fest. Öffnen geht im Browser direkt; die Fläche selbst braucht den
  Artifact-Viewer.

## Boards und Code

| Board | Bildschirm | Umgesetzt in |
|---|---|---|
| `Main.dc.html` | Heute: Workout-Karte mit drei Runden, Status (Runden · Serie · Profil), Case Interview | `src/views/home.ts` |
| `Workout-Uebergang.dc.html` | Workout zwischen zwei Spielen: Rundenbalken, letztes Ergebnis, nächstes Spiel | `src/views/workout.ts` (`showNext`) |
| `Workout-Spiel.dc.html` | Rechenspiel im Workout (Sprint, 60 s) | `src/views/sprint.ts` (`playSprint`) |
| `Workout-Fertig.dc.html` | Workout geschafft: Runden, Profil vorher → nachher | `src/views/workout.ts` (`showDone`) |
| `Spiele.dc.html` | Tab Spiele: Case Interview, je Bereich die Spiele, Mit Freunden, Bald dabei | `src/views/games.ts` (`renderGames`) |
| `Bereich-Fokus.dc.html` | Bereichsseite (hier Fokus): Wert, Spiele mit Level, „Runde spielen“ | `src/views/games.ts` (`renderDomain`) |
| `Lernen.dc.html` | Tab Lernen mit „Passt zu deinem Spiel“, Case-Wissen, Fokus & Gedächtnis | `src/views/lernen.ts`, `src/views/lernen-games.ts` (Fokus & Gedächtnis, Artikel) |
| `Profil.dc.html` | Tab Profil: Gehirnprofil, Serie, Freunde, Einstellungen | `src/views/brain-card.ts`, `src/views/settings.ts` |
| `Bereiche.dc.html` | Bereiche, Farben und Symbole, hell und dunkel | `public/css/tokens.css` (`--d-*`, `.dom-*`), `src/ui/domain.ts` |

## Bewusste Abweichungen der Umsetzung (Stand v16)

- **Vergleich mit anderen** („besser als 64 %“): Es gibt noch keine Verteilung vom Server. Profil und Bereichsseiten
  zeigen die Werte 0–100, die Bereichsseite mit dem Hinweis, dass der Vergleich bald kommt (Paket P2 im Plan).
- **„+3 in 30 Tagen“** und **Freunde im Profil** fehlen noch; Duell und Rennen stehen unter Spiele → Mit Freunden.
- **Prozent-Sprint:** Das Board zeigt einen Sprint auf Prozente. Im Code wählt das Workout die Kategorie des Sprints
  nach dem Profil (zuerst ungespielte Kategorien in Katalog-Reihenfolge, dann die schwächste), mit Case-Ziel aus
  Business und Exhibits.
- **Lernen**: Fokus und Gedächtnis stehen je Bereich mit allen Spielen da (eine Seite je Spiel statt der zwei
  Sammelartikel des Boards), dazu „Was Gehirntraining kann – und was nicht“. Offen sind die Empfehlung passend zum
  letzten Spiel und das Case-Wissen („So läuft ein Case ab“, „Exhibits lesen“, „Größenordnungen“).
- **Profil**: Unter dem Gehirnprofil stehen Gruppen mit Überschrift (Serie & Fortschritt, Konto, Einstellungen,
  Daten & Hilfe) statt nur „Einstellungen“ mit zwei Zeilen; Freunde fehlen noch (siehe oben).
- **Sechs Bereiche statt drei:** Die Boards zeigen Rechnen, Fokus und Gedächtnis und darunter „Bald dabei“. Seit
  Paket B2 sind Logik, Sprache und Reaktion mit je zwei Spielen aktiv (Farben und Symbole wie im Board „Bereiche“);
  „Bald dabei“ entfällt. Das Workout nimmt drei der sechs Bereiche (Plan §3), die Denkspiele haben kein eigenes
  Board und folgen dem Aufbau des Sprints (Einführung mit Ziel, Runde im Fokus-Modus, Ergebnis mit Level-Leiter).
