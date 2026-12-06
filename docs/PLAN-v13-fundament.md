# Plan v13 – Fundament: messen, Fehler sehen, Bildschirme prüfen

Stand: 2026-12-03 · Basis: `develop` @ `4a62d20` (2.4.0) · Ziel-Version **2.5.0**

Reihenfolge der neuen Pläne: **v13 Fundament** → v14 Fokus ([PLAN-v14-fokus.md](PLAN-v14-fokus.md)) → v15 Saison ([PLAN-v15-saison.md](PLAN-v15-saison.md)). Der native Teil aus [PLAN-ios-extras.md](PLAN-ios-extras.md) geht mit 2.5.0 in den Store.

Wunsch des Product Owners (2026-12-03): anonyme Nutzungsstatistik, Fehlerberichte, die ankommen, und Screenshot-Tests. Entscheidungen: Statistik über das **vorhandene Umami des PO** (selbst betrieben auf Vercel; die Adresse steht nur in den Pages-Variablen, nicht im Repo), kein eigenes Events-SQL. v13 kommt zuerst, weil v14 Funktionen ausblendet („erst ausblenden, später löschen“) – dafür braucht es **vorher** 3–4 Wochen Nutzungsdaten, und die Screenshot-Tests sind das Sicherheitsnetz für den Umbau.

| Paket | Inhalt | Modell | Phase |
|---|---|---|---|
| **M** | Nutzungsstatistik: Ereigniskatalog, Client-Modul mit Puffer, Weiterleitung `/api/n` → Umami, Abschalter, Datenschutztexte | sonnet | 1 |
| **F** | Fehlerberichte: globale Handler, Router/Boot, Fingerabdruck und Drosselung, Versand als Umami-Ereignis `error` über den Transport aus M | sonnet | 1 (gegen §2.3, Merge nach M) |
| **S** | Screenshot-Tests: Playwright-Suite, feste Daten und Uhr, Referenzbilder aus Docker, CI-Job, Rohbilder für den App Store | sonnet | 1 |

Leitplanken wie PLAN-v11 §1 (verbindlich), mit diesen Abweichungen: i18n nur `settings` (M/F: Abschalter und Hinweis), S ohne Texte; Tests `tests/v13-*.test.ts`; Ports M 5231, F 5232, S 5233. Zusätzlich erlaubt: **M** `server/nutzung.ts`, `functions/api/n/[[path]].ts`, `scripts/pages.ts` (Datenschutz), `ios/App/App/PrivacyInfo.xcprivacy`, README-Abschnitt; **S** `package.json` (devDependencies und Skripte, nicht die Version), `tests/visual/`, `.github/workflows/visual.yml`, `marketing/app-store/raw/`.

**Dateinamen gegen Inhaltsblocker**: `tests/blocker-safe-paths.test.ts` gilt – ein geblocktes Modul lässt den ganzen Modulgraph scheitern. Keine Module oder Pfade mit `analytics`, `track`, `tracking`, `stats`, `metrics`, `beacon`, `collect`, `event`, `insights`, `umami`. Vorgabe: `src/core/nutzung.ts`, `src/features/nutzung.ts`, `src/features/fehlerbericht.ts`, Endpunkt **`/api/n`**.

---

## 1. Paket M – Nutzungsstatistik über Umami

