# Plan – Ladebildschirm mit Update-Prüfung beim Öffnen

Stand: 2026-12-13 · Basis: `develop` nach 2.7.0 · Ziel: nächste Version (nur Web-Code, auslieferbar als Live-Update)

## Entscheidungen des PO (2026-12-13)

- **Website und iOS-App** bekommen den Ladebildschirm. Die Update-Banner unten verschwinden überall.
- **Update gefunden → laden, dann starten.** Der Ladebildschirm zeigt den Fortschritt und startet danach die neue
  Version. Dauert es länger als 6 s, erscheint „Überspringen“: Der Download läuft still weiter und gilt ab dem nächsten
  Öffnen.
- **Neue Version im App Store → im Ladebildschirm fragen**, einmal je Version: „Aktualisieren“ öffnet den Store,
  „Später“ öffnet die App.
- **Geprüft wird beim Öffnen der App:** beim Kaltstart und bei der Rückkehr nach einer **längeren Pause**, nie mitten
  in einer Runde. Wer nach 15 s zurückkommt, merkt nichts (Nachtrag des PO).
- **Es soll sich schnell anfühlen.** Die Prüfung hat eine knappe Frist, und ohne Update sieht man von ihr nichts.
- Updates werden **nur noch dort** geprüft, nicht mehr nebenbei in der laufenden App.

## 0. Kurzfassung

```
App öffnen (Kaltstart, oder Rückkehr nach ≥ 30 min im Hintergrund)
  │
  ├─ offline (navigator.onLine = false) ─────────────────────────────► App öffnet sofort
  │
  └─ prüfen, höchstens 1,5 s  (iOS: signiertes Manifest + App-Store-Abfrage · Website: sw.js)
        ├─ nichts Neues, Zeit abgelaufen oder Fehler ────────────────► App öffnet
        ├─ Update da ──► laden mit Fortschritt ──► Neustart in die neue Version
        │                  └─ ab 6 s „Überspringen“ ──► App öffnet, Download läuft still weiter
        └─ nur der App Store ist neuer, noch nicht gefragt ──► „Aktualisieren“ / „Später“
```

- **Kaltstart:** Der Ladebildschirm steht da, bis die App gezeichnet ist. Logo und Name erscheinen erst nach 400 ms,
  schnelle Starts sehen also aus wie heute (nur die Hintergrundfarbe).
- **Rückkehr nach ≥ 30 min:** Die Prüfung läuft unsichtbar. Der Ladebildschirm erscheint nur, wenn ein Update
  gefunden wurde oder die App-Store-Frage fällig ist.
- **Rückkehr nach kürzerer Pause:** keine Prüfung, nichts passiert.
- **Keine nativen Änderungen.** Der iOS-Startbildschirm (`LaunchScreen.storyboard`) zeigt nur die Farbe
  `LaunchBackground`. Der Ladebildschirm übernimmt sie und schließt nahtlos an. Das Feature geht als Live-Update.
- **Preis:** Ein Kaltstart mit Netz wartet auf die Prüfung, meist 0,1–0,5 s, höchstens 1,5 s. Heute zeichnet die App
  sofort und prüft 3 s später. `initStorage()` läuft parallel und verdeckt einen Teil davon.

## 1. Heute: drei Wege, alle als Banner unten

| Weg | Wann geprüft | Was man sieht | Code |
|---|---|---|---|
| Website/PWA: Service Worker | beim Laden; beim Sichtbarwerden höchstens alle 15 min | Banner „Neue Version verfügbar – Neu laden“ | `platform/web.ts`, `features/pwa-update.ts`, `sw.ts` |
| iOS: Live-Update | 3 s nach jedem Start; bei Rückkehr höchstens alle 30 min | Banner „Update … wird geladen“ mit Balken, dann „Update … bereit – Jetzt aktualisieren“ | `platform/live-update.ts`, `core/live-update-notice.ts` |
| iOS: App Store | Start und Rückkehr, höchstens alle 24 h | Toast „Update verfügbar – Aktualisieren“, einmal je Version | `features/app-store.ts`, `features/app-update.ts` |

Dazu kommt nach einem Live-Update der Toast „Aktualisiert auf …“ mit „Was ist neu?“ (`features/whats-new.ts`), siehe
§11 L1.

