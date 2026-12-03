# Plan v13 – Dranbleiben: Erinnerung, Konto im richtigen Moment, Freunde

Stand: 2026-12-02 · Basis: `develop` @ `f49e1ac` (2.4.1) · Ziel-Version **2.5.0**

Wunsch des Product Owners (2026-12-02): Von 28 Downloads in einer Woche kommen zu wenige wieder und kaum jemand legt ein Konto an. Umsetzen: **(1)** Erinnerung nach der ersten Runde anbieten, **(2)** das Konto anbieten, wenn es etwas zu sichern oder zu gewinnen gibt, **(4)** Freunde einladen und herausfordern. Nicht Teil dieses Plans: neue Texte der Einführung (3) und Messung im Client (5).

Entscheidungen (2026-12-03): Erinnerung zur Uhrzeit der ersten Runde · Konto-Hinweis auch auf der Website · keine Kampagnenlinks und keine Belohnung fürs Werben · Universal Links kommen mit in 2.5.0.

| Paket | Inhalt | Phase |
|---|---|---|
| **0** | Fundament: Hinweis-Platz auf den Ergebnis-Bildschirmen mit allen Regeln, Hinweis-Karte, Konto-Sheet als eigenes Modul, Kontext-Texte | 1 |
| **E** | Erinnerung nach der ersten Runde (Punkt 1) | 2 |
| **K** | Konto im richtigen Moment (Punkt 2) | 2 |
| **F** | Freunde: Links überleben Erststart und Anmeldung, Herausfordern nach guten Runden, Daily-Link mit Ergebnis, Universal Links (Punkt 4) | 2 |
| **I** | Integration, Release Notes 2.5.0, TestFlight, Prüfung auf echten Geräten | 3 |

E, K und F laufen **parallel** (je eigener Worktree) auf dem Fundament. Weil alle Regeln in Paket 0 liegen und jedes Paket seine Karte nur **anmeldet**, berühren sie keine gemeinsamen Dateien außer den unten genannten Einfüge-Stellen.

---

## Ausgangslage (Daten vom 2026-12-02)

| | |
|---|---|
| Downloads 25.11.–1.12. (App Store Connect) | 28 |
| Konten gesamt / davon in dieser Woche angelegt | 9 / 4 |
| Konten, die Runden synchronisieren | 4 |
| Konto angelegt, danach **keine** Runde beendet | 5 (2 davon aus dieser Woche) |
| Gruppen / Mitglieder / Gruppen-Rennen | 1 / 2 / 0 |
| Synchronisierte Duell-Runden | 1 |
| Daily-Runden (ungewertet) / Konten | 29 / 3 – nach „Wiederholen“ der häufigste Modus |
| Web-Push-Abos | 0 (Erinnerungen der iOS-App sind lokal und nicht sichtbar) |

Geprüft: Der Sync ist nicht die Ursache. Runden von **vor** der Anmeldung kommen beim ersten Sync mit (zwei Konten haben ältere Runden als das Konto), und die Konten ohne Runden haben ihre Einstellungen in der Minute der Anlage hochgeladen und danach nichts mehr.

**Befunde im Code**

1. Erinnerungen gibt es nur unter Profil → Erinnerungen. Die App bietet sie nie an: `enablePush` wird nur in `src/views/settings-reminders.ts` aufgerufen.
2. Das Konto kommt in der Einführung nur als Nebensatz vor („ganz ohne Konto“, `onboarding.welcomeText`, `tour.welcomeText`). Knöpfe gibt es nur im Profil und auf Wettkampf/Challenge. Wer früh ein Konto anlegt, bleibt nicht (5 von 9) – der Zeitpunkt muss **nach** dem ersten Nutzen liegen.
3. Auf Wettkampf und Challenge ruft „Konto anlegen“ `openAccountOnProfile()` auf und springt ins Profil. Dabei gehen `#/wettbewerbe?join=CODE` und `#/challenge/<id>` verloren: Eingeladene landen nach der Anmeldung im Profil statt in der Gruppe.
4. Wer als Neuling einen Link öffnet, bekommt zuerst die Begrüßung (`showWelcome` in `src/app.ts`). „Rundgang starten“ verlässt die Herausforderung und stellt auf Demo-Daten um.
5. Es gibt keine Universal Links: `ios/App/App/App.entitlements` enthält nur `webcredentials:`. Jeder geteilte Link öffnet Safari, auch wenn die App installiert ist – Daten und Konto der App sind dort nicht da.
6. Herausfordern gibt es nach normalen Runden gar nicht, nach der Daily nur als kleinen Knopf im Dock. Die gewertete Daily teilt nur Text und die Startseite, keinen spielbaren Link.

---

## 1. Leitplanken (verbindlich, zusätzlich zu PLAN-v10 §1)