### 1.1 Grundsätze
- **Kein Umami-Skript im Client** (Blocker, CSP, volle Kontrolle über die Daten). Ein eigenes kleines Modul sendet gebündelt an `POST /api/n` (eigene Domain, Web und iOS über `apiUrl()`); die Pages Function prüft und reicht an Umami `POST <UMAMI_URL>/api/send` weiter. Die CSP bleibt unverändert (`'self'`), die Umami-Adresse erscheint nirgends im Client.
- **Keine Kennung für die Statistik**: keine Konto-ID, nicht `getDeviceId()` (bleibt Sync-Sache), keine Inhalte (keine Antworten, Namen, Gruppencodes, Duell-Links). Routen nur als Name ohne Parameter (`#/rennen/<id>/live` → `/rennen/live`).
- Umami bildet Sitzungen aus IP + User-Agent (+ Salz) und speichert laut Umami keine IP. Damit hinter der Weiterleitung nicht alle Nutzer eine Sitzung sind, reicht die Function **`CF-Connecting-IP` als `X-Client-IP`** und den **User-Agent** des Clients durch; im Vercel-Projekt des Umami die Umgebungsvariable `CLIENT_IP_HEADER=x-client-ip` setzen und neu deployen (PO, einmalig). Die Function speichert nichts.
- **Umami läuft auf Vercel**: jedes weitergereichte Ereignis ist ein Funktionsaufruf dort und eine Zeile in der Umami-Datenbank. Deshalb antwortet `/api/n` sofort und reicht **im Hintergrund** weiter (`waitUntil`) – Kaltstarts bei Vercel bremsen die App nie. Der Katalog bleibt klein (§1.2); Limits des Vercel-Tarifs und der Datenbank im Blick behalten (§4).
- **Opt-out** (D1, seit 2026-12-06): Standard an, keine Frage beim Start und kein Hinweis in der Einführung. Abschalter unter Profil → Hilfe & Datenschutz („Anonyme Nutzungsstatistik“), geräte-lokal (`usageStats`, `usageAsked`, `usageAskedAt` in `DEVICE_LOCAL_SETTINGS`). Aus → nichts wird gepuffert oder gesendet, auch keine Fehlerberichte, Puffer geleert (`usageAllowed` in `src/core/nutzung.ts`). `usageAsked` = selbst gewählt (`USAGE_CHOICE`); 0 = nie gewählt → an. Ein Nein auf die frühere Einwilligungsfrage (2.5–2.6) bleibt ein Aus.
- **Wiederkehr ohne Kennung**: Umami-Sitzungen taugen für D1/D7/D30 kaum (wechselnde IPs, Salz). Deshalb trägt `day_active` zwei grobe, lokal berechnete Merkmale: **`k`** = Kohorte (ISO-Woche des ersten Nutzungstags aus dem lokalen Verlauf) und **`t`** = Tage seit dem ersten Nutzungstag (gekappt bei 400). Auswertung: „Anteil der Kohorte 2026-W49 mit `day_active` bei t = 7“ (Umami-Ereignisdaten filtern und gruppieren).

### 1.2 Ereigniskatalog (abschließend – neue Ereignisse nur per Plan)
**Seitenaufrufe**: je Routenwechsel `url = /<routenname>` (z. B. `/heute`, `/lernen/detail`, `/erfolge/shop`, `/rennen/live`), Titel leer. → Umami „Seiten“ = Nutzung je Bildschirm.

| Ereignis | Daten (kurz, nur Aufzählungswerte) | Wozu |
|---|---|---|
| `day_active` | `k`, `t` – höchstens 1× je Kalendertag | Wiederkehr-Kohorten |
| `onb` | `s`: welcome · tour_skip · tour_done · placement_start · placement_done · account_offer · first_round | Einstiegs-Trichter |
| `round` | `m` (Modus aus `src/core/modes.ts`), `c` (Kategorie oder `all`), `n`, `acc` (0/25/50/75/100), `src` (hero · tile · sheet · lernen · reminder · shortcut · share · other) | Was wird gespielt, woher |
| `tap` | `id` aus fester Liste der Einstiege (Heute-Kacheln, Sheet-Zeilen, Erfolge-Abschnitte, Wettkampf-Karten, Ergebnis-Knöpfe) | Grundlage für die Ausblendliste in v14 |
| `reminder` | `a`: on · off · opened, `kind` | Wirken Erinnerungen? |
| `share` | `kind`: card · duel · race · group | Weiterempfehlung |
| `account` | `a`: created · signed_in · deleted | Konto-Trichter |
| `review_ask` | – | Bewertungsbitte gezeigt |
| `error` | siehe Paket F | Fehler |

Jedes Ereignis bekommt automatisch `p` (ios · web · pwa), `v` (Version) und `l` (Sprache). Benachrichtigungs-URLs bekommen `?src=reminder` (`src/core/reminder-messages.ts`); der Router liest und entfernt den Parameter. v15 ergänzt `ranked` (PLAN-v15 §11).

### 1.3 Client (`src/core/nutzung.ts` DOM-frei, `src/features/nutzung.ts`)
- `track(name, data)` prüft gegen den Katalog (unbekannte Namen, Schlüssel oder Werte → verworfen; im Test ein Fehler), hängt `p`/`v`/`l` an und legt in einen Puffer (`localStorage`, höchstens 200, die ältesten fallen weg).
- Senden gebündelt (≤ 25 je Bündel) alle 60 s und bei `visibilitychange: hidden` bzw. `pause` (Web `fetch(…, { keepalive: true })`). Offline → im Puffer lassen. Jedes Bündel hat eine zufällige Bündel-Id `b`; eine Wiederholung schickt dieselbe `b`.
- Blockiert nie, wirft nie nach außen. Abschalter aus → `track` macht nichts. `503 unavailable` → 24 h Sendepause.
- Seitenaufrufe aus dem Router (`render()`), `tap` über ein Attribut `data-n="<id>"` an den Einstiegen und einen gemeinsamen Klick-Lauscher (kein Code in jeder Ansicht).
- Tests `tests/v13-nutzung.test.ts`: Katalog-Prüfung, Routen-Normalisierung (keine IDs, Codes oder Query), Puffer-Kappung, Bündeln, `day_active` nur 1×/Tag, `k`/`t` aus dem Verlauf (auch bei leerem Verlauf), Abschalter, `?src=reminder`.

