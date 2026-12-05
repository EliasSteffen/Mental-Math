# Plan iOS-Extras – Links in die App, Schnellaktionen, Knöpfe an Erinnerungen, App-Icons

Stand: 2026-12-03 · Basis: `develop` @ `4a62d20` (2.4.0) · nativer Teil im Store-Release **2.5.0** (zusammen mit [PLAN-v13-fundament.md](PLAN-v13-fundament.md)), Web-Teile danach per Live-Update

Wunsch des Product Owners (2026-12-03): die „kleinen iOS-Gewinne“ – Duell- und Renn-Links öffnen die App, Schnellaktionen am App-Icon, Knöpfe an Erinnerungen, alternative App-Icons als Shop-Belohnung.

## 0. Grundidee: ein natives Release, Inhalte aus dem Web-Code
Native Änderungen (Entitlements, Info.plist, Swift, Assets) brauchen ein Store-Release. Live-Updates liefern nur Web-Code und dürfen nur native Fähigkeiten nutzen, die das installierte Binary hat (`ios/native-version.json`, `npm run native:stamp`, `scripts/native-fingerprint.ts`). Darum:
- **Ein** natives Paket (N) bringt alle Fähigkeiten in 2.5.0 – zusammen mit `PrivacyInfo.xcprivacy` aus v13.
- **Was** gezeigt wird (welche Schnellaktionen, welche Icons im Shop), steuert danach der Web-Code. v14 und v15 brauchen dafür kein weiteres Store-Release.
- Web-Code prüft vor jeder Nutzung, ob das Binary die Fähigkeit hat (`Capacitor.isPluginAvailable('Shortcuts')` usw.) – ältere Binaries mit neuem Live-Update dürfen nicht brechen.
- Ausnahme: **App-Icons müssen im Binary liegen.** Der Icon-Satz für den Shop **und** für die Saison-Belohnungen aus v15 wird deshalb jetzt festgelegt (§4).

| Paket | Inhalt | Modell | Phase |
|---|---|---|---|
| **U** | Universal Links: AASA `applinks`, Entitlement, `appUrlOpen`, Smart App Banner im Web | sonnet | 1 |
| **Q** | Schnellaktionen: Plugin `Shortcuts` (dynamische Einträge), Scene-Handling, Einträge aus dem Web-Code | sonnet | 1 |
| **A** | Knöpfe an Erinnerungen: Aktionstypen (Web-Code), „Später“ nativ | sonnet | 1 |
| **I** | App-Icons: Assets, Plugin `AppIcon`, Shop-Art `icon`, Auswahl im Profil | sonnet | 1 (Shop-Teil nach v14) |
| **N** | Native Integration: Plugins registrieren, ein Store-Build, `native:stamp`, Entitlement-Prüfung in `ios.yml`, gestaffelte Veröffentlichung | Hauptsession | 2 |

Leitplanken wie PLAN-v11 §1, mit diesen Abweichungen: `ios/` ist hier erlaubt; Tests `tests/ios-*.test.ts`; i18n `common`, `settings`, `shop`; Ports U 5251, Q 5252, A 5253, I 5254. Plugins nach dem Muster `AppStorePlugin.swift` (Registrierung in `MainViewController.capacitorDidLoad()`, JS über lazy `registerPlugin` in `src/platform/native.ts`); im Web ist jede Funktion ein No-op. Q, A und I berühren `MainViewController.swift`/`SceneDelegate.swift` – Konflikte löst N als Vereinigung.

---

## 1. Paket U – Duell- und Renn-Links öffnen die App

**Ausgangslage**: Links sind `https://mental-math.elias-steffen.de/#/duell?d=…` (`src/features/duel.ts:48`), `#/rennen/<id>`, `#/rennen/<id>/live`, `#/wettbewerbe?join=<code>`. Die AASA entsteht in `scripts/copy-static.ts:56-72` nur mit `webcredentials` (nur Production-Builds, `APPLE_TEAM_ID`); `App.entitlements` kennt nur `webcredentials:`; es gibt keinen `appUrlOpen`-Lauscher. Folge: Ein Link aus WhatsApp öffnet Safari, auch wenn die App installiert ist.

