import type { nudgeFriends as De } from '../de/nudge-friends.ts';

// Namespace 'nudge', Teil 'friends.…' (English, v13 F) – muss exakt dieselben Schlüssel wie de/nudge-friends.ts haben
export const nudgeFriends: Record<keyof typeof De, string> = {};
