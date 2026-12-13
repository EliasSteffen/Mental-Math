# Plan v18 – Zwei Apps: Calchead (Rechnen) und Focus (Gehirntraining)

Stand: 2026-12-13 · Basis: `develop` nach 2.6.1 · Ziel: **Calchead 2.7.0** und **Focus 1.0** im selben Release-Zug

> **Zurückgestellt (PO, 2026-12-13).** Zuerst kommt die Wahl in einer App: [PLAN-v18-schwerpunkt.md](PLAN-v18-schwerpunkt.md).
> Dieser Plan gilt, wenn die Nutzungsdaten einen Split tragen (siehe „Wann doch teilen?“).
> Seitdem gilt: Die Liga bleibt aus. Die Empfehlung E2 („Liga wieder an“) ist damit erledigt.

Wunsch des Product Owners (2026-12-13): Die App wird geteilt. **Calchead** bekommt den ursprünglichen Fokus aufs
Kopfrechnen zurück. Eine neue App **Focus** enthält alle anderen Bereiche aus v16/v17: Gedächtnis, Fokus, Logik,
Sprache und Reaktion. Der Aufwand soll möglichst klein bleiben, das Ergebnis trotzdem sauber.

## Vorab: Split oder Wahl in einer App?

Rückfrage des PO (2026-12-13): Lieber teilen, oder in Calchead wählen lassen, ob man mehr Mathe oder allgemeines
Gehirnjogging will?

| | Wahl in einer App („Schwerpunkt“) | Zwei Apps (dieser Plan) |
|---|---|---|
| Aufwand jetzt | **M**: eine Einstellung, Workout für einen Bereich, Heute und Profil je Schwerpunkt (wie Paket B, nur zur Laufzeit) | **L**: alles aus Paket B plus Focus-Oberfläche, `ios-focus/`, Store-Eintrag, Pages-Projekte, CI-Matrix, Schlüssel, Marke |
| Laufende Kosten | wie heute | jedes Release zweimal: Apple-Prüfung, Screenshots, Store-Texte, Support |
| Daten und Konto | nichts zu tun (eine App, eine Serie) | §4: Schema-Regeln, getrennte Serie, Löschen-Text, AASA mit zwei Apps |
| Store und Marke | eine Seite für zwei Zielgruppen; Calchead („Rechenkopf“) passt nur zum Rechnen | je App eigener Name, eigener Untertitel und eigene Suchbegriffe: klarer und besser auffindbar |
| Risiko | gering, jederzeit umkehrbar | Apple-Richtlinie 4.3 (ähnliche Apps aus einem Code); Name „Focus“ (E6) |
| Was wir lernen | Nutzungsdaten zeigen, wie viele welchen Schwerpunkt wählen | erst nach dem Launch, und der ist teuer |

**Empfehlung: zuerst die Wahl in einer App. Den Split erst, wenn die Daten ihn tragen.** Das folgt dem Prinzip aus
v14: erst ausblenden, mit Nutzungsdaten prüfen, dann umbauen. 2.6.0 ist erst seit dem 2026-12-08 im Store; ob
Gehirnjogging dort ankommt, weiß noch niemand.

So sähe die Wahl aus:
- Die Einstellung `goal` (`'rechnen' | 'gehirn'`) ersetzt das heutige `caseGoal` und nimmt es als dritten Wert
  `'case'` auf. Sie ist eine synchronisierte Vorliebe.
- Die Einführung stellt einmal die Frage. Unter Profil lässt sich die Wahl jederzeit ändern.
- **Rechnen ist der Standard.** Das gibt Calchead den Mathefokus zurück: Das Workout besteht aus 3 Rechenspielen
  (Paket B), Heute zeigt Empfehlung, Daily und Case Interview, das Profil zeigt das Rechenprofil, und die Liga ist an.
  Die übrigen Spiele bleiben unter Spiele → „Mehr fürs Gehirn“ erreichbar. Nichts geht verloren.
