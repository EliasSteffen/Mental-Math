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
  welcomeTitle: 'Willkommen bei Mental Math',
  welcomeText: 'Trainiere Kopfrechnen in kurzen Runden – ein paar Minuten am Tag genügen. Alles funktioniert offline und ganz ohne Konto.',
  todayTitle: 'Heute',
  todayText: 'Hier startest du die tägliche Challenge und dein Training. Nach den ersten Runden richtet sich die Empfehlung nach dir.',
  learnTitle: 'Lernen',
  learnText: 'Methoden und Rechentricks zum Nachschlagen – mit Vorgehen und typischen Fehlern.',
  progressTitle: 'Fortschritt', // v14
  progressText: 'Was du schon sicher kannst und was noch offen ist, deine Fehlermuster und alle Statistiken. Darunter Erfolge: Liga, Orden und Shop.',
  competeTitle: 'Wettkampf',
  competeText: 'Tritt in der täglichen Challenge gegen andere an, mit Ranglisten und Gruppen.',
  profileTitle: 'Profil',
  profileText: 'Tippe oben rechts auf dein Liga-Emblem (am iPad: „Profil“ unten in der Seitenleiste): Erinnerungen, Darstellung und – wenn du willst – ein Konto mit Passkey zum Synchronisieren.',
  // Einstufungstest als letzter Schritt
  placementTitle: 'Wo stehst du?',
  placementText: 'Ein kurzer Einstufungstest – bis zu 10 Aufgaben, ca. 2 Minuten – stellt die Schwierigkeit für dich ein. Du kannst ihn auch später unter Profil (Emblem oben rechts) → Training machen.',
  placementStart: 'Test starten',
  later: 'Später',
} as const;
