import type { onboarding as De } from '../de/onboarding.ts';

// Namespace 'onboarding' (English) – muss exakt dieselben Schlüssel wie de/onboarding.ts haben
export const onboarding: Record<keyof typeof De, string> = {
  label: 'Introduction',
  stepOf: 'Step {n} of {total}',
  skip: 'Skip',
  next: 'Next',
  back: 'Back',
  done: 'Let’s go',
  createAccount: 'Create account',
  openAccount: 'Open account',
  replay: 'Show introduction',
  welcomeTitle: 'Welcome to Calchead',
  welcomeText: 'Train your brain in short rounds: math, memory, focus, logic, language and reaction – a few minutes a day is enough. Everything works offline, no account needed.',
  todayTitle: 'Today',
  todayText: 'Your workout of the day: three short games, about 5 minutes, started with one tap. It adapts to your profile.',
  gamesTitle: 'Games', // v16
  gamesText: 'Every game by area, case interview training, and duels or races with friends.', // v16
  learnTitle: 'Learn',
  learnText: 'Look up methods and mental math tricks – with the approach and common mistakes.',
  profileTitle: 'Profile',
  profileText: 'Your brain profile, your streak and all statistics – plus reminders, appearance and, if you like, an account with a passkey to sync.',
  // Einstufungstest als letzter Schritt
  placementTitle: 'Where do you stand?',
  placementText: 'A short placement test – up to 10 tasks, about 2 minutes – sets the difficulty for you. You can also take it later under Games → Math.',
  placementStart: 'Start test',
  later: 'Later',
};