- **Gehirnjogging** verhält sich wie 2.6 (Workout aus allen Bereichen, Gehirnprofil).
- Store-Texte wieder aufs Kopfrechnen, mit einem Satz zu den Gedächtnis- und Fokus-Spielen.
- Nutzungsdaten: der Anteil der Schwerpunkte und die Spiele außerhalb des Schwerpunkts.
  Dafür kommen `TAP_IDS` und ein Feld für den Schwerpunkt dazu.

**Wann doch teilen?** Wenn nach 4–6 Wochen ein großer Teil (grob ein Drittel oder mehr) Gehirnjogging wählt und dabei
bleibt, oder wenn der Store-Auftritt als Rechen-App messbar leidet. Die Arbeit ist dann nicht verloren: Paket A dieses
Plans legt denselben Schwerpunkt zur Build-Zeit fest, und die Logik für das Workout aus einem Bereich gibt es dann schon.

## 0. Kurzfassung

**Ein Repository, ein Code, zwei Apps.** Eine Build-Variable `APP=calchead|focus` legt fest, welche App gebaut wird.
Alles andere bleibt gemeinsam: Kern, Datenschicht, Sync, Konto, Design, Server und Tests. Es gibt keinen Fork.

Das ist wenig Aufwand, weil die nötigen Stellen schon existieren:

| Vorhandene Stelle | Wofür sie heute da ist | Was sie im Split leistet |
|---|---|---|
| `ACTIVE_DOMAINS` (`src/core/domains.ts`) | „Bald dabei“-Bereiche ausblenden | Bereiche je App: Calchead `['rechnen']`, Focus die übrigen fünf. Spiele, Lernen, Workout, Gehirnprofil und Router lesen die Liste schon |
| `FEATURES` (`src/core/features.ts`) | Liga, XP, Shop, Quests schalten („wieder einschalten = ein Wert“) | Schalter je App, z. B. Liga in Calchead wieder an, in Focus aus |
| `src/generated/public-config.ts` (`scripts/build-info.ts`) | `PUBLIC_*`-Werte zur Build-Zeit | Trägt zusätzlich die App-Kennung und ihre Stammdaten |
| Datenschicht (`src/data/*`) | Ein Schema für alle Spiele | Beide Apps teilen ein Schema, also überschreibt keine App die Daten der anderen (§4) |

Ein Fork ist nicht günstiger. Jeder Fix an Sync, Konto, Live-Update oder Design müsste in zwei Repositories landen, und
die Datenschemas würden auseinanderlaufen. Gerade das macht ein gemeinsames Konto gefährlich (§4).

## 1. Entscheidungen des PO (vor dem Start)

| # | Frage | Empfehlung | Warum |
|---|---|---|---|
| E1 | Was heißt „ursprünglicher Mathefokus“ für Calchead? | **Gerüst aus v16 behalten** (Heute · Spiele · Lernen · Profil), Inhalt nur Rechnen; Heute bekommt Empfehlung und Daily zurück | Die 2.5-Oberfläche (Wettkampf- und Erfolge-Tab) zurückzuholen heißt, die v16-Umbauten an `home.ts`, `nav.ts` und am Router rückgängig zu machen und mit v17 zu versöhnen. Das wäre ein Vielfaches an Aufwand |
| E2 | Liga, XP und Shop in Calchead? | **Liga wieder an**; XP und Shop nach Wunsch | Die Liga war der Vergleich mit anderen. In v16 sollte das Perzentil ins Gehirnprofil sie ersetzen, und das gibt es in einer reinen Rechen-App nicht mehr. Jeder Schalter ist ein Wert in der App-Konfiguration |
| E3 | Ein Konto für beide Apps? | **Ja**, dieselbe Supabase und dieselben Passkeys | Wer in Calchead 2.6 schon Spiele gespielt hat, findet seinen Fortschritt in Focus wieder, ohne Import. Voraussetzung sind die Regeln in §4 |
| E4 | Domain von Focus | **`focus.mental-math.elias-steffen.de`** | Passkeys hängen an der RP-ID `mental-math.elias-steffen.de`. Eine Subdomain darf sie mitbenutzen, eine fremde Domain nicht. Nutzer sehen die Domain kaum (nur bei Links, Datenschutz und Hilfe) |
| E5 | Versionen | **Ein Release-Zug, eine Versionsnummer** (Focus erscheint als 2.7.0) | `version-bump`, `release-gate`, `app-review` und die Tags kennen nur eine Version. Eigene Versionen für Focus würden alle vier ändern. Später trennbar |
| E6 | Store-Name von Focus | Vor dem Anlegen prüfen | „Focus“ allein ist im Store sicher vergeben und in Deutschland eine bekannte Marke (FOCUS Magazin). Wie bei „Calchead: Mental Math“ (MARKE.md) braucht es einen eindeutigen Store-Namen, z. B. „Focus: Gehirntraining“, und eine kurze Markenrecherche (DPMA/EUIPO) |
| E7 | Was Focus in Version 1.0 **nicht** hat | Duell, Rennen, Wettbewerbe, Liga, Web-Push, Rundgang, KI-Erklärungen | Diese Funktionen sind ans Rechnen gebunden oder haben eine einzige Server-Konfiguration (Push). So bleibt Focus 1.0 klein |

