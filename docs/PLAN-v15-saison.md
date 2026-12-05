# Plan v15 – Ranked-Saison: Matchmaking, Live-1-gegen-1, Online-Anzeige

Stand: 2026-12-03 · Basis: `develop` nach v14 ([PLAN-v14-fokus.md](PLAN-v14-fokus.md)) · Ziel-Version **2.7.0** (PO kann 3.0.0 wählen)

Wunsch des Product Owners (2026-12-03): monatliche Saison im Wettkampf-Rechnen, Warteschlange gegen zufällige Gegner, Anzeige, wie viele online sind. Entscheidungen:
- **Match = Live-1-gegen-1-Sprint**: beide bekommen 60 s lang dieselbe Aufgabenfolge, mehr Richtige gewinnt.
- **Die Saison ersetzt die Liga.** Das Rating rechnet der Server aus Matches – nicht mehr das Gerät aus dem Übungs-Skill (`src/core/league.ts:44-49`; der Server begrenzt dort heute nur den Tageszuwachs, `sql/007_league.sql`).

## 0. Was wiederverwendet wird, was neu ist
- **Vorhanden**: Raketen-Rennen-Kern (`raceTasks`, `raceRanking` in `src/core/race.ts`; `judgeRaceRun` in `src/core/race-api.ts:151-177` wertet auf dem Server), Live-Raum (`workers/race-room`, Zustandsautomat `src/core/race-room.ts`, Tickets `server/race-ticket.ts`, Uhrabgleich per `ping/pong`), Renn-Bildschirm und Ergebnis (`src/views/race/{play,result,track,live}.ts`), Rate-Limiter, Liga-Stufen und Embleme (6 Ligen bronze … master, 16 Stufen), Profilnamen (`challenge_profiles`, opt-in `listed`), `pg_cron`.
- **Neu**: Saison-Rating auf dem Server, Matchmaker (Durable Object), Präsenz-Zähler, Match-Zuteilung mit Signatur, Auto-Start für Ranked-Räume, Saisonwechsel und Belohnungen.
- **Lücken im Bestand**: `races.group_id` ist `NOT NULL`, und alle Renn-SQL-Funktionen prüfen die Gruppenmitgliedschaft; Live-Tickets gibt es nur für Gruppenmitglieder. Ranked-Rennen brauchen einen Weg ohne Gruppe (§4, §5).
- **Regeln für Server-Code** (vereinbart 2026-12-03): Zugriff nur über die API, alle Eingaben auf dem Server prüfen, Serverzeit für Fristen und Tage, jede schreibende Operation ohne Doppelwirkung wiederholbar, feste Fehlercodes, Tests für doppelt, abgelaufen und gleichzeitig.

| Paket | Inhalt | Modell | Phase |
|---|---|---|---|
| **S1** | Kern und Daten: `src/core/season.ts`, `sql/010_season.sql`, `server/season.ts` (Endpunkte §5), Tests | opus | 1 |
| **S2** | Matchmaker und Präsenz: DO `Matchmaker`, Zuteilungs-Signatur, Auto-Start für `ranked` im Live-Raum, Pages Function für die Warteschlange, Deploy | opus | 2 |
| **S3** | Client: Wettkampf-Hero, Suche, Match und Ergebnis, Emblem und Saison-Seite, Ablösung der Liga | sonnet | 2 |
| **S4** | Saisonende und Belohnungen: Abschluss, Belohnungen, Hall of Fame, Hinweise | sonnet | 3 |

S2 und S3 bauen parallel gegen die Verträge in §5, sobald S1 gemergt ist. Leitplanken wie PLAN-v11 §1, mit diesen Abweichungen: i18n-Namensraum **`season`**, CSS `public/css/views/season.css`, Tests `tests/v15-*.test.ts`, Ports S1 5261, S2 5262, S3 5263, S4 5264. Zusätzlich erlaubt: **S1** `sql/010_season.sql`, `server/`, `functions/`; **S2** `workers/race-room/`, `functions/api/season/`, `.github/workflows/deploy-race-room.yml`; **S4** `sql/`, `server/push.ts`; alle: README-Abschnitt „Ranked-Saison“.

---

