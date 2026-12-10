// Namespace 'drill' (Deutsch) – v16 B2 Denkspiele (core/drill.ts, views/drill/*): Logik, Sprache, Reaktion.
// Zugriff über t('drill.key').
import { drillSpan } from './drill-span.ts';
import { drillSeen } from './drill-seen.ts';
import { drillCalc } from './drill-calc.ts';
import { drillCheck } from './drill-check.ts';
import { drillTarget } from './drill-target.ts';
export const drill = {
  // Namen, Unterzeilen und Anleitung je Spiel
  'sequence.title': 'Zahlenfolgen',
  'sequence.sub': 'Welche Zahl kommt als Nächstes?',
  'sequence.intro': 'Finde die Regel hinter der Reihe und tippe die nächste Zahl.',
  'balance.title': 'Waage',
  'balance.sub': 'Gewichte aus Waagen erschließen',
  'balance.intro': 'Jede Waage ist im Gleichgewicht. Finde heraus, wie schwer die gesuchte Form ist.',
  'anagram.title': 'Wortsalat',
  'anagram.sub': 'Gemischte Buchstaben ordnen',
  'anagram.intro': 'Tippe die Buchstaben in der richtigen Reihenfolge, bis das Wort dasteht.',
  'opposite.title': 'Gegenteil',
  'opposite.sub': 'Das Gegenteil finden, schnell',
  'opposite.intro': 'Wähle das Gegenteil. Vorsicht: Manche Antworten klingen nur ähnlich.',
  'flanker.title': 'Pfeile',
  'flanker.sub': 'Nur der mittlere Pfeil zählt',
  'flanker.intro': 'Wohin zeigt der mittlere Pfeil? Lass dich von den Nachbarn nicht ablenken.',
  'gonogo.title': 'Los / Stopp',
  'gonogo.sub': 'Tippen – oder bewusst nicht',
  'gonogo.intro': 'Tippe, sobald ein Kreis erscheint. Bei einem Quadrat: nicht tippen.',
  // Runde
  goalTitle: 'Dein Ziel',
  start: 'Start',
  again: 'Nochmal',
  meta: '{domain} · Level {n} · {s} s',
  abort: 'Runde abbrechen',
  abortTitle: 'Runde abbrechen?',
  abortText: 'Die Runde wird beendet und zählt nicht.',
  abortConfirm: 'Abbrechen',
  abortKeep: 'Weiterspielen',
  timeUp: 'Zeit!',
  timeLeft: 'Restzeit',
  scoreAria: '{n} richtig',
  countAria: 'Level {level}. Gleich geht es los.',
  goAria: 'Los',
  skip: 'Weiter',
  rightWas: 'Richtig: {answer}',
  right: 'Richtig',
  wrong: 'Falsch',
  // Zahlenfolgen
  'sequence.ask': 'Welche Zahl kommt als Nächstes?',
  'sequence.aria': 'Reihe: {terms}, und dann?',
  // Waage
  'balance.ask': 'Wie schwer ist {shape}?',
  'balance.scaleAria': 'Waage im Gleichgewicht: {left} gleich {right}',
  'balance.plus': 'plus',
  'shape.triangle': 'das Dreieck',
  'shape.circle': 'der Kreis',
  'shape.square': 'das Quadrat',
  'shape.diamond': 'die Raute',
  // Wortsalat
  'anagram.ask': 'Welches Wort ist das?',
  'anagram.lettersAria': 'Gemischte Buchstaben',
  'anagram.wordAria': 'Dein Wort: {word}',
  'anagram.undo': 'Letzten Buchstaben zurück',
  'anagram.retry': 'Das ist es nicht – noch einmal.',
  // Gegenteil
  'opposite.ask': 'Was ist das Gegenteil?',
  // Pfeile
  'flanker.ask': 'Wohin zeigt der mittlere Pfeil?',
  'flanker.left': 'Links',
  'flanker.right': 'Rechts',
  'flanker.rowAria': 'Pfeile, der mittlere zeigt nach {dir}',
  'flanker.dirLeft': 'links',
  'flanker.dirRight': 'rechts',
  // Los / Stopp
  'gonogo.tap': 'Tippen',
  'gonogo.go': 'Kreis – tippen',
  'gonogo.stop': 'Quadrat – nicht tippen',
  'gonogo.wait': 'Warten',
  'gonogo.legend': '● tippen · ■ nicht tippen',
  'gonogo.resultMeta': '{misses} verpasst · {falseAlarms} falsch getippt',
  'gonogo.rt': 'Ø Reaktion {ms} ms',
  // Ergebnis
  resultMeta: '{wrong} falsch · Ziel {target}',
  // v17: Spiele je Gruppe aus drill-*.ts
  ...drillSpan,
  ...drillSeen,
  ...drillCalc,
  ...drillCheck,
  ...drillTarget,
  // v17 Runde: vorzeitig vorbei, Spannen-Ergebnis, freie Variante
  over: 'Runde vorbei',
  freePractice: 'Lieber frei üben, ohne Level',
  spanGoal: 'Du startest mit Länge {start}. Schaffst du {up}, steigt das Level.',
  spanNone: 'Keine Länge geschafft',
  spanMeta: '{wrong} Fehler · Start {start}',
  spanRecord: 'Rekord {n}',
  spanNewRecord: 'Neuer Rekord',
  spanUpText: 'Du hast mehr als die Startlänge geschafft. Nächstes Mal geht es länger los.',
  spanDownText: 'Die Startlänge war diesmal zu viel. Nächstes Mal geht es etwas kürzer los.',
  spanStayText: 'Schaffst du Länge {up}, steigt das Level.',
  spanLenAria: 'Länge {n}',
} as const;
