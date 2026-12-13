// Bereiche und Spiele (v16 Gehirn-Workout, docs/PLAN-v16-gehirn-workout.md §2), DOM-frei.
// Ein Bereich bündelt Spiele, die dieselbe Fähigkeit üben; jeder hat Farbe und Symbol (Tokens in public/css/tokens.css).
// Die Reihenfolge der Bereiche ist fest: Sie ist auf Farbenblindheit geprüft (benachbarte Farben).
import type { DrillGame, FocusGame, MathLadderGame, Session } from '../types.ts';
import { focusGameOf } from './focus.ts';
import { drillGameOf } from './drill.ts';

export type DomainId = 'rechnen' | 'gedaechtnis' | 'fokus' | 'logik' | 'sprache' | 'reaktion';

/** Alle Bereiche in fester Reihenfolge (Farbfolge geprüft). */
export const DOMAINS: readonly DomainId[] = ['rechnen', 'gedaechtnis', 'fokus', 'logik', 'sprache', 'reaktion'];
/**
 * v19 (docs/PLAN-v19-aufgaben.md): Sprache und Reaktion sind ausgemustert. Ihre Spiele waren ein Vokabel-Quiz, ein
 * Buchstabenrätsel und zwei Labor-Messverfahren (Flanker, Go/No-Go) ohne Bezug zum Rest der App. Gespeicherte Level und
 * Runden bleiben erhalten (alte Sessions, Statistik, Sync), die App zeigt die Bereiche aber nirgends mehr an.
 */
export const RETIRED_DOMAINS: readonly DomainId[] = ['sprache', 'reaktion'];
/** Bereiche, die die App zeigt (Heute, Spiele, Lernen, Profil, Workout). */
export const ACTIVE_DOMAINS: readonly DomainId[] = DOMAINS.filter((d) => !RETIRED_DOMAINS.includes(d));
/** Bereiche ohne Spiele, die noch kommen („Bald dabei“); ausgemusterte zählen nicht dazu. */
export const SOON_DOMAINS: readonly DomainId[] = DOMAINS.filter((d) => !ACTIVE_DOMAINS.includes(d) && !RETIRED_DOMAINS.includes(d));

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
  /**
   * v19: ausgemustert – erscheint nirgends mehr (Spiele, Lernen, Workout, Profil). Die Daten bleiben lesbar, damit alte
   * Runden in Statistik und Verlauf weiter einen Namen haben.
   */
  retired?: true;
}

/**
 * Alle Spiele je Bereich in Anzeige-Reihenfolge, auch die ausgemusterten (zum Nachschlagen alter Runden).
 * v19: ausgemustert sind Spiele, die dieselbe Aufgabe nur mit Effekt wiederholen (Ringe, Flug, Verschwinden wie die
 * Tafel; Schimpanse wie Muster merken), Labor-Messverfahren ohne Übungswert (Schon gesehen?, Pfeile, Los / Stopp) und
 * Wortspiele ohne Bezug zu Zahlen (Wortsalat, Gegenteil). Begründung je Spiel: docs/PLAN-v19-aufgaben.md.
 */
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
  { id: 'rings', domain: 'fokus', href: '#/fokus?spiel=rings', workout: true, retired: true },
  { id: 'fly', domain: 'fokus', href: '#/fokus?spiel=fly', workout: true, retired: true },
  { id: 'vanish', domain: 'gedaechtnis', href: '#/fokus?spiel=vanish', workout: true, retired: true },
  // v17: vier Gedächtnis-Spiele (Spannen-Leiter bzw. Wiedererkennen)
  { id: 'digits', domain: 'gedaechtnis', href: '#/spiel/digits', workout: true },
  { id: 'lights', domain: 'gedaechtnis', href: '#/spiel/lights', workout: true },
  { id: 'pattern', domain: 'gedaechtnis', href: '#/spiel/pattern', workout: true },
  { id: 'seen', domain: 'gedaechtnis', href: '#/spiel/seen', workout: true, retired: true },
  { id: 'chimp', domain: 'gedaechtnis', href: '#/fokus?spiel=chimp', workout: false, retired: true },
  { id: 'sequence', domain: 'logik', href: '#/spiel/sequence', workout: true },
  { id: 'balance', domain: 'logik', href: '#/spiel/balance', workout: true },
  { id: 'anagram', domain: 'sprache', href: '#/spiel/anagram', workout: true, retired: true },
  { id: 'opposite', domain: 'sprache', href: '#/spiel/opposite', workout: true, retired: true },
  { id: 'flanker', domain: 'reaktion', href: '#/spiel/flanker', workout: true, retired: true },
  { id: 'gonogo', domain: 'reaktion', href: '#/spiel/gonogo', workout: true, retired: true },
];

export function gameInfo(id: GameId): GameInfo {
  const g = GAMES.find((x) => x.id === id);
  if (!g) throw new Error(`unknown game ${id}`);
  return g;
}

/** v19: Spiele, die die App anbietet (ohne ausgemusterte). */
export const LISTED_GAMES: readonly GameInfo[] = GAMES.filter((g) => !g.retired);
export const isRetiredGame = (id: GameId): boolean => GAMES.some((g) => g.id === id && g.retired === true);

/** Angebotene Spiele eines Bereichs in Anzeige-Reihenfolge (ohne ausgemusterte). */
export const gamesOf = (domain: DomainId): GameInfo[] => LISTED_GAMES.filter((g) => g.domain === domain);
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