## 2. Ablauf

### 2.1 Kaltstart

Neue Reihenfolge in `src/app.ts`:

1. Fehlerberichte an (wie heute).
2. **Der Ladebildschirm ist schon da:** statisches Markup in `index.html`, außerhalb von `#app`, dazu
   `<html data-launch="busy">`.
3. `bootPlatform()` (iOS): Probelauf, Reset oder vorgemerktes Bundle anwenden, wie heute. Vorgemerkt ist jetzt nur
   noch ein übersprungener Download.
4. **iOS außerhalb des Probelaufs: `ready()` sofort** (§5.3).
5. **`initStorage()` und die Prüfung laufen parallel.** Die Prüfung ändert keine Daten. Alles, was zeichnet oder
   etwas merkt (Router, Begrüßung, „Was ist neu?“, Nutzungsstatistik), wartet auf ihre Entscheidung. Ein Update startet
   die Seite ohnehin neu.
6. **Die Prüfung entscheidet** (§3): öffnen, laden und neu starten, oder die App-Store-Frage.
7. Der Rest läuft wie heute (Theme, Router, …). **Danach blendet der Ladebildschirm aus** (150 ms, ohne Animation
   bei Reduced Motion), und `data-launch` fällt weg.
8. `appReady()`: Ein Probelauf wird wie heute nach dem ersten Bild bestätigt.

### 2.2 Rückkehr in die App

Die Plattform meldet, wann die App in den Hintergrund geht und wann sie zurückkommt: in iOS die Capacitor-Ereignisse
`pause` und `resume`, auf der Website `visibilitychange` (`hidden` bzw. `visible`). Die Zeit dazwischen ist die Pause.

- **Pause unter 30 min** (`RESUME_CHECK_AFTER_MS`): Es passiert nichts, keine Prüfung, kein Netz, kein
  Ladebildschirm. Wer nach 15 s oder 10 min zurückkommt, ist sofort wieder da.
- **Pause ab 30 min:** Die Prüfung läuft **unsichtbar**, sonst mit denselben Regeln wie beim Start.
- **Keine Prüfung**, wenn eine Runde läuft (`isRoundRunning`), ein Dialog oder Sheet offen ist (`dialog[open]`) oder
  ein Textfeld den Fokus hat. Sie entfällt dann, bis die App das nächste Mal nach langer Pause geöffnet wird.
- Nur wenn sie etwas findet, blendet der Ladebildschirm über der laufenden App ein (Fortschritt bzw. App-Store-Frage).
  Offline oder ohne Neues sieht man nichts.
- Beginnt vor ihrem Ende eine Runde, wird das Ergebnis verworfen.
- Hat iOS die App im Hintergrund beendet oder lädt die Website neu, ist es ein Kaltstart (§2.1), und es wird immer
  geprüft.
- Wer die App lange im Vordergrund offen hat (z. B. ein Browser-Tab am Desktop), bekommt ein Update erst beim
  nächsten Öffnen.

### 2.3 Route mitnehmen

Ein Neustart in die neue Version verliert sonst die aktuelle Seite. In iOS lädt der Probelauf (`setServerBasePath`)
die neue `index.html` ohne Hash. Damit ginge auch ein Einladungslink verloren, mit dem die App gerade geöffnet wurde.
Vor dem Neustart merkt sich der Ladebildschirm deshalb den Hash in `sessionStorage` (`mm-launch-route`, mit
Zeitstempel). Der nächste Start setzt ihn vor dem ersten Zeichnen, wenn er höchstens 60 s alt ist.

## 3. Zeitbudget und Entscheidung

| Schritt | Grenze | Warum |
|---|---|---|
| Logo und Name einblenden | nach 400 ms | schnelle Starts sehen aus wie heute |
| offline (`navigator.onLine === false`) | sofort weiter, kein Netzversuch | |
| Prüfung (Manifest bzw. `sw.js`, App Store parallel) | **höchstens 1,5 s**, danach „nichts Neues“ | „schnell checken“: Kein Start wartet wegen der Prüfung länger als 1,5 s. Ohne Update gibt es keinen Text, nur das Logo. |
| Download | keine Grenze, mit Fortschritt; **„Überspringen“ ab 6 s** | |
| nach dem Laden | Neustart in die neue Version | |

