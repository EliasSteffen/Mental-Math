// Schätzen mit Leiter (v17, docs/PLAN-v17-gedaechtnis-mix-rechnen.md §4.3), DOM-frei: Aufgabentypen und Toleranz je
// Stufe. Die Aufgaben kommen aus den vorhandenen Erzeugern (est.*, big.*); nur die Toleranz wird von der Stufe bestimmt.
import type { Level, SubtypeId, Task } from '../../types.ts';
import { generate } from '../generators/index.ts';
import { evaluate } from '../scoring.ts';
import { pick } from '../numbers.ts';
import type { Rng } from '../numbers.ts';

/** Relative Toleranz je Stufe 0–4: ±10 %, ±8 %, ±6 %, ±5 %, ±4 % */
export const ESTIMATE_TOLERANCE: readonly number[] = [0.10, 0.08, 0.06, 0.05, 0.04];

const clampTier = (tier: number): number => Math.max(0, Math.min(4, Math.round(Number.isFinite(tier) ? tier : 0)));

export const estimateTolerance = (tier: number): number => ESTIMATE_TOLERANCE[clampTier(tier)] as number;

/** Aufgabentypen je Stufe: 0 est.mult/est.pct, 1 dazu est.div, ab 2 dazu big.mult/big.div */
export function estimateSubtypes(tier: number): SubtypeId[] {
  const t = clampTier(tier);
  if (t === 0) return ['est.mult', 'est.pct'];
  if (t === 1) return ['est.mult', 'est.pct', 'est.div'];
  return ['est.mult', 'est.pct', 'est.div', 'big.mult', 'big.div'];
}

/** Schwierigkeit der Aufgaben: Stufe 0–2 Leicht, 3 Mittel, 4 Schwer */
export const estimateLevel = (tier: number): Level => { const t = clampTier(tier); return t <= 2 ? 1 : t === 3 ? 2 : 3; };

/** Eine Aufgabe der Stufe; die Toleranz der Aufgabe wird auf die der Stufe gesetzt (die kleine absolute bleibt). */
export function estimateTask(tier: number, rng: Rng = Math.random): Task {
  const task = generate(pick(estimateSubtypes(tier), rng), rng, { level: estimateLevel(tier) });
  return { ...task, tolerance: { abs: task.tolerance.abs, rel: estimateTolerance(tier) } };
}

/** Zählt die Eingabe? Innerhalb der Toleranz der Stufe (auch in der Einheit der Aufgabe, z. B. Mio.). */
export const estimateAccepts = (task: Task, given: number, tier: number): boolean =>
  evaluate({ ...task, tolerance: { abs: task.tolerance.abs, rel: estimateTolerance(tier) } }, given, 0, { untimed: true }).correct;
