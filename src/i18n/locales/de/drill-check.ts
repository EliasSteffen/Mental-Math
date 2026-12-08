// v17 Rechnen mit Entscheidung: Stimmt das?, Was ist größer? – Texte für die Namespaces 'drill' (Spielfeld, src/views/drill/boards-check.ts) und 'wissen'
// (Lernen-Seite). Werden in drill.ts und wissen.ts eingemischt; Zugriff über t('drill.<spiel>.…') / t('wissen.<spiel>.…').
export const drillCheck = {
  'verify.title': 'Stimmt das?',
  'verify.sub': 'Rechnung prüfen: richtig oder falsch',
  'verify.intro': 'Eine fertige Rechnung erscheint. Entscheide schnell: Stimmt das Ergebnis oder nicht?',
  'verify.ask': 'Stimmt das Ergebnis?',
  'verify.yes': 'Stimmt',
  'verify.no': 'Stimmt nicht',
  'verify.aria': 'Rechnung: {statement}',
  'compare.title': 'Was ist größer?',
  'compare.sub': 'Zwei Rechnungen vergleichen',
  'compare.intro': 'Zwei Ausdrücke stehen nebeneinander. Tippe den größeren – genau ausrechnen musst du nicht.',
  'compare.ask': 'Welcher Wert ist größer?',
  'compare.left': 'Links',
  'compare.right': 'Rechts',
  'compare.cardAria': '{side}: {text}',
  'compare.reveal': '{a} gegen {b}',
  'compare.hint': 'Pfeiltasten ← → oder antippen',
  'compare.hintTouch': 'Tippe auf die größere Karte',
} as const;

export const wissenCheck = {
  'verify.idea': 'Eine fertige Rechnung steht da, und du entscheidest: Stimmt das Ergebnis oder nicht? Das ist ein anderer Blick auf Rechnen als beim Ausrechnen: Du musst nicht die Zahl finden, nur prüfen, ob sie passt. Genau das tust du im Alltag, wenn du eine Rechnung oder einen Kassenzettel überfliegst.',
  'verify.step1': 'Lies die Rechnung und schätze erst grob: Passt die Größenordnung? Oft fällt ein falsches Ergebnis schon hier auf.',
  'verify.step2': 'Prüfe dann die letzte Ziffer. 7 × 8 endet auf 6, nie auf 4. Das erwischt viele Fehler in einem Blick.',
  'verify.step3': 'Tippe „Stimmt“ oder „Stimmt nicht“ (Pfeiltasten ← →). Bei einem Fehler siehst du kurz die richtige Rechnung, dann geht es weiter.',
  'verify.level': 'In der Hälfte der Fälle stimmt das Ergebnis. Zuerst gibt es das kleine Einmaleins und einfache Subtraktionen, dann Mal- und Geteilt-Aufgaben, Prozente und Brüche, große Zahlen mit Tsd. und Mio., zuletzt alles gemischt. Die falschen Ergebnisse werden mit den Stufen raffinierter: erst deutlich daneben, später mit richtiger letzter Ziffer, einem Zahlendreher oder nur einer Stelle in der Mitte um 1 daneben. Innerhalb einer Stufe steigt das Ziel.',
  'verify.tip': 'Rechne nicht alles aus. Größenordnung und letzte Ziffer sind schneller als das ganze Ergebnis. Die Quersumme (Neunerprobe) verrät viele Fehler, nur einen Zahlendreher nicht – da hilft es, die Stellen einzeln anzuschauen.',
  'compare.idea': 'Zwei Ausdrücke stehen nebeneinander, und du tippst den größeren. Es geht nicht ums genaue Ergebnis, sondern ums Abschätzen und Vergleichen. Das brauchst du, wenn du Preise, Mengen oder Angebote gegeneinander abwägst.',
  'compare.step1': 'Runde beide Seiten grob und vergleiche die Größenordnung. Meist ist der Unterschied schon dabei sichtbar.',
  'compare.step2': 'Liegen die Werte nah beieinander, rechne genauer: Wo ist ein Faktor größer, wo der andere kleiner? Oft reicht dieser Vergleich der Faktoren.',
  'compare.step3': 'Tippe die größere Karte (oder Pfeiltaste ← →). Bei einem Fehler siehst du kurz beide Werte, dann geht es weiter.',
  'compare.level': 'Zuerst liegen die Werte weit auseinander (die größere ist mindestens 1,25-mal so groß), dann immer näher, zuletzt nur noch 1 bis 5 Prozent. Die Aufgaben werden mit den Stufen vielfältiger: erst Einmaleins und einfache Malaufgaben, dann Prozente, Brüche und zweistellige Produkte, später große Zahlen und Schätzaufgaben, zuletzt auch verschiedene Typen gegeneinander. Gleich große Werte kommen nie vor.',
  'compare.tip': 'Vergleiche, statt auszurechnen: 48 × 52 gegen 50 × 50 ist knapp daneben, weil 2 × 2 = 4 fehlt. Bei Prozenten hilft es, beide auf dieselbe Grundlage zu bringen, etwa auf 10 %.',
} as const;
