# Kopfrechner

Minimalistischer Kopfrechen-Trainer für Case Interviews (Consulting). Er ist in TypeScript geschrieben (Build per `tsc`) und speichert alle Daten lokal im Browser; mit Konto (Passkey) optional zusätzlich synchronisiert.

Im App Store heißt die App **Calchead: Mental Math** (Marke: Calchead). Geschichte, Name, Logo und Stimme: [docs/MARKE.md](docs/MARKE.md).

- **13 Kategorien** + „Alle Kategorien“: Kleines 1×1 (Drill, nicht in gemischten Runden), Multiplikation, Division, Große Zahlen, Prozente, Brüche, Wachstum, Business (Payback, Break-even, TCO, FTE, SLA …), Überschlag, Einheiten, Größenordnungen, Rechentricks, Exhibits
- **Exhibits**: Balken-, Säulen- und Tabellen-Schaubilder lesen und daraus rechnen (Anteil, Wachstum, gewichteter Durchschnitt, relativ vs. absolut)
- **Deutsch und Englisch** – auch Lernbereich, Lösungswege und KI-Erklärungen
- **Score pro Aufgabe** aus Ergebnis, Zeit im Verhältnis zur Zielzeit und Schwierigkeit
- **Skill pro Kategorie und Aufgabentyp** (0–100) aus Genauigkeit und Tempo der letzten Versuche
- **Schwächen-Erkennung** mit Diagnose (Nullen-Fehler, ungenau, zu langsam) und Tipps, dazu ein Modus „Schwächen trainieren“
- **Statistik** (Erfolge → Statistik) mit Kategorien, Fehlermustern, Verlauf, letzten Fehlern und Export

Details: [docs/SPEC.md](docs/SPEC.md)

- **Lösungsweg mit den Zahlen der Aufgabe** nach jeder Antwort, dazu „Wie geht das?“ als Hilfe vor dem Antworten (halbe Punkte)
- **Lernbereich** (`#/lernen`): Methode, Vorgehen, Trick und typische Fehler für alle Aufgabentypen, mit Beispiel zum Mitrechnen
- **Gehirn-Workout** (v16): Heute stellt jeden Tag ein Workout aus drei Spielen zusammen, aus drei der sechs Bereiche (Rechnen, Gedächtnis, Fokus, Logik, Sprache, Reaktion), passend zum **Gehirnprofil** (Wert 0–100 je Bereich); Rechnen wird mit dem **Sprint** (60 s, Level 1–20) zum Spiel. Logik, Sprache und Reaktion haben je zwei **Denkspiele** (Zahlenfolgen, Waage, Wortsalat, Gegenteil, Pfeile, Los / Stopp; 60 s, Level 1–20, `#/spiel/<id>`). Plan: [docs/PLAN-v16-gehirn-workout.md](docs/PLAN-v16-gehirn-workout.md), Entwürfe: [docs/design/gehirn-workout](docs/design/gehirn-workout/). Seit v17: vier weitere **Gedächtnis-Spiele** (Zahlen merken, Leuchtfolge, Muster merken mit Spannen-Leiter bis drei Fehler; Schon gesehen? mit Wortlisten DE/EN), **„Weiter mischen“** nach dem Workout (beliebig viele Extra-Runden, nie zweimal derselbe Bereich) und **Rechnen in neuen Formaten** mit Leiter (Kette, Schätzen, Stimmt das?, Was ist größer?, Zahlenziel; Startlevel aus dem Rechenwert) – [docs/PLAN-v17-gedaechtnis-mix-rechnen.md](docs/PLAN-v17-gedaechtnis-mix-rechnen.md)
- **Schwerpunkt** (v18): Die App fragt einmal, wofür man sie nutzt – *Training* (Heute wie bis 2.5: nächster Schritt mit Säulen, „Jetzt üben“, Kategorien, Mini-Case, Mehr), *Rechenspiele* (Workout nur aus Rechenspielen) oder *Gehirnjogging* (Workout aus allen sechs Bereichen). Die **Workout-Länge** (1–10 Runden) ist das Tagesziel; beides unter Profil → Training. Plan: [docs/PLAN-v18-schwerpunkt.md](docs/PLAN-v18-schwerpunkt.md)
- **Navigation** (v16): vier Tabs *Heute · Spiele · Lernen · Profil*; Fortschritt und Erfolge liegen unter Profil, Duell, Rennen und Wettbewerbe unter Spiele → Mit Freunden. Liga, XP und Shop sind per Schalter aus (`src/core/features.ts`)
- **Optionale KI-Erklärungen** (Google Gemini, nur auf Knopfdruck) – siehe unten
- **Tagesziel & Serie** (Tagesziel in Runden, einstellbar; eine Runde am Tag hält die Serie, je 7 Tage gibt es einen automatischen Freeze), Aktivitäts-Heatmap, Level/XP
- **Schwierigkeitsstufen** Leicht/Mittel/Schwer – fest oder „Auto“: je Aufgabentyp eine Treppe (3 sichere Treffer → schwerer, 2 Fehler unter den letzten 4 → leichter). Unter „Leicht“ übt die App dazwischen die Grundlage, auf der der Typ aufbaut (z. B. 2-stellig × 1-stellig → kleines 1×1), bis hinunter zu einem Einstiegs-1×1 mit ×2, ×5 und ×10 (`src/core/adaptive.ts`)
- **Einstufungstest** am Ende des Onboardings (und unter Profil → Training, erreichbar über das Liga-Emblem oben rechts): bis zu 10 Aufgaben auf einer Leiter vom kleinen 1×1 bis zu 2-stellig × 2-stellig und Prozent-Veränderungen – bestanden → höher, ein Patzer → zweite Chance, zwei Fehler → tiefer. Das Ergebnis (0–6, in den Einstellungen, synchronisiert) legt die Startstufe jedes Aufgabentyps fest (`src/core/placement.ts`, `startStep`)
- **Fehler-Wiederholung über Tage** (Leitner-Boxen: 1, 2, 4, 7, 14 Tage) und eine **Tagesempfehlung** auf der Startseite
- **Verlauf pro Kategorie** (14 Tage) unter Erfolge → Statistik
- **Themes** (Neon, OLED, Pastel, System), Einstellungen, Haptik/Sound, ±-Taste für Minus auf iOS
- **PWA**: auf dem Handy installierbar, funktioniert offline (außer KI)
- **iOS-App** aus demselben Code (Capacitor), gebaut und zu App Store Connect hochgeladen von GitHub Actions – siehe [iOS-App](#ios-app-app-store)

## Lokal starten

```bash
npm install        # TypeScript + @types/node (nur Dev-Dependencies)
```

```bash
npm run dev        # Build + http://localhost:8080 (ohne KI)
```

```bash
npm run dev:ai     # Build + http://localhost:8788 (mit KI-Function; liest GOOGLE_API_KEY aus .env)
```

```bash
npm run build      # clean (dist/ leeren) → tsc (Typprüfung, sw.ts → dist/sw.js) → copy-static (public/ → dist/) → pages → bundle (esbuild: src/app.ts → dist/js/app.js + Lazy-Chunks, CSS → dist/css/app.css; Einzelmodule entfallen) → precache (dist/precache.json)
npm run clean      # löscht dist/
npm run typecheck  # tsc über src, server, functions, tests, scripts
npm test           # Tests (node --test, TypeScript direkt per Type-Stripping)
```

`dist/` ist die **Build-Ausgabe** (gitignored) und wird komplett neu erzeugt. Quellen für statische Dateien liegen in `public/`, Build-Skripte in `scripts/`. Der Service Worker liest Version und Precache-Liste zur Laufzeit aus `dist/precache.json`.

> Einmalige Migration für bestehende Klone: `git rm -r --cached public/js public/sw.js public/precache.json`

### Screenshot-Tests

Jeder Pull Request nach `develop` vergleicht die Bildschirme in vier Größen mit den Referenzbildern in `tests/visual/__screenshots__` ([`visual.yml`](.github/workflows/visual.yml); dazu axe, Konsole und Überlauf). Referenzbilder entstehen nur im Playwright-Image (dieselben Schriften wie in CI). Nach einer gewollten Änderung der Oberfläche gibt es zwei Wege zu neuen Bildern:

- **Über CI** (ohne Docker): *Actions → Visual → Run workflow*, den Branch wählen und „Referenzbilder neu erzeugen“ anhaken – oder `gh api -X POST repos/EliasSteffen/Mental-Math/actions/workflows/visual.yml/dispatches -f ref=<branch> -f 'inputs[update]=true'`. Neu geschrieben werden nur Bilder über der Toleranz; die Zusammenfassung des Laufs listet sie. Artefakt **visual-references** laden, nach `tests/visual/__screenshots__/` entpacken, die geänderten Bilder ansehen und committen. Bilder von Bildschirmen, die es nicht mehr gibt, von Hand löschen.
- **Lokal per Docker**: `npm run test:visual:update` (auf Apple Silicon emuliert und langsamer), danach ebenso ansehen und committen. `npm run test:visual` vergleicht.

## Deployment (GitHub Actions → Cloudflare Pages)

- **Repo:** `mental-math`
- **Cloudflare-Pages-Projekt:** `mental-math` (→ `mental-math-8ez.pages.dev`; `mental-math.pages.dev` gehört **nicht** zu diesem Projekt)
- **Domain:** `mental-math.elias-steffen.de`

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) führt erst Typprüfung und Tests aus und deployt dann `dist/` (Build-Ausgabe aus `public/` + `src/`) auf Cloudflare Pages. Schlagen die Tests fehl, wird nichts deployt. Das Ziel hängt vom Anlass ab:

