// v17 math with a choice: true or false, which is bigger – texts for the namespaces 'drill' (board, src/views/drill/boards-check.ts) and 'wissen'
// (Learn page). Spread into drill.ts and wissen.ts; access via t('drill.<game>.…') / t('wissen.<game>.…').
export const drillCheck = {
  'verify.title': 'True or false?',
  'verify.sub': 'Check a calculation: right or wrong',
  'verify.intro': 'A finished calculation appears. Decide quickly: is the result right or not?',
  'verify.ask': 'Is the result right?',
  'verify.yes': 'True',
  'verify.no': 'False',
  'verify.aria': 'Calculation: {statement}',
  'compare.title': 'Which is bigger?',
  'compare.sub': 'Compare two calculations',
  'compare.intro': 'Two expressions appear side by side. Tap the bigger one – no need to work it out exactly.',
  'compare.ask': 'Which value is bigger?',
  'compare.left': 'Left',
  'compare.right': 'Right',
  'compare.cardAria': '{side}: {text}',
  'compare.reveal': '{a} vs {b}',
  'compare.hint': 'Arrow keys ← → or tap',
  'compare.hintTouch': 'Tap the bigger card',
} as const;

export const wissenCheck = {
  'verify.idea': 'A finished calculation is on the screen, and you decide: is the result right or not? That is a different angle from working it out: you do not have to find the number, only check that it fits. It is what you do when you skim a bill or a receipt.',
  'verify.step1': 'Read the calculation and estimate first: is the size about right? Often a wrong result stands out right here.',
  'verify.step2': 'Then check the last digit. 7 × 8 ends in 6, never in 4. That catches many mistakes at a glance.',
  'verify.step3': 'Tap “True” or “False” (arrow keys ← →). After a mistake you briefly see the right calculation, then it goes on.',
  'verify.level': 'Half of the results are right. First come the small times tables and simple subtractions, then multiplication and division, percentages and fractions, big numbers with K and M, and finally everything mixed. The wrong results get trickier with the stages: first clearly off, later with the right last digit, two swapped digits or just one digit in the middle off by 1. Within a stage the goal goes up.',
  'verify.tip': 'Do not work everything out. Size and last digit are quicker than the whole result. The digit sum (casting out nines) exposes many errors, just not swapped digits – for those, look at the places one by one.',
  'compare.idea': 'Two expressions sit side by side, and you tap the bigger one. It is not about the exact result but about estimating and comparing. You need that when you weigh prices, amounts or offers against each other.',
  'compare.step1': 'Round both sides roughly and compare the size. Often the difference already shows.',
  'compare.step2': 'If the values are close, look closer: where is one factor bigger and the other smaller? Comparing the factors is often enough.',
  'compare.step3': 'Tap the bigger card (or use the arrow keys ← →). After a mistake you briefly see both values, then it goes on.',
  'compare.level': 'At first the values are far apart (the bigger one is at least 1.25 times the other), then closer and closer, finally only 1 to 5 percent. The tasks get more varied with the stages: first times tables and simple multiplication, then percentages, fractions and two-digit products, later big numbers and estimating tasks, and finally different types against each other. Equal values never appear.',
  'compare.tip': 'Compare instead of calculating: 48 × 52 against 50 × 50 is just short, because 2 × 2 = 4 is missing. With percentages it helps to bring both to the same base, such as 10 %.',
} as const;
