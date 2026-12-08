// v17 Spannen-Spiele (Gedächtnis): Zahlen merken, Leuchtfolge, Muster merken – Texte für die Namespaces 'drill' (Spielfeld, src/views/drill/boards-span.ts) und 'wissen'
// (Lernen-Seite). Werden in drill.ts und wissen.ts eingemischt; Zugriff über t('drill.<spiel>.…') / t('wissen.<spiel>.…').
export const drillSpan = {
  'digits.title': 'Zahlen merken',
  'digits.sub': 'Eine Zahl kurz sehen, dann eintippen',
  'digits.intro': 'Eine Zahl erscheint kurz. Merk sie dir und tippe sie danach ein. Mit jeder geschafften Zahl kommt eine Ziffer dazu.',
  'digits.len': '{n} Ziffern',
  'lights.title': 'Leuchtfolge',
  'lights.sub': 'Eine Folge von Feldern nachtippen',
  'lights.intro': 'Felder leuchten nacheinander auf. Tippe sie danach in derselben Reihenfolge an. Jede geschaffte Folge wird ein Feld länger.',
  'lights.len': 'Folge von {n}',
  'pattern.title': 'Muster merken',
  'pattern.sub': 'Leuchtende Felder wiederfinden',
  'pattern.intro': 'Einige Felder leuchten kurz auf. Tippe danach genau diese Felder an. Jedes geschaffte Muster hat ein Feld mehr.',
  'pattern.len': '{n} Felder',
} as const;

export const wissenSpan = {
  'digits.idea': 'TODO(v17)',
  'digits.step1': 'TODO(v17)',
  'digits.step2': 'TODO(v17)',
  'digits.step3': 'TODO(v17)',
  'digits.level': 'TODO(v17)',
  'digits.tip': 'TODO(v17)',
  'lights.idea': 'TODO(v17)',
  'lights.step1': 'TODO(v17)',
  'lights.step2': 'TODO(v17)',
  'lights.step3': 'TODO(v17)',
  'lights.level': 'TODO(v17)',
  'lights.tip': 'TODO(v17)',
  'pattern.idea': 'TODO(v17)',
  'pattern.step1': 'TODO(v17)',
  'pattern.step2': 'TODO(v17)',
  'pattern.step3': 'TODO(v17)',
  'pattern.level': 'TODO(v17)',
  'pattern.tip': 'TODO(v17)',
} as const;
