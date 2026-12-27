// Name, Unterzeile, Level und Dauer der Spiele (v16) für Heute, Spiele, Bereich, Workout und Profil.
import type { Settings } from '../types.ts';
import type { DomainId, GameId } from '../core/domains.ts';
import type { WorkoutRound } from '../core/workout.ts';
import { CATEGORIES } from '../core/catalog.ts';
import { FOCUS_MAX_LEVEL, NEW_PROGRESS, focusSpec, isFocusGame } from '../core/focus.ts';
import { NEW_SPRINT, SPRINT_DURATION_S } from '../core/sprint.ts';
import { DRILL_DOMAIN, NEW_DRILL, drillDurationS, isDrillGame } from '../core/drill.ts';
import { dayKey } from '../core/progress.ts';
import { t } from '../i18n/index.ts';
import { gameName } from './focus/launch.ts';
import { currentMathStartLevel } from '../features/math-start.ts';

export const domainName = (d: DomainId): string => t(`brain.domain.${d}`);

export function gameTitle(id: GameId): string {
  if (isFocusGame(id)) return gameName(id);
  if (isDrillGame(id)) return t(`drill.${id}.title`);
  if (id === 'sprint') return t('brain.sprintTitle');
  // v17: Kette und Schätzen sind Denkspiele mit Leiter (oben); übrig bleibt das Parallel-Rechnen
  return t('home.parallelTitle');
}

const FOCUS_SUB = {
  grid: 'focus.gameGridSub', rings: 'focus.gameRingsSub', fly: 'focus.gameFlySub', vanish: 'focus.gameVanishSub', chimp: 'focus.gameChimpSub',
} as const;

export function gameSub(id: GameId): string {
  if (isFocusGame(id)) return t(FOCUS_SUB[id]);
  if (isDrillGame(id)) return t(`drill.${id}.sub`);
  if (id === 'sprint') return t('brain.sprintSub');
  return t('home.parallelSub');
}

/** Titel einer Workout-Runde: der Sprint nennt seine Kategorie („Sprint · Prozente“). */
export function roundTitle(r: WorkoutRound): string {
  if (r.game !== 'sprint' || !r.cat) return gameTitle(r.game);
  const cat = CATEGORIES.find((c) => c.id === r.cat);
  return cat ? t('brain.sprintOf', { cat: cat.name }) : gameTitle(r.game);
}

/** Level-Stand eines Spiels mit Leiter (Sprint, Denkspiele, Fokus-Spiele außer Schimpanse), sonst null. */
export function ladderOf(id: GameId, s: Settings): { level: number; top: number; rounds: number } | null {
  if (id === 'sprint') return s.gameLevels.sprint ?? { ...NEW_SPRINT, level: currentMathStartLevel() };
  if (isDrillGame(id)) return s.gameLevels[id] ?? (DRILL_DOMAIN[id] === 'rechnen' ? { ...NEW_DRILL, level: currentMathStartLevel() } : NEW_DRILL);
  if (id === 'grid' || id === 'rings' || id === 'fly' || id === 'vanish') return s.focusLevels[id] ?? NEW_PROGRESS;
  return null;
}

/** Wert rechts in der Zeile: „Level 5“, beim Schimpansen der Rekord; Spiele ohne Leiter: nichts. */
export function gameValue(id: GameId, s: Settings): string | undefined {
  if (id === 'chimp') return s.focusChimp.best > 0 ? t('brain.chimpBest', { n: s.focusChimp.best }) : undefined;
  const p = ladderOf(id, s);
  return p ? t('common.levelN', { n: p.level }) : undefined;
}

export const levelOfMax = (level: number): string => t('brain.levelOfMax', { n: level, max: FOCUS_MAX_LEVEL });

/** Dauer einer Runde in ganzen Minuten (Sprint und Denkspiele 1, v17 Spannen-Spiele, Kette, Zahlenziel 2, Fokus-Spiele nach Zeitlimit ihres Levels). */
export function roundMinutes(r: WorkoutRound, s: Settings): number {
  if (r.game === 'sprint') return Math.ceil(SPRINT_DURATION_S / 60);
  if (isDrillGame(r.game)) return Math.ceil(drillDurationS(r.game) / 60);
  const p = ladderOf(r.game, s);
  if (p && (r.game === 'grid' || r.game === 'rings' || r.game === 'fly' || r.game === 'vanish')) {
    return Math.max(1, Math.ceil(focusSpec(r.game, p.level).durationMs / 60_000));
  }
  return 1;
}

/** „Heute gespielt“, „Gestern gespielt“, „Zuletzt vor 4 Tagen“, „Noch nicht gespielt“. */
export function playedText(ts: number | undefined, now: number = Date.now()): string {
  if (ts === undefined) return t('brain.neverPlayed');
  if (dayKey(ts) === dayKey(now)) return t('brain.playedToday');
  if (dayKey(ts) === dayKey(now - 86_400_000)) return t('brain.playedYesterday');
  const days = Math.max(2, Math.round((now - ts) / 86_400_000));
  return t('brain.playedDaysAgo', { n: days });
}