## 1. Spielregeln
- **Saison** = Kalendermonat in Europe/Berlin, Kennung `2027-01`: Beginn am 1. um 00:00, Ende am Monatsletzten um 24:00 (wie die Daily: Berliner Tag). Ein Match zählt für die Saison, in der es **zugeteilt** wurde.
- **Match**: 1 gegen 1, 60 s, Gemischt (alle sichtbaren Kategorien außer dem kleinen 1×1), dieselbe Aufgabenfolge aus einem Server-Seed (`raceTasks`). Stufe nach dem Ø-Rating beider: < 950 Leicht, < 1150 Mittel, sonst Schwer. Ablauf und Eingabe wie beim Live-Rennen (Auto-Prüfen, keine Hilfe, Lösungswege danach).
- **Sieg**: mehr Richtige → weniger Falsche → frühere letzte Richtige (wie `raceRanking`); sonst Unentschieden.
- **Rating (Elo, ganzzahlig)**: Start 1000. K = 40 in den ersten 10 Matches einer Saison („Platzierung“), danach 20. Erwartung `E = 1 / (1 + 10^((Rb − Ra) / 400))`, Sieg 1, Unentschieden 0,5, Niederlage 0. Untergrenze 0.
- **Stufen**: Die 6 Ligen und 16 Stufen samt Emblemen bleiben, die Schwellen gelten jetzt fürs Saison-Rating (`SEASON_TIER_MINS` in `src/core/season.ts`; Startwerte Bronze 0, Silber 900, Gold 1000, Platin 1100, Diamant 1250, Master 1400 – Feinwerte nach Saison 0). Platz in der Saison = Reihenfolge nach Rating (Gleichstand: wer den Wert früher erreicht hat).
- **Weicher Reset** zum Monatsanfang: `neu = 1000 + (alt − 1000) / 2`, Bilanz auf 0, wieder 10 Platzierungs-Matches.
- **Missbrauch**:
  - Dasselbe Paar höchstens 3 gewertete Matches pro Berliner Tag; danach ungewertet (mit Hinweis).
  - Markiert `judgeRaceRun` einen Lauf (`flagged`, Antworten unter 250 ms oder außer der Reihe) → der markierte Spieler verliert, der Gegner gewinnt normal.
  - Keine Abgabe bis Ende + 30 s → Niederlage. Geben beide nicht ab → ungewertet.
  - Einen Taschenrechner kann niemand verhindern (wie PLAN-wettbewerb).
- **Konto** (Passkey) und öffentlicher Name (`challenge_profiles`) nötig – wie bei Gruppen-Rennen.

## 2. Ablauf
1. Wettkampf → Ranked-Karte → **„Match suchen“**.
2. `POST /api/challenge/season/queue-ticket` → Ticket (60 s, HMAC wie `race-ticket.ts`) mit userId, Name, Rating (vom Server gelesen, nie vom Client), Saison.
3. WebSocket `/api/season/queue?t=<ticket>` → die Pages Function prüft das Ticket und gibt die Identität in internen Headern an das Durable Object **Matchmaker** weiter (eine globale Instanz, `idFromName('global')`).
4. **Paarung** (alle 1 s per Alarm, solange jemand sucht): Fenster |ΔRating| ≤ 100 + 25 je 5 s Wartezeit (höchstens 400); der nächstliegende Gegner zuerst; nie gegen sich selbst; kein Rematch desselben Paars binnen 10 min, solange andere suchen.
5. Der Matchmaker **signiert eine Zuteilung** (`match.v1`, HMAC mit `MATCH_KEY`): `{ matchId, season, a, b, exp: jetzt + 30 s }` und schickt sie beiden. Das DO hält damit erstmals ein Secret – bewusst eng: Es kann nur Zuteilungen signieren, nicht in die Datenbank schreiben.
6. Beide rufen `POST /season/match/claim { assignment }` → der Server prüft Signatur, Teilnahme und Frist und legt `races` (kind `ranked`, ohne Gruppe, Seed, Konfiguration) und `season_matches` **idempotent** an (Primärschlüssel = `matchId`). Antwort: `raceId`, Live-Ticket, Gegner.
7. **Live-Raum mit Auto-Start**: Sobald der Raum zwei Spieler meldet, rufen beide Clients `POST /race/:id/go` (für `ranked` idempotent: der erste setzt `starts_at = jetzt + 5 s`, der zweite bekommt denselben Wert) und senden `start`. Für `ranked` nimmt der Raum `start` von jedem Teilnehmer an; ein Duplikat mit gleichem `startsAt` wird ignoriert. Erscheint der Gegner nicht binnen 15 s → Match `void`, der Anwesende kommt vorn in die Warteschlange zurück.
8. Rennen mit zwei Raketen → `POST /race/:id/finish` (vorhanden, `judgeRaceRun`). Die zweite Abgabe oder die Frist löst `season_settle(matchId)` aus → Ergebnis mit ±Rating und Stufe → „Nochmal“ (zurück in die Suche) oder „Fertig“.
9. **Niemand da** (20 s ohne Paarung): Angebot „Gegen Aufzeichnung spielen“ (D2), weiter warten oder abbrechen.

