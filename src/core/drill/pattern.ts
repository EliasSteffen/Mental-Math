// Muster merken (v17, docs/PLAN-v17-gedaechtnis-mix-rechnen.md §2.5), DOM-frei: Rastergröße nach k, Muster, Anzeigezeit.
// k Felder leuchten gleichzeitig; nie eine ganze Zeile oder Spalte (zu leicht zu merken).
import type { Rng } from './util.ts';
import { shuffled } from './util.ts';

/** Anzahl falscher Tipps, nach denen der Versuch scheitert */
export const PATTERN_WRONG_MAX = 3;

/** Kantenlänge je Feldanzahl: 3–4 → 3, 5–7 → 4, 8–11 → 5, ab 12 → 6. */
export const patternGrid = (k: number): number => (k <= 4 ? 3 : k <= 7 ? 4 : k <= 11 ? 5 : 6);

/** Anzeigezeit in ms: langsam 1,6 s, schnell 1,0 s. */
export const patternShowMs = (slow: boolean): number => (slow ? 1600 : 1000);

/** Füllt die Auswahl eine ganze Zeile oder Spalte? */
export function hasFullLine(cells: readonly number[], size: number): boolean {
  const set = new Set(cells);
  for (let i = 0; i < size; i++) {
    let row = 0;
    let col = 0;
    for (let j = 0; j < size; j++) {
      if (set.has(i * size + j)) row++;
      if (set.has(j * size + i)) col++;
    }
    if (row === size || col === size) return true;
  }
  return false;
}

/** k Felder (sortiert) im Raster size × size; nie eine ganze Zeile oder Spalte. */
export function patternTrial(k: number, rng: Rng): { size: number; cells: number[] } {
  const size = patternGrid(k);
  const n = Math.min(k, size * size - 1);
  const all = Array.from({ length: size * size }, (_, i) => i);
  let cells: number[] = [];
  for (let tries = 0; tries < 500; tries++) {
    cells = shuffled(all, rng).slice(0, n).sort((a, b) => a - b);
    if (!hasFullLine(cells, size)) break;
  }
  return { size, cells };
}
