// Los/Stopp (Reaktion, Go/No-Go), DOM-frei: In festem Takt erscheint ein Zeichen. Kreis = Los (tippen, solange es zu
// sehen ist), Quadrat = Stopp (nicht tippen). Richtig ist ein Tipp auf Los und kein Tipp bei Stopp; falsch sind ein
// verpasstes Los und ein Tipp auf Stopp. Der Takt steht vorher fest (Durchgänge, Anzeigedauer, Pausen), damit das Ziel
// (core/drill.ts: alle bis auf ein Zehntel) zum Level passt. Stufen: Anzeige 950 → 500 ms, mehr Stopps; ab Stufe 2
// haben beide Zeichen dieselbe Farbe (nur die Form unterscheidet). Die Reaktionszeit hängt vom Gerät ab und wird nur
// angezeigt, nicht verglichen.
import { int, type Rng } from './util.ts';

/** Anzeigedauer je Stufe (ms); innerhalb der Stufe je Level 20 ms kürzer. */
const WINDOW_MS: readonly number[] = [950, 800, 680, 580, 500];
const STOP_SHARE: readonly number[] = [0.25, 0.28, 0.3, 0.33, 0.35];
/** Pause zwischen zwei Zeichen: zufällig, im Mittel GAP_MEAN_MS. */
export const GAP_MIN_MS = 350;
export const GAP_MAX_MS = 650;
const GAP_MEAN_MS = (GAP_MIN_MS + GAP_MAX_MS) / 2;
const ROUND_MS = 60_000;

const tierOf = (level: number): number => Math.max(0, Math.min(4, Math.floor((Math.max(1, Math.min(20, Math.round(level))) - 1) / 4)));
const stepOf = (level: number): number => (Math.max(1, Math.min(20, Math.round(level))) - 1) % 4;

export const gonogoWindow = (level: number): number => (WINDOW_MS[tierOf(level)] ?? 950) - stepOf(level) * 20;
/** Durchgänge einer Runde (passen im Mittel in 60 s). */
export const gonogoTrials = (level: number): number => Math.floor(ROUND_MS / (gonogoWindow(level) + GAP_MEAN_MS));
/** Ab Stufe 2 unterscheidet nur die Form. */
export const gonogoShapeOnly = (level: number): boolean => tierOf(level) >= 2;

export interface GonogoTrial {
  stop: boolean;
  /** Pause vor dem Zeichen (ms) */
  gapMs: number;
  /** So lange ist das Zeichen zu sehen (ms) */
  windowMs: number;
}

/** Ablauf einer Runde: nie mehr als zwei Stopps hintereinander, der erste Durchgang ist immer Los. */
export function gonogoSchedule(level: number, rng: Rng): GonogoTrial[] {
  const n = gonogoTrials(level);
  const windowMs = gonogoWindow(level);
  const share = STOP_SHARE[tierOf(level)] ?? 0.25;
  const out: GonogoTrial[] = [];
  let stopsInRow = 0;
  for (let i = 0; i < n; i++) {
    const stop = i > 0 && stopsInRow < 2 && rng() < share;
    stopsInRow = stop ? stopsInRow + 1 : 0;
    out.push({ stop, gapMs: int(rng, GAP_MIN_MS, GAP_MAX_MS), windowMs });
  }
  return out;
}

export interface GonogoTally { hits: number; misses: number; falseAlarms: number; correctRejections: number }

/** Punkte der Runde: richtig = Treffer + richtig nicht getippt, falsch = verpasst + falsch getippt. */
export const gonogoScore = (t: GonogoTally): { correct: number; wrong: number } =>
  ({ correct: t.hits + t.correctRejections, wrong: t.misses + t.falseAlarms });
