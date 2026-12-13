# App-Store-Video (v18, 2.7.0)

Das Vorschauvideo im App Store ist eine Aufnahme der echten App: `npm run preview:record` spielt den Store-Rundgang
(`src/features/tour-scripts.ts`, Kapitel `STORE`) im Simulator ab, schneidet ihn und prüft Apples Vorgaben. Dieses
Dokument ist das Drehbuch dazu: Szenen, Texte, Länge und wie man aufnimmt.

## Geschichte in einem Satz

*Ein tägliches Workout für den ganzen Kopf – und wer lieber nur rechnet, stellt auf Kopfrechnen um.*

Bis 2.6 zeigte das Video nur Gehirnjogging. Seit 2.7 wählt man den Schwerpunkt (Training, Rechenspiele, Gehirnjogging),
also zeigt das Video beide Wege: erst Gehirnjogging, dann den Wechsel zum Training, dann Aufgabe, Fehler und Trick.

## Szenen

Zeiten aus einem Probelauf (iPhone 17 Pro Max, Deutsch): 27,7 s. Apple erlaubt 15–30 s, das Skript schneidet bei 29,8 s.
Die Länge der Texte (ms) steht im Rundgang; `tests/tour.test.ts` hält die geschätzte Dauer zwischen 15 und 30 s.

| # | Zeit | Bildschirm | Was passiert | Text (de) | Text (en) |
|---|------|------------|--------------|-----------|-----------|
| 1 | 0,0–3,6 s | Heute (Gehirnjogging) | Spotlight auf die Workout-Karte: drei Runden aus Fokus, Gedächtnis, Reaktion | Dein tägliches Workout für den ganzen Kopf | A daily workout for your whole mind |
| 2 | 3,6–6,5 s | Spiele | Spotlight auf den Bereich Rechnen mit seinen Spielen und Leveln | Rechnen, Fokus, Gedächtnis – jedes Spiel mit 20 Leveln | Math, focus, memory – every game with 20 levels |
| 3 | 6,5–9,0 s | Profil | Spotlight auf das Gehirnprofil (Wert je Bereich) | Dein Gehirnprofil zeigt, wo du stehst | Your brain profile shows where you stand |
| 4 | 9,0–12,9 s | Profil → Training | Spotlight auf „Schwerpunkt“, dann tippt der Finger auf **Training** | Lieber nur rechnen? Du wählst den Schwerpunkt | Rather just crunch numbers? You choose the focus |
| 5 | 12,9–15,5 s | Heute (Training) | Heute ist jetzt die Trainingsseite: nächster Schritt mit Säulen | Kopfrechnen, Schritt für Schritt besser | Mental arithmetic, better step by step |
| 6 | 15,5–20,6 s | Aufgabe | 75 × 75 erscheint, der Finger tippt 56.250 (eine Null zu viel) | Kurze Runden mit Zielzeit | Short rounds against the clock |
| 7 | 20,6–23,4 s | Rückmeldung | Sheet „Eine Null zu viel“ mit Lösungsweg | Verstehe jeden Fehler | Understand every mistake |
| 8 | 23,4–26,1 s | Lernen → Quadrate | Idee und Vorgehen des Tricks | Lerne die Tricks | Learn the tricks |
| 9 | 26,1–27,7 s | Heute | Schlussbild mit dem Namen | Calchead | Calchead |

Die Texte stehen in `src/i18n/locales/{de,en}/tour.ts` (`store1` … `store7`, `storeFocus`, `storeTraining`). Auf dem
iPad läuft derselbe Rundgang; die Textkarte steht dort neben der hervorgehobenen Stelle.

**Warum nicht die Start-Frage selbst?** Sie ist ein modaler Dialog und liegt im Top-Layer über der Textkarte des
Rundgangs (`src/ui/tour-overlay.ts`). Dieselbe Wahl steht in Profil → Training und lässt sich dort zeigen.

**Poster-Frame** (Standbild vor dem Abspielen, in App Store Connect wählbar): Szene 1 (Workout-Karte) oder Szene 5
(Säulen des Trainings).

## Regeln von Apple (App Preview)

- 15–30 Sekunden, nur Aufnahmen der App selbst. Texte darüber sind erlaubt (die Textkarte des Rundgangs).
- Keine Hände, Geräterahmen oder Figuren um das Telefon. Maskottchen gehören höchstens in ein Werbevideo für Website
  oder Social Media, nicht in die App-Vorschau.
- iPhone 886 × 1920, iPad 1200 × 1600, 30 fps, H.264 High bis Level 4.0, Stereo-AAC. `scripts/record-preview.ts` prüft
  das nach dem Schnitt (`verify`) und bricht bei einem Verstoß ab.
- Neue Vorschauvideos nimmt App Store Connect nur mit einer neuen Version an. Ein Live-Update ändert das Video nicht.

## Aufnehmen

Auf einem Mac mit Xcode (Simulatoren iPhone 17 Pro Max und iPad Pro 13″) und ffmpeg:

```bash
npm run preview:record
```

Ergebnis in `marketing/app-store/preview/<sprache>/` (nicht versioniert): `iphone-6.9.mp4`, `ipad-13.mp4`, je eine
Übersicht `*-uebersicht.png` und die Rohbilder für die Screenshots. Die Videos lädt man mit der nächsten Store-Version
von Hand in App Store Connect hoch (*App Store → Version → App-Vorschau und Screenshots*).

Vorab im Browser ansehen geht auch: Die App mit `<meta name="mm-record" content="de">` im `<head>` startet den
Rundgang von selbst. So entstand der Probelauf oben (Chromium, 440 × 956 pt mit den Insets des iPhone 17 Pro Max).
Für den App Store zählt aber nur die Aufnahme aus dem Simulator.

## Store-Screenshots

`npm run store:screenshots` nutzt dieselben Szenen (`store1` … `store6`, `scripts/store-screenshots.ts`, `SLIDES`).
Deren Überschriften sind noch von 2.5 (Consulting, Wettkampf mit Ligen) und gehören zu den Store-Texten (Paket S),
die mit dem nächsten Store-Release kommen.
