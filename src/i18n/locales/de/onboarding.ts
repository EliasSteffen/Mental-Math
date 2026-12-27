// Namespace 'onboarding' (Deutsch) – Einführung beim ersten Start; Zugriff über t('onboarding.key')
export const onboarding = {
  label: 'Einführung',
  stepOf: 'Schritt {n} von {total}',
  skip: 'Überspringen',
  next: 'Weiter',
  back: 'Zurück',
  done: 'Los geht’s',
  createAccount: 'Konto anlegen',
  openAccount: 'Konto öffnen',
  replay: 'Einführung ansehen',
  welcomeTitle: 'Willkommen bei Calchead',
  welcomeText: 'Trainiere dein Gehirn in kurzen Runden: Rechnen, Gedächtnis, Fokus, Logik, Sprache und Reaktion – ein paar Minuten am Tag genügen. Alles funktioniert offline und ganz ohne Konto.',
  todayTitle: 'Heute',
  todayText: 'Dein Workout des Tages: drei kurze Spiele, ca. 5 Minuten, mit einem Tipp gestartet. Es richtet sich nach deinem Profil.',
  gamesTitle: 'Spiele', // v16
  gamesText: 'Alle Spiele nach Bereich, das Training fürs Case Interview und Duell oder Rennen mit Freunden.', // v16
  learnTitle: 'Lernen',
  learnText: 'Methoden und Rechentricks zum Nachschlagen – mit Vorgehen und typischen Fehlern.',
  profileTitle: 'Profil',
  profileText: 'Dein Gehirnprofil, deine Serie und alle Statistiken – dazu Erinnerungen, Darstellung und, wenn du willst, ein Konto mit Passkey zum Synchronisieren.',
  // Einstufungstest als letzter Schritt
  placementTitle: 'Wo stehst du?',
  placementText: 'Ein kurzer Einstufungstest – bis zu 10 Aufgaben, ca. 2 Minuten – stellt die Schwierigkeit für dich ein. Du kannst ihn auch später unter Spiele → Rechnen machen.',
  placementStart: 'Test starten',
  later: 'Später',
} as const;