- Code-Regeln, CSS-, i18n- und Prüf-Vorgaben wie **PLAN-v10 §1** (strict TS, `h()`, Theme-Tokens, 320 px, iPad, `prefers-reduced-motion`, große Schrift, de **und** en).
- **Höchstens ein Hinweis pro Ergebnis-Bildschirm und höchstens einer pro Tag**, über alle Arten zusammen. Nie während einer Runde, nie im Rundgang (`isDemoData()`), nie nach gewerteten Runden, nie nach Rennen.
- Jeder Hinweis ist eine ruhige Karte im Seitenfluss (kein Dialog, kein Toast), mit einem Tipp wegzuklicken und mit Obergrenze. Keine Verlustangst („Deine Serie stirbt!“), keine Belohnung für Konto oder Bewertung, keine vorausgefüllten Häkchen.
- Systemdialoge (Mitteilungen, Passkey) erscheinen **nur nach einem Tipp** auf die Karte, nie von selbst.
- Merker **geräte-lokal in localStorage** (Muster `mm.appOffer`, `mm.navHint.v11`): keine neuen Einstellungsfelder, kein Sync, kein SQL, kein Server-Code. Mitteilungs-Erlaubnis und Anmeldung gelten ohnehin je Gerät.
- Kein Tracking, keine Geräte-Fingerprints, keine neuen Netzwerkziele.
- **Dateibesitz**: nur die beim Paket genannten Dateien. Gemeinsame Stellen (`src/app.ts`, i18n-Indizes, `public/css/app.css`) nur anhängen bzw. lokal einfügen, mit Kommentar `// v13 <Paket>`.
- **Nicht anfassen** (außer Paket I bzw. wo genannt): `package.json`, `src/releases.ts`, `CHANGELOG.md`, `README.md`, `ios/`, `.github/`, `sql/`, `server/`.
- **Tests** in neuen Dateien `tests/v13-<thema>.test.ts`, DOM-freie Logik in `src/core/…`.
- **Prüfen** vor dem Commit: `npm run typecheck`, `npm test`, `npm run build`, dann Playwright wie PLAN-v10 §1. Eigene Ports: 0 → 5300, E → 5301, K → 5302, F → 5303. Scratch-Dateien nur im Scratchpad der Session.
- **Commit** im Worktree, deutsche konventionelle Nachricht, mit den Attributionszeilen aus der Session-Vorgabe. Nicht pushen. **Bericht**: Branch, Commit, Dateien, Testzahlen, geprüfte Screenshots, offene Punkte.

---

## 2. Paket 0 – Fundament

### 0.1 Regeln: `src/core/nudge.ts` (DOM-frei, getestet)

```ts
export type NudgeKind = 'reminder' | 'account' | 'duel';

/** Merker je Art in localStorage `mm.nudge.<kind>` */
export interface OfferState { shown: number; lastAt: number; done: boolean }
export const NO_OFFER: OfferState = { shown: 0, lastAt: 0, done: false };

export interface NudgeRound {
  /** Session-Modus ('all', 'daily', Kategorie, Subtyp, 'chain', 'case:…', 'parallel', 'duel', 'retry', 'review', 'warmup' …) */
  mode: string;
  n: number;
  correct: number;
  /** Beginn der Runde (ms) – Uhrzeit-Vorschlag der Erinnerung */
  startedAt: number;
  newBest: boolean;
  ranked: boolean;
}

export interface NudgeInput {
  now: number;
  round: NudgeRound;
  /** alle abgeschlossenen Runden inkl. dieser (getSessions()) */
  sessions: ReadonlyArray<{ ts: number; n: number }>;
  demo: boolean;
  reminder: { available: boolean; enabled: boolean; denied: boolean; state: OfferState };
  account: { available: boolean; state: OfferState };
  duel: { state: OfferState };
}

/** Welcher Hinweis auf diesem Ergebnis erscheint (Vorrang reminder > account > duel) oder null. */
export function pickNudge(i: NudgeInput): NudgeKind | null;

export function readOffer(kind: NudgeKind, s?: HintStorage | null): OfferState;
export function writeOffer(kind: NudgeKind, state: OfferState, s?: HintStorage | null): void;
```

**Gemeinsam:** `null`, wenn `demo`, `round.ranked`, `round.n === 0` oder heute schon ein Hinweis kam (`dayKey(max(lastAt aller drei)) === dayKey(now)`). „Runden“ = Sessions mit `n > 0`. „Tage“ = `distinctDays()` aus `src/features/review-prompt.ts`.