Einen eigenen Netz-Test gibt es nicht: Die Prüfung ist der Netz-Test. Auf `navigator.onLine` ist nur ein „sicher
offline“ Verlass. Ein WLAN ohne Internet oder ein Captive Portal endet im Timeout oder an einer ungültigen Signatur,
also bei „nichts Neues“. Ein Netzwerk-Plugin wäre nativer Code und bräuchte einen Store-Release. Antworten nach Ablauf
der Frist werden verworfen, das nächste Öffnen prüft neu.

**Entscheidung** (reine Funktion in `core/launch-check.ts`), in dieser Reihenfolge:

1. Probelauf (erster Start nach einem Live-Update), Screenshot-Fixture (`mm-fixture`) oder Store-Video (`mm-record`)
   → **öffnen, ohne Prüfung**
2. Ein Update liegt schon fertig bereit (iOS: vorgemerkt; Website: `reg.waiting`) → **sofort anwenden**, ohne Download
3. offline → **öffnen**
4. Die Prüfung findet ein Update → **laden, dann anwenden**
5. Die App-Store-Version ist neuer als die laufende, und für diese Version wurde noch nicht gefragt → **Frage**
6. sonst → **öffnen**

Gibt es ein Live-Update, kommt die App-Store-Frage erst beim nächsten Öffnen. Bringt das Live-Update schon dieselbe
Version, entfällt sie ganz (`isNewer` vergleicht mit der laufenden Web-Version).

## 4. Aussehen

Ein Bildschirm mit vier Zuständen. Der Hintergrund folgt der Systemfarbe wie `LaunchBackground` (hell `#F6F4EF`,
dunkel `#141619`), denn das gewählte Theme steht vor dem Laden der Daten noch nicht fest.

| Zustand | Inhalt |
|---|---|
| Start | nur der Hintergrund; nach 400 ms Logo (`favicon.svg`) und „Calchead“ |
| Laden | „Update {version} wird geladen“, Balken mit Prozent (wie heute im Banner). Ab 6 s Textknopf „Überspringen“ mit der Unterzeile „Lädt im Hintergrund weiter und gilt beim nächsten Öffnen.“ |
| Anwenden | „Update wird gestartet …“, bis der Neustart greift |
| App Store | „Neue Version im App Store“, darunter „Calchead {version} bringt Neuerungen, die nur über den App Store kommen.“, Knöpfe **Aktualisieren** (primär) und **Später** |

- **Sprache:** aus den Einstellungen, sobald `initStorage()` fertig ist. Texte gibt es erst beim Laden oder bei der
  Frage, bis dahin ist das fast immer so. Vorher gilt die Gerätesprache.
- **Barrierefreiheit:** `role="status"` mit `aria-live="polite"` für die Textzeile, `role="progressbar"` mit Werten,
  bei der Frage Fokus auf „Aktualisieren“. Bei Reduced Motion keine Überblendungen.
- **Safe Area:** Inhalt mittig, Knöpfe unten mit `env(safe-area-inset-bottom)`.

## 5. Plattformen

### 5.1 Website/PWA (Service Worker)

- **Erstbesuch** (kein `navigator.serviceWorker.controller`): keine Prüfung. Der Service Worker installiert sich wie
  heute still.
- **Prüfen:** `reg.update()` gegen die Frist von 1,5 s. Ist danach `reg.installing` gesetzt, gibt es ein Update.
- **Laden:** Der Service Worker meldet den Fortschritt beim Precache an alle Seiten
  (`postMessage({ type: 'PRECACHE_PROGRESS', done, total })`), und der Ladebildschirm zeigt ihn an. Geladen wird die
  ganze App (≈ 1,6 MB, ≈ 180 Dateien), denn der Service Worker kennt kein Delta.
- **Anwenden:** Ist der neue Service Worker `installed`, bekommt er `SKIP_WAITING`. Bei `controllerchange` folgt
  `location.reload()`, der Hash bleibt erhalten.
- **Überspringen:** Die Installation läuft weiter. Die fertige Version wartet und wird beim nächsten Öffnen sofort
  angewendet (Regel 2).
