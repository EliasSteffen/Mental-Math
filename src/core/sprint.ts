// Rechenspiel „Sprint“ (v16, docs/PLAN-v16-gehirn-workout.md §5), DOM-frei: 60 Sekunden, so viele Aufgaben wie möglich.
// 20 Level wie die Fokus-Spiele: Stufe Leicht (1–7), Mittel (8–14), Schwer (15–20); innerhalb einer Stufe steigt das
// Ziel (Richtige in 60 s). Das Level passt sich nach jeder Runde selbst an. Aufgabenstrom und Bildschirm kommen vom
// Raketen-Rennen (core/race.ts raceTasks, views/race/play.ts) – ohne Gegner.
import type { CategoryId, FocusProgress } from '../types.ts';
import type { RaceConfig } from './race.ts';

export const SPRINT_MAX_LEVEL = 20;
export const SPRINT_DURATION_S = 60;

export interface SprintSpec {
  level: number;
  /** Schwierigkeit der Aufgaben (1 Leicht, 2 Mittel, 3 Schwer) */
  lvl: 1 | 2 | 3;
  /** Richtige in 60 s für den Aufstieg */
  target: number;
  /** Höchstens so viele Fehler für den Aufstieg */
  allowedWrong: number;
}

/** Erstes Level jeder Stufe und Ziel auf diesem Level; je Level der Stufe +2. */
const BANDS: ReadonlyArray<{ from: number; lvl: 1 | 2 | 3; base: number }> = [
  { from: 1, lvl: 1, base: 8 },
  { from: 8, lvl: 2, base: 6 },
  { from: 15, lvl: 3, base: 5 },
];

export const clampSprintLevel = (level: number): number =>
  Math.max(1, Math.min(SPRINT_MAX_LEVEL, Math.round(Number.isFinite(level) ? level : 1)));

export function sprintSpec(rawLevel: number): SprintSpec {
  const level = clampSprintLevel(rawLevel);
  const band = [...BANDS].reverse().find((b) => level >= b.from) ?? BANDS[0]!;
  const target = band.base + (level - band.from) * 2;
  return { level, lvl: band.lvl, target, allowedWrong: Math.max(2, Math.floor(target / 5)) };
}

/** Aufgaben des Sprints: eine Kategorie oder gemischt, Stufe aus dem Level. */
export const sprintConfig = (spec: SprintSpec, cat: CategoryId | 'all'): RaceConfig => ({ durationS: SPRINT_DURATION_S, cat, lvl: spec.lvl });

export interface SprintScore { correct: number; wrong: number }

export const sprintCleared = (spec: SprintSpec, r: SprintScore): boolean => r.correct >= spec.target && r.wrong <= spec.allowedWrong;

/** Aufstieg bei erreichtem Ziel mit wenigen Fehlern; bleibt ab 70 % des Ziels; sonst eine Stufe runter. */
export function nextSprintLevel(spec: SprintSpec, r: SprintScore): number {
  if (sprintCleared(spec, r)) return clampSprintLevel(spec.level + 1);
  if (r.correct >= Math.ceil(spec.target * 0.7)) return spec.level;
  return clampSprintLevel(spec.level - 1);
}

export const NEW_SPRINT: FocusProgress = { level: 1, top: 0, rounds: 0 };

/** Neuer Stand: Level nach der Runde, Rekord = höchstes geschafftes Level, Runden + 1. */
export function updateSprintProgress(prev: FocusProgress | undefined, spec: SprintSpec, r: SprintScore): FocusProgress {
  const p = prev ?? NEW_SPRINT;
  return {
    level: nextSprintLevel(spec, r),
    top: sprintCleared(spec, r) ? Math.max(p.top, spec.level) : p.top,
    rounds: p.rounds + 1,
  };
}