**Umsetzung**
- AASA um `applinks` ergänzen – nur diese Fragmente, normale Website-Aufrufe bleiben im Browser:
  ```json
  "applinks": { "details": [ { "appIDs": ["<TEAM>.de.eliassteffen.mentalmath"], "components": [
    { "/": "/", "#": "/duell*" },
    { "/": "/", "#": "/rennen/*" },
    { "/": "/", "#": "/wettbewerbe?join=*" },
    { "/": "/", "#": "/saison*" }
  ] } ] }
  ```
  `/.well-known/apple-app-site-association` mit `Content-Type: application/json` ausliefern (`public/_headers`).
- Entitlement `applinks:mental-math.elias-steffen.de`. `ios.yml` prüft zusätzlich zu `webcredentials:` auch `applinks:`.
- `src/core/app-link.ts` (DOM-frei): `routeFromUrl(url): string | null` – nur `https`, nur der eigene Host, gibt die Hash-Route zurück; alles andere `null`. In `src/platform/native.ts`: `App.addListener('appUrlOpen', …)` und beim Start `App.getLaunchUrl()` → `openRoute()`.
- **Smart App Banner** (nur Web-Build, nicht in der App): `<meta name="apple-itunes-app" content="app-id=<App-Store-ID>, app-argument=<aktuelle URL>">` → Safari zeigt „Öffnen“ bzw. „Laden“. App-Store-ID als Build-Variable.
- Tests `tests/ios-app-link.test.ts`: Zuordnung aller Link-Arten, fremde Hosts/Schemata abgelehnt, AASA-Erzeugung (mit und ohne `APPLE_TEAM_ID`).

**Bekannte Grenzen** (in den README-Abschnitt): Ein Link, der in Safari **auf derselben Domain** angetippt wird, öffnet die App nicht (iOS-Regel). Apple lädt die AASA über sein CDN – Änderungen wirken verzögert. Vorschau-Builds haben keine AASA. Prüfen: Link in Notizen oder Nachrichten antippen → die App öffnet das Duell.

## 2. Paket Q – Schnellaktionen am App-Icon

- Plugin `ShortcutsPlugin.swift`: `setItems({ items: [{ id, title, subtitle?, symbol }] })` → `UIApplication.shared.shortcutItems` (höchstens 4, Icon über `UIApplicationShortcutIcon(systemImageName:)`, Route in `userInfo`).
- `SceneDelegate.swift`: `windowScene(_:performActionFor:completionHandler:)` und beim Kaltstart `connectionOptions.shortcutItem` → Plugin meldet `open { route }` an den Web-Code (`retainUntilConsumed`, damit nichts verloren geht, solange der Web-Code noch lädt).
- Web-Code `src/features/kurzbefehle.ts` setzt die Einträge beim Start und bei `pause` (sprachabhängig, mit aktuellen Zahlen):
  1. **Empfohlene Runde** → Route des Heute-Hero (`src/views/home-data.ts`), Untertitel z. B. „ca. 4 min · Prozente“.
  2. **Wiederholen** → `#/train/review`, nur wenn fällig, Untertitel „7 Aufgaben fällig“.
  3. **Raketen-Rennen** → `#/rennen`; ab v15 ersetzt durch **Ranked-Match** → `#/saison/suche`.
  4. **Lernen** → zuletzt geöffnetes Thema.
- Runden aus einer Schnellaktion zählen mit `src=shortcut` (v13-Katalog).
- Tests `tests/ios-kurzbefehle.test.ts`: Auswahl und Reihenfolge der Einträge je Zustand (neu, Wiederholung fällig, nicht fällig), Sprachwechsel, kein Aufruf ohne Plugin.

## 3. Paket A – Knöpfe an Erinnerungen

**Ausgangslage**: Einmal-Benachrichtigungen 14 Tage im Voraus, IDs `1000+i`, Inhalt mit `extra.url` (`src/platform/native-reminders.ts:107-112`); Antippen → `openRoute`. Keine Aktionstypen.