## 2. Zuschnitt

| | Calchead | Focus |
|---|---|---|
| Bereiche | Rechnen | Gedächtnis, Fokus, Logik, Sprache, Reaktion |
| Spiele | Sprint, Kette, Schätzen, Stimmt das?, Was ist größer?, Zahlenziel, Parallel | Verschwinden, Schimpanse, Zahlen merken, Leuchtfolge, Muster merken, Schon gesehen?, Tafel, Ringe, Flug, Zahlenfolgen, Waage, Wortsalat, Gegenteil, Pfeile, Los / Stopp (15) |
| Training | Kategorien, Empfehlung, Daily, Mini-Case, Eigene Runde, Einstufung | – |
| Heute | Workout aus 3 Rechenspielen; Zeilen Empfehlung, Daily, Case Interview | Workout aus 3 von 5 Bereichen (Logik aus v16 unverändert) |
| Spiele-Tab | direkt die Rechnen-Seite (Wert, Spiele, freies Training) + Case Interview + Mit Freunden | 5 Bereiche, ohne Case und ohne Freunde |
| Lernen | Methoden + Erklärseiten der Rechenspiele | Erklärseiten der Spiele + „Was Gehirntraining kann“ |
| Profil | **Rechenprofil**: Wert je Kategorie statt je Bereich; Serie, Statistik, Erfolge, Liga | Gehirnprofil (5 Bereiche), Serie, Erfolge |
| Freunde | Duell, Rennen, Wettbewerbe, Rangliste | – (E7) |
| Erinnerung | wie heute | lokale Mitteilungen (iOS) mit eigenen Texten; im Web keine Erinnerung |

Achtung, Namensgleichheit: Die App heißt Focus, einer ihrer Bereiche heißt Fokus. Falls das verwirrt, den Bereich
in Focus umbenennen (z. B. „Aufmerksamkeit“). Das ist nur ein Text, kein Code.

## 3. Pakete

Reihenfolge: **A** zuerst, danach **B**, **C** und **D** parallel, dann **E** und **F**. Größe: S ≈ ein kleiner PR,
M ≈ ein mittlerer PR, L ≈ mehrere PRs.

### A – Varianten-Schalter (M, Grundlage)

- `apps/<app>/app.json` ist die einzige Quelle der Stammdaten jeder App: Name, Bundle-ID, App-Store-ID, Hosts
  (Produktion, Vorschau), Pages-Projekte, iOS-Ordner, fastlane-Ordner, Bereiche und Feature-Schalter.
  `apps/calchead/app.json` trägt die heutigen Werte. Calcheads Dateien bleiben, wo sie sind; es wird nichts verschoben.
- `scripts/build-info.ts` liest `APP` (Standard `calchead`) und schreibt `src/generated/app.ts`.
- `src/core/app.ts` exportiert `APP` (Kennung und Stammdaten) und `appHas(gameOrRoute)`.
- `ACTIVE_DOMAINS` kommt aus `APP`. `DOMAINS` und `GAMES` bleiben vollständig, weil die Daten alle Spiele kennen
  müssen (§4).
