// Zahlenziel (PLAN-v17 §4.6) · DOM-freier Kern: Erzeuger je Stufe, exakter Löser (kürzester Weg), Schritt-Helfer und
// Lösungstext. Es zählen nur ganze Zahlen ab 0; geteilt wird nur ohne Rest. Der Löser probiert alle Paar-Kombinationen
// Ebene für Ebene (BFS), der erste Fund ist daher ein kürzester Weg.
import type { Rng } from '../drill/util.ts';
import { int, pick, shuffled } from '../drill/util.ts';

export type Op = '+' | '−' | '×' | '÷';
export const ALL_OPS: readonly Op[] = ['+', '−', '×', '÷'];

export interface Step { a: number; op: Op; b: number; r: number }

export interface TargetStage {
  count: number;
  lo: number;
  hi: number;
  /** Eine der Zahlen kommt aus BIG (Stufen 3 und 4), die übrigen aus lo–hi */
  big: boolean;
  ops: readonly Op[];
  tMin: number;
  tMax: number;
  /** Mindestens nötige Schritte des kürzesten Wegs */
  minSteps: number;
}

export const BIG: readonly number[] = [25, 50, 75, 100];

/** Stufen 0–4 nach PLAN-v17 §4.6 */
export const TARGET_STAGES: readonly TargetStage[] = [
  { count: 3, lo: 1, hi: 9, big: false, ops: ['+', '−'], tMin: 5, tMax: 30, minSteps: 1 },
  { count: 4, lo: 1, hi: 10, big: false, ops: ['+', '−', '×'], tMin: 10, tMax: 60, minSteps: 2 },
  { count: 4, lo: 1, hi: 10, big: false, ops: ALL_OPS, tMin: 20, tMax: 150, minSteps: 2 },
  { count: 5, lo: 1, hi: 10, big: true, ops: ALL_OPS, tMin: 100, tMax: 500, minSteps: 2 },
  { count: 5, lo: 1, hi: 10, big: true, ops: ALL_OPS, tMin: 100, tMax: 999, minSteps: 3 },
];

export const stageOf = (tier: number): TargetStage => TARGET_STAGES[Math.max(0, Math.min(TARGET_STAGES.length - 1, tier))] as TargetStage;

export interface TargetPuzzle {
  numbers: number[];
  target: number;
  /** Ein kürzester Weg (Länge = kleinste Schrittzahl) */
  solution: Step[];
}

export type StepFail = 'neg' | 'div' | 'same' | 'op';
export interface StepOk { ok: true; tiles: number[]; step: Step }
export interface StepBad { ok: false; reason: StepFail }

/** Ergebnis von a op b oder null, wenn es nicht erlaubt ist (negativ, Rest, Division durch 0). */
export function combine(a: number, op: Op, b: number): number | null {
  switch (op) {
    case '+': return a + b;
    case '−': return a >= b ? a - b : null;
    case '×': return a * b;
    case '÷': return b !== 0 && a % b === 0 ? a / b : null;
  }
}

/**
 * Zwei Kärtchen (Positionen i und j) verrechnen: i ist der linke Operand. Das Ergebnis steht als neues Kärtchen am Ende,
 * die anderen behalten ihre Reihenfolge. `allowed` schränkt die Rechenzeichen der Stufe ein.
 */
export function applyStep(tiles: readonly number[], i: number, op: Op, j: number, allowed: readonly Op[] = ALL_OPS): StepOk | StepBad {
  const a = tiles[i];
  const b = tiles[j];
  if (i === j || a === undefined || b === undefined) return { ok: false, reason: 'same' };
  if (!allowed.includes(op)) return { ok: false, reason: 'op' };
  const r = combine(a, op, b);
  if (r === null) return { ok: false, reason: op === '−' ? 'neg' : 'div' };
  const rest = tiles.filter((_, k) => k !== i && k !== j);
  return { ok: true, tiles: [...rest, r], step: { a, op, b, r } };
}

/** Lösungstext: „7 × 8 = 56, 56 − 2 = 54“ */
export const formatStep = (s: Step): string => `${s.a} ${s.op} ${s.b} = ${s.r}`;
export const formatSolution = (steps: readonly Step[]): string => steps.map(formatStep).join(', ');

/** Alle sinnvollen Verrechnungen zweier Zahlen (größere zuerst bei − und ÷; kein ×1, ÷1, Ergebnis 0). */
function pairSteps(x: number, y: number, ops: readonly Op[], out: Step[]): void {
  const a = Math.max(x, y);
  const b = Math.min(x, y);
  for (const op of ops) {
    if (op === '+') out.push({ a, op, b, r: a + b });
    else if (op === '×') { if (b !== 1) out.push({ a, op, b, r: a * b }); }
    else if (op === '−') { if (a !== b) out.push({ a, op, b, r: a - b }); }
    else if (b > 1 && a % b === 0) out.push({ a, op, b, r: a / b });
  }
}