- **Andere Tabs:** Aktiviert ein Tab die neue Version, laden die übrigen wie heute neu (`controllerChanged`), nur nicht
  mitten in einer Runde. Dieser Teil von `features/pwa-update.ts` bleibt, der Hinweis-Teil fällt weg.
- **Fehler:** Schlägt die Installation fehl (`redundant`), öffnet die App mit der laufenden Version.

### 5.2 iOS: Live-Update

- **Prüfen:** `check()` in `platform/live-update.ts` wird aufgeteilt. `probe()` holt das Manifest per CapacitorHttp
  (`connectTimeout`/`readTimeout` 1,5 s) und prüft Signatur, Version und `minNative` wie heute. Zurück kommt das passende
  Bundle oder nichts. Optional mit `If-None-Match`, dann kostet eine Rückkehr ohne Neues nur ein 304.
- **Laden:** `download()` wie heute: Delta aus dem laufenden Bundle, SHA-256 je Datei, `index.html` zuletzt. Den
  Fortschritt zeigt der Ladebildschirm statt des Banners.
- **Anwenden:** `downloadedStep` → `applyStaged()` → Probelauf (`trial`) → die WebView lädt das neue Bundle. Dessen
  Ladebildschirm sieht genauso aus, der Wechsel fällt kaum auf.
- **Überspringen:** Der Download läuft im Hintergrund weiter und wird vorgemerkt. Das nächste Öffnen wendet ihn an
  (Regel 2), auch bei einer Rückkehr: dort über `applyStaged()` statt `bootPlatform()`. Läuft der Download noch, wenn
  die App wieder geöffnet wird, zeigt der Ladebildschirm nichts. Fertig ist er beim übernächsten Öffnen dran.
- **Beta-Schalter** (Profil → Über): speichert nur noch, geprüft wird beim nächsten Öffnen. Der Toast sagt „Gilt beim
  nächsten Öffnen“.
- `liveUpdateReady()` sucht nicht mehr selbst: keine Prüfung 3 s nach dem Start, kein eigener `resume`-Listener.

### 5.3 iOS: Wächter und Startschutz

Beide nativen Schutzmechanismen hängen an `ready()`. Sie bleiben ohne Änderung am Swift-Code wirksam:

- **Wächter im Probelauf (10 s):** Im Probelauf gibt es keine Prüfung (Regel 1). `ready()` kommt deshalb wie heute
  direkt nach dem ersten Bild.
- **Startschutz (3 Kaltstarts ohne `ready()` → eingebautes Bundle):** Wer bei schlechtem Netz die App dreimal
  schließt, während der Ladebildschirm lädt, verlöre sonst ein bewährtes Bundle. Außerhalb des Probelaufs kommt
  `ready()` deshalb **vor der Prüfung**. Ein solches Bundle hat sich schon einmal gemeldet.

### 5.4 iOS: App Store

- Die Abfrage (`fetchStoreVersion`, itunes.apple.com) läuft in derselben Frist parallel zum Manifest.
- Sie bleibt **höchstens alle 24 h** (§11 L2). Neu: Als geprüft gilt sie erst mit einer Antwort. Heute setzt
  `lastStoreCheck` schon vor der Abfrage, ein Timeout kostet so einen ganzen Tag.
- Die Frage kommt einmal je Version (`updateNotifiedVersion`, wie heute). Dafür braucht sie die Einstellungen und
  wartet auf `initStorage()`.
- „Aktualisieren“ öffnet die App-Seite im Store (`openStorePage`), die App öffnet dahinter. „Später“ öffnet sie direkt.

## 6. Sonderfälle

| Fall | Verhalten |
|---|---|
| Start-Wächter `public/js/boot-guard.js` (nach 10 s leeres `#app` → Fehlerseite) | wartet, solange `html[data-launch="busy"]` steht, und prüft danach neu. Der Ladebildschirm liegt außerhalb von `#app`. |
| Fehler oder Hänger im Ladebildschirm | gilt als „öffnen“: Die App startet immer (Leitplanke 6 in `PLAN-live-updates.md`) |
| Not-Aus `LIVE_UPDATE=off` / `reset` | unverändert. `reset` startet ins eingebaute Bundle neu, der Ladebildschirm zeigt dabei „Update wird gestartet …“. |
| Screenshot-Tests (`mm-fixture`), Store-Video (`mm-record`) | Ladebildschirm sofort weg, keine Prüfung, auch nicht bei Rückkehr |
| Einladungslink beim Start | `launchRoute()` läuft wie heute parallel; bei einem Update wird die Route mitgenommen (§2.3) |
| Desktop-Browser, Tab-Wechsel | gilt als Pause: Prüfung erst, wenn der Tab ≥ 30 min verdeckt war; sichtbar nur bei einem Update |

