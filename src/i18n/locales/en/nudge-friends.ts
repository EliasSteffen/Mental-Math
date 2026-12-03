import type { nudgeFriends as De } from '../de/nudge-friends.ts';

// Namespace 'nudge', Teil 'friends.…' (English, v13 F) – muss exakt dieselben Schlüssel wie de/nudge-friends.ts haben
export const nudgeFriends: Record<keyof typeof De, string> = {
  'friends.title': 'Great round!',
  'friends.text': 'Challenge a friend: 10 tasks from {cat}. You go first, then send the link – no account needed.',
  'friends.textMixed': 'Challenge a friend: 10 mixed tasks. You go first, then send the link – no account needed.',
  'friends.start': 'Start challenge',
  'friends.dailyTitle': 'Who does better on the Daily?',
  'friends.dailyText': 'Send today’s 15 tasks with your score ({correct}/{n} in {time}). Your friends don’t need an account.',
  'friends.dailyStart': 'Challenge a friend',
  'friends.later': 'Later',
};
