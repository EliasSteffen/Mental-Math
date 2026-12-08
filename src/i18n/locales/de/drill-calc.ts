// v17 Rechnen mit Eingabe: Kettenrechnen, Schätzen – Texte für die Namespaces 'drill' (Spielfeld, src/views/drill/boards-calc.ts) und 'wissen'
// (Lernen-Seite). Werden in drill.ts und wissen.ts eingemischt; Zugriff über t('drill.<spiel>.…') / t('wissen.<spiel>.…').
export const drillCalc = {
  'chain.title': 'Kettenrechnen',
  'chain.sub': 'Schritt für Schritt im Kopf weiterrechnen',
  'chain.intro': 'Eine Startzahl, dann ein Rechenschritt nach dem anderen. Rechne im Kopf mit und tippe am Ende das Ergebnis.',
  'estimate.title': 'Schätzen',
  'estimate.sub': 'Schnell ungefähr richtig liegen',
  'estimate.intro': 'Schätze das Ergebnis. Liegst du nah genug dran, zählt es – wie nah, steht bei der Aufgabe.',
  'chain.watch': 'Rechne im Kopf mit',
  'chain.type': 'Und das Ergebnis?',
  'chain.traceTitle': 'So lief die Kette',
  'chain.traceAria': 'Zwischenergebnisse der Kette',
  'chain.startAria': 'Startzahl {n}',
  'estimate.hint': 'Schätzen: ±{p} % reicht',
  'estimate.unit': 'Antwort in {unit}',
} as const;

export const wissenCalc = {
  'chain.idea': 'Eine Startzahl, dann ein Rechenschritt nach dem anderen: plus, minus, später mal und geteilt durch. Du hältst nur die laufende Zahl im Kopf und rechnest sie Schritt für Schritt weiter. Das übt, Zwischenergebnisse im Arbeitsgedächtnis zu halten, ohne den Faden zu verlieren.',
  'chain.step1': 'Die Startzahl erscheint, danach nacheinander die Schritte, zum Beispiel „+ 7“ oder „× 3“. Jeder Schritt bleibt nur kurz stehen.',
  'chain.step2': 'Rechne bei jedem Schritt sofort weiter und merke dir nur das aktuelle Zwischenergebnis, nicht die Schritte.',
  'chain.step3': 'Nach dem letzten Schritt tippst du das Ergebnis. War es falsch, siehst du kurz alle Zwischenergebnisse. „Weiter“ überspringt die Kette ohne Fehler.',
  'chain.level': 'Je vier Level kommt eine Stufe dazu: mehr Schritte (von 4 bis 8), zuerst nur plus und minus, dann mal, dann geteilt durch, größere Zahlen und weniger Zeit je Schritt (von 1,6 bis 0,8 Sekunden). Innerhalb einer Stufe steigt das Ziel, wie viele Ketten du in 90 Sekunden lösen musst.',
  'chain.tip': 'Sprich die Zahl innerlich mit, statt sie dir als Bild zu merken. Rundest du beim Rechnen („+ 9“ heißt „+ 10, − 1“), bleibt dir mehr Zeit für den nächsten Schritt.',
  'estimate.idea': 'Du schätzt das Ergebnis, statt es genau auszurechnen. Es zählt, wenn du innerhalb der angegebenen Toleranz liegst. Das ist im Beruf oft das, was zählt: schnell wissen, ob eine Zahl ungefähr stimmt.',
  'estimate.step1': 'Lies die Aufgabe und den Hinweis oben, wie genau du sein musst (zum Beispiel ±10 %).',
  'estimate.step2': 'Runde die Zahlen auf leichte Werte, rechne damit und tippe das Ergebnis. Bei Einheiten wie „Mio.“ tippst du die Zahl in dieser Einheit.',
  'estimate.step3': 'Mit der Eingabetaste oder „Prüfen“ wertest du. Liegst du daneben, siehst du kurz den genauen Wert.',
  'estimate.level': 'Die Toleranz wird mit den Stufen enger: von ±10 % auf ±4 %. Dazu kommen mehr Aufgabenarten, erst Multiplikation und Prozent, dann Division, später große Zahlen mit Einheiten. Innerhalb einer Stufe steigt das Ziel, wie viele Schätzungen du in 60 Sekunden treffen musst.',
  'estimate.tip': 'Rundest du eine Zahl auf, runde die andere ab. So heben sich die Fehler oft gegenseitig auf.',
} as const;