## 7. Was wegfällt

- Banner „Neue Version verfügbar – Neu laden“ samt 15-min-Drossel (`watchUpdates` in `platform/web.ts`,
  Hinweis-Teil von `features/pwa-update.ts`)
- Banner „Update … wird geladen“ und „… bereit – Jetzt aktualisieren“, die Prüfung 3 s nach dem Start und die
  30-min-Drossel bei Rückkehr (`createNotice` in `core/live-update-notice.ts`; `updatedTo` zieht nach
  `core/live-update.ts`; `CHECK_INTERVAL_MS` und `dueForCheck` entfallen)
- Toast „Update verfügbar – Aktualisieren“ (`createStoreUpdateFlow` in `features/app-update.ts`; `isNewer`,
  `shouldNotify`, `storeVersionOf` und `shouldCheck` bleiben)
- `updateBanner` in `ui/toast.ts` und `.toast.is-update` / `.update-*` in `components.css`; der Balken zieht in den
  Ladebildschirm um
- `checkLiveUpdateNow` (wird nirgends aufgerufen)
- i18n: `common.updateReady*`, `common.liveUpdateLoading*`, `common.liveUpdateReady*`, `common.liveUpdateApply`,
  `common.storeUpdate*`

## 8. Dateien

| Datei | Änderung |
|---|---|
| `src/core/launch-check.ts` (neu) | reine Logik: Entscheidung (§3), Zeitplan (400 ms / 1,5 s / 6 s), Pause und Sperren bei Rückkehr (§2.2), Route merken und zurückholen |
| `src/ui/launch-screen.ts` (neu) | DOM des Ladebildschirms: Zustände, Fortschritt, Überspringen, App-Store-Frage, Ausblenden |
| `src/features/launch.ts` (neu) | Verdrahtung von Start und Rückkehr, App-Store-Frage, Nutzungsstatistik |
| `public/index.html` | statisches Markup `#launch` außerhalb von `#app` |
| `public/css/views/launch.css` (neu) | Styles; Balken aus dem bisherigen Banner |
| `public/js/boot-guard.js` | wartet bei `data-launch="busy"` |
| `src/app.ts` | Startreihenfolge (§2.1), `initStorage()` parallel zur Prüfung |
| `src/platform/index.ts` | gemeinsame Schnittstelle: `probeUpdate(budgetMs)` → `none` / `staged` / `available` (mit `version`, `download(onProgress)`, `apply()`), dazu `onAppOpen(fn)` und `markReady()` |
| `src/platform/web.ts` | Service Worker: prüfen, Fortschritt, aktivieren; Banner raus |
| `src/platform/live-update.ts` | `probe`, `download` und `apply` getrennt und ohne Banner; `ready()` früher (§5.3); `resume`-Listener raus |
| `src/sw.ts` | Fortschritt beim Precache an die Seiten melden |
| `src/features/app-store.ts`, `src/features/app-update.ts` | Store-Abfrage in die Prüfung; Toast und Flow raus |
| `src/features/pwa-update.ts` | nur noch `isRoundRunning` und die Logik für andere Tabs |
| `src/core/live-update-notice.ts` | entfällt |
| `src/ui/toast.ts` | `updateBanner` entfällt |
| `src/features/whats-new.ts` | siehe §11 L1 |
| `src/views/settings.ts` | Beta-Schalter ohne sofortige Prüfung |
| `src/i18n/locales/{de,en}/common.ts` | neue Texte `launch.*`, alte raus |
| `docs/PLAN-live-updates.md` §3.2, README (Absatz „Live-Updates“), `docs/architecture/flows.c4` (Start, `ablauf-live-update`), `docs/architecture/model-web.c4` | Ablauf nachziehen |
| `src/releases.ts`, `CHANGELOG.md` | Release Notes |