## 3. Online-Anzeige
- **„Online“** = alle, die gerade spielbereit sind: Wettkampf-Tab offen, in der Suche oder im Match – mit und ohne Konto. Anzeige auf der Ranked-Karte und in der Suche: **„23 online · 2 suchen gerade“**, darunter „heute 48 Matches“. Alternative Definition „App offen“ → D3.
- Umsetzung: Der Wettkampf-Tab öffnet einen leichten Socket zum Matchmaker im Modus `watch` (ohne Ticket, Drosselung je IP); Suche und Match zählen über ihre eigenen Verbindungen. Der Matchmaker sendet `count` bei Änderungen, höchstens alle 5 s. Hibernation API und `setWebSocketAutoResponse` für Pings, damit Pings das DO nicht wecken (der Live-Raum weckt heute bei jedem Ping).
- Kleine Zahlen: siehe D3.

## 4. Daten (`sql/010_season.sql`, nach 008)
Alle Tabellen mit RLS an und **ohne Policies** (für anon/authenticated unsichtbar, Muster `007_league.sql`); Zugriff nur über die Pages Function mit Service-Role-RPC.

| Tabelle | Felder | Regeln |
|---|---|---|
| `seasons` | `id text pk` (`2027-01`), `starts_at`, `ends_at`, `state` | `state in ('active','closing','closed')`; wird bei Bedarf angelegt (wie die Daily) |
| `season_ratings` | `season_id`, `user_id`, `rating int`, `games`, `wins`, `losses`, `draws`, `best_tier smallint`, `reached_at`, `updated_at` | pk `(season_id, user_id)`; `rating >= 0`; FK `users` on delete cascade |
| `season_matches` | `id uuid pk` (= matchId), `season_id`, `race_id uuid unique`, `user_a`, `user_b`, `rating_a_before`, `rating_b_before`, `state`, `outcome`, `delta_a`, `delta_b`, `rated bool`, `created_at`, `settled_at` | `state in ('claimed','live','settled','void')`; `outcome in ('a','b','draw')`; `user_a < user_b` |
| `season_results` | `season_id`, `user_id`, `rating`, `best_tier`, `rank`, `reward`, `granted_at` | pk `(season_id, user_id)` |
| `races` (Änderung) | `kind` um `'ranked'`; `group_id` nullable | Check: `(kind = 'ranked') = (group_id is null)`; bestehende Funktionen prüfen für `ghost`/`live` weiter die Gruppe |

Funktionen (alle `security definer set search_path = ''`, nur für `service_role`):
- `season_current(now)` → aktuelle Saison; legt sie bei Bedarf an und setzt Zustände.
- `season_claim(match_id, season, a, b, caller, seed, config, now)` → `(race_id, created)`: in **einer** Transaktion `races` + `season_matches` mit `on conflict (id) do nothing`, danach lesen. Prüft `caller in (a, b)` und dass keiner ein anderes offenes Match hat (sonst `busy`).
- `season_settle(match_id, now)` → idempotent: `select … for update`; ist das Match schon `settled`, das gespeicherte Ergebnis zurückgeben; sonst aus `race_runs` werten und beide `season_ratings` in derselben Transaktion ändern (erste Zeile einer Saison: weicher Reset aus der Vorsaison). Paar-Tageslimit → `rated = false`.
- `season_sweep(now)` (`pg_cron` jede Minute): Matches nach Ende + 30 s abrechnen; `claimed` ohne Start nach 2 min → `void`.
- `season_close(season_id)` (`pg_cron` am 1. um 00:05 Berliner Zeit): offene Matches abrechnen, Plätze → `season_results`, Champions, `state = 'closed'` (S4).
- `season_board(season_id, scope, user, limit)` → Top-Liste bzw. Umfeld des Nutzers; Namen nur bei `listed`.