- `FEATURES` wird `{ ...BASIS, ...APP.features }`.
- Router: Routen, die die App nicht hat, leiten um, nach dem Muster `switchedOffRedirect` (`src/core/nav.ts`). In Focus
  sind das `train`, `chain`, `case`, `parallel`, `custom`, `einstufung`, `wettbewerbe`, `duell`, `rennen`, `rangliste`
  und `challenge`. In Calchead sind es `fokus` und die Denkspiele, die dort auf eine Seite „Jetzt in Focus“ führen (Paket B).
- Texte: In `t()` steht `{app}` für den App-Namen. Die rund 40 festen „Calchead“ in den Locales werden zu `{app}`.
  Für Texte, die sich im Inhalt unterscheiden (Begrüßung, Einführung, Erinnerungen, Hilfe), gibt es eine
  Override-Ebene `src/i18n/locales/<sprache>/app-focus.ts`.
- `src/ui/title.ts`, `public/js/boot-guard.js` und `src/core/feedback.ts` lesen den Namen aus `APP`.
- Tests: `npm test` läuft wie bisher für Calchead. `APP=focus npm test` läuft zusätzlich in CI. Die Identitäts-Tests
  (`app-update`, `v13-deep-link`, `layout`, `live-update`, `swipe-back`, `store-*`) prüfen gegen `app.json` statt gegen
  feste Werte.

### B – Calchead zurück aufs Rechnen (M)

- **Workout**: `planWorkout` (`src/core/workout.ts`) wählt drei verschiedene Bereiche. Hat die App weniger als drei
  Bereiche, füllt es die Runden mit verschiedenen Spielen desselben Bereichs auf, das am längsten nicht gespielte
  zuerst. Mit Ziel Case Interview kommen Sprint (Business), Sprint (Exhibits) und Schätzen dran. Gleiches gilt für
  `nextMixRound`. Dazu kommen Tests.
- `parseRun` prüft gegen die Spiele der App. Ein gespeicherter Lauf mit Focus-Spielen (`mm.workout` aus 2.6) wird
  verworfen, und es entsteht ein neuer Plan.
- **Heute**: Die Karte heißt „Dein Training heute“. Darunter stehen die Zeilen *Empfehlung* (`recommendation()` aus
  `src/core/progress.ts`), *Daily* und *Case Interview*.
- **Spiele-Tab**: zeigt den Inhalt von `renderDomain('rechnen')` direkt (ein Bereich braucht keine Zwischenseite),
  dazu Case Interview und Mit Freunden.
- **Profil**: `brainCard` zeigt bei einem einzigen Bereich die Kategorien (Wert aus `categoryStats`) statt der Bereiche.
- **Schalter**: Liga an, XP und Shop nach E2.
- **Umzugshinweis**: Alte Links und Lesezeichen (`#/fokus…`, `#/spiel/<Focus-Spiel>`, `#/spiele/<Bereich>`) führen
  auf eine Seite „Gedächtnis, Fokus & Co. sind jetzt in Focus“ mit App-Store-Knopf. Den Knopf gibt es schon
  (`AppStorePlugin`, Store-ID aus JS). Dazu kommt einmalig eine ruhige Karte auf Heute, aber nur für Nutzer, die in
  2.6 ein Focus-Spiel gespielt haben (es gibt eine `focus:*`- oder Denkspiel-Session).
- **Release-Notes 2.7.0** erklären den Umzug ehrlich: Mit Konto ist der Fortschritt in Focus sofort da; ohne Konto
  beginnen die Level neu und passen sich in wenigen Runden an.

### C – Focus-Oberfläche (M)

- Heute, Spiele, Lernen und Profil laufen gefiltert über `ACTIVE_DOMAINS`. In `lernen.ts` entfällt die
  Methodenliste, es bleibt `lernen-games.ts`.
- Einführung (`ONBOARDING_STEPS`) ohne den Schritt Einstufung.
  `shouldShowOnboarding` zählt in Focus Sessions statt Versuche, denn Focus-Spiele schreiben keine Attempts.