- Web-Code (kein natives Release nötig – die Funktion steckt schon im LocalNotifications-Plugin): beim Start und bei Sprachwechsel `registerActionTypes({ types: [{ id: 'reminder', actions: [{ id: 'start', title: 'Runde starten', foreground: true }, { id: 'later', title: 'In 1 Stunde' }] }] })`; jede geplante Erinnerung bekommt `actionTypeId: 'reminder'`.
- `start` → öffnet die **empfohlene Runde direkt** (nicht Heute). Normales Antippen bleibt wie bisher.
- `later` → **nativ**: dieselbe Benachrichtigung in 60 min erneut (ID 998). Nicht im Web-Code, weil iOS die App dafür nur kurz im Hintergrund weckt und der Web-Code dann nicht verlässlich läuft. Umsetzung im nativen Paket: Capacitor setzt den `UNUserNotificationCenter`-Delegate über seinen `NotificationRouter`; ein Vorschalter erledigt `later` selbst und reicht alles andere weiter. Geht das nicht sauber → `later` weglassen, `start` bleibt.
- Web-Push (`src/sw.ts:138-147`): `actions: [{ action: 'start', title }]` und `notificationclick` mit `event.action === 'start'` (wirkt auf Android/Desktop; iOS-Web-Push zeigt keine Aktionen).
- Tests `tests/ios-erinnerung-knoepfe.test.ts`: Aktionstypen je Sprache, jede Erinnerung hat `actionTypeId`, Route für `start`, Web-Push-Aktionen.

## 4. Paket I – Alternative App-Icons

- **Icon-Satz** (vom PO bzw. Design, je 1024×1024, optional Varianten für dunkel/getönt ab iOS 18) – blockiert Paket N:
  | Name | Erhältlich | Preis |
  |---|---|---|
  | `gold` | Shop | 50.000 XP |
  | `diamond` | Shop | 120.000 XP |
  | `neon` | Shop | 40.000 XP |
  | `night` | Shop | 40.000 XP |
  | `season` | Belohnung v15: höchste Saisonstufe Gold oder besser | – |
  | `champion` | Belohnung v15: Top 10 einer Saison | – |
- Xcode: Icon-Sets `AppIcon-Gold` … in `Assets.xcassets`, Build-Einstellung „Include all app icon assets“ bzw. `ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES`.
- Plugin `AppIconPlugin.swift`: `get() → { name: string | null, supported: boolean }`, `set({ name: string | null })` → `setAlternateIconName` (iOS zeigt dabei einen Systemhinweis – nicht vermeidbar).
- Shop (`src/core/shop.ts`): neue Art `icon`; die Belohnungs-Icons mit `price: null` (wie `frame:chest`). Im Web/PWA ausgeblendet (dort kann man das Icon nicht wechseln). Käufe synchronisieren wie bisher (`settings.purchases`); welches Icon aktiv ist, ist geräte-lokal (`DEVICE_LOCAL_SETTINGS`).
- Profil → Darstellung → Zeile „App-Icon“ (nur eigene Icons + Standard). Nach dem Kauf „Jetzt verwenden?“.
- Abstimmung mit v14: Der Shop bleibt sichtbar (PO-Entscheidung), Icons sind dort die neue Hauptware.
- Tests `tests/ios-app-icon.test.ts`: Shop-Regeln (kaufbar, Belohnung nicht kaufbar), Besitz, Web blendet aus, geräte-lokale Einstellung.

## 5. Paket N – Native Integration (Hauptsession)
1. U, Q, A, I mergen; Plugins in `MainViewController.capacitorDidLoad()` registrieren; Entitlement, Assets, `PrivacyInfo.xcprivacy` (v13) prüfen.
2. `package.json` auf 2.5.0, dann `npm run native:stamp` (minNative 2.5.0); `tests/live-update.test.ts` grün.
3. TestFlight: Link aus Nachrichten öffnet Duell und Rennen; alle vier Schnellaktionen (kalt und warm gestartet); `start` und `later` an einer Test-Erinnerung (Profil → Erinnerungen → Test); Icon kaufen und wechseln; altes Binary + neues Live-Update stürzt nicht ab (Plugins fehlen → Funktionen unsichtbar).
4. App Store Connect: **gestaffelte Veröffentlichung** (7 Tage) für 2.5.0 einschalten; bei Auffälligkeiten in den Fehlerberichten (v13 F) pausieren.

## 6. Was der PO einmalig tun muss
- Icon-Grafiken liefern (§4) – vor Paket N.
- App-Store-ID für das Smart App Banner nennen.
- Nach dem Release: einen Duell-Link über WhatsApp an sich selbst schicken und antippen (Apple-CDN kann einige Zeit brauchen).
