# Marke: Calchead

Stand: 2026-12-07 (v16, Gehirn-Workout). Dieses Dokument erzählt, woher die App kommt und wofür sie steht. Name, Logo,
Design und Store-Texte richten sich danach: Wer etwas davon ändert, prüft es zuerst gegen diese Seite.

## Die Geschichte

**Angefangen als Kopfrechner fürs Case-Interview.** Die App entstand am 2026-10-30 als „Kopfrechner“: ein Trainer für
die Rechnungen, die im Consulting-Interview ohne Taschenrechner und unter Zeitdruck kommen – 15 % von 2,4 Mio.,
Wachstum über drei Jahre, die Break-even-Menge. Daher kommen Kategorien wie Business, Exhibits, Überschlag und
Größenordnungen.

**Heute ist sie tägliches Kopfrechentraining.** Mit dem kleinen 1×1, Rechentricks, der Daily, Ligen, Gruppen,
Rennen, Duellen und Erinnerungen ist daraus ein Training für alle geworden, die im Kopf schneller und sicherer
rechnen wollen. Das Case-Interview ist weiterhin ein guter Grund zu üben, aber nicht mehr der einzige.

**Der Name folgt.** Im Store hieß die App bis 2.5.0 „Mental Math“. Der Name beschreibt nur und gehört niemandem:
In den englischen Stores war er schon an eine andere App vergeben, deshalb lehnte App Store Connect am 2026-12-04 die
englischen Sprachen ab. Auch „Calchead“ allein war schon vergeben (öffentlich ist keine App mit dem Namen zu finden, er
ist also wohl nur reserviert). Seit 2.5.2 heißt sie im Store **Calchead: Mental Math**. Ab 2.6.0 heißt sie auch auf
dem Home-Bildschirm, in der App und auf der Website **Calchead**. Die Marke bleibt Calchead.

**Und jetzt Gehirn-Workout (v16).** Neben dem Rechnen gibt es Fokus- und Gedächtnis-Spiele; der Kern der App ist ein
tägliches Workout von etwa fünf Minuten für Erwachsene, die den Kopf fit halten wollen
([PLAN-v16-gehirn-workout.md](PLAN-v16-gehirn-workout.md)). Das Case-Interview bleibt sichtbar (eigene Karte, Case-Ziel).
**Offen vor dem Store-Release 3.0.0:** Passt „Rechenkopf“ noch, wenn Gedächtnis, Logik und Sprache dazukommen? Der
Untertitel „Tägliches Kopfrechentraining“ beschreibt die App nicht mehr ganz. Für Store-Texte gilt weiter: nur
behaupten, was belegt ist – Training verbessert die geübten Aufgaben, nicht allgemein Intelligenz oder Alltag.

## Das Versprechen

Jeden Tag ein paar Minuten, ruhig und konzentriert, bis die Rechnungen sitzen.

Das Design „Ruhiger Fokus“ (docs/DESIGN-MOBILE-FIRST.md, docs/PLAN-ruhiger-fokus.md) setzt das um: Die App
informiert, statt zu urteilen. Es gibt keinen Fehlerton, keine Endlosanimationen und keine Effekte wie am
Spielautomaten. Fortschritt zeigt sie als klare Zeilen und Balken.

## Der Name

- **Calchead** setzt sich aus *calc* und *head* zusammen, wörtlich „Rechenkopf“. Es ist die englische Fassung von
  „Kopfrechner“, dem Namen, mit dem das Projekt begann (das Repository heißt bis heute so).
- Der Ton ist verschmitzt und selbstbewusst, nicht belehrend, ähnlich wie bei *egghead*, nur mit Zahlen. Das Wort ist
  kurz, im Deutschen wie im Englischen aussprechbar und an keine Zielgruppe gebunden.
- **Der Store-Name sagt, wer die App ist und was sie tut:** „Calchead: Mental Math“. Im App Store muss nur der ganze
  Name eindeutig sein. „Mental Math“ trägt den Suchbegriff in allen Sprachen. Der Untertitel ergänzt das Versprechen:
  „Tägliches Kopfrechentraining“ bzw. „Daily arithmetic training“.
- Erscheint die App, die „Calchead“ reserviert hat, kann es zu Verwechslungen kommen. Dann den Namen gegen diese Seite
  neu prüfen.