| Anlass | Ziel | Adresse |
|---|---|---|
| Pull Request (aus diesem Repo) | Vorschau | `https://pr-<nr>.mental-math-8ez.pages.dev` – im PR unter „View deployment“ |
| Push auf `develop` | Vorschau der nächsten Version | `https://preview.mental-math.elias-steffen.de` (eigenes Pages-Projekt `mental-math-preview` = `mental-math-preview.pages.dev`) |
| Push auf `release` | Produktion, **nur mit iOS-Build desselben Codes** | `https://mental-math.elias-steffen.de` |

Vorschauen bauen mit `DEPLOY_CHANNEL=preview`: Suchmaschinen bleiben draußen (`X-Robots-Tag: noindex`), unter *Profil → Über* steht „Vorschau“ und auf dem Home-Bildschirm „MM Preview“. Die `develop`-Vorschau nutzt **dasselbe Supabase und dieselben Passkeys wie die Produktion**: Die RP-ID `mental-math.elias-steffen.de` gilt auch für die Subdomain `preview.…`, man meldet sich dort also mit demselben Passkey an und sieht dieselben Daten. PR-Vorschauen (`*.pages.dev`) laufen ohne Konto und Sync, weil Passkeys dort nicht möglich sind. Pull Requests aus Forks und von Dependabot bekommen keine Secrets und damit nur Tests. Ablauf von Release und Hotfix: [Branches, Vorschau & Release](#branches-vorschau--release).

### Einmalige Einrichtung

1. **Cloudflare-API-Token** anlegen: Dashboard → *My Profile → API Tokens → Create Token → Create Custom Token*
   - Berechtigung: **Account · Cloudflare Pages · Edit**
   - Account Resources: nur dein Account
2. **Account-ID** kopieren: Dashboard → *Workers & Pages* (rechte Spalte) oder aus der URL `dash.cloudflare.com/<account-id>/…`
3. **Pages-Projekt einmalig anlegen** (der Workflow legt es nicht selbst an):

   ```bash
   npx wrangler login
   ```

   ```bash
   npx wrangler pages project create mental-math --production-branch=main
   ```

   `main` ist hier nur der Name des Produktions-Branches **bei Cloudflare**. `deploy.yml` deployt den Git-Branch `release` unter diesem Namen.

4. **GitHub-Secrets** im Repo setzen, entweder unter *Settings → Secrets and variables → Actions* oder per CLI:

   ```bash
   gh secret set CLOUDFLARE_API_TOKEN
   ```

   ```bash
   gh secret set CLOUDFLARE_ACCOUNT_ID
   ```

5. **Auf `release` pushen** (per Release-PR, siehe unten). Danach ist die Seite unter `https://<projekt>.pages.dev` erreichbar, hier `https://mental-math-8ez.pages.dev`.
6. **Eigene Domain:** Pages-Projekt `mental-math` → *Custom domains → Set up a custom domain* → `mental-math.elias-steffen.de`. Liegt die Zone `elias-steffen.de` bei Cloudflare, wird der DNS-Eintrag automatisch angelegt.

> ⚠️ Das Pages-Projekt **nicht zusätzlich** per „Connect to Git“ mit GitHub verbinden, sonst wird doppelt deployt.

**Manuell deployen (ohne GitHub):**

```bash
npm run build
npx wrangler pages deploy dist --project-name=mental-math
```

`public/_headers` (landet über `dist/_headers` im Deployment) setzt Security-Header (u. a. eine strikte Content-Security-Policy). Die App lädt nichts von externen Quellen.

### Branches, Vorschau & Release

- **`release`** ist, was live ist (Website und App Store). Jeder Merge dorthin ist eine neue Version. Direkt pushen geht nicht, nur per Pull Request. Ein Release geht **erst zu Apple, dann nach `release`**: Nach Apples Freigabe wird der PR automatisch gemergt, und Website, Live-Update und App-Store-Version gehen gemeinsam live. Jede Version bekommt danach ein Tag `v<Version>` mit GitHub-Release.
  Weil es `release` als Branch gibt, sind Branches `release/…` nicht möglich. Releases laufen direkt per PR `develop` → `release`.
- **`develop`** ist die nächste Version und der Standard-Branch, immer unter der Vorschau-Adresse erreichbar.
- Neue Arbeit kommt per Pull Request nach `develop`. Jeder PR bekommt seine eigene Vorschau. Gemergte Branches löscht GitHub automatisch.

iOS-Build, Gate, Einreichung, Versionsnummer und Tag kommen aus der gemeinsamen [Release-Pipeline](https://github.com/EliasSteffen/App-Store-App-Release-Template); die Workflows hier rufen sie in einer festen Version auf, und Dependabot meldet neue als Pull Request. Was diese App unterscheidet, steht in [`app-release.json`](app-release.json).

**Release** – die Website geht erst live, wenn genau dieser Code als iOS-Build in TestFlight liegt und Apple ihn freigegeben hat:

1. **Version: automatisch.** Der erste Push auf `develop` nach einem Release setzt die nächste Minor-Version (2.5.0 → 2.6.0): [`version.yml`](.github/workflows/version.yml) committet `chore(version): …` und startet den TestFlight-Build. Weitere Merges bis zum Release behalten die Nummer. Eine Major-Version setzt man von Hand in `package.json`, die Automatik senkt nie. Sind native Teile anders als im Store, setzt sie auch `minNative` in `ios/native-version.json` (Live-Updates). Ohne GitHub Actions: `npm run version:bump` ([lokal](#release-pipeline-lokal)).
2. [`ios.yml`](.github/workflows/ios.yml) lädt bei jedem Push auf `develop` einen Build zu TestFlight hoch, solange die Version neuer ist als auf `release`; TestFlight hat also immer den aktuellen Stand. Testen auf iPhone und iPad. Vor dem Release die **Release Notes** für diese Version in `src/releases.ts` ergänzen (die Nummer steht in `package.json`), `npm run changelog`. Große Versionen bekommen `highlight: true`: Dann öffnet sich „Was ist neu?“ nach dem Update von selbst; sonst zeigt nur ein Punkt am Profil die Neuigkeit, bis sie unter Profil → Hilfe & Info gelesen ist.
3. Release-PR `develop` → `release` öffnen. Die Prüfung **Release-Gate** ([`release-gate.yml`](.github/workflows/release-gate.yml)) prüft die Release Notes und Store-Texte und sucht einen erfolgreichen TestFlight-Upload mit demselben Git-Tree. Läuft der iOS-Build noch, wartet sie bis zu 45 Minuten darauf.
4. **Zu Apple, noch im PR:** [`app-store.yml`](.github/workflows/app-store.yml) wartet ebenfalls auf das Gate, lädt die Store-Texte hoch, ordnet genau diesen Build der Version zu und reicht ihn zur Prüfung ein – mit manueller Veröffentlichung ([App-Store-Einreichung](#app-store-einreichung-fastlane)). Der Stand steht am PR in der Prüfung **Apple-Prüfung**: „Wartet auf den iOS-Build“ → „Bei Apple eingereicht“ → „Wartet auf Apples Prüfung“ / „Apple prüft gerade“ → „Von Apple freigegeben“ (grün) oder „Von Apple abgelehnt“ (rot, mit Kommentar). Ein neuer Commit im PR reicht seinen Build ein und ersetzt die Einreichung. Entwürfe (Draft-PRs) gehen erst zu Apple, wenn sie bereit sind.
5. **Freigegeben → automatisch gemergt:** Solange ein Release-PR bei Apple liegt, fragt [`app-review-poll.yml`](.github/workflows/app-review-poll.yml) stündlich App Store Connect ab (sofort: *Actions → App-Prüfung abfragen → Run workflow*). Eingeschaltet wird die Abfrage, wenn ein PR zu Apple geht; ist keiner mehr offen, schaltet sie sich selbst ab – ohne Release-PR läuft also nichts. Nach der Freigabe mergt sie den PR, startet `deploy.yml` auf `release` (prüft das Gate noch einmal, deployt Produktion und Live-Update) und gibt die Version im App Store frei. Danach legt `deploy.yml` das Tag `v<Version>` mit einem GitHub-Release an (Highlights aus `src/releases.ts`).

Abgelehnt: Grund in App Store Connect lesen (*Apps → Vertrieb → App Review*), Korrektur pushen – der neue Build wird eingereicht. Wer nur Apple antwortet oder Angaben in App Store Connect ändert und dort neu einreicht, braucht nichts zu pushen: Auch dann wird nach der Freigabe automatisch gemergt. Wird von Hand gemergt (Notfall, ohne erforderliche Prüfung), gibt die nächste Abfrage die App-Store-Version frei, sobald Apple sie freigegeben hat – vorausgesetzt, sie ist noch eingeschaltet (sonst *Actions → App-Prüfung abfragen → Enable workflow*).

Kommt nach dem iOS-Build noch ein Commit dazu, lädt `ios.yml` einen neuen Build hoch, und das Gate wartet auf ihn. Ein Commit auf `release` ohne iOS-Build hält das Deploy an.

**Nur Live-Update** (Label `live-update` am PR): für dringende Korrekturen ohne native Änderungen. Nichts geht zu Apple; die Prüfung **Apple-Prüfung** ist sofort grün, und nach dem Merge gehen Website und Live-Update wie gewohnt sofort live (die App lädt es beim nächsten Öffnen im Ladebildschirm). Haben sich native Teile gegenüber `release` geändert (Fingerprint in `ios/native-version.json`), bleibt die Prüfung rot: Das geht nur über den App Store. Label entfernen → der PR geht doch zu Apple. Die App-Store-Version zieht mit dem nächsten normalen Release nach.

**Hotfix:** Branch `hotfix/<name>` von `release` und pushen: `version.yml` setzt die Patch-Version (2.6.0 → 2.6.1) und startet den TestFlight-Build. Release Notes ergänzen, PR nach `release` – mit Label `live-update` sofort mergebar, sonst nach Apples Freigabe automatisch gemergt – und danach `release` in `develop` mergen (bei einem Konflikt in `package.json` die höhere Version von `develop` behalten). **Notfall** ohne iOS-Build: *Actions → Deploy → Run workflow* auf `release` mit „ohne iOS-Build desselben Codes deployen“.

#### App-Store-Videos

`npm run preview:record` (optional `-- de` oder `-- en`) nimmt den Rundgang im Simulator auf und erzeugt unter `marketing/app-store/preview/` die Vorschauvideos nach Apples Vorgaben sowie die Rohbilder für die Screenshots. Braucht Xcode und ffmpeg. Nach Änderungen an der Oberfläche oder den Texten des Rundgangs (`src/features/tour-scripts.ts`) neu aufnehmen. Szenen, Texte und Regeln des Videos: [docs/PROMO-VIDEO.md](docs/PROMO-VIDEO.md). Die Videos lädt man weiter von Hand in App Store Connect hoch; die Screenshots macht `npm run store:screenshots` (siehe [App-Store-Einreichung](#app-store-einreichung-fastlane)).

#### Ohne GitHub Actions (lokal)

Ist das Actions-Kontingent aufgebraucht, laufen dieselben Schritte auf dem eigenen Mac ([`scripts/local-release.ts`](scripts/local-release.ts)). Jeder Befehl prüft vorher, wie CI: richtiger Branch, keine ungespeicherten Änderungen, Stand gepusht, `typecheck` und `test` grün.

| Befehl | Branch | Was |
|---|---|---|
| `npm run local:preview` | `develop` | Vorschau-Build → Pages-Projekt `mental-math-preview`, dazu das Beta-Live-Update |
| `npm run local:testflight` | `develop`, `release`, `hotfix/*` | `ios:sync`, Xcode-Archiv, Prüfung der Associated Domain, Upload zu TestFlight. Build-Nummer `yyMMddHHmm` |
| `npm run local:production` | `release` | Produktions-Build → Pages-Projekt `mental-math`, dazu das Live-Update für alle |

Einmalig:

- **Cloudflare:** `npx wrangler login`
- **Xcode:** *Settings → Accounts* mit der Apple-ID des Teams. Damit signiert und lädt Xcode hoch, ohne API-Schlüssel.
- **Live-Update-Schlüssel:** `npm run local:keys` legt sie an. Die privaten liegen in `~/.config/mental-math/` (chmod 600) und gehören zusätzlich in den Passwort-Manager. Die öffentlichen stehen in [`config/live-update-keys.json`](config/live-update-keys.json) und gehen in jeden Build. Dieselben Schlüssel stehen in GitHub (Environment-Secrets `LIVE_UPDATE_SIGNING_KEY`, Variablen `LIVE_UPDATE_*PUBLIC_KEYS`), damit CI und lokale Builds zusammenpassen.

Release lokal: Release-PR `develop` → `release` mergen, `git switch release && git pull`, `npm run local:testflight`, `npm run local:production`. Danach `npm run store:metadata` und `../App-Store-App-Release-Template/bin/fastlane release build:<Build-Nummer aus local:testflight>` ([lokal](#release-pipeline-lokal)). Das Release-Gate (gleicher Code in TestFlight) prüft hier niemand automatisch: erst TestFlight, dann Produktion.

#### Einmalige Einrichtung der Vorschau

1. **Standard-Branch:** *Settings → General → Default branch* → `develop`, damit neue PRs dorthin zeigen (eingerichtet).
2. **Regeln** (*Settings → Rules → Rulesets*, eingerichtet):
   - `release`: Pull Request erforderlich (nur Merge-Commits), kein Löschen, kein Force-Push, erforderliche Prüfungen `iOS-Build desselben Codes` (Release-Gate), `test` (Deploy) und `ios` (iOS) – **noch eintragen:** `Apple-Prüfung` (Commit-Status von `app-store.yml`, Quelle „beliebig“), damit sich ein Release erst nach Apples Freigabe mergen lässt. Den Merge danach erledigt der Workflow mit dem `GITHUB_TOKEN`; die Regeln brauchen dafür keine Ausnahme.
   - Label `live-update` anlegen (*Issues → Labels*): Release-PR nur als Live-Update, ohne App Store
   - `develop`: kein Löschen, kein Force-Push
   - Umgebung `production` (*Settings → Environments*): Deploy nur vom Branch `release`
   - *Settings → General → Automatically delete head branches* an
3. **Domain** (eingerichtet): Die Vorschau ist ein eigenes Pages-Projekt `mental-math-preview` mit `develop` als Produktions-Branch, die Domain `preview.mental-math.elias-steffen.de` hängt dort. Grund: `elias-steffen.de` liegt bei Strato. Mit DNS außerhalb von Cloudflare liefert eine eigene Domain immer die Produktion ihres Projekts aus, ein CNAME auf `develop.<projekt>.pages.dev` wirkt nicht. Bei Strato: CNAME `preview.mental-math` → `mental-math-preview.pages.dev`.
4. **Functions der Vorschau:** Cloudflare → `mental-math-preview` → *Settings → Variables and Secrets*, Umgebung **Production** (und für PR-Vorschauen `mental-math` → **Preview**):
   - **KI:** `GOOGLE_API_KEY`, optional; es reicht derselbe Gratis-Schlüssel.
   - **Konto (dasselbe wie in der Produktion):** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` und `AUTH_JWT_KEY` mit denselben Werten wie in **Production**. Dazu `AUTH_RP_ID=mental-math.elias-steffen.de`, also dieselbe RP-ID wie in der Produktion, nicht die Vorschau-Domain. Und `AUTH_ORIGINS=https://mental-math.elias-steffen.de,https://preview.mental-math.elias-steffen.de` – die Produktion zuerst, denn der erste Eintrag ist der Aussteller (`iss`) der Tokens.
   - **Rate-Limit:** unter *Bindings → Preview* `RATE_LIMITER` wie in der Produktion; Vorschau und Produktion teilen sich dann die Grenzen.
   - **Erinnerungen:** Mit diesen Werten gehen auch die Push-Erinnerungen in der Vorschau, über denselben Takt wie die Produktion.
   - Ein neues Deploy (Push auf `develop`) übernimmt geänderte Werte.
   - PR-Vorschauen (`*.pages.dev`) haben bewusst keine Passkeys (docs/PLAN-auth.md, D12). Der Build lässt dort das Konto weg.
5. **Achtung, gleiche Daten:** Die Vorschau schreibt in die echten Konten. Änderungen am Datenformat (Sync, Speicher, SQL) müssen deshalb abwärtskompatibel sein, bevor sie auf `develop` landen. Die Produktion liest sonst, was die Vorschau geschrieben hat.
6. **Optional:** die Vorschau mit Cloudflare Access (Zero Trust) auf dich beschränken. So verbraucht niemand sonst das KI-Kontingent.

Alte PR-Vorschauen bleiben bei Cloudflare liegen. Löschen geht im Dashboard unter *Deployments* oder mit `npx wrangler pages deployment delete`.

## KI-Erklärungen (optional)

Der Button „KI-Erklärung“ (nach einer Antwort) und „KI: anders erklären“ (im Lernbereich) rufen die Cloudflare Pages Function `functions/api/explain.ts` auf. Die Logik dazu steckt in `server/explain.ts`. Die Function fragt Google Gemini an, Standardmodell ist `gemini-flash-lite-latest`. **Der API-Key liegt nur als Cloudflare-Secret auf dem Server und erreicht nie den Browser.** Ist kein Key gesetzt, blendet die App die KI-Buttons automatisch aus.

**Einrichten (einmalig):**

```bash
npx wrangler pages secret put GOOGLE_API_KEY --project-name=mental-math
```

Alternativ im Dashboard unter *Workers & Pages → mental-math → Settings → Variables and Secrets → Add* mit Typ **Secret** und Name `GOOGLE_API_KEY`. Ein neuer Secret-Wert wirkt erst ab dem nächsten Deployment, danach also einmal neu deployen (*Actions → Deploy → Run workflow*). Optional wählst du mit der Variable `GEMINI_MODEL` ein anderes Modell.

**Schutz vor Missbrauch des Free Tiers:**
- Der Endpoint nimmt nur strukturierte Aufgabendaten an (bekannter Aufgabentyp, kurze Felder), keinen Freitext. Er taugt also nicht als allgemeiner Chat-Proxy.
- Er prüft den `Origin`-Header und begrenzt die Anfragen: 60 pro Minute insgesamt, pro IP 15 pro Minute und 200 pro Tag. Gezählt wird global über ein Durable Object (siehe unten); ohne dieses Binding nur pro Worker-Instanz (Best Effort).
- Die App schickt die UI-Sprache mit (`de`/`en`); die KI antwortet in dieser Sprache.
- Der Browser speichert Antworten zwischen (`localStorage`), sodass die gleiche Frage kein zweites Mal Kontingent kostet.
- Im Google-Cloud-Projekt des Keys sollte **kein Billing aktiv** sein. Dann kann im schlimmsten Fall nur das Gratis-Kontingent ausgehen, Kosten entstehen keine. Zusätzlich lohnt es sich, den Key in der Google Cloud Console auf die „Generative Language API“ zu beschränken.

**Lokal:** `npm run dev:ai` liest `GOOGLE_API_KEY` automatisch aus `.env`. `.env` und `.dev.vars` stehen in `.gitignore` und dürfen nie committet werden.

### Globales Rate-Limit (Durable Object, einmalig einrichten)

Pages Functions können keine eigenen Durable Objects definieren. Deshalb stellt ein kleiner Worker (`workers/rate-limiter`, Name `mental-math-rate-limiter`, ohne öffentliche Route) das Durable Object `RateLimiter` bereit. `/api/explain` und `/api/auth` nutzen es über das Binding `RATE_LIMITER`, jede Route mit einer eigenen Objekt-Instanz („explain“ bzw. „auth“) und eigenen Zählern; fehlt das Binding oder ist das Objekt nicht erreichbar, greift das Limit pro Instanz.

- `/api/explain`: siehe oben (60/min gesamt, je IP 15/min und 200/Tag).
- `/api/auth/*` (Konto, Passkeys): je IP 30 Anfragen pro Minute über alle Auth-Routen, darüber `429 rate_limited`. Das bremst vor allem massenhaft angelegte Konten.

1. API-Token zusätzlich mit **Account · Workers Scripts · Edit** ausstatten (Dashboard → *My Profile → API Tokens*).
2. Worker deployen: *Actions → Deploy Rate Limiter → Run workflow* (läuft danach automatisch bei Änderungen unter `workers/rate-limiter/`), oder lokal:

   ```bash
   npx wrangler deploy --config workers/rate-limiter/wrangler.toml
   ```

3. Binding anlegen: *Workers & Pages → mental-math → Settings → Bindings → Add → Durable Object*, Variable `RATE_LIMITER`, Namespace `mental-math-rate-limiter_RateLimiter` – für Production (und bei Bedarf Preview), danach neu deployen.
4. Optional zusätzlich: eine WAF-Rate-Limiting-Regel für `/api/` auf der Zone `elias-steffen.de` (Free Plan: 1 Regel, 10-Sekunden-Fenster).

### Live-Rennen (einmalig einrichten)

Live-Rennen in Gruppen (Raketen-Rennen, Lobby, gemeinsamer Countdown, Raketen der anderen in Echtzeit) brauchen einen WebSocket-Treffpunkt. Wie beim Rate-Limit stellt ein kleiner Worker (`workers/race-room`, Name `mental-math-race-room`, ohne öffentliche Route) das Durable Object `RaceRoom` bereit, eine Instanz je Rennen. Es ist nur Treffpunkt und Taktgeber (Lobby, Startzeit, Positionen); gewertet wird wie bei Geister-Rennen über `POST /api/challenge/race/:id/finish`. Ablauf: Die App holt per `POST /api/challenge/race/:id/ticket` ein 60 Sekunden gültiges, mit `AUTH_JWT_KEY` signiertes Ticket (nur Mitglieder, nur Live-Rennen), verbindet sich mit `wss://…/api/race/live/<id>?t=<ticket>`, und die Pages Function `functions/api/race/live` prüft das Ticket und reicht den Upgrade an das Durable Object weiter. Weil der Worker nur über das Binding erreichbar ist, vertraut das Durable Object den Headern dieser Function – **er braucht kein eigenes Secret**.

1. API-Token mit **Account · Workers Scripts · Edit** (wie beim Rate-Limit; Dashboard → *My Profile → API Tokens*).
2. Worker deployen: *Actions → Deploy Race Room → Run workflow* (läuft danach automatisch bei Änderungen unter `workers/race-room/`), oder lokal:

   ```bash
   npx wrangler deploy --config workers/race-room/wrangler.toml
   ```

3. Binding anlegen: *Workers & Pages → mental-math → Settings → Bindings → Add → Durable Object*, Variable `RACE_ROOM`, Namespace `mental-math-race-room_RaceRoom` – für Production **und** Preview, danach neu deployen. `AUTH_JWT_KEY` ist schon gesetzt (Konto-Anmeldung).
4. Voraussetzung sind außerdem die Gruppen-Rennen (`sql/008_races.sql`, Paket R2).

Ohne Worker bzw. Binding antwortet `/api/race/live/` mit `503 unavailable`, die App blendet „Live-Rennen“ aus; Geister-Rennen und „Reihum“ funktionieren weiter.

## Erinnerungen (Push-Benachrichtigungen)

Unter *Profil → Erinnerungen* (Liga-Emblem oben rechts, auf dem iPad „Profil“ in der Seitenleiste) schaltet man Push-Benachrichtigungen pro Gerät ein. Ein Konto ist dafür nicht nötig.

| Erinnerung | Wann | Entfällt, wenn … |
|---|---|---|
| **Täglich** | zur gewählten Uhrzeit an den gewählten Wochentagen | das Tagesziel (Runden) heute schon erreicht ist (abschaltbar) |
| **Serie retten** | um 20 Uhr | heute schon eine Runde gespielt wurde oder keine Serie läuft |
| **Wiederholungen** | sobald Leitner-Wiederholungen fällig sind, zwischen 9 und 20 Uhr, höchstens einmal am Tag | nichts fällig ist |
| **Lern-Hinweis** | sonntags um 10 Uhr: ein Rechentrick, bevorzugt zu einer Schwäche | – |

Zusätzlich gilt: keine Erinnerung, wenn die App in den letzten 20 Minuten offen war; zwischen zwei Benachrichtigungen liegen mindestens 90 Minuten (außer bei der täglichen). Uhrzeiten gelten in der Zeitzone des Geräts, auch über die Zeitumstellung hinweg.

**So funktioniert es:** Die App abonniert Web Push (VAPID) und meldet Einstellungen, Zeitzone und einen knappen Lernstand (Serie, Runden heute und Tagesziel in Runden, Serie gesichert, aktive Minuten, fällige Wiederholungen, bis zu 3 schwache Aufgabentypen; die Runden-Felder sind optional, damit ältere Clients und Server zusammenpassen) an `/api/push` (`functions/api/push/[[path]].ts` → `server/push.ts`). Ein Supabase-Cron (`pg_cron` + `pg_net`) ruft jede Minute `/api/push/tick` auf; der Server holt die fälligen Abos, entscheidet (`src/core/reminders.ts`), verschlüsselt die Nachricht (RFC 8291, `server/push-crypto.ts`) und schickt sie an den Push-Dienst des Browsers. Der Service Worker zeigt sie an und öffnet beim Antippen die passende Seite. Das Gerät erzeugt eine zufällige ID und ein Geheimnis; gespeichert wird nur dessen SHA-256-Hash. Ausschalten löscht das Abo auf dem Server.

**Einrichten (einmalig):** Voraussetzung ist dasselbe Supabase-Projekt wie für das Konto, also die Pages-Secrets `SUPABASE_URL` und `SUPABASE_SERVICE_ROLE_KEY`. Dann im Supabase-SQL-Editor nacheinander ausführen:

1. `sql/004_push.sql` – Tabellen `push_subscriptions` und `push_config` (nur `service_role`), Funktionen für den Takt
2. `sql/005_push_cron.sql` – aktiviert `pg_cron` und `pg_net` und plant den Aufruf jede Minute

Mehr ist nicht nötig: Die VAPID-Schlüssel erzeugt der Server beim ersten Aufruf selbst und legt sie in `push_config` ab; das Token, mit dem der Cron `/api/push/tick` aufruft, erzeugt das SQL-Skript. Bis die Skripte gelaufen sind, blendet die App die Erinnerungen aus.

- **Adresse des Takts:** Standard ist `https://mental-math-8ez.pages.dev/api/push/tick` (gleiche Production-Deployment wie die eigene Domain, aber ohne deren Bot-Schutz, der Aufrufe von Supabase sonst blockieren könnte). Anderes Pages-Projekt: `update public.push_config set tick_url = 'https://<projekt>.pages.dev/api/push/tick' where id = 1;`
- **iPhone/iPad** (ab iOS 16.4): Web Push gibt es nur in der installierten App – erst *Teilen → Zum Home-Bildschirm*, dann in der App einschalten.
- **iOS-App:** braucht nichts davon. Dort plant das Gerät die Erinnerungen selbst als lokale Benachrichtigungen (`src/core/reminder-plan.ts` spielt dieselben Regeln aus `src/core/reminders.ts` durch, zwei Wochen im Voraus).
- **Optional:** Pages-Variable `PUSH_SUBJECT` (`mailto:…` oder `https://…`) als Kontakt für die Push-Dienste; Standard ist die eigene Origin.
- **Takt prüfen:** `select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;` und `select status_code, content::text from net._http_response order by created desc limit 5;` – erwartet ist `200` mit `{"claimed":…,"sent":…}`.
- **Takt stoppen:** `select cron.unschedule('mental-math-push');`

## iOS-App (App Store)

Dieselbe Web-App läuft als native iOS-App ([Capacitor](https://capacitorjs.com)). `ios/` enthält das Xcode-Projekt; die Web-Dateien aus `dist/` kopiert `npx cap sync ios` bei jedem Build hinein. **Bei Änderungen an der App ist an der iOS-Seite nichts anzupassen** – die Pipeline baut sie mit.

**Was in der App anders ist** – alles in `src/platform/` (Feature-Code ruft nur `src/platform/index.ts` auf):

| | Website | iOS-App |
|---|---|---|
| Erinnerungen | Web Push, der Server plant | lokale Benachrichtigungen, das Gerät plant (gleiche Regeln) |
| Haptik | `navigator.vibrate` (nur Android) | Taptic Engine |
| Export | Download | Teilen-Menü („In Dateien sichern“) |
| Externe Links | neuer Tab | In-App-Browser |
| API | relative Pfade | `PUBLIC_API_ORIGIN` (Standard `https://mental-math.elias-steffen.de`); CORS nur für `capacitor://localhost` (`functions/api/_middleware.ts`) |
| Konto | Passkey im Browser, Refresh-Token als HttpOnly-Cookie | Passkey über AuthenticationServices (`ios/App/App/NativeAuthPlugin.swift`), Refresh-Token im Keychain (Header statt Cookie) |

`tests/platform-guard.test.ts` schlägt fehl, sobald außerhalb von `src/platform/` eine Browser-API benutzt wird, die in der App nicht funktioniert (z. B. `navigator.vibrate`, `fetch('/api/…')`, Web Push). Dann die Funktion in `src/platform/index.ts` ergänzen (Web- und App-Variante) und von dort aufrufen.

**Lokal** (Xcode nötig):

```bash
npm run ios:sync
```

```bash
npm run ios:open
```

**Pipeline** (`.github/workflows/ios.yml` ruft die [Release-Pipeline](https://github.com/EliasSteffen/App-Store-App-Release-Template) auf, macOS-Runner – für öffentliche Repos kostenlos): Gebaut wird mit Xcode 27 (iOS-27-SDK, Runner `xcode-27`), denn App Store Connect verlangt ab April 2027 das iOS-27-SDK (ITMS-90725); der erste Schritt gibt die Xcode-Version aus und bricht bei einem älteren SDK ab. Pull Requests nach `develop` bekommen einen Simulator-Build; Typprüfung und Tests laufen dort schon in Deploy (Job `test`, Linux). Bei jedem Push auf `develop` oder `hotfix/*` mit einer Version in `package.json`, die neuer ist als auf `release`, wird die App signiert, archiviert und zu App Store Connect hochgeladen (Release-Kandidat; Version = `package.json`, Build-Nummer = Lauf-Nummer). Vor dem Upload laufen Typprüfung und Tests auch hier, damit kein ungetesteter Build nach TestFlight geht. `release` baut gar nicht: Bei Pull Requests nach `release` und beim Push dorthin prüft das [Release-Gate](#branches-vorschau--release), dass derselbe Code schon in TestFlight liegt; der Pflicht-Check `ios` ist dort ohne Build grün. Vorher prüft die Pipeline Schlüssel und App. Xcode signiert und exportiert nur die `.ipa`; hochgeladen wird über die App Store Connect API, denn Xcodes eigener Upload lehnt den Team-Schlüssel mit „Cannot verify client's JWT headers“ ab. Die Pipeline wartet, bis Apple den Build verarbeitet hat, und meldet Ablehnungsgründe im Log. Vor dem Upload gibt die Pipeline die Entitlements der signierten App aus und bricht ab, wenn `webcredentials:` oder `applinks:` fehlt (`requiredEntitlements` in `app-release.json`; ohne sie scheitern Passkeys und Einladungslinks der App). Per Hand: *Actions → iOS → Run workflow*. Eingereicht wird automatisch mit dem Release-PR ([App-Store-Einreichung](#app-store-einreichung-fastlane)).

### Einmalige Einrichtung

1. **Apple Developer Program** (99 €/Jahr). Team-ID notieren: developer.apple.com → *Membership details*.
2. **App anlegen:** App Store Connect → *Apps → +* → iOS, Name, Primärsprache Deutsch, Bundle-ID `de.eliassteffen.mentalmath` (fehlt sie in der Liste: developer.apple.com → *Identifiers → +*, Capability **Associated Domains** an).
3. **API-Schlüssel:** App Store Connect → *Benutzer und Zugriff → Integrationen → App Store Connect API → Team-Schlüssel*, Rolle **Admin** (damit Xcode Zertifikate und Profile selbst verwalten darf). Die `.p8`-Datei lässt sich nur einmal laden.
4. **GitHub** (*Settings → Secrets and variables → Actions*):
   - Secrets `ASC_KEY_ID`, `ASC_ISSUER_ID` und `ASC_KEY_P8` (Inhalt der `.p8`-Datei)
   - Variable `APPLE_TEAM_ID` – damit erzeugt auch die Website-Pipeline `/.well-known/apple-app-site-association`, die die Passkeys der App mit der Domain verknüpft
   - optional Secrets `IOS_CERT_P12_BASE64` und `IOS_CERT_PASSWORD`: das „Apple Development“-Zertifikat aus der Schlüsselbundverwaltung als `.p12` (`base64 -i zertifikat.p12 | pbcopy`). Ohne legt Xcode bei jedem Upload ein neues Entwicklungszertifikat an.

   ```bash
   gh variable set APPLE_TEAM_ID
   ```

   ```bash
   gh secret set ASC_KEY_P8 < AuthKey_XXXXXXXXXX.p8
   ```

5. **Passkeys:** `AUTH_RP_ID` muss `mental-math.elias-steffen.de` sein, die Domain aus `ios/App/App/App.entitlements`. Nach dem nächsten Website-Deploy prüfen:

   ```bash
   curl -i https://mental-math.elias-steffen.de/.well-known/apple-app-site-association
   ```

### Vor der ersten Einreichung (App Store Connect)

- **URLs:** Datenschutz `https://mental-math.elias-steffen.de/datenschutz`, Support `https://mental-math.elias-steffen.de/hilfe`, Marketing (optional) `https://mental-math.elias-steffen.de/neuigkeiten`. Die Seiten erzeugt `scripts/pages.ts` beim Build (Deutsch und Englisch, Neuigkeiten aus `src/releases.ts`); in der App verlinkt unter Profil → Über.
- **App-Datenschutz:** ohne Konto keine Daten; mit Konto Nutzer-ID und Trainingsdaten (mit der Identität verknüpft, App-Funktionalität), kein Tracking. KI-Erklärungen schicken nur Aufgabendaten an Google Gemini. `ios/App/App/PrivacyInfo.xcprivacy` entsprechend prüfen.
- **Screenshots** kommen aus `fastlane/screenshots` ([App-Store-Einreichung](#app-store-einreichung-fastlane)); Kategorie *Bildung*, Altersfreigabe
- **Hinweise für die Prüfung:** Die App funktioniert ohne Konto; Konto (Passkey) und KI-Erklärungen sind optional; Erinnerungen unter *Profil → Erinnerungen*
- **EU:** Händlerstatus nach dem Digital Services Act angeben
- Exportkonformität ist im `Info.plist` erledigt (`ITSAppUsesNonExemptEncryption = NO`)

### App-Store-Einreichung (fastlane)

Für jeden Release-PR auf `release` (ohne Label `live-update`) reicht [`app-store.yml`](.github/workflows/app-store.yml) die Version ohne Handgriff ein, noch vor dem Merge ([Ablauf](#branches-vorschau--release)):

1. **Release-Gate:** derselbe Code liegt als Build in TestFlight; das Gate liefert dessen Build-Nummer (= Lauf-Nummer von `ios.yml`).
2. Die Pipeline schreibt „Neu in dieser Version“ aus `src/releases.ts` in jede Sprache (Deutsch für `de-*`, sonst Englisch) und prüft Pflichtfelder und Apples Höchstlängen (Name und Untertitel 30, Keywords 100, Werbetext 170, Beschreibung 4000 Zeichen).
3. fastlane (`deliver`, Fastfile in der Pipeline) lädt die Store-Texte hoch, legt die Version an, ordnet den Build zu, beantwortet die Prüfungsfragen aus dem Repo (siehe unten) und reicht sie zur Prüfung ein. Nach der Freigabe wartet die Version („Ausstehende Entwicklerfreigabe“), bis die stündliche Abfrage den PR gemergt hat und sie freigibt. Wartet noch eine ältere Einreichung (neuer Commit im PR), zieht fastlane sie zurück und reicht die neue ein.

Läuft auf `ubuntu-latest` mit denselben Secrets wie `ios.yml` (`ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`); fehlen sie, scheitert die Einreichung (Prüfung „Einreichung fehlgeschlagen“), die stündliche Abfrage setzt dann mit einer Warnung aus.

**Store-Texte** liegen versioniert unter `fastlane/metadata/<Sprache>/`, eine Datei je Feld (`name.txt`, `subtitle.txt`, `description.txt`, `keywords.txt`, `promotional_text.txt`, URLs …) plus wenige sprachunabhängige (`copyright.txt`, Kategorien). Fehlt eine Datei, bleibt das Feld in App Store Connect, wie es ist. Ein neuer Sprachordner legt die Sprache im Store an, gleich mit ihrem Namen aus `name.txt` (`ensure_app_names` im Fastfile; App Store Connect gäbe ihr sonst den Namen der Hauptsprache, und ist der in diesem Land vergeben, scheitert das Anlegen). Namen lassen sich nur ändern, solange eine Version in Vorbereitung ist: Ist die letzte schon im Store, legt `ensure_app_names` die neue Version zuerst an, wie `deliver` es auch tut. Nicht im Repo: `release_notes.txt` (erzeugt) und die Kontaktdaten und der Demo-Zugang für die Prüfung (`review_information/`), die nur in App Store Connect stehen. Vorschauvideos bleiben Handarbeit in App Store Connect.

**Sprachen der App** (App Store → Informationen → Sprachen) kommen nicht aus den Store-Texten, sondern aus dem Build: Apple liest sie aus den `.lproj`-Ordnern im App-Bundle, `CFBundleLocalizations` im Info.plist allein reicht nicht. Deshalb hat jede Sprache aus `CFBundleLocalizations` einen Ordner `ios/App/App/<Sprache>.lproj/InfoPlist.strings` mit dem App-Namen und allen Berechtigungsfragen (`NS…UsageDescription`) und steht in `knownRegions` des Xcode-Projekts; `tests/layout.test.ts` prüft das. Neue Sprache in `src/i18n` → dort ergänzen, im Xcode-Projekt zur Variantengruppe `InfoPlist.strings` hinzufügen und mit dem nächsten Store-Release ausliefern (ein Live-Update ändert das Bundle nicht). Neue Berechtigungsfrage im Info.plist → in jede `InfoPlist.strings` übersetzen.

**Prüfungsfragen** stehen im Repo, damit keine Einreichung an einer offenen Frage in App Store Connect hängen bleibt:

| Datei | Inhalt | Geht an |
|---|---|---|
| [`fastlane/age_rating.json`](fastlane/age_rating.json) | Apples Fragebogen zur Altersfreigabe, Schlüssel wie in der App Store Connect API (`NONE` … `FREQUENT_OR_INTENSE`, `true`/`false`) | `deliver` `app_rating_config_path` |
| [`fastlane/submission.json`](fastlane/submission.json) | Exportkonformität (`export_compliance_uses_encryption`, muss zu `ITSAppUsesNonExemptEncryption` im `Info.plist` passen) und Rechte an Inhalten (`content_rights_contains_third_party_content`: `true`, weil die KI-Erklärungen von Google Gemini kommen) | `deliver` `submission_information` |

`npm run store:metadata` (und damit `app-store.yml` vor jeder Einreichung) prüft beide: jede Frage beantwortet, nur bekannte Schlüssel und Werte, Verschlüsselung wie im `Info.plist`. Fehlt eine Datei, bleibt die Angabe in App Store Connect, wie sie ist. Die Werbe-ID (IDFA) fragt Apple beim Einreichen nicht mehr ab, sie gehört zum App-Datenschutz. `download_metadata` holt Altersfreigabe und Rechte an Inhalten mit, wie sie in App Store Connect stehen. Wer dort etwas ändert, holt es danach ins Repo, sonst setzt die nächste Einreichung die Werte aus dem Repo zurück.

**Werbetext sofort live:** Den Werbetext (`fastlane/metadata/<Sprache>/promotional_text.txt`, höchstens 170 Zeichen) darf man laut Apple jederzeit ändern, ohne neue Version und ohne Prüfung. Ändert er sich auf `develop` oder `release`, setzt [`store-promo.yml`](.github/workflows/store-promo.yml) ihn sofort auf die Version im Store und auf eine Version in Vorbereitung. Die Lane ändert nur den Werbetext; alle anderen Store-Texte gehen weiter erst mit dem Release hoch. Per Hand: *Actions → App Store Werbetext → Run workflow*, lokal `npm run store:metadata -- --promo` und `../App-Store-App-Release-Template/bin/fastlane promo`.

**Screenshots** liegen versioniert unter `fastlane/screenshots/<Sprache>/` (JPEG, für jede Sprache in `fastlane/metadata`): sechs für iPhone 6,9″ (1320 × 2868) mit Überschrift, iPhone-Rahmen und Formel-Chips, dazu die iPad-13″-Bilder (2064 × 2752) mit den Texten des Rundgangs. Kleinere Geräte skaliert Apple selbst. Erzeugt werden sie aus dem Store-Rundgang im Simulator:

```bash
npm run store:screenshots
```

Das baut die App, spielt den Rundgang auf iPhone 17 Pro Max und iPad Pro 13″ je Sprache ab (`scripts/record-preview.ts --shots`) und gestaltet die Bilder mit Google Chrome ([`scripts/store-screenshots.ts`](scripts/store-screenshots.ts): Überschriften und Chips je Sprache in `SLIDES`; Englisch ohne „math“/„maths“, damit es für alle englischen Stores passt). Nur Texte oder Layout geändert: `npm run store:screenshots -- --no-capture`. Danach die Bilder ansehen und committen. `app-store.yml` lädt sie mit der nächsten Einreichung hoch, wenn sich `fastlane/screenshots` seit der letzten erfolgreichen Einreichung geändert hat (eine gescheiterte Einreichung oder ein Live-Update-Release holt sie also beim nächsten Mal nach), und ersetzt dann alle bisherigen Screenshots dieser Sprachen; sonst bleiben die in App Store Connect unangetastet. Per Hand: *Actions → App Store → Run workflow* auf `release` mit „Screenshots“. Neue Sprache in `fastlane/metadata` → Screenshots neu erzeugen (der Test `tests/store-screenshots.test.ts` erinnert daran).

#### Release-Pipeline lokal

`npm run store:metadata`, `npm run version:bump` und fastlane brauchen die [Release-Pipeline](https://github.com/EliasSteffen/App-Store-App-Release-Template) als Ordner neben diesem Repo, dazu Ruby mit Bundler (z. B. `brew install ruby`):

1. Klonen und Gems installieren:

   ```bash
   git clone https://github.com/EliasSteffen/App-Store-App-Release-Template.git ../App-Store-App-Release-Template
   ```

   ```bash
   cd ../App-Store-App-Release-Template && bundle config set --local path vendor/bundle && bundle install
   ```

2. Die aktuellen Store-Texte, die Altersfreigabe und die Rechte an Inhalten aus App Store Connect holen, mit dem API-Schlüssel aus Schritt 3 der [Einrichtung](#einmalige-einrichtung-1) (dieselbe `.p8`-Datei wie im Secret `ASC_KEY_P8`). `live:true` dahinter holt die Texte der Version, die gerade im Store ist.

   ```bash
   ASC_KEY_ID=<Key-ID> ASC_ISSUER_ID=<Issuer-ID> ASC_KEY_PATH=<Pfad zur AuthKey_….p8> ../App-Store-App-Release-Template/bin/fastlane download_metadata
   ```

3. Prüfen, dann `fastlane/metadata`, `fastlane/age_rating.json` und `fastlane/submission.json` committen:

   ```bash
   npm run store:metadata
   ```

Solange `fastlane/metadata` keine Sprache hat, hält `app-store.yml` mit einem Fehler an, statt eine Version ohne Texte einzureichen. Wer Texte direkt in App Store Connect ändert, holt sie danach mit `download_metadata` ins Repo – sonst überschreibt die nächste Einreichung sie.

**Per Hand:** *Actions → App-Prüfung abfragen → Run workflow* fragt sofort statt zur nächsten Stunde ab (solange ein Release-PR bei Apple liegt). *Actions → App Store → Run workflow* auf `release` lädt nur die Store-Texte hoch (solange die Version noch nicht im Store ist). Eine gescheiterte Einreichung: den Lauf im PR neu starten. Lokal mit `../App-Store-App-Release-Template/bin/fastlane release build:<Build-Nummer>` (`submit:false` = nur Texte; ohne `auto_release:false` geht die Version nach der Freigabe sofort live), vorher `npm run store:metadata`.

### Live-Updates (ohne Store-Release)

Fehlerbehebungen und neue Trainingsmodi erreichen die App, ohne dass eine neue Version durch das App Review muss: Ein Release-PR mit Label `live-update` geht gar nicht zu Apple ([Nur Live-Update](#branches-vorschau--release)), und auch nach einem App-Store-Release haben alle installierten Apps den neuen Stand beim nächsten Start, nicht erst nach dem Update aus dem Store. Der Deploy von `release` (nach dem Release-Gate) veröffentlicht neben der Website ein signiertes `/ota/manifest.json`. Beim Öffnen und nach mindestens 30 min im Hintergrund prüft die App es in einem kurzen Ladebildschirm (höchstens 1,5 s, offline gar nicht). Gibt es ein Update, lädt sie die geänderten Dateien mit Fortschritt und startet gleich in die neue Version; nach 6 s lässt sich das überspringen, dann gilt es beim nächsten Öffnen ([docs/PLAN-ladebildschirm.md](docs/PLAN-ladebildschirm.md)). Meldet sich die neue Oberfläche nicht binnen 10 s, schaltet ein nativer Wächter (`LiveUpdatePlugin.swift`) auf die vorherige zurück. Native Änderungen (Swift, `Info.plist`, Capacitor-Plugins) brauchen weiter einen Store-Release: `npm test` meldet sie, dann Version auf die nächste Store-Version setzen und `npm run native:stamp`. Einrichtung (Schlüssel, Environments), Not-Aus (`LIVE_UPDATE=off|reset`), Beta-Kanal für TestFlight und Apples Regeln: [docs/PLAN-live-updates.md](docs/PLAN-live-updates.md).

## Ranglisten & Wettbewerbe

Mit Konto wird die Daily Challenge gewertet: Alle bekommen am selben Tag (00:00 Europe/Berlin) dieselben 15 Aufgaben, jede Person hat **genau einen Versuch**, das Ergebnis landet in der Rangliste. Dazu kommen Wochen-Ranglisten, Gruppen (Beitritt per Code oder Link `#/wettbewerbe?join=CODE`) und Wettbewerbe – für alle per SQL, in Gruppen von der Person, die sie angelegt hat. Ohne Konto bleibt die Daily lokal und ungewertet. Plan und Regeln: [docs/PLAN-wettbewerb.md](docs/PLAN-wettbewerb.md).

**So funktioniert es:** `/api/challenge/*` (`functions/api/challenge/[[path]].ts` → `server/challenge.ts`) prüft das Access-Token von `/api/auth`. Der Server erzeugt die Aufgaben (de + en aus demselben Seed, `src/core/challenge.ts`), speichert sie und gibt sie erst beim Start heraus. Der Primärschlüssel `(challenge_id, user_id)` lässt nur einen Versuch zu. Die Abgabe bewertet der Server mit `evaluate()` neu. Was nach 30 Minuten kommt, gilt als `expired`; unplausibel schnelle richtige Antworten (≥ 3 unter 350 ms) als `flagged` – beides erscheint nicht öffentlich. Der Client hält jede Antwort in einer Outbox (`src/features/challenge.ts`): Ein Abbruch, ein Neuladen oder ein Funkloch führt zur Abgabe beim nächsten Start. Namen erscheinen in globalen Ranglisten nur mit Opt-in, sonst „Anonym“.

**Einrichten (einmalig):** `sql/006_challenges.sql` im Supabase-SQL-Editor ausführen (idempotent, nur `service_role`). Weitere Variablen braucht es nicht: Die Function nutzt dieselben wie `/api/auth` (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AUTH_JWT_KEY`, `AUTH_RP_ID`, `AUTH_ORIGINS`, optional `RATE_LIMITER`), in der Produktion und in `mental-math-preview`. Die Daily eines Tages legt der erste Aufruf an; Challenges werden rund 400 Tage nach ihrem Ende gelöscht.

**Wettbewerb für alle anlegen** (Aufgaben entstehen beim ersten Aufruf):

```sql
insert into public.challenges (id, kind, title, starts_at, ends_at, config, seed)
values ('comp-prozente-kw47', 'competition', '{"de":"Prozente-Woche","en":"Percentage week"}',
        '2026-11-16 00:00 Europe/Berlin', '2026-11-23 00:00 Europe/Berlin',
        '{"count":20,"level":2,"categories":["pct"]}', encode(gen_random_bytes(16), 'hex'));
```

**Moderation:** Name ausblenden mit `update public.challenge_profiles set listed = false where lower(display_name) = lower('…');`, einen Versuch aus der Wertung nehmen mit `update public.challenge_attempts set status = 'flagged' where …;`.

## Ligen & Champion

Die Liga (Bronze I … Meister) berechnet jedes Gerät aus dem eigenen Können (Wertung 0–1000 LP, `src/core/league.ts`). Über Meister gibt es **Champion**: nur die besten 10 Konten aller Meister. Dafür meldet die App mit Konto ihre Wertung an `/api/challenge/league` (höchstens alle 10 Minuten, nur bei Änderung, im Hintergrund); die Top-Liste steht im Wettkampf-Tab, „Champion · Platz n“ erscheint im Liga-Emblem unter Erfolge. Ohne Konto oder ohne Netz funktioniert alles wie bisher, nur ohne Champion.

**Einrichten (einmalig):** `sql/007_league.sql` im Supabase-SQL-Editor ausführen, nach `sql/006_challenges.sql` (idempotent, rein hinzufügend, nur `service_role`; legt `public.league_scores`, `league_put` und `league_champions` an). Solange das SQL fehlt, antwortet der Server mit `503 unavailable` und die App blendet Champion aus – Vorschau und Produktion teilen dieselbe Datenbank, das Ausführen betrifft beide, ältere Versionen bemerken es nicht.

**Anzahl der Champions:** Pages-Variable `CHAMPION_COUNT` (optional, Standard `10`, erlaubt 1–1000; Unsinn fällt auf 10 zurück). Eine Änderung braucht nur einen neuen Deploy bzw. das Neuladen der Variable, keinen Code.

**Schutz gegen Manipulation:** Die Wertung kommt vom Gerät und lässt sich nicht beweisen. Deshalb gilt: der Server prüft Bereich und Stufe (`tier` muss zur Wertung passen); höchstens 150 LP Zuwachs pro Berliner Tag gegenüber dem Tagesstart (die erste Meldung zählt ab 0, Bestandsnutzer mit hoher Wertung steigen also über einige Tage ein; Abstieg gilt sofort); Champion zählt nur mit Wertung ≥ 780 (Meister), einer Meldung in den letzten 30 Tagen und mindestens 3 beendeten **gewerteten** Dailys in diesen 30 Tagen (die der Server selbst prüft und bewertet); bei Gleichstand gewinnt, wer die Wertung früher erreicht hat. Namen erscheinen nur bei Zustimmung („Anonym“ sonst, die eigene Zeile zeigt den eigenen Namen). Moderation: `delete from public.league_scores where user_id = '…';` nimmt ein Konto aus der Liste (es meldet sich beim nächsten Mal wieder an; dauerhaft per `update public.challenge_attempts set status = 'flagged' …`, dann fehlen die gewerteten Dailys).

## Gruppen-Rennen (einmalig einrichten)

Das **Raketen-Rennen** (`#/rennen`) hat drei Spielweisen: „Reihum“ (ein Gerät, ohne Konto, läuft immer), **Geister-Rennen** in Gruppen (jede und jeder spielt einmal, wann es passt, gegen die Raketen der anderen) und Live-Rennen. Ein Geister-Rennen wird im Wettkampf-Tab über die Gruppe angelegt (Gruppe → „Raketen-Rennen“, offen 1 h / 24 h / 48 h / 7 Tage, höchstens 5 offene Rennen je Gruppe). Der Server (`server/race.ts`, Routen `/api/challenge/race/*`) erzeugt die Aufgaben aus dem Seed, wertet jede Abgabe mit derselben Bewertung wie im Training neu und speichert nur die Zeitleiste. Er verwirft Antworten nach Dauer + 3 s, markiert unplausible Läufe (richtige Antwort unter 250 ms, Zeiten nicht aufsteigend, später datiert als Zeit verging) als `flagged` (zählt nicht in der Rangliste) und lässt je Person genau einen Lauf zu.

**Einrichten (einmalig):** `sql/008_races.sql` im Supabase-SQL-Editor ausführen, nach `sql/006_challenges.sql` (idempotent, rein hinzufügend, nur `service_role`; legt `public.races`, `public.race_runs` und die Funktionen `race_*` an). Weitere Variablen braucht es nicht. Solange das SQL fehlt, antwortet der Server mit `503 unavailable` und die App blendet die Gruppen-Rennen aus – Vorschau und Produktion teilen dieselbe Datenbank. Beendete Rennen werden rund 120 Tage nach ihrem Ende beim Anlegen eines neuen Rennens gelöscht.

## Nutzungsstatistik (Umami)

Anonyme Nutzungsstatistik und Fehlerberichte (docs/PLAN-v13-fundament.md, Pakete M und F). Der Client sendet gebündelt an `POST /api/n` (`src/features/nutzung.ts`, Katalog und Prüfung in `src/core/nutzung.ts`); die Pages Function (`server/nutzung.ts`) antwortet sofort und reicht die Ereignisse im Hintergrund (`waitUntil`) an das selbst betriebene Umami weiter (`POST <UMAMI_URL>/api/send`). Kein Skript im Client, keine Cookies, keine Kennung. Nur mit Einwilligung (§ 25 TDDDG): Die App fragt einmal (`src/ui/usage-consent.ts`), ohne Ja wird nichts gepuffert oder gesendet, auch keine Fehlerberichte; ändern unter Profil → Hilfe („Anonyme Nutzungsstatistik“).

**Einmalig einrichten**

1. In Umami eine Website für die App und eine eigene für die Vorschau anlegen.
2. Cloudflare Pages → Settings → Variables (Production **und** Preview): `UMAMI_URL` (Basisadresse des Umami, ohne Pfad) und `UMAMI_WEBSITE_ID`; die Vorschau bekommt die eigene Website-ID oder keine. Ohne beide Variablen antwortet `/api/n` mit `503` und der Client pausiert 24 h.
3. Im **Vercel-Projekt des Umami** die Umgebungsvariable `CLIENT_IP_HEADER=x-client-ip` setzen und neu deployen. Die Function reicht `CF-Connecting-IP` als `X-Client-IP` und den User-Agent des Clients durch, damit Umami Sitzungen je Besucher bildet; sie speichert nichts.
4. Umami absichern: Standard-Zugang (`admin`) mit starkem Passwort, keine öffentlichen Freigabe-Links.
5. Datenschutz: Zieht die Umami-Datenbank um (heute Neon, EU), `UMAMI_DB_HOSTING` in `scripts/pages.ts` anpassen; in App Store Connect „Produktinteraktion“ und „Absturzdaten“ (nicht verknüpft, kein Tracking) angeben.

Rate-Limit: 30 Bündel/min je IP; ein Bündel mit derselben Id (`b`) wird 10 min lang nur einmal weitergereicht (Durable Object `RATE_LIMITER`, Instanzen `n` und `nb`).

**Nach dem Release**

Umami → Ereignisse → `error`, gruppiert nach `fp` (Fingerabdruck) und `v` (Version): die `fp` ansehen, die es nur in der neuen Version gibt. `msg` und `at` (Datei:Zeile unter `/js/`) zeigen die Stelle. Native Abstürze (Swift) erfasst das nicht – dafür Xcode Organizer → Crashes bzw. TestFlight-Feedback.

## Daten

Fortschritt und Statistiken liegen lokal in IndexedDB. Ohne Konto bleibt alles auf dem Gerät, es gibt kein Tracking. Mit Konto (Passkey) werden die Trainingsdaten über Supabase zwischen deinen Geräten synchronisiert. In den Einstellungen lassen sich die Daten als JSON exportieren, importieren oder löschen.

**Wiederherstellungscode:** Beim Anlegen des Kontos zeigt die App einmalig einen Code (20 Zeichen). Wer alle Passkeys verliert, legt damit unter *Einstellungen → Daten & Account → Passkey verloren?* einen neuen Passkey an; danach gibt es einen neuen Code. Gespeichert wird nur ein SHA-256-Hash.

**Supabase-SQL (einmalig, in dieser Reihenfolge im SQL-Editor):** `packages/passkey-auth/sql/001_passkey_auth.sql`, `packages/offline-sync/sql/offline_sync_guard.sql`, `sql/002_training_data.sql`, `packages/passkey-auth/sql/003_recovery_codes.sql`, für Erinnerungen außerdem `sql/004_push.sql` und `sql/005_push_cron.sql`, für Ranglisten und Wettbewerbe `sql/006_challenges.sql`, für Gruppen-Rennen `sql/008_races.sql`. Alle Skripte sind idempotent.

**Update auf 1.14.0:** `packages/passkey-auth/sql/001_passkey_auth.sql` (Gnadenfrist und Wiederverwendungserkennung beim Refresh, Sitzungen höchstens 90 Tage) und `sql/002_training_data.sql` (Löschen samt Lösch-Markierung in einem Aufruf) erneut einspielen. Beide sind idempotent; ob zuerst SQL oder Server ausgerollt wird, ist egal.

## Architektur

Wie die App aufgebaut ist, zeigt ein Architekturmodell in [LikeC4](https://likec4.dev) unter [docs/architecture/](docs/architecture/README.md): Überblick, Bausteine, Schichten der Web-App, Seiten, geteilter Kern, API und Worker, Datenbank, eigene Pakete, iOS-App, Build & Release, Verteilung und Umgebungen – dazu zehn Abläufe Schritt für Schritt (App-Start, Trainingsrunde, Passkey-Anmeldung, Sync, Live-Rennen, Release …).

```bash
npm run arch         # interaktive Diagramme: http://localhost:5173
```

```bash
npm run arch:build   # eine Datei dist-architektur/index.html zum Weitergeben
```

## Struktur

```
src/
  types.ts          zentrale Typen
  core/             DOM-frei: numbers, rng, units, catalog, generators/, solutions/, reminders,
                    methods, scoring, review, progress, modes, daily, chain
  data/storage.ts   localStorage (Schema + Migration)
  ui/               dom, charts, icons, keypad, fx, theme, toast
  features/         ai-client, activity, account, sync, reminder-input
  platform/         Website vs. iOS-App: index (einzige Schnittstelle), web, native (Capacitor),
                    reminders (web-push | native-reminders), native-auth
  vendor/           Einstiege für scripts/bundle.ts: auth, storage, native (Capacitor-Plugins, nur in der App)
  views/            home, lernen, analyse, settings, daily, chain, train/
  router.ts  app.ts
  sw.ts             Service Worker (→ dist/sw.js)
public/             ← statische Quellen (index.html, css/, icons/, manifest, favicon, _headers)
dist/               ← Build-Ausgabe, nicht versioniert, wird ausgeliefert
  js/ sw.js precache.json + kopierte public/-Dateien
scripts/            Build-Skripte (laufen mit node): clean.ts, copy-static.ts, pages.ts (/datenschutz, /hilfe, /neuigkeiten), precache.ts (→ dist/precache.json)
functions/api/explain.ts    ← Cloudflare Pages Function (KI-Endpoint, bleibt im Repo-Root)
server/explain.ts           ← Validierung, Prompt (de/en), Gemini-Aufruf
server/rate-limit.ts        ← Rate-Limit-Logik (In-Memory-Fallback + Durable-Object-Client)
functions/api/push/[[path]].ts ← Push-Erinnerungen (Abo, Einstellungen, Test, Cron-Takt)
functions/api/challenge/[[path]].ts ← Gewertete Daily, Wettbewerbe, Ranglisten, Gruppen
server/challenge*.ts        ← Challenge-Handler und Speicher (SQL-Funktionen aus sql/006_challenges.sql)
server/push*.ts             ← Push-Handler, Web-Push-Verschlüsselung + VAPID, Supabase-Speicher (Texte: src/core/reminder-messages.ts)
server/app-origin.ts        ← CORS für die iOS-App (capacitor://localhost), functions/api/_middleware.ts
ios/                        ← Xcode-Projekt der iOS-App (Capacitor), eigene Plugins NativeAuth, AppStore, LiveUpdate; native-version.json (minNative)
capacitor.config.json       ← App-ID, Name, WebView-Optionen
sql/                        ← Supabase-SQL der App (Trainingsdaten, Push + Cron, Challenges)
workers/rate-limiter/       ← Worker mit dem Durable Object RateLimiter (eigener Deploy-Workflow)
workers/race-room/          ← Worker mit dem Durable Object RaceRoom für Live-Rennen (eigener Deploy-Workflow)
tests/                      ← node --test (*.test.ts)
docs/                       ← SPEC, ARCHITECTURE, PLAN-*
docs/architecture/          ← Architekturmodell (LikeC4): npm run arch | arch:build | arch:check
app-release.json            ← Einstellungen dieser App für die Release-Pipeline (iOS, App Store, Versionen)
.github/workflows/deploy.yml  ← CI/CD: Tests + Build + Deploy auf Cloudflare Pages (PR- und develop-Vorschau, Produktion mit Release-Gate, Live-Update-Manifest)
.github/workflows/release-gate.yml ← Produktion nur mit iOS-Build desselben Codes
.github/workflows/app-store.yml ← Release-PR zu Apple einreichen
.github/workflows/app-review-poll.yml ← stündlich, nur bei Release-PR bei Apple: Stand abfragen, nach der Freigabe mergen und veröffentlichen
.github/workflows/ios.yml     ← iOS: Simulator-Build für PRs nach develop, TestFlight-Upload für Release-Kandidaten auf develop/hotfix/*
```
