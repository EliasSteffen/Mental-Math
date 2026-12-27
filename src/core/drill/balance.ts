// Waage (Logik), DOM-frei: Waagen im Gleichgewicht mit Formen und Gewichten; gesucht ist das Gewicht einer Form.
// Jede Waage ist eine Gleichung „linke Schale = rechte Schale“. Fünf Stufen:
// 0 eine Waage (▲ ▲ = 8), 1 eine Kette über zwei Waagen (▲ ▲ = ●, ● = 6), 2 Summe und Teiler (▲ + ● = 9, ● ● = 8),
// 3 drei Waagen mit drei Formen, 4 zwei Gleichungen mit zwei Unbekannten (▲ ▲ + ● = 13, ▲ + ● = 8).
// Die gesuchte Form ist immer eindeutig bestimmt; Gewichte sind ganze Zahlen von 1 bis 20.
import { int, shuffled, trialTier, type Rng } from './util.ts';

export type Shape = 'triangle' | 'circle' | 'square' | 'diamond';
export const SHAPES: readonly Shape[] = ['triangle', 'circle', 'square', 'diamond'];

/** Inhalt einer Schale: Formen und höchstens ein Zahlengewicht. */
export type PanItem = Shape | number;
export interface Scale { left: PanItem[]; right: PanItem[] }

export interface BalanceTrial {
  scales: Scale[];
  ask: Shape;
  answer: number;
  /** Gewicht jeder vorkommenden Form (Tests prüfen damit jede Waage) */
  values: Partial<Record<Shape, number>>;
}

const rep = <T>(x: T, n: number): T[] => Array.from({ length: n }, () => x);

/** Gewicht einer Schale. */
export function panWeight(items: readonly PanItem[], values: Partial<Record<Shape, number>>): number {
  return items.reduce<number>((s, x) => s + (typeof x === 'number' ? x : values[x] ?? Number.NaN), 0);
}

function make(tier: number, rng: Rng, [a, b, c]: Shape[]): BalanceTrial {
  const A = a as Shape; const B = b as Shape; const C = c as Shape;
  switch (tier) {
    case 0: {
      const v = int(rng, 2, 9); const k = int(rng, 2, 4);
      return { scales: [{ left: rep(A, k), right: [k * v] }], ask: A, answer: v, values: { [A]: v } };
    }
    case 1: {
      const v = int(rng, 2, 7); const k = int(rng, 2, 3);
      return {
        scales: [{ left: rep(A, k), right: [B] }, { left: [B], right: [k * v] }],
        ask: A, answer: v, values: { [A]: v, [B]: k * v },
      };
    }
    case 2: {
      const vb = int(rng, 2, 8); const va = int(rng, 2, 9); const m = int(rng, 2, 3);
      return {
        scales: [{ left: [A, B], right: [va + vb] }, { left: rep(B, m), right: [m * vb] }],
        ask: A, answer: va, values: { [A]: va, [B]: vb },
      };
    }
    case 3: {
      // C bekannt → B über C → A über B und C
      const vc = int(rng, 2, 6); const k = int(rng, 2, 3); const vb = k * vc; const va = int(rng, 2, 12);
      return {
        scales: [
          { left: [A, B], right: [va + vb] },
          { left: [B], right: rep(C, k) },
          { left: rep(C, 2), right: [2 * vc] },
        ],
        ask: A, answer: va, values: { [A]: va, [B]: vb, [C]: vc },
      };
    }
    default: {
      // Zwei Gleichungen: k·A + B = n1, A + B = n2 → (k−1)·A = n1 − n2
      const va = int(rng, 2, 9); const vb = int(rng, 1, 9); const k = int(rng, 2, 3);
      const askB = rng() < 0.4;
      return {
        scales: [{ left: [...rep(A, k), B], right: [k * va + vb] }, { left: [A, B], right: [va + vb] }],
        ask: askB ? B : A, answer: askB ? vb : va, values: { [A]: va, [B]: vb },
      };
    }
  }
}

export function balanceTrial(tier: number, rng: Rng): BalanceTrial {
  const t = Math.max(0, Math.min(4, trialTier(tier, rng)));
  const shapes = shuffled(SHAPES, rng);
  const trial = make(t, rng, shapes);
  // Reihenfolge der Waagen mischen (ab Stufe 1), Seiten manchmal tauschen: Die Lösung bleibt dieselbe
  const scales = (t > 0 ? shuffled(trial.scales, rng) : trial.scales)
    .map((s) => (rng() < 0.3 && t > 0 ? { left: s.right, right: s.left } : s));
  return { ...trial, scales };
}