- Profil-Gruppen (`PROFILE_GROUPS`): ohne Kategorien, Schwierigkeit, Case-Ziel, Eingabe-Optionen nur fürs Training
  und KI-Erklärungen.
- Erinnerungen: eigene Texte und Ziel `#/workout` statt `#/train/review` (`src/core/reminder-messages.ts`).
- Release-Notes: `Release` bekommt ein optionales Feld `app`. „Was ist neu?“ und `CHANGELOG.md` filtern danach, und
  die Store-Notizen auch. Focus beginnt mit einem einzigen Eintrag.
- Marke: `docs/MARKE-FOCUS.md` mit Name, Icon, Farben und Stimme. Das Icon kann der Familie folgen, etwa ein Gesicht mit
  dem Zeichen des Bereichs Fokus statt der Rechenzeichen.

### D – Daten und Konto (S–M, vor dem ersten Focus-Build)

Siehe §4. Kurz: Ein Schema für beide Apps, unbekannte Spiel-Level werden nicht mehr verworfen, Serie und Tagesziel
zählen je App, der Löschen-Text wird ehrlich, und die AASA nennt beide Apps.

### E – Auslieferung (L, viel davon Einrichtung)

**Web (Cloudflare Pages)**
- Neue Projekte `focus` (Branch `release`/`main`) und `focus-preview` (`develop`), Domains
  `focus.mental-math.elias-steffen.de` und `preview.focus.…`. In der Pages-Funktion ist es derselbe Code mit denselben
  Secrets (Supabase, `AUTH_JWT_KEY`), mit diesen Abweichungen:
  - `AUTH_RP_NAME=Focus`
  - eigene `UMAMI_WEBSITE_ID` (damit ist die Nutzungsstatistik getrennt, ohne Code)
  - `AUTH_RP_ID` bleibt `mental-math.elias-steffen.de`
  - `AUTH_ORIGINS`: Calchead-Produktion zuerst, dann die Focus-Hosts
- Dieselben Worker-Bindings `RACE_ROOM` und `RATE_LIMITER`. Focus nutzt Rennen nicht, der Rate-Limiter darf geteilt sein.
- `copy-static.ts`: `public/` plus Overlay `apps/focus/public/` (Icons, Favicon, `manifest.webmanifest`). Titel,
  Beschreibung und Marke in `index.html` kommen als Platzhalter.
- AASA aus `app.json`: `applinks` nur die eigene App. Auf `mental-math.elias-steffen.de` stehen unter
  `webcredentials` **beide** Bundle-IDs, damit Focus die Passkeys benutzen darf.
- `pages.ts` (Datenschutz, Hilfe, Neuigkeiten): Texte je App, gleiche Struktur.

**iOS**
- `capacitor.config.json` wird zu `capacitor.config.ts`, das aus `apps/$APP/app.json` liest: `appId`, `appName` und
  `ios.path` (`ios` bzw. `ios-focus`).
- `ios-focus/` ist eine Kopie von `ios/` mit eigener Bundle-ID, `CFBundleDisplayName`, `InfoPlist.strings`, AppIcon
  und Entitlements:
  - `applinks:focus.mental-math.elias-steffen.de`
  - `webcredentials:mental-math.elias-steffen.de`
- Ein zweites Xcode-Target ist keine Option, weil `cap sync` die Web-Dateien in einen gemeinsamen Ordner kopiert.
- Die Swift-Dateien bleiben byte-gleich. `MainViewController` kennt mit seinen Routenlisten beide Apps, und die
  Web-Schicht entscheidet über das SwipeBack-Plugin. Ein Test vergleicht `ios/App/App/*.swift` mit `ios-focus/…`.
- `ios-focus/native-version.json` hat einen eigenen Fingerabdruck (`native-fingerprint.ts` mit Pfad aus `app.json`).
- In `src/platform/index.ts` kommen `APP_STORE_ID` und `APP_BUNDLE_ID` aus `APP`. `APP_LINK_HOSTS`
  (`src/core/deep-link.ts`) kommt aus `app.json`.

**Live-Updates**
- Focus bekommt eigene Schlüsselpaare (Produktion, Beta). Das Manifest liegt auf dem Focus-Host
  (`PUBLIC_LIVE_UPDATE_URL`).