interface Node { tiles: number[]; path: Step[] }

/**
 * Ebenenweise Suche. `visit` bekommt jeden Zwischenwert samt Weg; liefert es true, endet die Suche. Die erste Meldung
 * eines Werts hat den kürzesten Weg. `maxDepth` begrenzt die Schrittzahl (Standard: alle Zahlen verbinden).
 */
function search(nums: readonly number[], ops: readonly Op[], visit: (r: number, path: Step[]) => boolean, maxDepth = nums.length - 1): void {
  let level: Node[] = [{ tiles: [...nums], path: [] }];
  const tmp: Step[] = [];
  for (let depth = 1; depth <= maxDepth && level.length > 0; depth++) {
    const next: Node[] = [];
    const seen = new Set<string>();
    for (const node of level) {
      const { tiles, path } = node;
      for (let i = 0; i < tiles.length; i++) {
        for (let j = i + 1; j < tiles.length; j++) {
          tmp.length = 0;
          pairSteps(tiles[i] as number, tiles[j] as number, ops, tmp);
          for (const s of tmp) {
            const p = [...path, s];
            if (visit(s.r, p)) return;
            if (depth < maxDepth) {
              const rest = tiles.filter((_, k) => k !== i && k !== j);
              rest.push(s.r);
              rest.sort((x, y) => x - y);
              const key = rest.join(',');
              if (!seen.has(key)) { seen.add(key); next.push({ tiles: rest, path: p }); }
            }
          }
        }
      }
    }
    level = next;
  }
}

/** Kürzester Weg zum Ziel (leer, wenn das Ziel schon unter den Zahlen steht); null, wenn unlösbar. */
export function solve(nums: readonly number[], target: number, ops: readonly Op[] = ALL_OPS): Step[] | null {
  if (nums.includes(target)) return [];
  let found: Step[] | null = null;
  search(nums, ops, (r, p) => {
    if (r !== target) return false;
    found = p;
    return true;
  });
  return found;
}

/** Alle erreichbaren Werte mit je einem kürzesten Weg (bis `maxDepth` Schritte). */
export function reachable(nums: readonly number[], ops: readonly Op[] = ALL_OPS, maxDepth = nums.length - 1): Map<number, Step[]> {
  const map = new Map<number, Step[]>();
  search(nums, ops, (r, p) => {
    if (!map.has(r)) map.set(r, p);
    return false;
  }, maxDepth);
  return map;
}

/** Sichere Ersatzaufgaben je Stufe (gelten, falls der Zufall 200-mal nichts Passendes findet; Tests prüfen sie). */
const FALLBACK: readonly (readonly [number[], number])[] = [
  [[3, 5, 8], 16],
  [[2, 3, 5, 7], 41],
  [[4, 6, 8, 3], 24],
  [[3, 5, 7, 2, 50], 235],
  [[3, 4, 7, 9, 75], 468],
];

function drawNumbers(st: TargetStage, rng: Rng): number[] {
  const small = Array.from({ length: st.big ? st.count - 1 : st.count }, () => int(rng, st.lo, st.hi));
  return shuffled(st.big ? [...small, pick(rng, BIG)] : small, rng);
}

/** Neue Aufgabe der Stufe `tier`: lösbar, Ziel im Bereich, nicht gleich einer Zahl, kürzester Weg ≥ Mindestschritte. */
export function targetPuzzle(tier: number, rng: Rng): TargetPuzzle {
  const st = stageOf(tier);
  // Bei 5 Zahlen reichen drei Schritte für die Aufgabe; tiefer zu suchen kostet nur Zeit.
  const depth = Math.min(st.count - 1, 3);
  for (let attempt = 0; attempt < 200; attempt++) {
    const numbers = drawNumbers(st, rng);
    const cands: [number, Step[]][] = [];
    for (const [v, path] of reachable(numbers, st.ops, depth)) {
      if (v >= st.tMin && v <= st.tMax && path.length >= st.minSteps && !numbers.includes(v)) cands.push([v, path]);
    }
    if (cands.length === 0) continue;
    const [target, solution] = pick(rng, cands);
    return { numbers, target, solution };
  }
  const [numbers, target] = FALLBACK[Math.max(0, Math.min(FALLBACK.length - 1, tier))] as readonly [number[], number];
  return { numbers: [...numbers], target, solution: solve(numbers, target, st.ops) ?? [] };
}
