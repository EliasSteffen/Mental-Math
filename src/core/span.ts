// Spannen-Leiter (v17, docs/PLAN-v17-gedaechtnis-mix-rechnen.md §2.2), DOM-frei: für Zahlen merken, Leuchtfolge und
// Muster merken. „Länge“ = Ziffern, Felder in der Folge bzw. Felder im Muster.
// Level 1–20: Startlänge 3 + ⌊(Level − 1) / 2⌋ (3 … 12); ungerade Level zeigen langsam, gerade schnell.
// Eine Runde beginnt mit der Startlänge; geschafft → Länge + 1, nicht geschafft → ein Fehler, gleiche Länge noch einmal.
// Ende nach 3 Fehlern oder nach 90 s (der laufende Versuch wird zu Ende gespielt).
// Level danach aus h = längste geschaffte Länge − Startlänge (ohne geschafften Versuch h = −1):
// h ≥ 2 → +2, h = 1 → +1, h = 0 → bleibt, h = −1 → −2; Grenzen 1 und 20. +2 Level = eine Länge mehr, so pendelt sich
// der Start bei der eigenen Spanne ein.
import type { FocusProgress } from '../types.ts';

export const SPAN_MIN = 3;
export const SPAN_MAX_LEVEL = 20;
/** Fehlversuche, nach denen die Runde endet */
export const SPAN_STRIKES = 3;
/** Rundenzeit: danach endet die Runde nach dem laufenden Versuch */
export const SPAN_DURATION_MS = 90_000;

const clampLevel = (level: number): number =>
  Math.max(1, Math.min(SPAN_MAX_LEVEL, Math.round(Number.isFinite(level) ? level : 1)));

/** Startlänge eines Levels (3 … 12). */
export const spanStart = (level: number): number => SPAN_MIN + Math.floor((clampLevel(level) - 1) / 2);
/** Ungerade Level zeigen langsam, gerade schnell. */
export const spanSlow = (level: number): boolean => clampLevel(level) % 2 === 1;

export interface SpanSpec {
  level: number;
  /** Länge des ersten Versuchs */
  start: number;
  /** Langsames Tempo (ungerade Level) */
  slow: boolean;
}

export function spanSpec(level: number): SpanSpec {
  const l = clampLevel(level);
  return { level: l, start: spanStart(l), slow: spanSlow(l) };
}

/** Stand einer Runde: aktuelle Länge, Fehler, längste geschaffte Länge (0 = keine), Versuche, geschaffte Versuche. */
export interface SpanRun {
  len: number;
  strikes: number;
  best: number;
  trials: number;
  cleared: number;
  done: boolean;
}

export const createSpanRun = (spec: SpanSpec): SpanRun =>
  ({ len: spec.start, strikes: 0, best: 0, trials: 0, cleared: 0, done: false });

/** Versuch gewertet: geschafft → nächste Länge; sonst ein Fehler (gleiche Länge). Ab 3 Fehlern ist die Runde vorbei. */
export function spanTrialDone(run: SpanRun, ok: boolean): SpanRun {
  if (run.done) return run;
  if (ok) {
    return { ...run, len: run.len + 1, best: Math.max(run.best, run.len), trials: run.trials + 1, cleared: run.cleared + 1 };
  }
  const strikes = run.strikes + 1;
  return { ...run, strikes, trials: run.trials + 1, done: strikes >= SPAN_STRIKES };
}

/** h = längste geschaffte Länge − Startlänge; ohne geschafften Versuch −1. */
export const spanGain = (spec: SpanSpec, best: number): number => (best >= spec.start ? best - spec.start : -1);

/** Level nach der Runde. */
export function nextSpanLevel(spec: SpanSpec, best: number): number {
  const h = spanGain(spec, best);
  const delta = h >= 2 ? 2 : h === 1 ? 1 : h === 0 ? 0 : -2;
  return clampLevel(spec.level + delta);
}

export const NEW_SPAN: FocusProgress = { level: 1, top: 0, rounds: 0 };

/** Neuer Stand: Level, top = höchstes Level mit h ≥ 1, Runden + 1, best = Rekord-Länge. */
export function updateSpanProgress(prev: FocusProgress | undefined, spec: SpanSpec, best: number): FocusProgress {
  const p = prev ?? NEW_SPAN;
  const gained = spanGain(spec, best) >= 1;
  const record = Math.max(p.best ?? 0, best);
  const out: FocusProgress = { level: nextSpanLevel(spec, best), top: gained ? Math.max(p.top, spec.level) : p.top, rounds: p.rounds + 1 };
  return record > 0 ? { ...out, best: record } : out;
}
