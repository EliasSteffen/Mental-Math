import type { nudgeReminder as De } from '../de/nudge-reminder.ts';

// Namespace 'nudge', Teil 'reminder.…' (English, v13 E) – muss exakt dieselben Schlüssel wie de/nudge-reminder.ts haben
export const nudgeReminder: Record<keyof typeof De, string> = {};