| Art | Wann | Obergrenze |
|---|---|---|
| `reminder` | `available && !enabled && !denied && !done`. Erstes Mal ab der **1. Runde**, zweites Mal frühestens **2 Tage** nach dem ersten | 2× |
| `account` | `available && !done`, letzte Anzeige ≥ **3 Tage** her, und entweder: Modus `daily` mit ≥ 2 Runden **oder** ≥ 3 Runden an ≥ 2 Tagen | 3× |
| `duel` | Modus nicht `duel`/`retry`/`review`/`warmup`, gute Runde (≥ 80 % richtig oder Bestwert), ≥ 2 Runden, letzte Anzeige ≥ **2 Tage** her | 4× in Folge ohne Teilen (Teilen setzt `shown` auf 0) |

Tests (`tests/v13-nudge.test.ts`): jede Zeile der Tabelle, der Vorrang, „einer pro Tag“, Mitternacht als Grenze, Demo/gewertet/leere Runde, kaputter Speicher (→ `NO_OFFER`).

### 0.2 Karte: `src/ui/nudge.ts`

```ts
export interface NudgeCardOptions {
  icon: IconName;
  title: string;
  text: string;
  primary: { label: string; icon?: IconName; onClick: (btn: HTMLButtonElement) => void };
  secondary?: { label: string; onClick: () => void };
  /** Zusatz unter dem Text (z. B. Zeitfeld der Erinnerung) */
  extra?: HTMLElement | null;
}
export interface NudgeCard { el: HTMLElement; /** Inhalt ersetzen (Erfolg, Fehler) */ settle(icon: IconName, title: string, text: string, action?: HTMLElement): void; close(): void }
export function nudgeCard(o: NudgeCardOptions): NudgeCard;
```

Aufbau wie `src/views/comeback-card.ts` (`section.card.nudge-card`, Kopf mit Icon und `h2`, Text, Aktionen). `close()` blendet kurz aus (ohne Animation bei `prefers-reduced-motion`) und entfernt die Karte. `settle()` meldet sich über `role="status"`. CSS in `public/css/views/nudge.css`.

### 0.3 Platz auf den Ergebnis-Bildschirmen: `src/features/nudge.ts`

```ts
/** Pakete melden ihre Karte an (einmal beim Start, wie addRewardHook). */
export function registerNudge(kind: NudgeKind, build: (round: NudgeRound) => NudgeCard | null): void;
/** Karte für dieses Ergebnis oder null; merkt die Anzeige (shown + 1, lastAt = jetzt). */
export function resultNudge(round: NudgeRound): HTMLElement | null;
/** Beim Start: Erinnerungs-Konfiguration vorladen, damit resultNudge synchron entscheiden kann. */
export function warmNudges(): void;
```

`resultNudge` baut `NudgeInput` aus Speicher und Plattform:

- `reminder.available`: `pushSupport() === 'ok'` und die beim Start vorgeladene `pushConfig()` hat `enabled`. Ist sie noch nicht geladen, gilt `false` (dann eben nächstes Mal).
- `reminder.enabled`: `isPushEnabled()`. `reminder.denied`: `notificationPermission() === 'denied'`.
- `account.available`: `accountEnabled()` und Status `signed-out` (nicht `loading`/`offline`/`disabled`) und Passkeys möglich (Web: `'PublicKeyCredential' in window`; App: immer).

Liefert die angemeldete Karte `null`, versucht `resultNudge` die nächste erlaubte Art nicht mehr: einer pro Ergebnis, Ende.

**Einbau** (je eine Zeile, Kommentar `// v13`), die Karte steht jeweils **direkt unter den Ergebnis-Segmenten** bzw. der Duell-Karte, vor Bestzeit und Erkenntnis. Sie muss auf 375×667 ohne Scrollen sichtbar beginnen:

| Datei | Bedingung |
|---|---|
| `src/views/train/result.ts` → `showResult` | nicht in `showRankedResult` |
| `src/views/chain.ts` | Ergebnis einer Kette |
| `src/views/case-play.ts` | Ergebnis eines Mini-Case |
| `src/views/parallel/result.ts` | Ergebnis |

Rennen bekommen keinen Hinweis. `warmNudges()` in `src/app.ts` direkt nach `startPush`, die Anmeldungen der Pakete stehen davor (sonst weiß `warmNudges` nicht, ob die Erinnerung in Frage kommt, und spart sich die Anfrage).

Umgesetzt dazu: `markNudgeDone(kind)` (angenommen, abgelehnt, anderswo erledigt), Arten ohne angemeldete Karte zählen bei der Auswahl nicht. Die Karte nutzt `kind: 'soft'` für ihre Aktion, „Nochmal“ im Dock bleibt der einzige primäre Button. In der Kette steht sie im Rückmelde-Sheet (umrandet statt Karte). Tests: `tests/v13-nudge-slot.test.ts`.

### 0.4 Konto-Sheet als eigenes Modul: `src/views/account-sheet.ts`

