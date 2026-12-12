// Reine Regeln der Tastatursteuerung (ui/keys.ts), ohne DOM – getestet in tests/keys.test.ts.

/** Zeichen, die ins Antwortfeld gehören (Zahlen mit Vorzeichen und Dezimaltrenner). */
export function isAnswerKey(key: string): boolean {
  return /^[0-9]$/.test(key) || key === '-' || key === '−' || key === ',' || key === '.' || key === 'Backspace';
}

type Dir = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';
export const isDir = (k: string): k is Dir => k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown';

export interface Pt { x: number; y: number }

/**
 * Nächstes Ziel in Pfeilrichtung (reine Rechnung, testbar): Abstand in Richtung plus doppelte Abweichung quer dazu.
 * Liefert den Index in `targets` oder -1.
 */
export function pickInDirection(from: Pt, targets: readonly Pt[], key: string): number {
  if (!isDir(key)) return -1;
  let best = -1;
  let bestScore = Infinity;
  targets.forEach((p, i) => {
    const dx = p.x - from.x;
    const dy = p.y - from.y;
    const along = key === 'ArrowRight' ? dx : key === 'ArrowLeft' ? -dx : key === 'ArrowDown' ? dy : -dy;
    const across = key === 'ArrowRight' || key === 'ArrowLeft' ? Math.abs(dy) : Math.abs(dx);
    if (along <= 1) return;
    const score = along + 2 * across;
    if (score < bestScore) { bestScore = score; best = i; }
  });
  return best;
}