## 5. Verträge
Neue Routen unter `/api/challenge/season/…` (eingehängt in `server/challenge.ts` wie die Renn-Routen), Fehlerform wie bisher `{ error: { code } }` mit HTTP-Status.

| Endpunkt | Aufrufer / Vorbedingungen | Schreibt | Antworten |
|---|---|---|---|
| `POST /season/queue-ticket` | angemeldet, Profilname vorhanden, Saison `active`, kein offenes Match | – | `200 { ticket, season, rating, tier, provisional }` · `401 unauthorized` · `409 no_profile` · `409 in_match { raceId }` (Client springt hinein) · `409 season_closed` · `429 rate_limited` · `503 unavailable` |
| WS `/api/season/queue?t=` bzw. `?watch=1` | Ticket (Suche) bzw. jeder (Zuschauen, gedrosselt) | nur DO-Speicher | Nachrichten unten |
| `POST /season/match/claim` | einer der beiden Spieler; Signatur gültig; `exp` nach Serverzeit nicht abgelaufen | `season_matches`, `races` (einmal) | `200 { raceId, liveTicket, opponent: { name, tier } }` – bei Wiederholung dieselbe Antwort · `400 invalid` · `403 not_participant` · `410 expired` · `409 busy` |
| `POST /race/:id/go` (Änderung) | Teilnehmer eines `ranked`-Rennens | `races.starts_at` (einmal) | `200 { startsAt }` – bei Wiederholung derselbe Wert |
| `POST /race/:id/finish` (vorhanden) | Teilnehmer | `race_runs`; bei `ranked` danach `season_settle` | wie bisher + `season: { delta, rating, tier, outcome }` oder `season: { pending: true }` |
| `GET /season/match/:id` | Teilnehmer | – | `200 { state, outcome?, delta?, rating?, tier? }` (Abfrage nach `pending`) |
| `GET /season/me` | angemeldet | – | `200 { season, endsAt, rating, tier, rank, games, wins, losses, draws, provisional, reward? }` |
| `GET /season/board?scope=top\|around` | jeder | – | `200 { board }` |
| `POST /season/reward/claim` (S4) | angemeldet | `season_results.granted_at` (einmal) | `200 { reward }` – bei Wiederholung dieselbe · `404 none` |

Live-Tickets für `ranked`: `server/race-ticket.ts` prüft statt der Gruppenmitgliedschaft die Teilnahme laut `season_matches`.

**Nachrichten der Warteschlange** (geprüft mit `parse…Msg` wie im Live-Raum):
- Client → Server: `{ t: 'leave' }`, `{ t: 'ping', c }` (Auto-Antwort).
- Server → Client: `{ t: 'count', online, searching, matchesToday }` · `{ t: 'queued', since }` · `{ t: 'matched', assignment, opponent: { name, tier } }` · `{ t: 'alone' }` (nach 20 s, D2) · `{ t: 'error', code }` mit `bad_ticket` · `replaced` (zweites Gerät desselben Nutzers) · `season_over`.

## 6. Zustandsautomaten
- **Eintrag im Matchmaker**: `watching → searching → matched`; `searching → watching` per `leave`; zweiter Socket desselben Nutzers → der alte bekommt `replaced` (Muster Live-Raum, Code 4000). `matched` ist endgültig – für ein neues Match ein neues Ticket.
- **Match (SQL)**: `claimed → live → settled`; `claimed → void` (Gegner nicht binnen 15 s da oder kein Start binnen 2 min); `settled` und `void` sind endgültig. Einzige Schreiber: `season_claim`, `race go` (→ `live`), `season_settle`, `season_sweep`.
- **Saison**: `active → closing` (Ende erreicht; laufende Matches dürfen noch abgerechnet werden) `→ closed` (`season_close`). Tickets nur bei `active`.
- **Vorrang bei Gleichzeitigkeit**: zwei `season_settle` gleichzeitig → die Zeilensperre lässt einen rechnen, der andere liest das Ergebnis; zwei `claim` gleichzeitig → `on conflict` legt genau eine Zeile an; Ticket während eines offenen Matches → `in_match`; ein Match über die Monatsgrenze zählt für die Saison der Zuteilung.