Aus `src/views/settings.ts` (Abschnitt „Konto (Passkey)“) unverändert verschieben: `SheetCtx`, `runBusy`, `avatar`, `passkeySub`, Namens-Editor, `showRecoveryCode`, `recoverForm`, `signedOutContent`, `signedInContent`, `openAccountSheet`. `settings.ts` importiert sie. `openAccountOnProfile()` bleibt (Einführung und Rundgang brauchen den Weg über das Profil).

Neu:

```ts
export type AccountReason = 'daily' | 'progress' | 'invite' | 'challenge';
export interface AccountSheetOptions {
  /** Kontext-Zeile über account.intro (nur abgemeldet) */
  reason?: AccountReason;
  /** Nach Anmeldung bzw. Registrierung – bei Registrierung erst, wenn der Wiederherstellungscode-Dialog zu ist */
  onSignedIn?: () => void;
}
export function openAccountSheet(o?: AccountSheetOptions): void;
```

- Der Name ist mit `settings.duelName` vorausgefüllt, wenn er 2–32 Zeichen hat.
- `showRecoveryCode(code, replaced, onClose?)` reicht `onClose` an `openModal` weiter.
- Aufrufer außerhalb des Profils importieren das Modul ganz normal. `scripts/bundle.ts` macht aus `import()` ohnehin statische Importe (Ausnahmen nur `vendor/auth`, `vendor/native`, `native-auth`); das Auth-Modul selbst lädt `features/account.ts` weiter erst bei Bedarf.

**Texte** (Namensraum `account`, Paket 0 legt alle an, damit K und F keine gemeinsame Datei ändern):

| Schlüssel | de | en |
|---|---|---|
| `reason.daily` | Danach spielst du direkt die gewertete Daily von heute. | Then you can play today's ranked Daily right away. |
| `reason.progress` | Dein bisheriger Fortschritt kommt mit. | Your progress so far comes with you. |
| `reason.invite` | Danach bist du direkt in der Gruppe. | You'll join the group right after. |
| `reason.challenge` | Danach geht's direkt zur Challenge. | You'll go straight to the challenge. |
| `introApp` | Ohne E-Mail, nur mit Face ID oder Touch ID. Für den Notfall bekommst du einen Wiederherstellungscode – bewahre ihn sicher auf. | No email, just Face ID or Touch ID. You'll get a recovery code for emergencies – keep it somewhere safe. |

`introApp` ersetzt in der iOS-App `account.intro` („Passkey“ ist für die meisten ein Fachwort). Die Website behält `account.intro`.

**Tests:** `tests/v13-account-sheet.test.ts` für den Vorschlag des Namens (Regel als DOM-freie Funktion `suggestAccountName(duelName)`). Die bestehenden Konto-Tests bleiben unverändert grün.

### 0.5 Texte und Anmeldung der Pakete

- Namensraum `nudge`: `src/i18n/locales/{de,en}/nudge.ts` führt drei Dateien zusammen, die Paket 0 **leer** anlegt (`nudge-reminder.ts`, `nudge-account.ts`, `nudge-friends.ts` → Schlüssel `reminder`, `account`, `friends`). E, K und F füllen nur ihre eigene Datei. Eintrag `nudge` in beiden i18n-Indizes.
- `src/app.ts` bekommt drei auskommentierte Zeilen vor `warmNudges()`, die E, K und F jeweils einkommentieren: `registerReminderNudge()`, `registerAccountNudge()`, `registerFriendsNudge()` (Kommentar `// v13 E|K|F`).

---

## 3. Paket E – Erinnerung nach der ersten Runde (Punkt 1)

**Dateien:** `src/core/reminder-offer.ts`, `src/features/reminder-nudge.ts`, `src/i18n/locales/{de,en}/nudge-reminder.ts` (siehe 0.5), `src/views/settings-reminders.ts` (nur `timeControl` exportieren), Anmeldung in `src/app.ts`.

### Uhrzeit-Vorschlag (`src/core/reminder-offer.ts`)

```ts
/** Minuten nach Mitternacht → Vorschlag: auf 15 min gerundet; vor 07:00 oder nach 21:30 → 18:00 (DEFAULT_REMINDER_PREFS.dailyAt). */
export function suggestReminderTime(minutesOfDay: number): number;
```

Grund: Wer um 7:40 in der Bahn übt, soll morgen um 7:45 erinnert werden, nicht um 18 Uhr. Der Aufrufer rechnet `startedAt` in lokale Minuten um. Tests: 7:40 → 7:45, 7:37 → 7:30, 6:59 → 18:00, 21:30 → 21:30, 21:31 → 18:00, 23:59, 0.

### Karte

