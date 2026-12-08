// v17 Rechnen mit Kacheln: Zahlenziel – Texte für die Namespaces 'drill' (Spielfeld, src/views/drill/boards-target.ts) und 'wissen'
// (Lernen-Seite). Werden in drill.ts und wissen.ts eingemischt; Zugriff über t('drill.<spiel>.…') / t('wissen.<spiel>.…').
export const drillTarget = {
  'target.title': 'Zahlenziel',
  'target.sub': 'Aus Zahlen das Ziel bauen',
  'target.intro': 'Verbinde die Zahlen mit + − × ÷, bis das Ziel dasteht. Jede Zahl darfst du höchstens einmal nutzen.',
  'target.goal': 'Ziel',
  'target.goalAria': 'Zielzahl {n}',
  'target.tilesAria': 'Zahlen',
  'target.tileAria': 'Zahl {v}, Kachel {n}',
  'target.stepsAria': 'Bisherige Schritte',
  'target.opsAria': 'Rechenzeichen',
  'target.opAdd': 'Plus',
  'target.opSub': 'Minus',
  'target.opMul': 'Mal',
  'target.opDiv': 'Geteilt',
  'target.undo': 'Zurück',
  'target.solve': 'Lösung zeigen',
  'target.empty': 'Zahl, Rechenzeichen, Zahl antippen.',
  'target.hintNeg': 'Das wäre negativ. Nimm die größere Zahl zuerst.',
  'target.hintDiv': 'Das geht nicht ohne Rest.',
  'target.hintPick': 'Tippe zuerst eine Zahl an.',
  'target.stepSay': '{a} {op} {b} gleich {r}',
} as const;

export const wissenTarget = {
  'target.idea': 'Aus ein paar Zahlen baust du eine Zielzahl, indem du je zwei davon verrechnest. Das ist Kopfrechnen mit Planung: Du suchst nicht nur ein Ergebnis, sondern einen Weg dorthin.',
  'target.step1': 'Schau zuerst auf das Ziel und überlege, ob es zu einer der Zahlen passt: Ist es ein Vielfaches, liegt es knapp darüber oder darunter?',
  'target.step2': 'Tippe eine Zahl, ein Rechenzeichen und eine zweite Zahl. Die beiden werden zu einer neuen Kachel mit dem Ergebnis, mit der du weiterrechnest.',
  'target.step3': 'Zeigt eine Kachel das Ziel, ist die Aufgabe gelöst. Mit „Zurück“ nimmst du den letzten Schritt zurück. „Lösung zeigen“ verrät einen kürzesten Weg und zählt als Fehler.',
  'target.level': 'Anfangs hast du drei Zahlen mit Plus und Minus. Dann kommen eine vierte Zahl und Mal dazu, später Geteilt und zuletzt fünf Zahlen mit einer großen wie 25, 50, 75 oder 100. Innerhalb einer Stufe steigt das Ziel, wie viele Aufgaben du in 90 Sekunden lösen musst.',
  'target.tip': 'Rechne vom Ziel rückwärts: Für 56 helfen 7 × 8, für 100 oft 25 × 4. Nicht jede Zahl muss gebraucht werden, ein kurzer Weg ist meist da.',
} as const;