## 7. Testszenarien (`tests/v15-*.test.ts`)
- **Kern** (`season.ts`, DOM-frei): Elo-Rechnung (Summe der Änderungen 0, außer an der Untergrenze), K-Wechsel nach 10 Matches, weicher Reset, Stufen-Schwellen, Berliner Monatsgrenzen inkl. Sommer-/Winterzeit, **Paarungsfunktion** als reine Funktion (Fenster wächst mit der Zeit, nie gegen sich selbst, Rematch-Sperre, deterministisch mit Fake-Uhr), Wahl der Stufe.
- **Server mit Fakes**: claim zweimal → dasselbe Rennen; claim durch Dritten → `403`; abgelaufene Zuteilung → `410`; finish zweimal → dasselbe Ergebnis; settle zweimal und gleichzeitig → genau eine Rating-Änderung; markierter Lauf → Niederlage; Gegner erscheint nicht → `void` + zurück in die Suche; keiner gibt ab → ungewertet; Paar-Tageslimit; Monatsgrenze; `busy`; `go` zweimal → derselbe `startsAt`.
- **Matchmaker** über einen Zustandsautomaten in `src/core/season-queue.ts` (wie `race-room.ts`, im Worker und in Tests genutzt): `replaced`, `leave`, Drosselung von `count`, `alone` nach 20 s, Zuschauer ohne Ticket können nicht suchen.
- **SQL**: `010_season.sql` auf einem Supabase-Branch einspielen und die Funktionen mit zwei Testnutzern durchspielen (Hauptsession).
- **Last**: Skript mit 200 simulierten Suchenden gegen `wrangler dev` – Zeit bis zur Paarung, keine doppelte Zuteilung.

## 8. Client (Paket S3)
- **Wettkampf, angemeldet**: Hero **Ranked-Saison** – Emblem und Stufe, Rating (in der Platzierung: „noch 7 Platzierungs-Matches“), Platz, „noch 12 Tage“, Hauptknopf „Match suchen“, darunter die Online-Zeile. Darunter: Daily · Freunde & Gruppen (Rennen, Duell) · Ranglisten (Saison zuerst, dann Tag/Woche) · Hall of Fame.
- **Wettkampf, abgemeldet**: Ranked-Karte mit kurzer Erklärung, Online-Zeile und „Konto anlegen“.
- **Suche** (`#/saison/suche`, Fokus-Modus ohne Tab-Leiste): ruhige Animation (bei `prefers-reduced-motion` statisch), Wartezeit, Online-Zeile, „Abbrechen“; nach 20 s das Angebot aus D2.
- **Match**: `src/views/race/play.ts` mit zwei Bahnen, Gegnername und Emblem.
- **Ergebnis**: Sieg/Niederlage/Unentschieden, „+18“ bzw. „−12“, Stufen-Balken, Aufstieg als Belohnungszeile; „Nochmal“ als Hauptknopf (zurück in die Suche).
- **Emblem oben rechts** = Saison-Stufe. Erfolge → Rang → **Saison-Seite**: Leiter, Bilanz, vergangene Saisons (`season_results`).
- Routen `#/saison`, `#/saison/suche`; das Match selbst nutzt `#/rennen/<id>/live`. `#/saison*` ist in der AASA (PLAN-ios-extras U).
- Schnellaktion „Ranked-Match“ (PLAN-ios-extras Q) ersetzt „Raketen-Rennen“.

## 9. Ablösung der Liga
- Schalter `FEATURES.league = false` (aus v14): `league-sync.ts` meldet nicht mehr, Liga-Seite, LP-Zeile und Liga-Champions verschwinden.
- `POST /league` antwortet für alte App-Stände weiter mit `200`, ohne Wirkung (alte Binaries und verspätete Live-Updates bekommen keine Fehler).
- `league_scores` bleibt als Archiv.
- **Erste Saison**: Alle starten bei 1000 – das Liga-Rating maß den Übungs-Skill, nicht die Stärke im direkten Duell; die 10 Platzierungs-Matches sortieren schnell. Als Dank eine einmalige Plakette **„Liga-Ära: <letzte Stufe>“** auf der Spielerkarte.
- Champions: ab jetzt die Top 10 einer Saison (mit mindestens 10 Matches), gesammelt in der Hall of Fame.

