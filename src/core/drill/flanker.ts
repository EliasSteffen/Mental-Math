// Pfeile (Reaktion, Eriksen-Flanker), DOM-frei: Eine Reihe Pfeile, nur der mittlere zählt – zeigt er nach links oder
// rechts? Die Nachbarn zeigen mal in dieselbe Richtung (passend), mal in die andere (störend). Fünf Stufen:
// 3 Pfeile mit wenig Störung → 5 Pfeile → 7 Pfeile mit überwiegend störenden Nachbarn. Ohne Farben.
import { int, trialTier, type Rng } from './util.ts';

export type Dir = 'left' | 'right';

export interface FlankerTrial {
  arrows: Dir[];
  /** Richtung des mittleren Pfeils */
  answer: Dir;
  /** Nachbarn zeigen in dieselbe Richtung */
  congruent: boolean;
}

/** Pfeile je Stufe und Anteil störender Durchgänge. */
export const FLANKER_TIERS: readonly { count: number; incongruent: number }[] = [
  { count: 3, incongruent: 0.25 },
  { count: 5, incongruent: 0.5 },
  { count: 5, incongruent: 0.65 },
  { count: 7, incongruent: 0.65 },
  { count: 7, incongruent: 0.75 },
];

const flip = (d: Dir): Dir => (d === 'left' ? 'right' : 'left');

export function flankerTrial(tier: number, rng: Rng): FlankerTrial {
  const t = FLANKER_TIERS[Math.max(0, Math.min(4, trialTier(tier, rng)))] ?? FLANKER_TIERS[0]!;
  const answer: Dir = int(rng, 0, 1) === 0 ? 'left' : 'right';
  const congruent = rng() >= t.incongruent;
  const side = congruent ? answer : flip(answer);
  const mid = Math.floor(t.count / 2);
  const arrows = Array.from({ length: t.count }, (_, i) => (i === mid ? answer : side));
  return { arrows, answer, congruent };
}
