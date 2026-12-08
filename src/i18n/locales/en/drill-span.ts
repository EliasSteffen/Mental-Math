// v17 span games (memory): digit span, light sequence, pattern recall – texts for the namespaces 'drill' (board, src/views/drill/boards-span.ts) and 'wissen'
// (Learn page). Spread into drill.ts and wissen.ts; access via t('drill.<game>.…') / t('wissen.<game>.…').
export const drillSpan = {
  'digits.title': 'Digit span',
  'digits.sub': 'See a number briefly, then type it',
  'digits.intro': 'A number appears briefly. Remember it and type it in afterwards. Every number you get right adds a digit.',
  'digits.len': '{n} digits',
  'lights.title': 'Light sequence',
  'lights.sub': 'Tap a sequence of squares back',
  'lights.intro': 'Squares light up one after another. Then tap them in the same order. Every sequence you get right grows by one square.',
  'lights.len': 'Sequence of {n}',
  'pattern.title': 'Pattern recall',
  'pattern.sub': 'Find the squares that lit up',
  'pattern.intro': 'A few squares light up briefly. Then tap exactly those squares. Every pattern you get right has one more square.',
  'pattern.len': '{n} squares',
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