| | de | en |
|---|---|---|
| Titel | Morgen wieder? | Same time tomorrow? |
| Text | Ein paar Minuten am Tag reichen. Soll ich dich täglich um {time} erinnern? Wenn du dein Ziel schon geschafft hast, bleibt es still. | A few minutes a day is enough. Want a daily reminder at {time}? If you've already hit your goal, it stays quiet. |
| Primär | Erinnere mich | Remind me |
| Link unter dem Text | Andere Uhrzeit | Different time |
| Sekundär | Nein danke | No thanks |

„Andere Uhrzeit“ blendet das Zeitfeld aus `settings-reminders.ts` (`timeControl`) in der Karte ein, der Text folgt der Auswahl. „Nein danke“ → `done: true`, Karte schließt.

### Ablauf beim Tipp auf „Erinnere mich“

1. Knopf busy. `enablePush()` – erst jetzt kommt der Systemdialog.
2. **Danach** `setPushPrefs({ ...getPushPrefs(), daily: true, dailyAt })`. Die Reihenfolge ist wichtig: Auf der Website speichert `setPushPrefs` nichts, solange es kein lokales Abo gibt (`readLocal()` ist dann `null`). Nach dem Abo schickt es die Uhrzeit an den Server. In der App plant es neu.
3. Ergebnis:

| `enablePush()` | Karte (`settle`) | Merker |
|---|---|---|
| `ok` | ✓ „Erinnerung an · täglich {time}“ – „Ändern unter Profil → Erinnerungen“ (Link `#/profil/erinnerungen`) | `done` |
| `denied` | „Mitteilungen sind aus“ – App: „Du kannst sie in den iPhone-Einstellungen unter Mitteilungen → Mental Math erlauben.“ Web: „Du kannst sie in den Website-Einstellungen deines Browsers erlauben.“ | `done` |
| `unsupported`, `unavailable`, `error` | „Das hat nicht geklappt. Versuch es später unter Profil → Erinnerungen.“ | nur gezählt |

### Prüfen

- Unit-Tests wie oben, dazu die `reminder`-Zeilen aus `tests/v13-nudge.test.ts` (Paket 0).
- Playwright (frisches Profil): `#/train/mult.2x1?n=5` spielen → Karte sichtbar ohne Scrollen auf 375×667 und 390×844. „Nein danke“ → nach der 2. Runde keine Erinnerungs-Karte. Mit `context.grantPermissions(['notifications'])` den Web-Weg bis „Erinnerung an“ (Server-Antwort per `page.route` stubben). Uhrzeit ändern → Text folgt.
- TestFlight (Paket I): Systemdialog kommt erst nach dem Tipp, Erinnerung kommt zur gewählten Zeit, an Tagen mit erreichtem Ziel nicht.

---

## 4. Paket K – Konto im richtigen Moment (Punkt 2)

**Dateien:** `src/features/account-nudge.ts`, `src/i18n/locales/{de,en}/nudge-account.ts`, Anmeldung in `src/app.ts`.

Zwei Momente, beide aus `pickNudge` (Paket 0). Die Karte wählt den Text selbst: **K1**, wenn die Runde eine ungewertete Daily war, sonst **K2**.

### K1 – nach der ungewerteten Daily

| | de | en |
|---|---|---|
| Titel | Heute noch in die Rangliste? | Make today's Daily count? |
| Text | Mit Konto zählt die Daily: alle bekommen dieselben 15 Aufgaben, jede Person hat einen Versuch. Die gewertete Daily von heute hast du noch frei. | With an account the Daily counts: everyone gets the same 15 tasks, one attempt each. You haven't used today's ranked attempt yet. |
| Primär | Konto anlegen | Create account |
| Sekundär | Später | Later |

`openAccountSheet({ reason: 'daily', onSignedIn })`. `onSignedIn` → Toast mit Aktion „Gewertete Daily spielen“ → `#/challenge/${dailyId(challengeDay(now))}`. Die gewertete Daily hat eigene Aufgaben (Server-Seed), die ungewertete zählt nicht als Versuch – der Hinweis ist also ehrlich.

### K2 – nach ≥ 3 Runden an ≥ 2 Tagen

| | de | en |
|---|---|---|
| Titel | Nimm deinen Fortschritt mit | Take your progress with you |
| Text (App) | Mit einem Konto sind Serie, Liga und Statistik auch auf dem iPad oder einem neuen iPhone da – und du kannst in der Rangliste mitspielen. Ohne E-Mail, nur mit Face ID. | With an account your streak, league and stats are on your iPad or a new iPhone too – and you can join the leaderboard. No email, just Face ID. |
| Text (Web) | … Ohne E-Mail, nur mit einem Passkey (Fingerabdruck oder Gesicht). | … No email, just a passkey (fingerprint or face). |
| Primär | Konto anlegen | Create account |
| Sekundär | Später | Later |

`openAccountSheet({ reason: 'progress' })`. Danach der bestehende Toast „Konto angelegt“ und der Wiederherstellungscode.

### Verhalten

