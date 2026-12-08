// v17 math with a choice: true or false, which is bigger – texts for the namespaces 'drill' (board, src/views/drill/boards-check.ts) and 'wissen'
// (Learn page). Spread into drill.ts and wissen.ts; access via t('drill.<game>.…') / t('wissen.<game>.…').
export const drillCheck = {
  'verify.title': 'True or false?',
  'verify.sub': 'Check a calculation: right or wrong',
  'verify.intro': 'A finished calculation appears. Decide quickly: is the result right or not?',
  'compare.title': 'Which is bigger?',
  'compare.sub': 'Compare two calculations',
  'compare.intro': 'Two expressions appear side by side. Tap the bigger one – no need to work it out exactly.',
} as const;

export const wissenCheck = {
  'verify.idea': 'TODO(v17)',
  'verify.step1': 'TODO(v17)',
  'verify.step2': 'TODO(v17)',
  'verify.step3': 'TODO(v17)',
  'verify.level': 'TODO(v17)',
  'verify.tip': 'TODO(v17)',
  'compare.idea': 'TODO(v17)',
  'compare.step1': 'TODO(v17)',
  'compare.step2': 'TODO(v17)',
  'compare.step3': 'TODO(v17)',
  'compare.level': 'TODO(v17)',
  'compare.tip': 'TODO(v17)',
} as const;
