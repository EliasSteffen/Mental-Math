// v17 math with tiles: number target – texts for the namespaces 'drill' (board, src/views/drill/boards-target.ts) and 'wissen'
// (Learn page). Spread into drill.ts and wissen.ts; access via t('drill.<game>.…') / t('wissen.<game>.…').
export const drillTarget = {
  'target.title': 'Number target',
  'target.sub': 'Build the target from numbers',
  'target.intro': 'Combine the numbers with + − × ÷ until you reach the target. Use each number at most once.',
  'target.goal': 'Target',
  'target.goalAria': 'Target number {n}',
  'target.tilesAria': 'Numbers',
  'target.tileAria': 'Number {v}, tile {n}',
  'target.stepsAria': 'Steps so far',
  'target.opsAria': 'Operators',
  'target.opAdd': 'Plus',
  'target.opSub': 'Minus',
  'target.opMul': 'Times',
  'target.opDiv': 'Divided by',
  'target.undo': 'Undo',
  'target.solve': 'Show solution',
  'target.empty': 'Tap a number, an operator, a number.',
  'target.hintNeg': 'That would be negative. Take the larger number first.',
  'target.hintDiv': 'That does not divide evenly.',
  'target.hintPick': 'Tap a number first.',
  'target.stepSay': '{a} {op} {b} equals {r}',
} as const;

export const wissenTarget = {
  'target.idea': 'You build a target number from a few numbers by combining two at a time. It is mental math with planning: you are not just looking for an answer, you are looking for a route to it.',
  'target.step1': 'Look at the target first and ask whether it fits one of the numbers: is it a multiple, or just above or below one?',
  'target.step2': 'Tap a number, an operator and a second number. The two merge into a new tile with the result, and you carry on with that.',
  'target.step3': 'When a tile shows the target, the puzzle is solved. "Undo" takes back the last step. "Show solution" reveals a shortest route and counts as a mistake.',
  'target.level': 'You start with three numbers and plus and minus. Then a fourth number and times join in, later divide, and finally five numbers including a big one like 25, 50, 75 or 100. Within a stage the target rises: how many puzzles you must solve in 90 seconds.',
  'target.tip': 'Work backwards from the target: 7 × 8 helps for 56, 25 × 4 often for 100. You do not have to use every number, a short route is usually there.',
} as const;