- Schreibweise: **Calchead**, ein Wort mit großem C. Nicht CalcHead und nicht Calc Head.

## Das Gesicht (Logo)

Das Icon zeigt einen Kopf, der rechnet: Calchead als Gesicht, gebaut aus Rechenzeichen.

| Teil | Form | Farbe | Bedeutung |
| --- | --- | --- | --- |
| Linkes Auge | × (mal) | Verlauf #A78BFA → #7C3AED | zwinkert, die App nimmt sich nicht zu ernst |
| Rechtes Auge | ÷ (geteilt) | Punkte #C4B5FD, Strich #7C3AED | konzentriert sich |
| Mund | Fortschrittsbalken | #7C3AED, teils gefüllt mit #C4B5FD | lächelt; mit jeder Übung wird der Balken voller |
| Grund | abgerundetes Quadrat | #121214 | ruhig, dunkel, wenig Ablenkung |

Quellen: public/favicon.svg, public/icons/icon.svg und das AppIcon in ios/App/App/Assets.xcassets. Das Gesicht wird
nicht umgestaltet, ohne diese Tabelle mitzuändern. Der Mund als Fortschrittsbalken ist die Brücke zur App: Wo sie
Fortschritt zeigt (Tagesziel, Erfolge), darf sie das Bild aufgreifen.

## Farben

| Farbe | Hex | Einsatz |
| --- | --- | --- |
| Nachtgrund | #121214 | Icon-Hintergrund |
| Violett | #7C3AED | Hauptfarbe der Marke: Strich von ÷, Mund |
| Violett hell | #A78BFA | Verlaufsbeginn von × |
| Violett zart | #C4B5FD | Punkte von ÷, gefüllter Teil des Mundes |

Die Themes in der App (Paper, Night, Neon, Aurora) haben eigene Paletten. Die Markenfarben gelten für Icon,
Store-Auftritt und Marketing.

## Stimme

- Deutsch in der Du-Form, Englisch mit *you*. Die Sätze sind kurz, freundlich und konkret.
- Zahlen statt Adjektive: „zehn Aufgaben“ statt „viele Aufgaben“.
- Kein Hype und keine Ausrufezeichen. Fehler werden benannt, nicht bewertet.

## Wo der Name steht (Stand 2.6.0)

| Ort | Stand |
| --- | --- |
| App Store: Name in allen Sprachen (fastlane/metadata/*/name.txt) | Calchead: Mental Math |
| App Store: Untertitel (subtitle.txt) | Tägliches Kopfrechentraining / Daily arithmetic training |
| App Store: Beschreibung (description.txt) | Calchead als tägliches Kopfrechentraining; das Case-Interview hat einen eigenen Abschnitt |
| App Store: Suchbegriffe (keywords.txt) | keine Wörter aus Name und Untertitel; Deutsch mit „kopfrechnen“, „einmaleins“, „einstellungstest“ |
| Name auf dem Home-Bildschirm (CFBundleDisplayName in ios/App/App/Info.plist, capacitor.config.json) | Calchead, ab der Store-Version 2.6.0 (native Änderung, minNative 2.6.0) |
| Texte in der App (i18n, Dokumenttitel src/ui/title.ts, Teilen-Texte und Dateinamen calchead-*), Website, Web-Manifest, Startfehler (public/js/boot-guard.js) | Calchead |
| Datenschutzerklärung und Hilfe (scripts/pages.ts) | Calchead; zur Eindeutigkeit mit Store-Namen und altem Namen: „Calchead (im App Store „Calchead: Mental Math“, früher „Mental Math“)“ |
| Betreff der Feedback-Mails (src/core/feedback.ts), Passkey-Anzeigename (server/auth.ts, AUTH_RP_NAME) | Calchead Feedback / Calchead Fehler; Calchead, sofern AUTH_RP_NAME nicht gesetzt ist |
| Historie (src/releases.ts, CHANGELOG.md, docs/PLAN-*.md) | bleibt „Mental Math“, wo es damals so hieß |
| Domain mental-math.elias-steffen.de, Bundle-ID, Paketname mental-math, Repository | bleiben; technisch, für Nutzer kaum sichtbar und teuer zu ändern |
