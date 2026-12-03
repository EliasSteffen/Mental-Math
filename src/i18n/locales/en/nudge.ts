import type { nudge as De } from '../de/nudge.ts';
import { nudgeReminder } from './nudge-reminder.ts';
import { nudgeAccount } from './nudge-account.ts';
import { nudgeFriends } from './nudge-friends.ts';

// Namespace 'nudge' (English, v13) – muss exakt dieselben Schlüssel wie de/nudge.ts haben
export const nudge: Record<keyof typeof De, string> = { ...nudgeReminder, ...nudgeAccount, ...nudgeFriends };