- Das Manifest bekommt zusätzlich ein Feld `app`, das der Client prüft. So kann kein Calchead-Bundle in Focus landen,
  auch wenn einmal URLs verwechselt werden.

**Store und CI**
- fastlane: `APP_ID` und Ordner aus `apps/$APP/app.json` (`Fastfile`, `Appfile`). Für Focus gibt es eigene
  `metadata/` und `screenshots/` unter `apps/focus/fastlane/`. `store-screenshots.ts` bekommt eigene Folien.
- Workflows `deploy.yml`, `ios.yml`, `app-store.yml`, `app-review-poll.yml` und `store-promo.yml` laufen mit
  `matrix: app: [calchead, focus]`. Die Variablen tragen das Präfix `FOCUS_` (Pages-Projekt, Live-Update-Schlüssel).
- `release-gate.ts` und `app-review.ts` prüfen je App: Status-Check „Apple-Prüfung (Focus)“. Der Tag bleibt `v<Version>`
  (E5).
- `local-release.ts` und `record-preview.ts` lesen Projekt, Schema und Bundle-ID aus `app.json`.

### F – Dokumentation (S)

- `README.md` (Aufbau, Befehle `APP=focus npm run build` und `npm run ios:sync:focus`), `docs/MARKE.md` (Calchead
  wieder Kopfrechnen; die offene Frage aus v16 zum Namen ist damit erledigt) und `docs/PLAN-v16…` (Hinweis auf v18).
- Architekturmodell `docs/architecture/*.c4`: zweite App im Modell `lieferung`, gemeinsamer Kern und gemeinsames Backend.

## 4. Daten und Konto: sicher teilen

Beide Apps sind aus demselben Code gebaut. Deshalb kennen beide **dasselbe Schema**: dieselben Felder in den
Einstellungen, dieselben Merge-Regeln (`PROGRESS` in `src/data/sync-schema.ts`) und dieselbe Liste der Spiel-Level. Das
ist die wichtigste Regel des Splits: **Die Datenschicht wird nie nach App gefiltert, nur die Oberfläche.**

| Risiko | Ursache | Maßnahme | Größe |
|---|---|---|---|
| Eine App löscht die Spiel-Level der anderen | `normalizeGameLevels`/`normalizeFocusLevels` behalten nur bekannte Schlüssel. `setSettings` schreibt das Ergebnis und lädt es hoch | Unbekannte Schlüssel mit gültiger Form (Level 1–20, `top`, `rounds`) **behalten** statt verwerfen. Dann schadet auch ein neues Spiel in nur einer App nicht. Clients ab 2.6.0 kennen alle heutigen Spiele | S |
| Ein neues Fortschritts-Feld von Focus wird in Calchead zur Vorliebe und per LWW zurückgesetzt | Felder außerhalb von `PROGRESS` gelten als Vorlieben | Neue Fortschritts-Felder immer in `PROGRESS` eintragen. Das geht automatisch, weil beide Apps dieselbe Datei nutzen. In die Review-Checkliste aufnehmen | – |
| Focus-Runden füllen Calcheads Tagesziel und Serie | `roundsByDay` zählt alle Sessions | Serie, Tagesziel und Aktivität zählen nur Sessions der eigenen App: `appOfSession(mode)` aus `gameOfSession` und `domainOf`. Trainingsmodi gehören zu Calchead | S |
| „Alle Daten löschen“ in einer App löscht beide | `mm_delete_my_data()` und das Wipe-Dokument gelten fürs ganze Konto | In 1.0: Text ehrlich machen („löscht deine Daten in Calchead und Focus“). Später: ein Wipe je App mit Parameter und `wipe:<app>` | S (später M) |
| Theme und Sprache sind geteilt | Vorlieben gelten fürs Konto | So lassen. Ein Konto mit einem Design ist eher ein Vorteil | – |
| Focus-Sessions belegen Calcheads lokales Fenster von 500 Sessions | Pull ohne Filter | In 1.0 hinnehmen; das Fenster ist groß genug. Später eine Spalte `app` an `training_sessions` mit Pull-Filter | – |
| Web-Push mit Calchead-Texten | eine `push_config`, Subscriptions ohne App | Focus 1.0 ohne Web-Push (E7). Auf iOS gibt es lokale Mitteilungen je App | – |
| Nutzungsstatistik gemischt | eine `UMAMI_WEBSITE_ID` | eigene Website-ID im Focus-Pages-Projekt (Paket E). `TAP_IDS` kommen aus demselben Code, also lehnt kein Server die Ereignisse der anderen App ab | – |
| Passkey-Dialog zeigt „Calchead“ | `AUTH_RP_NAME` | Je Pages-Projekt setzen | – |

