# Fokus-Spiele: Zahlen der Reihe nach finden

Stand: 2026-12-06 · Route `#/fokus` · Einstieg: Heute → „Mehr“ → „Fokus“

Zwei Spiele, beide auf Zeit (30 / 45 / 60 s): Die Zahlen 1 … N liegen zufällig verteilt, man tippt sie in aufsteigender Reihenfolge an.

| Spiel | Level 1 | Level 2 | Level 3 |
|---|---|---|---|
| **Ringe**: drei Ringe, jeder dreht anders schnell, benachbarte gegenläufig | 15 Zahlen, 8–16 °/s | 21 Zahlen, 12–24 °/s | 30 Zahlen, 16–32 °/s |
| **Tafel**: feste Schulte-Tabelle | 4 × 4 = 16 | 5 × 5 = 25 | 6 × 6 = 36 |

## Regeln
- Treffer: Zahl wird blass, „Nächste“ zählt weiter. Fehlgriff: kurz ockerfarbener Rand, wird gezählt (kein Shake, kein Ton, keine Alarmfarbe).
- Ende: alle gefunden **oder** Zeit abgelaufen. Hintergrund-Tab pausiert Uhr und Drehung.
- Punkte (`scoreFocus`): 10 × Level je Treffer − 5 je Fehlgriff (nie unter 0); wer alle findet, bekommt 5 × Level je übriger angefangener Sekunde.
- Bestwerte je Spiel und Level in `settings.focusBest` (synchronisiert mit den Einstellungen, keine Server-Änderung): meiste gefundene Zahlen, Bestzeit für alle Zahlen, Rundenzahl. „Neue Bestzeit“ nur bei schnellerem Durchgang.
- Vorschlag „nächstes Level“: alle gefunden, ≤ 2 Fehlgriffe, ≥ ¼ der Zeit übrig.
- Jede Runde ist eine Session (`focus:rings` / `focus:grid`) und zählt fürs Tagesziel wie Ketten und Parallel. Keine Attempts: Skills, Liga-Wertung und XP bleiben unberührt. Die Orden „Fehlerfrei“, „Ohne Netz“ und „Bestzeiten“ zählen nur Rechenrunden.
- Mit „Bewegung reduzieren“ ist die Tafel voreingestellt; die Ringe bleiben wählbar (Hinweis im Setup).

## Technik
- Logik DOM-frei in `src/core/focus.ts` (Tests: `tests/focus.test.ts`), Ansichten in `src/views/focus/`, CSS in `public/css/views/focus-games.css`.
- Ringe: Jeder Ring ist ein Punkt in der Mitte des Felds, gedreht per CSS-Variable `--rot` (ein Wert je Ring und Frame); die Zahlen liegen per `cqi` relativ zur Mitte und drehen mit `rotate(-var(--rot))` gegen, bleiben also aufrecht (6 und 9 eindeutig). Das Feld schneidet ab (`overflow: clip`), weil Browser die Scrollfläche eines gedrehten Elements als gedrehtes Rechteck rechnen.
- Antippen bei `pointerdown` (bewegte Ziele wären beim Loslassen schon weiter), Tastatur über `click` mit `detail === 0`.
- Abstände: Ringe liegen 14,5 % der Feldbreite auseinander, Zahlen sind 12 % groß; auch auf Level 3 überlappen sich Zahlen nie (Test).
- Zurück-Wisch (iOS): `fokus` steht bewusst nicht in `SESSION_ROOTS` – `#/fokus` öffnet immer die Einstellungen, nie eine laufende Runde. So bleibt die Swift-Liste und damit der native Fingerabdruck unverändert.

## Hintergrund: was die Forschung trägt
Kurz: Belegt ist, was solche Aufgaben **messen** (visuelle Suche, Verarbeitungstempo, anhaltende Aufmerksamkeit für bewegte Ziele). Dass Üben dieser Aufgaben sich auf Alltag, Schule oder Intelligenz überträgt, ist **nicht** belegt. Die Texte in der App (`focus.why1–3`) sagen genau das.

