// v17 math with tiles: number target – texts for the namespaces 'drill' (board, src/views/drill/boards-target.ts) and 'wissen'
// (Learn page). Spread into drill.ts and wissen.ts; access via t('drill.<game>.…') / t('wissen.<game>.…').
export const drillTarget = {
  'target.title': 'Number target',
  'target.sub': 'Build the target from numbers',
  'target.intro': 'Combine the numbers with + − × ÷ until you reach the target. Use each number at most once.',
} as const;

export const wissenTarget = {
  'target.idea': 'TODO(v17)',
  'target.step1': 'TODO(v17)',
  'target.step2': 'TODO(v17)',
  'target.step3': 'TODO(v17)',
  'target.level': 'TODO(v17)',
  'target.tip': 'TODO(v17)',
} as const;
