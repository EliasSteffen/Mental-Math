// Denkspiele (v16 Paket B2, docs/PLAN-v16-gehirn-workout.md §6b), DOM-frei: Logik (Zahlenfolgen, Waage), Sprache
// (Wortsalat, Gegenteil) und Reaktion (Pfeile, Los/Stopp). Jede Runde dauert 60 Sekunden; gezählt werden richtige und
// falsche Antworten. Die Leiter folgt dem Sprint (core/sprint.ts): 20 Level in fünf Stufen zu je vier Leveln. Die
// Stufe macht die Aufgaben schwerer (Erzeuger in core/drill/*.ts), innerhalb einer Stufe steigt das Ziel.
// Aufstieg: Ziel erreicht und höchstens max(2, Ziel/5) Fehler; bleibt ab 70 % des Ziels; sonst ein Level zurück.
// Los/Stopp hat einen festen Takt: Dort ist das Ziel ein Anteil der Durchgänge (core/drill/gonogo.ts).
// v17 (docs/PLAN-v17-gedaechtnis-mix-rechnen.md): dazu Gedächtnis (Zahlen merken, Leuchtfolge, Muster merken mit der
// Spannen-Leiter aus core/span.ts; Schon gesehen? mit dieser Leiter) und Rechnen (Kette, Schätzen, Stimmt das?, Was ist
// größer?, Zahlenziel). Kette, Zahlenziel und die Spannen-Spiele dauern 90 s.
import type { DrillGame, FocusProgress } from '../types.ts';
import type { DomainId } from './domains.ts';
import { gonogoTrials } from './drill/gonogo.ts';
import { SPAN_STRIKES, spanStart } from './span.ts';

export const DRILL_GAMES: readonly DrillGame[] = [
  'sequence', 'balance', 'anagram', 'opposite', 'flanker', 'gonogo',
  // v17 (docs/PLAN-v17-gedaechtnis-mix-rechnen.md)
  'digits', 'lights', 'pattern', 'seen', 'chain', 'estimate', 'verify', 'compare', 'target',
];
export const DRILL_MAX_LEVEL = 20;
export const DRILL_DURATION_S = 60;

export const isDrillGame = (x: unknown): x is DrillGame => typeof x === 'string' && (DRILL_GAMES as readonly string[]).includes(x);

export const DRILL_DOMAIN: Readonly<Record<DrillGame, DomainId>> = {
  sequence: 'logik', balance: 'logik', anagram: 'sprache', opposite: 'sprache', flanker: 'reaktion', gonogo: 'reaktion',
  digits: 'gedaechtnis', lights: 'gedaechtnis', pattern: 'gedaechtnis', seen: 'gedaechtnis',
  chain: 'rechnen', estimate: 'rechnen', verify: 'rechnen', compare: 'rechnen', target: 'rechnen',
};

/**
 * Art der Leiter: 'count' = Richtige in fester Zeit (Ziel, auf, bleiben, ab); 'span' = Spannen-Leiter (core/span.ts):
 * Start bei der eigenen Länge, nach jedem Treffer +1, Ende nach 3 Fehlern oder Zeit.
 */
export type DrillKind = 'count' | 'span';
export const SPAN_DRILLS: readonly DrillGame[] = ['digits', 'lights', 'pattern'];
export const drillKind = (game: DrillGame): DrillKind => (SPAN_DRILLS.includes(game) ? 'span' : 'count');

/** Rundendauer in Sekunden: 60, Kette und Zahlenziel 90, Spannen-Spiele 90 (die Uhr unterbricht dort keinen Versuch). */
export function drillDurationS(game: DrillGame): number {
  if (drillKind(game) === 'span' || game === 'chain' || game === 'target') return 90;
  return DRILL_DURATION_S;
}

export const drillMode = (game: DrillGame): `drill:${DrillGame}` => `drill:${game}`;
export const drillGameOf = (mode: string): DrillGame | null => (mode.startsWith('drill:') && isDrillGame(mode.slice(6)) ? mode.slice(6) as DrillGame : null);

