// Was ist größer? (PLAN-v17 §4.5), DOM-frei: zwei Ausdrücke, deren Werte im Verhältnis-Fenster der Stufe liegen
// (je höher die Stufe, desto enger). Gleich große Werte kommen nie vor. Ab Stufe 4 auch verschiedene Typen gegeneinander.
import type { Level, SubtypeId, Task } from '../../types.ts';
import { generate } from '../generators/index.ts';
import { fmt, unitFactor } from '../numbers.ts';
import type { Rng } from '../numbers.ts';

/** Verhältnis größer : kleiner je Stufe (0–4), einschließlich der Grenzen */
export const COMPARE_WINDOWS: readonly (readonly [number, number])[] = [
  [1.25, 2], [1.12, 1.4], [1.06, 1.2], [1.03, 1.1], [1.01, 1.05],
];

const T0: SubtypeId[] = ['table.mul', 'mult.2x1'];
const T1: SubtypeId[] = [...T0, 'mult.easy', 'div.exact'];
const T2: SubtypeId[] = ['pct.of', 'frac.of', 'mult.2x2'];
const T3: SubtypeId[] = [...T2, 'big.mult', 'big.div', 'est.mult', 'est.div', 'est.pct'];
const T4: SubtypeId[] = [...new Set<SubtypeId>([...T1, ...T3, 'div.decimal', 'mult.square'])];

/** Typen je Stufe (0–4) */
export const COMPARE_SUBTYPES: readonly (readonly SubtypeId[])[] = [T0, T1, T2, T3, T4];

export interface CompareSide {
  /** Ausdruck wie auf der Karte */
  text: string;
  /** Wert (volle Zahl, Einheiten wie Tsd. eingerechnet) */
  value: number;
  /** Wert für die Anzeige beim Aufdecken */
  shown: string;
  subtype: SubtypeId | 'fallback';
}

export interface CompareTrial {
  left: CompareSide;
  right: CompareSide;
  /** Steht die größere Karte links? */
  leftBigger: boolean;
  /** größer : kleiner */
  ratio: number;
}

const clampTier = (tier: number): number => Math.min(4, Math.max(0, Math.floor(Number.isFinite(tier) ? tier : 0)));
const pick = <T>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)] as T;

function levelOf(tier: number, step: number): Level {
  if (tier === 0) return 1;
  if (tier === 1) return step < 2 ? 1 : 2;
  if (tier === 2) return 2;
  if (tier === 3) return step < 2 ? 2 : 3;
  return 3;
}

function side(task: Task, subtype: SubtypeId | 'fallback'): CompareSide | null {
  if (task.kind === 'choice' || !Number.isFinite(task.expected) || task.expected <= 0) return null;
  const f = unitFactor(task.unit);
  const shown = f > 1 ? `${fmt(task.expected)} ${task.unit}` : fmt(task.expected);
  return { text: task.prompt, value: task.expected * f, shown, subtype };
}

const ratioOf = (a: number, b: number): number => (a >= b ? a / b : b / a);

function finish(a: CompareSide, b: CompareSide, rng: Rng): CompareTrial {
  const flip = rng() < 0.5;
  const [left, right] = flip ? [b, a] : [a, b];
  return { left, right, leftBigger: left.value > right.value, ratio: ratioOf(a.value, b.value) };
}

/** Ausweg: zwei Produkte aus zweistelligen Zahlen, davon gibt es für jedes Fenster Paare */
function fallbackPair(lo: number, hi: number, rng: Rng): CompareTrial {
  const rnd = (): number => 11 + Math.floor(rng() * 89);
  for (let i = 0; i < 5000; i++) {
    const [a, b, c, d] = [rnd(), rnd(), rnd(), rnd()] as const;
    const r = ratioOf(a * b, c * d);
    if (r >= lo && r <= hi) {
      return finish(
        { text: `${a} × ${b}`, value: a * b, shown: fmt(a * b), subtype: 'fallback' },
        { text: `${c} × ${d}`, value: c * d, shown: fmt(c * d), subtype: 'fallback' }, rng);
    }
  }
  return finish(
    { text: '50 × 40', value: 2000, shown: '2.000', subtype: 'fallback' },
    { text: '51 × 40', value: 2040, shown: '2.040', subtype: 'fallback' }, rng);
}

/** Zwei Karten für Stufe tier (0–4) und Schritt step (0–3) der Leiter */
export function compareTrial(tier: number, step: number, rng: Rng): CompareTrial {
  const tr = clampTier(tier);
  const [lo, hi] = COMPARE_WINDOWS[tr] as readonly [number, number];
  const pool = COMPARE_SUBTYPES[tr] as readonly SubtypeId[];
  const L = levelOf(tr, step);
  for (let i = 0; i < 40; i++) {
    const ta = pick(rng, pool);
    const a = side(generate(ta, rng, { level: L }), ta);
    if (!a) continue;
    // Ab Stufe 4 oft denselben Typ, sonst gemischt (Bruch gegen Prozent …); davor immer derselbe Typ
    const same = tr < 4 || rng() < 0.5;
    for (let j = 0; j < 120; j++) {
      const tb = same ? ta : pick(rng, pool);
      const b = side(generate(tb, rng, { level: L }), tb);
      if (!b || b.text === a.text) continue;
      const r = ratioOf(a.value, b.value);
      if (r >= lo && r <= hi && a.value !== b.value) return finish(a, b, rng);
    }
  }
  return fallbackPair(lo, hi, rng);
}
