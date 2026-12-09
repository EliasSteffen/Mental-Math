// Zufalls-Hilfen der Denkspiel-Erzeuger (DOM-frei, RNG injizierbar: Tests nutzen mulberry32).
export type Rng = () => number;

/** Ganze Zahl in [lo, hi] */
export const int = (rng: Rng, lo: number, hi: number): number => lo + Math.floor(rng() * (hi - lo + 1));
export const pick = <T>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)] as T;

/** Fisher-Yates; Eingabe bleibt unverändert. */
export function shuffled<T>(xs: readonly T[], rng: Rng): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

/** Stufe der Aufgabe: meist die aktuelle, jede vierte aus einer leichteren (Abwechslung, kein Stillstand). */
export function trialTier(tier: number, rng: Rng): number {
  return tier > 0 && rng() < 0.25 ? int(rng, 0, tier - 1) : tier;
}
