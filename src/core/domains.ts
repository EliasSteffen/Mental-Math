// Bereiche und Spiele (v16 Gehirn-Workout, docs/PLAN-v16-gehirn-workout.md §2), DOM-frei.
// Ein Bereich bündelt Spiele, die dieselbe Fähigkeit üben; jeder hat Farbe und Symbol (Tokens in public/css/tokens.css).
// Die Reihenfolge der Bereiche ist fest: Sie ist auf Farbenblindheit geprüft (benachbarte Farben).
import type { DrillGame, FocusGame, MathLadderGame, Session } from '../types.ts';
import { focusGameOf } from './focus.ts';
import { drillGameOf } from './drill.ts';

export type DomainId = 'rechnen' | 'gedaechtnis' | 'fokus' | 'logik' | 'sprache' | 'reaktion';

/** Alle Bereiche in fester Reihenfolge (Farbfolge geprüft). */
export const DOMAINS: readonly DomainId[] = ['rechnen', 'gedaechtnis', 'fokus', 'logik', 'sprache', 'reaktion'];
/** Bereiche mit Spielen; die übrigen erscheinen als „Bald dabei“. Seit den Denkspielen (B2) sind es alle sechs. */
export const ACTIVE_DOMAINS: readonly DomainId[] = DOMAINS;

export const isDomainId = (x: unknown): x is DomainId => typeof x === 'string' && (DOMAINS as readonly string[]).includes(x);
export const isActiveDomain = (d: DomainId): boolean => ACTIVE_DOMAINS.includes(d);

/** Spiele der App. Fokus-Spiele heißen wie ihre Spielart (`grid` …), Rechenspiele nach ihrer Route, Denkspiele wie in core/drill.ts. */
export type GameId = MathLadderGame | 'chain' | 'estimate' | 'parallel' | FocusGame | DrillGame;

export interface GameInfo {
  id: GameId;
  domain: DomainId;
  /** Spiel einzeln starten */
  href: string;
  /** Kann Teil des täglichen Workouts sein (Level-Leiter und feste Dauer) */
  workout: boolean;
}

/** Alle Spiele je Bereich in Anzeige-Reihenfolge. */
export const GAMES: readonly GameInfo[] = [
  { id: 'sprint', domain: 'rechnen', href: '#/sprint', workout: true },
  // v17: Kette und Schätzen mit Leiter (die freien Varianten #/chain und #/train/all?est=1 bleiben über die Einführung)
  { id: 'chain', domain: 'rechnen', href: '#/spiel/chain', workout: true },
  { id: 'estimate', domain: 'rechnen', href: '#/spiel/estimate', workout: true },
  { id: 'verify', domain: 'rechnen', href: '#/spiel/verify', workout: true },
  { id: 'compare', domain: 'rechnen', href: '#/spiel/compare', workout: true },
  { id: 'target', domain: 'rechnen', href: '#/spiel/target', workout: true },
  { id: 'parallel', domain: 'rechnen', href: '#/parallel', workout: false },
  { id: 'grid', domain: 'fokus', href: '#/fokus?spiel=grid', workout: true },
  { id: 'rings', domain: 'fokus', href: '#/fokus?spiel=rings', workout: true },
  { id: 'fly', domain: 'fokus', href: '#/fokus?spiel=fly', workout: true },
  { id: 'vanish', domain: 'gedaechtnis', href: '#/fokus?spiel=vanish', workout: true },
  // v17: vier Gedächtnis-Spiele (Spannen-Leiter bzw. Wiedererkennen)
  { id: 'digits', domain: 'gedaechtnis', href: '#/spiel/digits', workout: true },
  { id: 'lights', domain: 'gedaechtnis', href: '#/spiel/lights', workout: true },
  { id: 'pattern', domain: 'gedaechtnis', href: '#/spiel/pattern', workout: true },
  { id: 'seen', domain: 'gedaechtnis', href: '#/spiel/seen', workout: true },
  { id: 'chimp', domain: 'gedaechtnis', href: '#/fokus?spiel=chimp', workout: false },
  { id: 'sequence', domain: 'logik', href: '#/spiel/sequence', workout: true },
  { id: 'balance', domain: 'logik', href: '#/spiel/balance', workout: true },
  { id: 'anagram', domain: 'sprache', href: '#/spiel/anagram', workout: true },
  { id: 'opposite', domain: 'sprache', href: '#/spiel/opposite', workout: true },
  { id: 'flanker', domain: 'reaktion', href: '#/spiel/flanker', workout: true },
  { id: 'gonogo', domain: 'reaktion', href: '#/spiel/gonogo', workout: true },
];

export function gameInfo(id: GameId): GameInfo {
  const g = GAMES.find((x) => x.id === id);
  if (!g) throw new Error(`unknown game ${id}`);
  return g;
}

export const gamesOf = (domain: DomainId): GameInfo[] => GAMES.filter((g) => g.domain === domain);
export const workoutGamesOf = (domain: DomainId): GameId[] => gamesOf(domain).filter((g) => g.workout).map((g) => g.id);
export const domainOf = (id: GameId): DomainId => gameInfo(id).domain;

/** Spiel einer gespeicherten Runde (Session-Modus), sonst null. Trainingsrunden (#/train) zählen nicht als Spiel. */
export function gameOfSession(mode: Session['mode']): GameId | null {
  // 'chain' = freie Kette (#/chain); seit v17 zählt sie wie die Leiter-Kette (drill:chain) als dasselbe Spiel
  if (mode === 'sprint' || mode === 'chain' || mode === 'parallel') return mode;
  return focusGameOf(mode) ?? drillGameOf(mode);
}

/** Zuletzt gespielt je Spiel (ms), aus den Sessions. */
export function lastPlayed(sessions: readonly Pick<Session, 'mode' | 'ts'>[]): Partial<Record<GameId, number>> {
  const out: Partial<Record<GameId, number>> = {};
  for (const s of sessions) {
    const g = gameOfSession(s.mode);
    if (g && s.ts > (out[g] ?? -Infinity)) out[g] = s.ts;
  }
  return out;
}
