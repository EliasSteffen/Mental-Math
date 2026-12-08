// v17 math with typed answers: chain calculation, estimation – texts for the namespaces 'drill' (board, src/views/drill/boards-calc.ts) and 'wissen'
// (Learn page). Spread into drill.ts and wissen.ts; access via t('drill.<game>.…') / t('wissen.<game>.…').
export const drillCalc = {
  'chain.title': 'Chain calculation',
  'chain.sub': 'Keep calculating step by step in your head',
  'chain.intro': 'A starting number, then one step after another. Keep track in your head and type the result at the end.',
  'estimate.title': 'Estimation',
  'estimate.sub': 'Be roughly right, fast',
  'estimate.intro': 'Estimate the result. If you are close enough, it counts – the task shows how close.',
  'chain.watch': 'Calculate along in your head',
  'chain.type': 'And the result?',
  'chain.traceTitle': 'How the chain went',
  'chain.traceAria': 'Intermediate results of the chain',
  'chain.startAria': 'Start number {n}',
  'estimate.hint': 'Estimate: ±{p} % is enough',
  'estimate.unit': 'Answer in {unit}',
} as const;

export const wissenCalc = {
  'chain.idea': 'A start number, then one step after another: plus, minus, later times and divided by. You only hold the running number in your head and carry it forward step by step. This trains keeping intermediate results in working memory without losing the thread.',
  'chain.step1': 'The start number appears, then the steps one after another, for example "+ 7" or "× 3". Each step stays on screen only briefly.',
  'chain.step2': 'Calculate right away at each step and remember only the current intermediate result, not the steps.',
  'chain.step3': 'After the last step, type the result. If it was wrong, you briefly see all intermediate results. "Skip" passes on a chain without counting a mistake.',
  'chain.level': 'Every four levels a new tier begins: more steps (from 4 to 8), first only plus and minus, then times, then divided by, larger numbers and less time per step (from 1.6 to 0.8 seconds). Within a tier the target rises: how many chains you need to solve in 90 seconds.',
  'chain.tip': 'Say the number silently to yourself instead of trying to picture it. If you round as you go ("+ 9" means "+ 10, − 1"), you keep more time for the next step.',
  'estimate.idea': 'You estimate the result instead of working it out exactly. It counts if you are within the stated tolerance. That is often what matters at work: quickly knowing whether a number is roughly right.',
  'estimate.step1': 'Read the task and the note above it saying how precise you need to be (for example ±10 %).',
  'estimate.step2': 'Round the numbers to easy values, calculate with them and type the result. With a unit such as M (million) or B (billion), type the number in that unit.',
  'estimate.step3': 'Press Enter or "Check" to submit. If you are off, you briefly see the exact value.',
  'estimate.level': 'The tolerance gets tighter with each tier, from ±10 % to ±4 %. More kinds of tasks join in: first multiplication and percentages, then division, later large numbers with units. Within a tier the target rises: how many estimates you need to hit in 60 seconds.',
  'estimate.tip': 'If you round one number up, round the other down. That way the errors often cancel out.',
} as const;
