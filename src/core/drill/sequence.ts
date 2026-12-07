// Zahlenfolgen (Logik), DOM-frei: „2, 6, 12, 20, ?“ – die nächste Zahl eintippen. Fünf Stufen von Regeln:
// 0 gleicher Abstand (+/−), 1 größere Abstände und Verdoppeln, 2 wachsende Abstände und Wechsel (+a −b),
// 3 Quadrat-, Fibonacci- und „×k + c“-Folgen, 4 zwei verschränkte Folgen und Abstände, die sich selbst verdoppeln.
// Alle Glieder sind ganze Zahlen zwischen 0 und 9999 (kein Minus nötig); die Antwort ist eindeutig durch die Regel bestimmt.
import { int, pick, trialTier, type Rng } from './util.ts';

export interface SequenceTrial {
  /** Gezeigte Glieder; danach folgt „?“ */
  shown: number[];
  answer: number;
  /** Regel (für Tests und die Auflösung nach einem Fehler) */
  rule: SequenceRule;
}

export type SequenceRule =
  | 'add' | 'sub' | 'addBig' | 'double' | 'triple' | 'growing' | 'alternate' | 'squares' | 'squaresPlus'
  | 'fibonacci' | 'affine' | 'interleaved' | 'doublingGap';

const RULES: readonly (readonly SequenceRule[])[] = [
  ['add', 'sub'],
  ['addBig', 'double', 'triple'],
  ['growing', 'alternate'],
  ['squares', 'squaresPlus', 'fibonacci', 'affine'],
  ['interleaved', 'doublingGap'],
];

/** n Glieder ab a mit Schritt-Funktion next(vorher, Index). */
function build(n: number, a: number, next: (prev: number, i: number, all: number[]) => number): number[] {
  const out = [a];
  while (out.length < n) out.push(next(out[out.length - 1] as number, out.length, out));
  return out;
}

function terms(rule: SequenceRule, rng: Rng): number[] {
  switch (rule) {
    case 'add': { const d = int(rng, 2, 9); return build(5, int(rng, 1, 20), (p) => p + d); }
    case 'sub': { const d = int(rng, 2, 9); return build(5, int(rng, 40, 90), (p) => p - d); }
    case 'addBig': { const d = pick(rng, [11, 12, 13, 15, 17, 19, 21, 25]) * (rng() < 0.3 ? -1 : 1); return build(5, d > 0 ? int(rng, 3, 40) : int(rng, 120, 200), (p) => p + d); }
    case 'double': return build(5, int(rng, 1, 9), (p) => p * 2);
    case 'triple': return build(5, int(rng, 1, 4), (p) => p * 3);
    case 'growing': { const d = int(rng, 1, 4); const k = int(rng, 1, 3); return build(5, int(rng, 1, 15), (p, i) => p + d + k * (i - 1)); }
    case 'alternate': { const a = int(rng, 4, 9); const b = int(rng, 1, a - 2); return build(6, int(rng, 5, 30), (p, i) => (i % 2 === 1 ? p + a : p - b)); }
    case 'squares': { const s = int(rng, 1, 6); return build(5, s * s, (_p, i) => (s + i) * (s + i)); }
    case 'squaresPlus': { const s = int(rng, 1, 5); const c = pick(rng, [-1, 1, 2, 3]); return build(5, s * s + c, (_p, i) => (s + i) * (s + i) + c); }
    case 'fibonacci': { const a = int(rng, 1, 5); const b = int(rng, a, a + 6); return build(6, a, (_p, i, all) => (i === 1 ? b : (all[i - 1] as number) + (all[i - 2] as number))); }
    case 'affine': { const k = pick(rng, [2, 3]); const c = pick(rng, [-2, -1, 1, 2, 3]); return build(5, int(rng, 1, 5), (p) => p * k + c); }
    case 'interleaved': {
      // Zwei Folgen im Wechsel: ungerade Plätze +a, gerade Plätze −b bzw. +b
      const a = int(rng, 2, 7);
      const b = int(rng, 2, 9) * (rng() < 0.5 ? -1 : 1);
      const x = int(rng, 1, 20);
      const y = b < 0 ? int(rng, 40, 80) : int(rng, 1, 30);
      return build(7, x, (_p, i, all) => (i === 1 ? y : (all[i - 2] as number) + (i % 2 === 0 ? a : b)));
    }
    case 'doublingGap': { const d = int(rng, 1, 3); return build(6, int(rng, 1, 20), (p, i) => p + d * 2 ** (i - 1)); }
  }
}

const inRange = (xs: readonly number[]): boolean => xs.every((x) => Number.isInteger(x) && x >= 0 && x <= 9999);

/** Eine Folge der Stufe (meist die aktuelle, manchmal eine leichtere). */
export function sequenceTrial(tier: number, rng: Rng): SequenceTrial {
  const rule = pick(rng, RULES[Math.max(0, Math.min(RULES.length - 1, trialTier(tier, rng)))] ?? RULES[0]!);
  for (let tries = 0; tries < 20; tries++) {
    const all = terms(rule, rng);
    if (!inRange(all)) continue;
    return { shown: all.slice(0, -1), answer: all[all.length - 1] as number, rule };
  }
  // Notfall (praktisch nie): einfache Folge
  return { shown: [2, 4, 6, 8], answer: 10, rule: 'add' };
}

export { RULES as SEQUENCE_RULES };