| Quelle | Aussage | Spiel |
|---|---|---|
| Sánchez-Cubillo et al. (2009), *JINS* 15(3), 438–450, [doi:10.1017/S1355617709090626](https://doi.org/10.1017/S1355617709090626) | Trail Making Test A (Zahlen der Reihe nach verbinden) misst v. a. visuelle Suche und psychomotorisches Tempo – das nächste gut validierte Gegenstück. | beide |
| Khramova et al. (2021), *Sensors* 21(18), 6021, [doi:10.3390/s21186021](https://doi.org/10.3390/s21186021) | 5 × 5-Schulte-Tabelle als Aufmerksamkeitsaufgabe (EEG); kleine Stichprobe, misst statt trainiert. | Tafel |
| Pylyshyn & Storm (1988), *Spatial Vision* 3(3), 179–197, [PDF](https://ruccs.rutgers.edu/images/personal-zenon-pylyshyn/docs/storm88.pdf) | Grundlage des „Multiple Object Tracking“: mehrere bewegte Ziele gleichzeitig verfolgen. | Ringe |
| Meyerhoff, Papenmeier & Huff (2017), *Atten. Percept. Psychophys.* 79, 1255–1274, [doi:10.3758/s13414-017-1338-1](https://doi.org/10.3758/s13414-017-1338-1) | Übersicht: MOT als Modell dynamischer, anhaltender Aufmerksamkeit. | Ringe |
| Vater, Gray & Holcombe (2021), *Psychon. Bull. Rev.* 28, 1458–1483, [doi:10.3758/s13423-021-01892-2](https://doi.org/10.3758/s13423-021-01892-2) | Kritische Übersicht zu NeuroTracker (3D-MOT-Training): kaum belastbare Belege für Transfer. | Ringe (Vorbehalt) |
| Harenberg et al. (2022), *Sci. Med. Football* 6(3), 355–362, [doi:10.1080/24733938.2021.1965201](https://doi.org/10.1080/24733938.2021.1965201) | RCT: 3D-MOT-Training verbesserte nur die trainierte Aufgabe, nicht Entscheidungen im Fußball. | Ringe (Vorbehalt) |
| Ball et al. (2002), *JAMA* 288(18), 2271–2281, [doi:10.1001/jama.288.18.2271](https://doi.org/10.1001/jama.288.18.2271) | ACTIVE: Tempotraining unter Zeitdruck brachte große, dauerhafte Gewinne im Tempo – ohne Effekt auf Alltagsfunktionen nach 2 Jahren. | beide (Zeitlimit) |
| Caviola et al. (2017), *Front. Psychol.* 8, 1488, [doi:10.3389/fpsyg.2017.01488](https://doi.org/10.3389/fpsyg.2017.01488) | Zeitdruck und Mathe-Angst verändern Strategien → Hinweis „Stresst dich die Uhr, nimm mehr Zeit“. | beide (Vorbehalt) |
| Simons et al. (2016), *Psychol. Sci. Public Interest* 17(3), 103–186, [doi:10.1177/1529100616661983](https://doi.org/10.1177/1529100616661983) | Brain-Training: starke Belege für die trainierte Aufgabe, wenig für Alltag. | beide |
| Sala & Gobet (2019), *Trends Cogn. Sci.* 23(1), 9–20, [doi:10.1016/j.tics.2018.10.004](https://doi.org/10.1016/j.tics.2018.10.004) | Meta-Analysen: Ferntransfer von kognitivem Training ≈ 0. | beide |

Geprüft per Websuche gegen Verlags- und PubMed-Central-Einträge (Scite war ohne Abo nicht nutzbar); keine Rückzugsmeldung gefunden.

**Nicht behaupten:** „macht schlauer“, „steigert den IQ“, „verbessert die Konzentration in Schule/Beruf“, „hilft bei ADHS“, „erhöht das Lesetempo“, „beugt Demenz vor“, „wissenschaftlich bewiesen“, „wie bei Profisportlern“.
