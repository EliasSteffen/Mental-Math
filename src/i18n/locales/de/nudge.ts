// Namespace 'nudge' (Deutsch, v13) – Hinweise auf dem Ergebnis einer Runde. Je Paket eine eigene Datei mit Präfix,
// damit die Pakete parallel arbeiten können: 'reminder.…' (E), 'account.…' (K), 'friends.…' (F).
import { nudgeReminder } from './nudge-reminder.ts';
import { nudgeAccount } from './nudge-account.ts';
import { nudgeFriends } from './nudge-friends.ts';

export const nudge = { ...nudgeReminder, ...nudgeAccount, ...nudgeFriends } as const;
