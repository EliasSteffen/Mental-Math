// v17 Wiedererkennen (Gedächtnis): Schon gesehen? – Texte für die Namespaces 'drill' (Spielfeld, src/views/drill/boards-seen.ts) und 'wissen'
// (Lernen-Seite). Werden in drill.ts und wissen.ts eingemischt; Zugriff über t('drill.<spiel>.…') / t('wissen.<spiel>.…').
export const drillSeen = {
  'seen.title': 'Schon gesehen?',
  'seen.sub': 'Neues Wort oder schon da gewesen?',
  'seen.intro': 'Wörter erscheinen nacheinander. Sag bei jedem, ob es neu ist oder schon einmal kam. Nach drei Fehlern ist die Runde vorbei.',
  'seen.ask': 'Neu oder schon gesehen?',
  'seen.newBtn': 'Neu',
  'seen.seenBtn': 'Schon gesehen',
  'seen.revealNew': 'Neu',
  'seen.revealSeen': 'Schon gesehen',
  'seen.revealSimilar': 'Neu (ähnlich wie „{word}“)',
} as const;

export const wissenSeen = {
  'seen.idea': 'Du siehst ein Wort nach dem anderen und sagst jedes Mal, ob es neu ist oder schon vorkam. Solche Wiedererkennungsaufgaben nutzt die Gedächtnisforschung seit Langem. Sie zeigen, wie gut du dir etwas merkst, ohne es von selbst abrufen zu müssen.',
  'seen.step1': 'Lies das Wort auf der Karte.',
  'seen.step2': 'Tippe „Neu“, wenn du es in dieser Runde noch nicht gesehen hast, sonst „Schon gesehen“ (auf der Tastatur ← und →).',
  'seen.step3': 'Gleich danach kommt das nächste Wort. Ab dem fünften kommen immer wieder frühere Wörter zurück, auch mehrmals. Nach drei Fehlern ist die Runde vorbei.',
  'seen.level': 'Zuerst liegen zwischen zwei Auftritten eines Worts nur wenige andere, und du hast alle Zeit. Dann wird der Abstand länger, ab Level 9 hast du nur noch ein paar Sekunden je Wort, und ab Level 13 sind manche neue Wörter alten zum Verwechseln ähnlich („Maus“ nach „Haus“). Ein ähnliches Wort ist trotzdem neu. Innerhalb einer Stufe steigt das Ziel.',
  'seen.tip': 'Verlass dich nicht auf ein vages „kommt mir bekannt vor“, sondern such den Moment, in dem du das Wort schon gesehen hast. Ein Bild dazu im Kopf hilft, und bei ähnlichen Wörtern lohnt der Blick auf jeden Buchstaben.',
} as const;
