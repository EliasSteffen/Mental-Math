// Hinweis „Freund herausfordern“ nach guten Runden (v13 F3). Wann er kommt (gute Runde, ab der 2. Runde, Pausen,
// Obergrenze), steht in core/nudge.ts; hier nur die Karte. Nach der ungewerteten Daily geht dieselbe Tagesrunde samt
// eigenem Ergebnis raus – sie hat für alle dieselben Aufgaben. Training, Kette, Case und Parallel waren adaptiv und
// lassen sich nicht wiederholen: Dort legt man eine neue Herausforderung vor (10 Aufgaben, Kategorie der Runde).
import { CATEGORIES } from '../core/catalog.ts';
import { duelCategoryFor, type DuelStats } from '../core/duel-link.ts';
import type { NudgeRound } from '../core/nudge.ts';
import { fmtSeconds } from '../core/numbers.ts';
import { dayKey } from '../core/progress.ts';
import { getDailyResults } from '../data/storage.ts';
import { t } from '../i18n/index.ts';
import { nudgeCard, type NudgeCard } from '../ui/nudge.ts';
import { startNewDuel } from '../views/duel.ts';
import { openDuelShare } from './duel.ts';
import { registerNudge } from './nudge.ts';

/**
 * Ergebnis der eben gespielten ungewerteten Daily: showResult speichert es vor dem Hinweis (mit Punkten und genauer
 * Gesamtzeit, die NudgeRound nicht kennt). null, wenn es nicht zu dieser Runde passt – dann lieber keine Karte.
 */
function dailyStats(round: NudgeRound): { day: string; mine: DuelStats } | null {
  const day = dayKey(round.startedAt);
  const r = getDailyResults()[day];
  if (!r || r.n !== round.n || r.correct !== round.correct || r.ts < round.startedAt) return null;
  return { day, mine: { c: r.correct, p: r.points, t: r.timeMs } };
}

/** Daily: „Wer schafft die Daily besser?“ → Teilen-Sheet mit der Tagesrunde und dem eigenen Ergebnis. */
function dailyCard(round: NudgeRound): NudgeCard | null {
  const stats = dailyStats(round);
  if (!stats) return null;
  const { day, mine } = stats;
  const card: NudgeCard = nudgeCard({
    icon: 'trophy',
    title: t('nudge.friends.dailyTitle'),
    text: t('nudge.friends.dailyText', { correct: mine.c, n: round.n, time: fmtSeconds(mine.t) }),
    primary: {
      label: t('nudge.friends.dailyStart'), icon: 'link',
      onClick: () => openDuelShare({ kind: 'daily', day, cat: 'all', n: 15, lvl: 2 }, mine, { onShared: () => card.close() }),
    },
    secondary: { label: t('nudge.friends.later'), onClick: () => card.close() },
  });
  return card;
}

/** Training, Kette, Case, Parallel: „Starke Runde!“ → neue Herausforderung mit der Kategorie der Runde, du spielst zuerst. */
function newDuelCard(round: NudgeRound): NudgeCard {
  const cat = duelCategoryFor(round.mode);
  const name = cat === 'all' ? null : (CATEGORIES.find((c) => c.id === cat)?.name ?? null);
  const card: NudgeCard = nudgeCard({
    icon: 'sparkles',
    title: t('nudge.friends.title'),
    text: name ? t('nudge.friends.text', { cat: name }) : t('nudge.friends.textMixed'),
    primary: { label: t('nudge.friends.start'), icon: 'play', onClick: () => startNewDuel(cat) },
    secondary: { label: t('nudge.friends.later'), onClick: () => card.close() },
  });
  return card;
}

/** Karte „Herausfordern“ anmelden (einmal beim Start, vor warmNudges). */
export function registerFriendsNudge(): void {
  registerNudge('duel', (round) => (round.mode === 'daily' ? dailyCard(round) : newDuelCard(round)));
}