### 1.4 Server – Vertrag `POST /api/n` (`server/nutzung.ts`, `functions/api/n/[[path]].ts`)
- **Zweck**: geprüfte Ereignisse an Umami weiterreichen. **Aufrufer**: jeder, anonym; Herkunft wie bei den anderen Endpunkten (`originOk`, CORS für `capacitor://localhost` über `_middleware.ts`).
- **Vorbedingungen**: Body ≤ 16 KB; JSON `{ b: string(16–40), e: Array(1–25) }`; jedes Ereignis passt zum Katalog (derselbe Prüfcode wie im Client, `src/core/nutzung.ts`).
- **Wirkung**: Antwort sofort; danach per `waitUntil` je Ereignis ein Aufruf Umami `/api/send` (`type: 'event'`, `payload: { website: UMAMI_WEBSITE_ID, hostname, url, name, data, language }`) mit dem User-Agent des Clients und `X-Client-IP`, Zeitlimit 5 s je Aufruf. Bietet die eingesetzte Umami-Version einen Sammel-Endpunkt, ein Aufruf je Bündel. Keine eigene Speicherung.
- **Idempotenz**: die Function merkt sich `b` 10 min (Rate-Limiter-DO, Muster `durableLimiter`) – gleiche `b` → `204` ohne erneutes Senden.
- **Drosselung**: 30 Bündel/min je IP (`durableLimiter`, Name `n`).
- **Antworten**: `204` · `400 { error: { code: 'invalid' } }` · `413 too_large` · `429 rate_limited` · `503 unavailable` (Umami-Variablen fehlen). Umami nicht erreichbar → trotzdem `204` (Statistik ist nie wichtiger als die App), `console.error` nur mit Code.
- **Konfiguration** (Pages, Production und Preview): `UMAMI_URL`, `UMAMI_WEBSITE_ID`. Die Vorschau bekommt eine **eigene** Website-ID oder keine.
- Tests `tests/v13-nutzung-server.test.ts` mit Fake-`fetch`: Schema-Ablehnungen, Größe, doppelte `b`, IP-/UA-Weitergabe, Umami-Fehler und Zeitüberschreitung → `204`, fehlende Konfiguration → `503`.

### 1.5 Datenschutz
- `/datenschutz` (`scripts/pages.ts:153`): §7 („keine Analyse“) ersetzen – anonyme Nutzungsstatistik über ein selbst betriebenes Umami (gehostet bei Vercel; Datenbank-Anbieter und Region trägt der PO ein), welche Daten, keine Cookies, keine Kennung, IP nur zur Sitzungsbildung durch Umami, Abschalter. Englisch ebenso.
- `PrivacyInfo.xcprivacy`: `NSPrivacyCollectedDataTypeProductInteraction` und `NSPrivacyCollectedDataTypeCrashData` (nicht verknüpft, kein Tracking, Zweck Analytics). **Nativer Stand ändert sich** → geht mit dem nativen Release 2.5.0 (PLAN-ios-extras, Paket N).
- App Store Connect → App-Datenschutz: „Nutzungsdaten – Produktinteraktion“ und „Diagnose – Absturzdaten“, nicht mit der Identität verknüpft, kein Tracking (PO, einmalig).

## 2. Paket F – Fehlerberichte

### 2.1 Erfassen (`src/features/fehlerbericht.ts`, früh in `src/app.ts`)
- `window` `error` und `unhandledrejection`; der Fehlerpfad des Routers (`router.ts:351-359`, vor `renderCrash`); Fehler aus `safely()` in `app.ts`; beim Start die von `public/js/boot-guard.js` gesammelten `window.__mmBootErrors`.
- Ignorieren: `AbortError` (View Transitions, abgebrochene Fetches), Stacks aus Erweiterungen (`safari-web-extension://`, `chrome-extension://`), `ResizeObserver loop …`.