- Sobald das Konto angelegt oder angemeldet ist, `done: true` (auch wenn die Anmeldung woanders passiert: beim Bauen der Karte prüfen).
- Abbruch im Passkey-Dialog (`cancelled`) zählt nur als gezeigt, kein Fehlertext.
- Die Karte bleibt nach dem Schließen des Sheets ohne Anmeldung stehen (man kann es noch einmal versuchen).

### Prüfen

- Playwright: 3 Runden an 2 Tagen säen (`page.evaluate` mit Sessions an zwei Tagen), eine Runde spielen → K2. Neues Profil mit einer Runde, dann `#/train/daily` → K1. Sheet öffnet **auf dem Ergebnis** (kein Routenwechsel), Name vorausgefüllt, wenn `duelName` gesetzt ist. „Später“ → am selben und am nächsten Tag keine Konto-Karte.
- Registrierung selbst auf der `develop`-Vorschau mit echtem Passkey (Headless kann keinen Passkey beim Server anlegen).

---

## 5. Paket F – Freunde (Punkt 4)

**Dateien:** `src/core/deep-link.ts` (neu), `src/core/duel-link.ts`, `src/features/duel.ts`, `src/features/friends-nudge.ts` (neu), `src/views/compete.ts`, `src/views/challenge.ts`, `src/views/race/*.ts` (nur die Zweige „abgemeldet“), `src/views/train/result.ts` (nur `showRankedResult`), `src/router.ts` (Challenge-Route), `src/platform/native.ts`, `src/platform/index.ts`, `src/app.ts` (Start), `src/i18n/locales/{de,en}/nudge-friends.ts`, `compete.ts`, `duel.ts`; zusätzlich **ausnahmsweise** `ios/App/App/App.entitlements`, `scripts/copy-static.ts`, `tests/build-config.test.ts` und die Entitlement-Prüfung in `.github/workflows/ios.yml`.

### F1 – Neuling öffnet einen Link

`src/core/deep-link.ts`:

```ts
/** Einladungs- und Herausforderungs-Links: Duell, Gruppen-Beitritt, Challenge, Gruppen-Rennen. */
export function isInviteRoute(hash: string): boolean; // '#/duell?d=…', '#/wettbewerbe?join=…', '#/challenge/<id>', '#/rennen/<id>'
/** Tab-Startseiten, auf denen eine aufgeschobene Begrüßung erscheinen darf. */
export function isTabStart(hash: string): boolean;   // '#/', '', '#/lernen', '#/erfolge', '#/wettbewerbe' (ohne Query)
```

`src/app.ts`: Ist `firstRun` und `isInviteRoute(location.hash)`, wird die Begrüßung **aufgeschoben** statt gezeigt. Sie erscheint beim ersten Zeichnen einer Tab-Startseite in dieser Sitzung (gleiche Stelle wie `maybeShowNavHint` in `src/router.ts`, mit eigenem Aufruf), wie dort nie über einem offenen Dialog, Sheet oder Toast – sonst beim nächsten Zeichnen. Auf der Website am iPhone/iPad kommt dort stattdessen das App-Angebot (`armAppOffer` mit `firstRun: false`, die App bringt ihre eigene Einführung mit). Tests: `tests/v13-deep-link.test.ts`.

### F2 – Anmelden, ohne den Link zu verlieren

Auf Wettkampf, Challenge und Gruppen-Rennen ersetzt `openAccountSheet({ reason })` (dynamisch importiert) den Sprung ins Profil. Die Seiten zeichnen sich bei `onAccountChange` schon neu, und `rerender()` behält den Hash. Danach läuft also der angemeldete Weg mit demselben Link weiter: `?join=CODE` öffnet `needName(() => joinSheet(code))`, die Challenge lädt.

Eigene Karte, wenn abgemeldet und `?join=` gesetzt:

| | de | en |
|---|---|---|
| Titel | Du bist eingeladen | You're invited |
| Text | Mit dem Code {code} trittst du einer Gruppe bei – mit Ranglisten, Wettbewerben und Raketen-Rennen. Dafür brauchst du ein Konto: in Sekunden, ohne E-Mail. | The code {code} lets you join a group – with leaderboards, competitions and rocket races. You need an account for that: takes seconds, no email. |
| Primär | Konto anlegen und beitreten | Create account and join |
| Link | Ich habe schon ein Konto | I already have an account |

Beide öffnen dasselbe Sheet (`reason: 'invite'`; Anmelden steht dort schon). Challenge: `reason: 'challenge'`, der Knopf „Ungewertet üben“ bleibt.

### F3 – Herausfordern nach guten Runden (Hinweis `duel`)

Die Karte wählt den Text nach dem Modus:

**Ungewertete Daily** – braucht keine neue Runde, weil die Daily für alle dieselben Aufgaben hat:

