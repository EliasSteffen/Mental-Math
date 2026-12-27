// v17 recognition (memory): Seen it? – texts for the namespaces 'drill' (board, src/views/drill/boards-seen.ts) and 'wissen'
// (Learn page). Spread into drill.ts and wissen.ts; access via t('drill.<game>.…') / t('wissen.<game>.…').
export const drillSeen = {
  'seen.title': 'Seen it?',
  'seen.sub': 'New word, or has it come up before?',
  'seen.intro': 'Words appear one after another. For each one, say whether it is new or has come up before. Three mistakes end the round.',
  'seen.ask': 'New or seen before?',
  'seen.newBtn': 'New',
  'seen.seenBtn': 'Seen it',
  'seen.revealNew': 'New',
  'seen.revealSeen': 'Seen it',
  'seen.revealSimilar': 'New (similar to “{word}”)',
} as const;

export const wissenSeen = {
  'seen.idea': 'You see one word after another and say each time whether it is new or has come up before. Memory research has used recognition tasks like this for a long time. They show how well you remember something without having to recall it on your own.',
  'seen.step1': 'Read the word on the card.',
  'seen.step2': 'Tap “New” if you haven’t seen it in this round, otherwise “Seen it” (on a keyboard, ← and →).',
  'seen.step3': 'The next word follows right away. From the fifth word on, earlier words keep coming back, sometimes more than once. Three mistakes end the round.',
  'seen.level': 'At first only a few other words come between two appearances of a word, and you have all the time you need. Then the gap grows, from level 9 you get just a few seconds per word, and from level 13 some new words look a lot like old ones (“mouse” after “house”). A similar word is still new. Within a stage the goal goes up.',
  'seen.tip': 'Don’t rely on a vague “feels familiar”. Look for the moment you saw the word before. A picture in your mind helps, and with look-alike words it pays to check every letter.',
} as const;
