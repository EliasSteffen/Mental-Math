# Architektur als Code (LikeC4)

Wie Calchead aufgebaut ist – als Modell in [LikeC4](https://likec4.dev), aus dem interaktive Diagramme entstehen.
Ein Modell, viele Ansichten: vom Überblick über die Bausteine bis zu einzelnen Abläufen Schritt für Schritt.
Ein Klick auf ein Element springt in seine eigene Ansicht; die meisten Elemente verlinken ihre Quelldateien auf GitHub.

## Ansehen

```bash
npm run arch          # Dev-Server mit Live-Vorschau: http://localhost:5173
```

```bash
npm run arch:build    # eine einzige Datei dist-architektur/index.html – offline per Doppelklick, zum Weitergeben
```

```bash
npm run arch:check    # Syntax, Verweise und Formatierung prüfen
```

LikeC4 ist bewusst keine Dev-Dependency: Die Skripte holen die festgelegte Version per `npx` (beim ersten Aufruf
dauert das einen Moment). Version anheben: `likec4@…` in den `arch`-Skripten in `package.json`.

Im Editor: Die VS-Code-Erweiterung **LikeC4** (`likec4.likec4-vscode`) bringt Vorschau, Autovervollständigung und
„Gehe zu Definition“ für die `.c4`-Dateien.

## Ansichten

| Ansicht | Zeigt |
|---|---|
| **Überblick** (`index`) | Wer Calchead nutzt, die Lieferkette und alle fremden Dienste – der Einstieg |
| **Bausteine** (`bausteine`) | Die Container: Web-App, iOS-Hülle, API, Worker, Datenbank, Pakete, geteilter Kern |
| **Web-App: Schichten** (`web-app`) | Start → Router → Seiten → Features → Daten/Plattform, alles auf dem Kern |
| **Seiten** (`seiten`) | Je Tab (Heute · Spiele · Lernen · Profil) und Spiel: welche Kern-Module, Daten und Features die Seite nutzt |
| **Geteilter Kern** (`kern`) | Die DOM-freie Fachlogik und wer sie mitbenutzt (Web, API, Race Room) |
| **API und Worker** (`backend`) | Die Routen unter `/api/*`, ihre Speicher, Worker und fremden Dienste |
| **Cloud-Datenbank** (`datenbank`) | Tabellengruppen in Supabase und wer sie liest oder schreibt |
| **Eigene Pakete** (`pakete`) | `passkey-auth` und `offline-sync` von innen |
| **iOS-App** (`ios-app`) | Capacitor-Hülle, eigene Swift-Plugins, Live-Update |
| **Build & Release** (`lieferung`) | GitHub Actions, Build-Skripte, Release-Gate, fastlane |
| **Verteilung** (`verteilung`) | Wo was in Produktion läuft: Geräte, Cloudflare, Supabase, fremde Dienste |
| **Umgebungen** (`umgebungen`) | Produktion, Vorschau und PR-Vorschauen und was sie sich teilen |

Dazu elf **Abläufe** (Ordner „Abläufe“), Schritt für Schritt abspielbar (Knopf „Start“) und umschaltbar zum
Sequenzdiagramm („Sequence“): App-Start, eine Trainingsrunde, das tägliche Workout (v16), Anmelden mit Passkey, Offline-Sync,
KI-Erklärung, Erinnerung per Web Push, gewertete Daily-Challenge, Live-Rennen, Live-Update der iOS-App und
„Vom Commit in den Store“.

**Lesehilfe:** Blau = Netzwerkaufruf (HTTPS), blau gestrichelt = WebSocket, orange gestrichelt = zeitgesteuert
oder Push, grau = Aufruf im selben Prozess. Gestrichelter Rahmen = optional (ohne Konfiguration aus), gepunkteter
Rahmen = erst bei Bedarf nachgeladen.

## Dateien

| Datei | Inhalt |
|---|---|
| `likec4.config.json` | Projektname und Einstellungen |
| `spec.c4` | Element- und Beziehungsarten, Tags, Farben |
| `model.c4` | Personen, das System Calchead, kleine Container, fremde Dienste |
| `model-web.c4` | Innenleben der Web-App (`src/`) |
| `model-core.c4` | Geteilter Kern (`src/core`, `src/i18n`) |
| `model-backend.c4` | API (`functions/`, `server/`) und Datenbank (`sql/`) |
| `model-ios.c4` | iOS-Hülle (`ios/`) |
| `model-pakete.c4` | `packages/passkey-auth`, `packages/offline-sync` |
| `model-lieferung.c4` | Repository, Workflows, Build-Skripte, Tests, fastlane |
| `views.c4` | Strukturansichten |
| `flows.c4` | Abläufe (dynamische Ansichten) |
| `deployment.c4` | Verteilung und Umgebungen |

## Pflegen

- Das Modell beschreibt den Stand von `develop`; die Links zeigen dorthin.
- `tests/architecture-model.test.ts` (läuft mit `npm test`) meldet Links auf Dateien, die es nicht mehr gibt, und
  Worker, Pakete, Workflows oder API-Routen, die im Modell fehlen.
- Neuer Baustein: Element im passenden `model-*.c4` anlegen, Beziehungen dazu, fertig – die Ansichten mit
  `include *` nehmen ihn automatisch auf. Neue Abläufe gehören nach `flows.c4`.
- Vor dem Commit `npm run arch:check`; Formatierung reparieren: `npx -y likec4@1.61.1 format docs/architecture`.