**Umzug bestehender Nutzer.** 2.6.0 ist seit dem 2026-12-08 im Store. Die wenigsten haben in fünf Tagen viel
Fortschritt in den neuen Spielen aufgebaut.
- **Mit Konto**: Focus zieht beim ersten Anmelden `settings` und die `focus:*`/`drill:*`-Sessions. Der Fortschritt ist
  sofort da, ohne Code.
- **Ohne Konto**: In Focus beginnen die Level neu und passen sich in wenigen Runden an. Calchead weist auf das Konto
  hin. Einen Import (Export-Datei oder Übergabe-Link) gibt es nicht, weil `importJSON` alles ersetzt und für einen
  selektiven Import erst gebaut werden müsste. Das lohnt erst, wenn Rückmeldungen danach fragen.

## 5. Was der PO selbst einrichten muss

Claude kann das nicht übernehmen, weil es Konten und Zugänge betrifft.

1. Markenrecherche und Store-Name (E6). Icon freigeben.
2. Apple Developer: Bundle-ID für Focus anlegen, mit den Capabilities Associated Domains und Push (lokal).
   App Store Connect: neue App mit Name, Sprachen, Kategorie, Altersfreigabe und Datenschutz-Angaben.
3. Cloudflare: Pages-Projekte `focus` und `focus-preview`, DNS für die Focus-Hosts, Umgebungsvariablen und Bindings
   (Paket E).
4. Umami: eine neue Website für Focus.
5. Live-Update-Schlüssel erzeugen (`npm run live-update:keygen`). Den öffentlichen Teil als GitHub-Variable ablegen, den
   privaten als Secret in den Environments `production` und `preview`.
6. GitHub: Variablen mit `FOCUS_`-Präfix (Pages-Projekt, App-Store-ID). Die ASC- und Zertifikats-Secrets gelten
   teamweit weiter.

## 6. Reihenfolge und Abnahme

1. **A** mergen. Calchead verhält sich danach unverändert. Abnahme: alle Tests grün, Screenshot-Tests ohne Abweichung.
2. **B**, **C** und **D** parallel. Abnahme:
   - Calchead zeigt kein Focus-Spiel mehr, Focus kein Rechnen.
   - Mit einem Testkonto bleiben in beiden Apps alle Level erhalten, auch nach Spielen auf zwei Geräten.
   - Serie und Tagesziel zählen getrennt.
3. **E** auf `develop`: zuerst die Vorschau-Website von Focus, dann ein TestFlight-Build von Focus.
4. Release 2.7.0: Calchead als Update (mit Live-Update-fähigen Teilen), Focus als neue App, beide in derselben
   Apple-Prüfung.
5. **F** und danach Aufräumen. Eigene Versionen, ein Wipe je App und `app` an den Sessions kommen erst, wenn sie
   gebraucht werden.

## 7. Bewusst nicht in diesem Plan

- Die 2.5-Oberfläche zurückholen (Wettkampf- und Erfolge-Tab): siehe E1.
- Ein zweites Repository, Monorepo-Werkzeuge oder getrennte Pakete für Kern und Oberfläche: Die Variable `APP` reicht.
- Eigene Supabase für Focus: Dann gäbe es zwei Konten, und bestehender Fortschritt käme nicht mit.
- Ein Konto-Merge zwischen den Apps, App Groups oder gemeinsamer Speicher auf dem Gerät: Das gemeinsame Konto deckt
  den Bedarf.
