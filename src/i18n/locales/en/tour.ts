import type { tour as De } from '../de/tour.ts';

// Namespace 'tour' (English) – muss exakt dieselben Schlüssel wie de/tour.ts haben
export const tour: Record<keyof typeof De, string> = {
  label: 'Tour',
  pause: 'Pause',
  resume: 'Resume',
  back: 'Previous chapter',
  next: 'Next chapter',
  skip: 'End',
  welcomeTitle: 'Welcome to Calchead',
  welcomeText: 'Train mental math for case interviews: in short rounds, offline and without an account. Shall I show you what it can do?',
  welcomeStart: 'Start the tour · about 90 seconds',
  welcomeLater: 'Explore on my own',
  endTitle: 'That’s it. Your turn!',
  endText: 'A short placement test with up to 10 tasks sets the difficulty for you. Everything in the tour was sample data, your progress starts now.',
  endLater: 'Start right away',
  replay: 'Take the tour',
  replaySub: 'The whole app in about 90 seconds',
  replayChapters: 'Single chapters',
  replayAll: 'Whole tour',
  chStart: 'Welcome',
  chToday: 'Today',
  chTask: 'Tasks',
  chMistake: 'Learning from mistakes',
  chLearn: 'Learn',
  chGames: 'Games', // v16
  chAchievements: 'Achievements',
  chStats: 'Statistics',
  chProgress: 'Progress', // v14
  chTabs: 'Reorganised',
  chSettings: 'Settings',
  chIpad: 'On iPad',
  start: 'Five minutes of brain workout a day – plus mental math for case interviews. Let me show you how it works. Everything here is sample data.', // v16
  todayHero: 'At the top is what is up today, matching your focus and your level. One tap starts it.', // v18
  todayStatus: 'Here you see how many rounds you have played today and how long your streak has been running.',
  todayTiles: 'Below are more ways to practise, such as the mini case like in the interview. All games are under “Games”.', // v18
  taskQuestion: 'This is a task: large, calm and without rush.',
  taskRight: 'Correct! You immediately see how fast you were.',
  taskYou: 'Your turn: work it out in your head and type the result.',
  taskDone: 'Well done. Every round is that simple.',
  mistakeIntro: 'And if something goes wrong? Happening on purpose right now.',
  mistakeSheet: 'One zero too many. The app spots the mistake and shows the solution with your exact numbers.',
  learnList: 'Every task type has a method you can look up.',
  learnMethod: 'Idea, approach, example and typical mistakes at a glance.',
  learnGuide: 'Work through the trick step by step yourself, with help exactly where you get stuck.',
  gamesDomains: 'Each area has its own colour: math, focus and memory. Every game has 20 levels, and a good result unlocks the next one.', // v16
  gamesFriends: 'With friends: duel, rocket race and the competitions with leaderboards.', // v16
  competeDaily: 'Everyone gets the same tasks, and you have exactly one attempt.',
  progressFocus: 'Green is solid, grey is still open. “Targeted practice” takes on your weakest section.',
  profileBrain: 'Your brain profile: a score from 0 to 100 per area, based on your levels and results. Below it: streak, progress and achievements.', // v16
  progressAchievements: 'Below: your error patterns, achievements and all statistics.', // v16
  achQuests: 'Three small quests a day. Finish them all to collect stars for the weekly chest.',
  achBadges: 'You earn badges for milestones, in bronze, silver and gold.', // v16
  statsRow: 'Below that you find the statistics: week, categories, history and mistakes.',
  settingsTab: 'Under “Profile” you find your brain profile, your account and the settings.', // v16
  v2Tabs: 'Reorganised: Today, Learn, Achievements and Compete. Progress is now called Achievements.',
  settingsMenu: 'In your profile you set everything up, neatly sorted into menus.',
  settingsTraining: 'Training: how hard it gets, your daily goal, round length and which categories you practice.',
  settingsAdvanced: 'Advanced: what happens during a round, keypad and digit order, confetti and the placement test.',
  settingsLook: 'Appearance: theme, language, sound and haptics. Let’s try another theme.',
  settingsThemeDone: 'Changes apply instantly. Each setting explains what it does.',
  v2Menus: 'Settings are now sorted into menus, and each row shows its current state.',
  v2Sidebar: 'On iPad you now navigate with the sidebar.',
  v2Keypad: 'And in landscape you decide where the keypad sits.',
  store1: 'A daily workout for your whole mind', // v18
  store2: 'Short rounds against the clock',
  store3: 'Understand every mistake',
  store4: 'Learn the tricks',
  store5: 'Math, focus, memory – every game with 20 levels', // v16
  store6: 'Your brain profile shows where you stand', // v16
  storeFocus: 'Rather just crunch numbers? You choose the focus', // v18
  storeTraining: 'Mental arithmetic, better step by step', // v18
  store7: 'Calchead',
};