## 10. Saisonende und Belohnungen (Paket S4)
- `season_close` am 1. um 00:05: Plätze festschreiben, Champions bestimmen.
- **Belohnung nach der höchsten erreichten Stufe** (`best_tier`, nicht der Endstand – so lohnt sich ein guter Lauf auch ohne Angst vor dem letzten Tag):
  - Saison-Plakette auf der Spielerkarte (Sammlung auf der Saison-Seite).
  - XP nach Liga: Bronze 500 · Silber 1.000 · Gold 2.000 · Platin 3.000 · Diamant 4.000 · Master 5.000.
  - Gold oder besser: App-Icon `season`; Top 10: App-Icon `champion` + Eintrag in der Hall of Fame (beide Icons liegen seit 2.5.0 im Binary, PLAN-ios-extras I).
- Auslieferung: `GET /season/me` meldet eine offene Belohnung → `POST /season/reward/claim` (idempotent) → Belohnungszeile.
- Hinweise über die vorhandenen Push-Arten (`server/push.ts`): „Saison endet in 3 Tagen“ und „Neue Saison – deine Platzierung wartet“, nur für Spieler mit Ranked-Matches in der Saison und eingeschalteten Erinnerungen.
- Optional später: eine Wochen-Kategorie („Woche der Prozente“) für Abwechslung.

## 11. Saison 0 (Beta) und Messen
- Zwei Wochen auf der Vorschau (`mental-math-preview`) mit Testern; danach K-Werte, Stufen-Schwellen und Such-Fenster nachjustieren; dann die erste echte Saison am Monatsersten.
- v13-Katalog um **`ranked`** ergänzen: `a`: queue · matched · alone · ghost · done · abandon; `w` = Wartezeit-Stufe (< 10 s, < 30 s, < 60 s, länger). Wichtigste Kennzahl: Anteil der Suchen, die binnen 30 s ein Match finden.

## 12. Was der PO einmalig tun muss
1. `sql/010_season.sql` im Supabase-SQL-Editor ausführen (nach 008).
2. Secret `MATCH_KEY` (zufällig, 32 Byte) im Pages-Projekt **und** im Worker `race-room` setzen.
3. Worker neu deployen (Workflow „Deploy Race Room“, der Pfadfilter nimmt jetzt auch `src/core/race.ts` und `src/core/season*.ts` mit), Binding **`MATCHMAKER`** im Pages-Projekt (Production und Preview) anlegen, Pages neu deployen.
Ohne 1–3 ist die Ranked-Karte ausgeblendet (`503 unavailable`); alles andere funktioniert.

## 13. Entscheidungen (PO, 2026-12-03: D2 und D3 wie vorgeschlagen)
- **D2 Gegen eine Aufzeichnung spielen, wenn niemand da ist – entschieden.** Bei wenigen gleichzeitigen Spielern ist das der Normalfall. Nach 20 s ein Angebot – ein echter Ranked-Lauf eines Spielers mit ±150 Rating aus dieser Saison, **klar als Aufzeichnung gekennzeichnet**, nie als live ausgegeben; gewertet mit halbem K nur für den Spielenden (der Aufgezeichnete bleibt unberührt); dieselbe Aufzeichnung nie zweimal. Alternativen: ungewertet, oder gar nicht anbieten.
- **D3 Was zählt als „online“ und ab wann wird die Zahl gezeigt – entschieden.** „Spielbereit“ wie in §3, Zahl immer zeigen, bei weniger als 3 zusätzlich „heute N Matches“. Alternative „App offen“: jedes Gerät meldet sich im Vordergrund alle 30 s (größere Zahl, aber mehr Anfragen und keine Aussage darüber, wer spielen will).

## 14. Integration (Hauptsession)
1. S1 mergen; SQL auf einem Supabase-Branch prüfen.
2. S2 und S3 parallel; mergen (Konflikte erwartet in `server/challenge.ts`, `src/views/compete.ts`, `src/router.ts`, i18n `season` – als Vereinigung lösen); Lasttest.
3. Saison 0 auf der Vorschau (§11), danach S4.
4. Release Notes **2.7.0**, PR nach `develop` nach Rückfrage.
