// Zahlen merken (v17, docs/PLAN-v17-gedaechtnis-mix-rechnen.md §2.3), DOM-frei: Zahl mit n Ziffern erzeugen, Anzeigezeit,
// Abgleich der getippten Zahl. Regeln: erste Ziffer nie 0, keine Ziffer dreimal hintereinander, ab vier Ziffern keine
// Läufe wie 1234 oder 9876 (zu leicht zu bündeln).
import type { Rng } from './util.ts';
import { int } from './util.ts';

/** Anzeigezeit in ms: langsam 1,0 s + 0,5 s je Ziffer, schnell 0,5 s + 0,3 s je Ziffer. */
export const digitsShowMs = (len: number, slow: boolean): number => (slow ? 1000 + 500 * len : 500 + 300 * len);

/** Enthält die Ziffernfolge einen auf- oder absteigenden Lauf aus vier Ziffern (1234, 9876)? */
export function hasRun4(digits: string): boolean {
  let up = 1;
  let down = 1;
  for (let i = 1; i < digits.length; i++) {
    const d = Number(digits[i]) - Number(digits[i - 1]);
    up = d === 1 ? up + 1 : 1;
    down = d === -1 ? down + 1 : 1;
    if (up >= 4 || down >= 4) return true;
  }
  return false;
}

/** Zahl mit len Ziffern als Text (len ≥ 1). */
export function digitsTrial(len: number, rng: Rng): string {
  const n = Math.max(1, Math.round(len));
  let out = String(int(rng, 1, 9));
  while (out.length < n) {
    const ok: number[] = [];
    for (let d = 0; d <= 9; d++) {
      const s = out + d;
      if (s.length >= 3 && s[s.length - 1] === s[s.length - 2] && s[s.length - 2] === s[s.length - 3]) continue;
      if (hasRun4(s)) continue;
      ok.push(d);
    }
    out += String(ok[Math.floor(rng() * ok.length)] ?? 0);
  }
  return out;
}

/** Je Stelle der richtigen Zahl: weicht die getippte Zahl dort ab (oder fehlt die Stelle)? */
export function digitsMismatch(answer: string, given: string): boolean[] {
  return [...answer].map((c, i) => given[i] !== c);
}

/** Nur Ziffern aus der Eingabe (Leerzeichen und anderes entfernt). */
export const digitsClean = (raw: string): string => raw.replace(/\D/g, '');