### 2.2 Inhalt und Drosselung
- `fp` = kurzer Hash aus Name + Meldung (Zahlen und IDs durch `#` ersetzt) + oberstem eigenen Stack-Rahmen.
- `msg` ≤ 120 Zeichen, bereinigt (keine URLs mit Query/Hash, keine Zahlen mit mehr als 4 Stellen); `at` = oberster eigener Rahmen als `pfad:zeile` (nur unter `/js/`); `r` = Routenname; `w` = boot · route · global · promise; dazu Build-Hash aus `BUILD_INFO`.
- Je `fp` höchstens 1× je App-Start, höchstens 10 je Start und 30 je Tag.

### 2.3 Schnittstelle zu M
`track('error', { fp, msg, at, r, w, b })` – der Katalog in M enthält `error`. F baut gegen diese Signatur und wird nach M gemergt.

### 2.4 Auswerten
Umami → Ereignisse → `error`, gruppiert nach `fp` und `v`. Nach jedem Release die `fp` ansehen, die es nur in der neuen Version gibt (README-Abschnitt „Nach dem Release“). Native Abstürze (Swift) erfasst das nicht → Xcode Organizer → Crashes bzw. TestFlight-Feedback in App Store Connect. Reicht das später nicht (volle Stacks, Sourcemaps), ist Sentry der nächste Schritt.

Tests `tests/v13-fehlerbericht.test.ts`: Fingerabdruck stabil bei wechselnden Zahlen und IDs, Bereinigung, Ignorierliste, Drosselgrenzen, Übernahme der Boot-Fehler.

## 3. Paket S – Screenshot-Tests

### 3.1 Werkzeug
- `@playwright/test` und `@axe-core/playwright` als devDependencies. Projekte: **WebKit** iPhone 390×844 und 375×667 (`isMobile`, `hasTouch`), WebKit iPad 820×1180, Chromium 1280×800 (Desktop-Web).
- Referenzbilder entstehen **nur** im Playwright-Docker-Image (gleiche Schriften wie in CI): `npm run test:visual:update` startet `docker run … mcr.microsoft.com/playwright:<version>`; `npm run test:visual` vergleicht (lokal per Docker, in CI nativ im selben Image). Lokale macOS-Bilder sind nie Referenz.
- Server: `npm run build` und `python3 -m http.server 5233 -d dist`.

### 3.2 Deterministisch
- Uhr: `page.clock.install({ time: new Date('2026-12-03T09:41:00+01:00') })`.
- Daten: Fixture-Lader nach dem Muster `mm-record` (`src/app.ts:71-76`). Die Suite ersetzt `index.html` per `page.route` und setzt `<meta name="mm-fixture" content="<name>">`. `src/features/fixture.ts` lädt dann einen benannten Datenstand (auf Basis von `seedDemoData` aus `src/features/tour-demo.ts`, fester Seed) **nur im Speicher**: kein Onboarding, keine Hinweise, kein What's new, keine Statistik. Ohne Meta-Tag passiert nichts – die Produktion ist unverändert.
- Fixtures: `neu` (erster Start nach dem Onboarding), `aktiv` (Serie 12, Level 9, Gold, Wiederholung fällig), `comeback` (5 Tage weg), `voll` (alles freigeschaltet).
- Server-Antworten (`/api/challenge/**`, `/api/n`) per `page.route` aus `tests/visual/fixtures/*.json`; angemeldet = Fake-Token im Fixture.
- `reducedMotion: 'reduce'`, `animations: 'disabled'`, Caret verborgen.

### 3.3 Matrix (≈ 90 Bilder)
- **Bildschirme (12)**: Heute (neu, aktiv, comeback), Training (Aufgabe + Tastenfeld), Feedback-Sheet, Ergebnis, Lernen-Liste, Lernen-Detail, Erfolge, Statistik, Wettkampf (abgemeldet, angemeldet), Profil, Shop, Rennen (läuft).
- **Themes**: `paper` (hell), `night` (dunkel), `neon` (auffälligstes). Ein wöchentlicher Lauf nimmt alle 8 Themes aus `src/ui/theme.ts`.
- **Sprachen**: Deutsch voll; Englisch für Heute, Training, Ergebnis, Lernen-Detail (längste Texte).
- iPad und Desktop: je ein Theme (`paper`). Große Schrift (`--type-scale` 1,3): Heute, Training, Ergebnis.

### 3.4 Prüfungen je Aufnahme (zusätzlich zum Bildvergleich)
Keine `pageerror` oder Konsolenfehler; `scrollWidth ≤ innerWidth`; **Heute ohne senkrechtes Scrollen** auf beiden Telefongrößen (außer Fixture `comeback`); axe auf den 12 Bildschirmen (nur `serious`/`critical` lassen den Test scheitern).

