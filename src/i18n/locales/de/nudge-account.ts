// Namespace 'nudge', Teil 'account.…' (Deutsch, v13 K – Konto). Schlüssel immer mit Präfix 'account.'.
export const nudgeAccount = {
  // K1: nach der ungewerteten Daily
  'account.dailyTitle': 'Heute noch in die Rangliste?',
  'account.dailyText': 'Mit Konto zählt die Daily: alle bekommen dieselben {n} Aufgaben, jede Person hat einen Versuch. Die gewertete Daily von heute hast du noch frei.',
  // K2: nach ≥ 3 Runden an ≥ 2 Tagen (App nennt Face ID, die Website den Passkey)
  'account.progressTitle': 'Nimm deinen Fortschritt mit',
  'account.progressTextApp': 'Mit einem Konto sind Serie, Liga und Statistik auch auf dem iPad oder einem neuen iPhone da – und du kannst in der Rangliste mitspielen. Ohne E-Mail, nur mit Face ID.',
  'account.progressTextWeb': 'Mit einem Konto sind Serie, Liga und Statistik auch auf deinen anderen Geräten da – und du kannst in der Rangliste mitspielen. Ohne E-Mail, nur mit einem Passkey (Fingerabdruck oder Gesicht).',
  'account.create': 'Konto anlegen',
  'account.later': 'Später',
  // Nach der Anmeldung (Karte bleibt als ruhige Bestätigung stehen)
  'account.doneTitle': 'Du bist angemeldet',
  'account.dailyDoneText': 'Ab jetzt zählt die Daily für die Rangliste.',
  'account.progressDoneText': 'Serie, Liga und Statistik werden jetzt mit deinem Konto abgeglichen.',
  // K1: Toast nach der Anmeldung
  'account.rankedToast': 'Dein Versuch für heute ist noch frei.',
  'account.playRanked': 'Gewertete Daily spielen',
} as const;
