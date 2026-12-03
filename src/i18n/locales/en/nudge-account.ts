import type { nudgeAccount as De } from '../de/nudge-account.ts';

// Namespace 'nudge', Teil 'account.…' (English, v13 K) – muss exakt dieselben Schlüssel wie de/nudge-account.ts haben
export const nudgeAccount: Record<keyof typeof De, string> = {};