| | de | en |
|---|---|---|
| Titel | Wer schafft die Daily besser? | Who does better on the Daily? |
| Text | Schick die 15 Aufgaben von heute mit deinem Ergebnis ({correct}/{n} in {time}). Deine Freunde brauchen kein Konto. | Send today's 15 tasks with your score ({correct}/{n} in {time}). Your friends don't need an account. |
| Primär | Freund herausfordern | Challenge a friend |

→ `openDuelShare({ kind: 'daily', day, cat: 'all', n: 15, lvl: 2 }, mine)`. Der Dock-Knopf bleibt.

**Training, Kette, Case, Parallel** – die Runde war adaptiv und ist nicht wiederholbar, deshalb legt man eine neue vor:

| | de | en |
|---|---|---|
| Titel | Starke Runde! | Great round! |
| Text | Fordere einen Freund heraus: 10 Aufgaben aus {cat}. Du legst vor, dann geht der Link raus – ohne Konto. | Challenge a friend: 10 tasks from {cat}. You go first, then send the link – no account needed. |
| Primär | Herausforderung starten | Start challenge |

→ `startNewDuel(duelCategoryFor(mode))`. Neu in `src/core/duel-link.ts`: `duelCategoryFor(mode): CategoryId | 'all'` (Kategorie direkt, Subtyp → seine Kategorie, sonst `'all'`; versteckte Kategorien → `'all'`).

`openDuelShare` setzt nach erfolgreichem Teilen (`shareText` ≠ `cancelled`) den `duel`-Merker auf `shown: 0`.

### F4 – Gewertete Daily teilen mit spielbarem Link

In `showRankedResult` teilt „Teilen“ nicht mehr die Startseite, sondern die Challenge mit dem eigenen Ergebnis:

```
{publicUrl}#/challenge/{id}?from={name}&c={correct}&n={n}&t={ms}
```

- Name: `duelName`, sonst der Kontoname, beide durch `cleanDuelName`.
- `src/core/duel-link.ts`: `parseChallengeFrom(q: URLSearchParams): DuelOpponent | null` mit denselben Regeln wie `decodeDuel` (Name bereinigt, `c ≤ n ≤ 50`, `0 ≤ t ≤ 3 600 000`, sonst `null`). Der Link ist untrusted, er wird nur als Text angezeigt.
- Route `challenge` bekommt `from: DuelOpponent | null` (`src/router.ts`).
- `src/views/challenge.ts`: Mit `from` steht über allem (angemeldet vor dem eigenen Versuch und abgemeldet) eine Karte „{name}: {c}/{n} in {time} – schaffst du mehr?“. Ist die Challenge schon vorbei: „Diese Daily ist vorbei“ und der Knopf „Heutige Daily spielen“ (falls es ihn noch nicht gibt).
- Text `compete.shareChallenge`: „{name} hat die Daily von heute mit {correct}/{n} in {time} geschafft{rank}. Schaffst du mehr?\n{url}“ / „{name} scored {correct}/{n} in {time} on today's Daily{rank}. Can you beat it?\n{url}“.

Ein Vergleich „du gegen {name}“ auf dem eigenen Ergebnis ist **nicht** Teil von v13.

### F5 – Universal Links (Links öffnen die App)

1. `ios/App/App/App.entitlements`: zusätzlich `applinks:mental-math.elias-steffen.de`.
2. `scripts/copy-static.ts` → `appleAppSiteAssociation()` ergänzt:

   ```json
   "applinks": { "details": [{ "appIDs": ["<TEAM>.<BUNDLE>"], "components": [
     { "/": "/", "#": "/duell*" },
     { "/": "/", "#": "/wettbewerbe?join=*" },
     { "/": "/", "#": "/challenge/*" },
     { "/": "/", "#": "/rennen/*" }
   ] }] }
   ```

   Nur Einladungen öffnen die App. Die Startseite und alles andere bleiben im Browser, sonst kann man die Website auf dem iPhone nicht mehr öffnen. `tests/build-config.test.ts` anpassen.
3. `src/platform/native.ts`: `App.addListener('appUrlOpen', …)` und beim Kaltstart `App.getLaunchUrl()`. Beides geht über eine Funktion, die nur den eigenen Host und `isInviteRoute(hash)` zulässt und dann `location.hash` setzt. Beim Kaltstart muss der Link vor der Entscheidung über die Begrüßung bekannt sein: `src/platform/index.ts` bekommt `launchRoute(): Promise<string | null>` (App: höchstens 300 ms warten, Web: `null`), und `src/app.ts` wartet darauf vor `startRouter`.
4. `.github/workflows/ios.yml`: Die Entitlement-Prüfung vor dem Upload verlangt zusätzlich `applinks:`.
5. **Reihenfolge:** Apple lädt die AASA-Datei über sein CDN beim Installieren oder Aktualisieren. Die neue Datei muss also live sein, **bevor** jemand den TestFlight-Build testet. Für die alte App ist sie harmlos. Die Website-Änderung deshalb vorziehen: im nächsten regulären Release oder per Notfall-Deploy. Prüfen mit `curl https://app-site-association.cdn-apple.com/a/v1/mental-math.elias-steffen.de`.
6. Grenzen (in die Release Notes für Tester): Universal Links greifen beim Tippen in Nachrichten, WhatsApp, Mail usw., nicht beim Tippen in Safari auf derselben Domain und nicht beim Eintippen der Adresse.

