// Kette mit Leiter (v17, docs/PLAN-v17-gedaechtnis-mix-rechnen.md §4.2), DOM-frei: Aufgabe nach Stufe (Schritte,
// Rechenarten, Zahlenobergrenze, Zeit je Schritt). Die freie Kette (#/chain) bleibt in core/chain.ts unverändert.
import type { ChainOp, ChainTask } from '../../types.ts';
import { randInt, pick } from '../numbers.ts';
import type { Rng } from '../numbers.ts';
import { shuffle } from '../generators/helpers.ts';

export interface ChainSpec {
  /** Anzahl Rechenschritte nach der Startzahl */
  steps: number;
  ops: readonly ChainOp[];
  /** Obergrenze für Startzahl und alle Zwischenergebnisse */
  cap: number;
  /** Anzeigedauer je Schritt (ms) */
  stepMs: number;
  /** Größter Summand/Subtrahend */
  maxAdd: number;
  /** Größter Faktor/Teiler */
  maxMul: number;
  /** Bereich der Startzahl */
  start: readonly [number, number];
}

const SPECS: readonly ChainSpec[] = [
  { steps: 4, ops: ['+', '−'], cap: 60, stepMs: 1600, maxAdd: 9, maxMul: 1, start: [3, 20] },
  { steps: 5, ops: ['+', '−', '×'], cap: 120, stepMs: 1400, maxAdd: 12, maxMul: 5, start: [4, 25] },
  { steps: 6, ops: ['+', '−', '×', '÷'], cap: 200, stepMs: 1200, maxAdd: 15, maxMul: 6, start: [6, 40] },
  { steps: 7, ops: ['+', '−', '×', '÷'], cap: 400, stepMs: 1000, maxAdd: 20, maxMul: 9, start: [8, 60] },
  { steps: 8, ops: ['+', '−', '×', '÷'], cap: 400, stepMs: 800, maxAdd: 20, maxMul: 9, start: [8, 60] },
];

/** Spezifikation der Stufe 0–4 */
export const chainSpecFor = (tier: number): ChainSpec => SPECS[Math.max(0, Math.min(SPECS.length - 1, Math.round(tier)))] as ChainSpec;

const apply = (cur: number, op: ChainOp, v: number): number => (op === '+' ? cur + v : op === '−' ? cur - v : op === '×' ? cur * v : cur / v);

function tryBuild(spec: ChainSpec, rng: Rng): ChainTask | null {
  let cur = randInt(spec.start[0], Math.min(spec.start[1], spec.cap), rng);
  const start = cur;
  const steps: ChainTask['steps'] = [];
  for (let i = 0; i < spec.steps; i++) {
    let chosen: { op: ChainOp; value: number } | null = null;
    for (const op of shuffle(spec.ops, rng)) {
      const mul = op === '×' || op === '÷';
      const cands: number[] = [];
      for (let v = mul ? 2 : 1; v <= (mul ? spec.maxMul : spec.maxAdd); v++) {
        const next = apply(cur, op, v);
        if (!Number.isInteger(next) || next < 1 || next > spec.cap) continue;
        cands.push(v);
      }
      if (cands.length) { chosen = { op, value: pick(cands, rng) }; break; }
    }
    if (!chosen) return null;
    steps.push(chosen);
    cur = apply(cur, chosen.op, chosen.value);
  }
  // Jede Rechenart der Stufe soll vorkommen
  const has = (op: ChainOp): boolean => steps.some((s) => s.op === op);
  if (spec.ops.includes('×') && !has('×')) return null;
  if (spec.ops.includes('÷') && !has('÷')) return null;
  return { start, steps, result: cur };
}

/** Eine Kette der Stufe: ganzzahlig, alle Zwischenergebnisse in 1..cap, Division ohne Rest. */
export function chainDrillTask(tier: number, rng: Rng = Math.random): ChainTask {
  const spec = chainSpecFor(tier);
  for (let i = 0; i < 400; i++) {
    const task = tryBuild(spec, rng);
    if (task) return task;
  }
  // Notfall-Kette (praktisch unerreichbar)
  return { start: 4, steps: [{ op: '+', value: 2 }, { op: '×', value: 3 }, { op: '−', value: 4 }, { op: '÷', value: 2 }], result: 3 };
}

/** Zwischenergebnisse nach jedem Schritt (ohne Startzahl). */
export function chainTrace(task: ChainTask): number[] {
  const out: number[] = [];
  let cur = task.start;
  for (const s of task.steps) { cur = apply(cur, s.op, s.value); out.push(cur); }
  return out;
}