/** Ziel auf dem ersten Level einer Stufe und Zuwachs je Level der Stufe (Richtige in 60 s). */
const TARGET: Readonly<Record<Exclude<DrillGame, 'gonogo' | 'digits' | 'lights' | 'pattern'>, { base: number; inc: number }>> = {
  sequence: { base: 5, inc: 1 },
  balance: { base: 4, inc: 1 },
  anagram: { base: 5, inc: 1 },
  opposite: { base: 10, inc: 2 },
  flanker: { base: 22, inc: 3 },
  // v17 – Startwerte, mit Nutzungsdaten nachjustieren (Plan v17 §2.6, §4)
  seen: { base: 18, inc: 3 },
  chain: { base: 4, inc: 1 },
  estimate: { base: 6, inc: 1 },
  verify: { base: 14, inc: 2 },
  compare: { base: 12, inc: 2 },
  target: { base: 3, inc: 1 },
};

export interface DrillSpec {
  game: DrillGame;
  level: number;
  /** Stufe 0–4 (je vier Level): wie schwer die einzelne Aufgabe ist */
  tier: number;
  /** Level innerhalb der Stufe 0–3 */
  step: number;
  /** Richtige in 60 s für den Aufstieg */
  target: number;
  /** Höchstens so viele Fehler für den Aufstieg */
  allowedWrong: number;
}

export const clampDrillLevel = (level: number): number =>
  Math.max(1, Math.min(DRILL_MAX_LEVEL, Math.round(Number.isFinite(level) ? level : 1)));

export function drillSpec(game: DrillGame, rawLevel: number): DrillSpec {
  const level = clampDrillLevel(rawLevel);
  const tier = Math.floor((level - 1) / 4);
  const step = (level - 1) % 4;
  if (game === 'digits' || game === 'lights' || game === 'pattern') {
    // Spannen-Leiter: „Ziel“ ist die Startlänge (core/span.ts), Fehler beenden die Runde (3)
    return { game, level, tier, step, target: spanStart(level), allowedWrong: SPAN_STRIKES - 1 };
  }
  if (game === 'gonogo') {
    // Fester Takt: so viele Durchgänge, wie in 60 s passen; Ziel = alle bis auf ein Zehntel
    const n = gonogoTrials(level);
    const allowedWrong = Math.max(2, Math.floor(n / 10));
    return { game, level, tier, step, target: n - allowedWrong, allowedWrong };
  }
  const t = TARGET[game];
  const target = t.base + step * t.inc;
  return { game, level, tier, step, target, allowedWrong: Math.max(2, Math.floor(target / 5)) };
}

export interface DrillScore { correct: number; wrong: number }

export const drillCleared = (spec: DrillSpec, r: DrillScore): boolean => r.correct >= spec.target && r.wrong <= spec.allowedWrong;

/** Aufstieg bei erreichtem Ziel mit wenigen Fehlern; bleibt ab 70 % des Ziels; sonst ein Level zurück. */
export function nextDrillLevel(spec: DrillSpec, r: DrillScore): number {
  if (drillCleared(spec, r)) return clampDrillLevel(spec.level + 1);
  if (r.correct >= Math.ceil(spec.target * 0.7)) return spec.level;
  return clampDrillLevel(spec.level - 1);
}

export const NEW_DRILL: FocusProgress = { level: 1, top: 0, rounds: 0 };

/** Neuer Stand: Level nach der Runde, Rekord = höchstes geschafftes Level, Runden + 1. */
export function updateDrillProgress(prev: FocusProgress | undefined, spec: DrillSpec, r: DrillScore): FocusProgress {
  const p = prev ?? NEW_DRILL;
  return {
    level: nextDrillLevel(spec, r),
    top: drillCleared(spec, r) ? Math.max(p.top, spec.level) : p.top,
    rounds: p.rounds + 1,
  };
}
