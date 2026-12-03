import type { nudgeAccount as De } from '../de/nudge-account.ts';

// Namespace 'nudge', Teil 'account.…' (English, v13 K) – muss exakt dieselben Schlüssel wie de/nudge-account.ts haben
export const nudgeAccount: Record<keyof typeof De, string> = {
  'account.dailyTitle': 'Make today’s Daily count?',
  'account.dailyText': 'With an account the Daily counts: everyone gets the same {n} tasks, one attempt each. You haven’t used today’s ranked attempt yet.',
  'account.progressTitle': 'Take your progress with you',
  'account.progressTextApp': 'With an account your streak, league and stats are on your iPad or a new iPhone too – and you can join the leaderboard. No email, just Face ID.',
  'account.progressTextWeb': 'With an account your streak, league and stats are on your other devices too – and you can join the leaderboard. No email, just a passkey (fingerprint or face).',
  'account.create': 'Create account',
  'account.later': 'Later',
  'account.doneTitle': 'You’re signed in',
  'account.dailyDoneText': 'From now on the Daily counts for the leaderboard.',
  'account.progressDoneText': 'Your streak, league and stats now sync with your account.',
  'account.rankedToast': 'Today’s attempt is still open.',
  'account.playRanked': 'Play ranked Daily',
};
