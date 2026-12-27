// Leuchtfolge (v17, docs/PLAN-v17-gedaechtnis-mix-rechnen.md §2.4), DOM-frei: Raster, Folge, Tempo, Tastenzuordnung.
// Raster 3 × 3 auf Level 1–8, 4 × 4 ab Level 9 (fest für die Runde). Folge: nie zweimal dasselbe Feld direkt hintereinander.
import type { Rng } from './util.ts';
import { int } from './util.ts';

/** Kantenlänge des Rasters je Level. */
export const lightsGrid = (level: number): 3 | 4 => (level >= 9 ? 4 : 3);

export interface LightsTiming {
  /** Leuchtdauer je Feld (ms) */
  onMs: number;
  /** Pause zwischen zwei Feldern (ms) */
  gapMs: number;
}

/** Tempo: langsam 600 + 250 ms, schnell 400 + 150 ms. */
export const lightsTiming = (slow: boolean): LightsTiming => (slow ? { onMs: 600, gapMs: 250 } : { onMs: 400, gapMs: 150 });

/** Folge aus len Feldern (Index 0 … size²−1), nie zweimal dasselbe Feld direkt hintereinander. */
export function lightsSequence(len: number, size: number, rng: Rng): number[] {
  const cells = size * size;
  const out: number[] = [];
  for (let i = 0; i < len; i++) {
    let c = int(rng, 0, cells - 1);
    const prev = out[i - 1];
    if (prev !== undefined && c === prev) c = (c + 1 + int(rng, 0, cells - 2)) % cells;
    out.push(c);
  }
  return out;
}

/** Taste 1–9 → Feld im 3 × 3 (7-8-9 oben wie auf dem Ziffernblock der Tastatur); sonst −1. */
export function lightsKeyCell(key: string): number {
  if (!/^[1-9]$/.test(key)) return -1;
  const n = Number(key) - 1;
  return (2 - Math.floor(n / 3)) * 3 + (n % 3);
}

/** Pfeiltaste: Cursor im Raster bewegen (ohne Umbruch). */
export function moveCursor(cur: number, key: string, size: number): number {
  const r = Math.floor(cur / size);
  const c = cur % size;
  if (key === 'ArrowUp') return Math.max(0, r - 1) * size + c;
  if (key === 'ArrowDown') return Math.min(size - 1, r + 1) * size + c;
  if (key === 'ArrowLeft') return r * size + Math.max(0, c - 1);
  if (key === 'ArrowRight') return r * size + Math.min(size - 1, c + 1);
  return cur;
}