### 3.5 CI und App Store
- `.github/workflows/visual.yml`: bei PRs nach `develop`, Container `mcr.microsoft.com/playwright:<version>`, Schwelle `maxDiffPixelRatio: 0.002`; bei Abweichungen die Diff-Bilder als Artefakt.
- Referenzbilder in `tests/visual/__screenshots__/` (≈ 10 MB; wird das zu groß → Git LFS, Entscheidung PO).
- Projekt `appstore` (`paper`, de/en, 1290×2796 und 2048×2732, Fixture `voll`) schreibt nach `marketing/app-store/raw/`; `build.mjs` rahmt wie bisher. `scripts/record-preview.ts` (Video) bleibt beim Simulator.

## 4. Was der PO einmalig tun muss
1. Umami: Website „Mental Math“ und eine für die Vorschau anlegen; im Vercel-Projekt `CLIENT_IP_HEADER=x-client-ip` setzen und neu deployen; Pages-Variablen `UMAMI_URL` und `UMAMI_WEBSITE_ID` (Production und Preview).
2. Umami absichern: Standard-Zugang (`admin`) mit starkem Passwort, keine öffentlichen Freigabe-Links nötig.
3. Limits prüfen: Vercel-Tarif (Funktionsaufrufe; der Hobby-Tarif ist nur für nicht-kommerzielle Nutzung gedacht) und Datenbank-Tarif hinter Umami (Speicher). Grobe Rechnung: ≈ 60 Ereignisse je aktivem Nutzer und Tag. Wird es knapp → `tap` stichprobenartig (z. B. 25 %) senden.
4. Datenschutz: Datenbank-Anbieter und Region des Umami für den Text nennen; App-Datenschutz in App Store Connect anpassen.
5. Rechtliche Kurzprüfung zu D1 (§5) – erledigt: Einwilligung (Opt-in); am 2026-12-06 auf Opt-out umgestellt (§5 D1).

## 5. Entscheidungen
- **D1 Opt-out – entschieden (PO, 2026-12-06): Standard an, Abschalter im Profil, keine Frage und kein Hinweis in der Einführung.** Frühere Antworten bleiben: Ein Nein bleibt aus, ein Ja an; wer nie gefragt wurde, ist an. Datenschutzerklärung §7: Rechtsgrundlage Art. 6 Abs. 1 lit. f DSGVO, Ausschalten als Widerspruch. **Offen:** Die Prüfung vom 2026-12-04 (unten) sah für den Puffer im Gerätespeicher, den Tageszähler der Fehlerberichte und `k`/`t` eine Einwilligung nach § 25 TDDDG als nötig an; vor dem Release rechtlich gegenprüfen.
- *Vorher:* **D1 Einwilligung – entschieden (PO, 2026-12-04): Opt-in mit einer Frage.** Zuerst (2026-12-03) „an, mit Abschalter“; die Prüfung nach § 25 TDDDG ergab: Der Puffer im Gerätespeicher, der Tageszähler der Fehlerberichte und `k`/`t` aus dem lokalen Verlauf sind Speichern und Auslesen auf dem Gerät, Statistik ist nicht „unbedingt erforderlich“, und § 25 kennt kein berechtigtes Interesse. Deshalb: Frage vor der Begrüßung (Neulinge) bzw. einmal beim nächsten Start (Bestandsnutzer), Ja und Nein gleich deutlich, Esc gilt als Nein, ohne Ja nichts. Rechtsgrundlage in der Datenschutzerklärung: § 25 Abs. 1 TDDDG, Art. 6 Abs. 1 lit. a DSGVO. Folge: weniger Daten, und alles zählt nur unter denen, die zugestimmt haben.

## 6. Integration (Hauptsession)
1. M und S parallel; F gegen §2.3 und nach M mergen.
2. Prüfen: auf der Vorschau kommen Ereignisse in der Umami-Vorschau-Website an, ohne IDs oder Codes in den URLs; ein absichtlich geworfener Fehler erscheint als `error`; die Screenshot-Suite ist in CI grün.
3. Release Notes **2.5.0** (zusammen mit dem nativen Teil aus PLAN-ios-extras), PR nach `develop` nach Rückfrage.
4. Danach **3–4 Wochen** Daten sammeln; dann die Ausblendliste von v14 gegen `tap` und Seitenaufrufe prüfen (PLAN-v14 §1).