### F6 – entfällt

Die Kampagnenlinks zum App Store (anonyme Download-Zahlen je Quelle) sind gestrichen (Entscheidung 2026-12-03). Sie lassen sich später unabhängig nachrüsten, wenn die Zahlen gebraucht werden.

### Prüfen

- Unit-Tests: `isInviteRoute`, `isTabStart`, `duelCategoryFor`, `parseChallengeFrom` (gültig, zu lang, Steuerzeichen, `c > n`, negative Zeit), AASA.
- Playwright:
  - frisches Profil öffnet `#/duell?d=…` → keine Begrüßung, Duell spielbar; „Fertig“ → Startseite → Begrüßung.
  - Abgemeldet `#/wettbewerbe?join=ABC123` → Einladungs-Karte, Sheet öffnet ohne Routenwechsel, der Hash behält `join`.
  - `#/challenge/daily-2026-12-02?from=Anna&c=13&n=15&t=161000` → Karte mit Ergebnis. Mit `from=%E2%80%AE…` → bereinigt.
  - Gute Trainingsrunde → Karte „Starke Runde!“ → startet `#/train/duel` mit der Kategorie.
- TestFlight: Link aus Nachrichten öffnet die App beim Kaltstart und aus dem Hintergrund, Duell und Beitritt laufen durch.

---

## 6. Paket I – Integration und Release 2.5.0

1. E, K, F nacheinander auf den Stand mit 0 mergen. Danach `typecheck`, `test`, `build` und die Playwright-Szenarien aller Pakete zusammen. Gezielt prüfen: Nie zwei Hinweise auf einem Ergebnis, und am Tag nach einem Hinweis kommt der nächste erst nach den Pausen.
2. `package.json` → 2.5.0, Release Notes in `src/releases.ts`, `npm run changelog`. Vorschlag für die Notes:
   - „Erinnerung nach deiner ersten Runde – zur Uhrzeit, zu der du übst“
   - „Fordere Freunde nach starken Runden heraus, teile die gewertete Daily mit deinem Ergebnis“
   - „Einladungen öffnen direkt die App“
   - „Konto direkt dort anlegen, wo du es brauchst – Einladungen bleiben erhalten“
3. AASA-Änderung live (F5 Schritt 5), dann TestFlight-Build. Prüfen auf iPhone **und** iPad: alle TestFlight-Punkte aus E, K, F.
4. Release-PR `develop` → `release` wie im README. App-Store-Text „Neu in dieser Version“ aus den Release Notes.

## 7. Erfolg prüfen (2–3 Wochen nach Release, ohne Tracking)

| Frage | Quelle | Heute |
|---|---|---|
| Kommen Spieler wieder? | App Store Connect → App Analytics → Retention (Tag 1, Tag 7), Sitzungen pro aktivem Gerät | – |
| Legen mehr ein Konto an – und bleiben? | Supabase: Konten je Woche ÷ Downloads; Anteil Konten mit ≥ 1 Runde nach der Anlage | 4 / 28; 4 von 9 |
| Funktioniert das Einladen? | Supabase: Mitglieder je Gruppe, Gruppen-Rennen; Duell-Runden (`mode = 'duel'`) | 2; 0; 1 |

Abfrage für die zweite Zeile:

```sql
select date_trunc('week', u.created_at) as woche, count(*) as konten,
  count(*) filter (where exists (select 1 from public.training_sessions s where s.user_id = u.id and s.created_at > u.created_at)) as mit_runde_danach
from public.users u group by 1 order by 1;
```

## 8. Entscheidungen des Product Owners (2026-12-03)

1. **Uhrzeit der Erinnerung:** die Uhrzeit der ersten Runde (auf 15 min gerundet, nachts 18:00) – wie in Paket E.
2. **Konto-Hinweis auch auf der Website:** ja, mit Passkey-Text statt Face ID – wie in Paket K.
3. **Kampagnenlinks (F6):** gestrichen. Eine Belohnung fürs Werben wurde erwogen und ebenfalls verworfen.
4. **Universal Links (F5):** kommen mit in 2.5.0; der neue App-Store-Build mit Review gehört ohnehin zum Release.
