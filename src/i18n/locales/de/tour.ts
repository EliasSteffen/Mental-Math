// Namespace 'tour' (Deutsch) – Rundgang, Begrüßung und Store-Video; Zugriff über t('tour.key')
export const tour = {
  label: 'Rundgang',
  pause: 'Anhalten',
  resume: 'Weiterlaufen lassen',
  back: 'Vorheriges Kapitel',
  next: 'Nächstes Kapitel',
  skip: 'Beenden',
  // Begrüßung und Ende
  welcomeTitle: 'Willkommen bei Calchead',
  welcomeText: 'Trainiere Kopfrechnen fürs Case Interview: in kurzen Runden, offline und ohne Konto. Soll ich dir zeigen, was alles geht?',
  welcomeStart: 'Rundgang starten · ca. 90 Sekunden',
  welcomeLater: 'Selbst entdecken',
  endTitle: 'Das war’s. Jetzt du!',
  endText: 'Ein kurzer Einstufungstest mit bis zu 10 Aufgaben stellt die Schwierigkeit für dich ein. Alles aus dem Rundgang waren Beispieldaten, dein Fortschritt beginnt jetzt.',
  endLater: 'Direkt loslegen',
  replay: 'Rundgang ansehen',
  replaySub: 'Die ganze App in rund 90 Sekunden',
  replayChapters: 'Einzelne Kapitel',
  replayAll: 'Ganzer Rundgang',
  // Kapitel
  chStart: 'Willkommen',
  chToday: 'Heute',
  chTask: 'Aufgaben',
  chMistake: 'Aus Fehlern lernen',
  chLearn: 'Lernen',
  chGames: 'Spiele', // v16
  chAchievements: 'Erfolge',
  chStats: 'Statistik',
  chProgress: 'Fortschritt', // v14
  chTabs: 'Neu sortiert',
  chSettings: 'Einstellungen',
  chIpad: 'Auf dem iPad',
  start: 'Fünf Minuten Gehirn-Workout am Tag – und Kopfrechnen fürs Case Interview. Ich zeige dir, wie es funktioniert. Alles hier sind Beispieldaten.', // v16
  todayHero: 'Jeden Tag stellt dir die App ein Workout aus drei Spielen zusammen, passend zu deinem Gehirnprofil. Ein Tipp startet es.', // v16
  todayStatus: 'Hier siehst du, wie viele Runden du heute geschafft hast und wie lange deine Serie schon läuft.',
  todayTiles: 'Lieber selbst wählen? Alle Spiele stehen unter „Spiele“, den Mini-Case wie im Interview findest du direkt hier.', // v16
  taskQuestion: 'So sieht eine Aufgabe aus: groß, ruhig und ohne Hektik.',
  taskRight: 'Richtig! Du siehst sofort, wie schnell du warst.',
  taskYou: 'Jetzt du: Rechne im Kopf und tippe das Ergebnis ein.',
  taskDone: 'Gut gemacht. So einfach geht jede Runde.',
  mistakeIntro: 'Und wenn etwas schiefgeht? Passiert hier gleich absichtlich.',
  mistakeSheet: 'Eine Null zu viel. Die App erkennt den Fehler und zeigt dir den Lösungsweg mit genau deinen Zahlen.',
  learnList: 'Zu jedem Aufgabentyp gibt es die passende Methode zum Nachschlagen.',
  learnMethod: 'Idee, Vorgehen, Beispiel und typische Fehler auf einen Blick.',
  learnGuide: 'Schritt für Schritt rechnest du den Trick selbst nach, mit Hilfe genau an der Stelle, an der es hakt.',
  gamesDomains: 'Jeder Bereich hat seine Farbe: Rechnen, Fokus und Gedächtnis. Jedes Spiel hat 20 Level, das nächste schaltest du mit einem guten Ergebnis frei.', // v16
  gamesFriends: 'Mit Freunden: Duell, Raketen-Rennen und die Wettbewerbe mit Ranglisten.', // v16
  competeDaily: 'Alle bekommen dieselben Aufgaben, und du hast genau einen Versuch.',
  progressFocus: 'Grün sitzt, grau ist noch offen. „Gezielt üben“ nimmt sich den schwächsten Abschnitt vor.',
  profileBrain: 'Dein Gehirnprofil: ein Wert von 0 bis 100 je Bereich, aus deinen Leveln und Ergebnissen. Darunter Serie, Fortschritt und Erfolge.', // v16
  progressAchievements: 'Darunter: deine Fehlermuster, Erfolge und alle Statistiken.', // v16
  achQuests: 'Drei kleine Quests pro Tag. Wer alle schafft, sammelt Sterne für die Wochentruhe.',
  achBadges: 'Orden bekommst du für Meilensteine, in Bronze, Silber und Gold.', // v16
  statsRow: 'Darunter liegt die Statistik: Woche, Kategorien, Verlauf und Fehler.',
  settingsTab: 'Unter „Profil“ liegen dein Gehirnprofil, dein Konto und die Einstellungen.', // v16
  v2Tabs: 'Neu sortiert: Heute, Lernen, Erfolge und Wettkampf. Fortschritt heißt jetzt Erfolge.',
  settingsMenu: 'Im Profil stellst du alles ein, übersichtlich in Menüs sortiert.',
  settingsTraining: 'Training: wie schwer es wird, dein Tagesziel, die Rundenlänge und welche Kategorien du übst.',
  settingsAdvanced: 'Erweitert: was während der Runde passiert, Tastenfeld und Ziffernreihenfolge, Konfetti und der Einstufungstest.',
  settingsLook: 'Darstellung: Theme, Sprache, Ton und Haptik. Probieren wir ein anderes Theme.',
  settingsThemeDone: 'Änderungen gelten sofort. Bei jeder Einstellung steht, was sie macht.',
  // Update 2.0
  v2Menus: 'Die Einstellungen sind jetzt in Menüs sortiert, und jede Zeile zeigt ihren aktuellen Stand.',
  v2Sidebar: 'Auf dem iPad navigierst du jetzt über die Seitenleiste.',
  v2Keypad: 'Und im Querformat bestimmst du selbst, wo das Tastenfeld steht.',
  // Store-Video (15–30 Sekunden)
  store1: 'Fünf Minuten Gehirn-Workout am Tag', // v16
  store2: 'Kurze Runden, jeden Tag',
  store3: 'Verstehe jeden Fehler',
  store4: 'Lerne die Tricks',
  store5: 'Rechnen, Fokus, Gedächtnis – jedes Spiel mit 20 Leveln', // v16
  store6: 'Dein Gehirnprofil zeigt, wo du stehst', // v16
  store7: 'Calchead',
} as const;