## 9. Tests

- **`tests/launch-check.test.ts` (neu):** die Entscheidungstabelle (Probelauf, Fixture, offline, fertig bereit,
  Update, Store-Frage einmal je Version, Live-Update vor Store); der Zeitplan mit falscher Uhr (Logo nach 400 ms, Frist
  1,5 s, Überspringen ab 6 s, späte Antwort verworfen); die Rückkehr (Pause unter und ab 30 min, Runde, Dialog,
  Textfeld); das Mitnehmen der Route (≤ 60 s).
- **`tests/pwa-update.test.ts`:** Hinweis-Fälle raus, Tab-Logik bleibt.
- **`tests/live-update-notice.test.ts`:** entfällt. Die Fälle zu `updatedTo` ziehen nach `tests/live-update.test.ts`,
  dazu `probe` mit Timeout und „Überspringen → vorgemerkt“.
- **`tests/app-update.test.ts`:** Flow-Fälle raus. Neu: `lastStoreCheck` erst nach einer Antwort.
- **`tests/sw.test.ts`:** Fortschrittsmeldungen beim Precache.
- **`tests/visual`:** Referenzen für „Laden 42 %“ und die App-Store-Frage (375 × 667, hell und dunkel) über eine
  Fixture. Alle übrigen Bilder entstehen ohne Ladebildschirm und bleiben gleich.
- **Von Hand auf dem iPhone** (TestFlight, Beta-Kanal): Kaltstart offline, Kaltstart ohne Update, Kaltstart mit
  Update (schnelles Netz; langsames Netz mit Überspringen), Rückkehr nach 15 s (nichts passiert), Rückkehr nach
  ≥ 30 min mit Update, Rückkehr während einer Runde,
  Einladungslink mit Update.

## 10. Auslieferung

- Nur Web-Code: Der Fingerprint in `ios/native-version.json` bleibt gleich, das Feature kommt per Live-Update.
- Diese Version selbst kommt noch über den alten Weg, mit einem letzten Banner unten. Ab dem nächsten Update gilt der
  Ladebildschirm.
- **Nutzungsstatistik: nicht umgesetzt.** Der Ereignis-Katalog (`core/nutzung.ts`) ist geschlossen und in der
  Datenschutzerklärung aufgezählt. Ein neues Ereignis (Ergebnis je Öffnen, Zeit bis zum ersten Bild) bräuchte also auch
  einen neuen Absatz dort. Das wäre ein eigener, kleiner Schritt, falls sich der Start im Alltag langsam anfühlt.
- **Release Notes:** Kommen mit der nächsten Version (2.8.0, die `version.yml` beim Push auf `develop` setzt) in
  `src/releases.ts`, etwa: „Updates laden jetzt beim Öffnen in einem kurzen Ladebildschirm statt als Hinweis unten.“

## 11. Weitere Entscheidungen (so umgesetzt, Änderung jederzeit möglich)

| # | Frage | Umgesetzt | Warum |
|---|---|---|---|
| L1 | Toast „Aktualisiert auf {version} – Was ist neu?“ nach einem Live-Update | **weglassen**: „Was ist neu?“ folgt den normalen Regeln (große Versionen öffnen es von selbst, sonst ein Punkt am Profil), wie auf der Website | Er ist ebenfalls ein Pop-up unten. |
| L2 | App-Store-Abfrage | **höchstens alle 24 h**, die Live-Update-Prüfung dagegen bei jedem Öffnen | Store-Versionen sind selten, die Frage kommt ohnehin nur einmal je Version, und Apples Abfrage-Schnittstelle ist gedrosselt. |
| L3 | Ab welcher Pause eine Rückkehr prüft | **30 min** im Hintergrund | Kurze Wechsel (Nachricht lesen, Taschenrechner) bleiben ohne Wirkung. Längere Pausen sind meist ein neuer Anlauf zum Üben, und iOS hält Apps oft tagelang im Hintergrund. |
| L4 | Frist der Prüfung | **1,5 s** | Fühlt sich schnell an. Bei schlechtem Netz kommt das Update eben beim nächsten Öffnen. |
