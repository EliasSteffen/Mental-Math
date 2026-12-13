// Gehirn-Workout mit den Daten der App (v16, docs/PLAN-v16-gehirn-workout.md §3/§4): Gehirnprofil aus dem Speicher,
// Plan des Tages und der geräte-lokale Lauf (localStorage „mm.workout“). Die Regeln stehen DOM-frei in core/workout.ts
// und core/brain-profile.ts; hier nur das Lesen und Schreiben.
// v18 (docs/PLAN-v18-schwerpunkt.md §2): Der Schwerpunkt bestimmt, woraus das Workout mischt, das Tagesziel seine Länge.
import type { CategoryId, Emphasis } from '../types.ts';
import { getAttempts, getSessions, getSettings } from '../data/storage.ts';
import { dayKey } from '../core/progress.ts';
import { lastPlayed } from '../core/domains.ts';
import { emphasisOf, workoutModeOf, type WorkoutMode } from '../core/emphasis.ts';
import { brainProfile, categoryScores, type BrainProfile } from '../core/brain-profile.ts';
import {
  appendMixRound, canMix, nextMixRound, parseRun, planWorkout, replaceRetiredRounds, resizeRun, startRun, type MixInput, type WorkoutPlan, type WorkoutRun,
} from '../core/workout.ts';

/** Geräte-lokal (nicht synchronisiert): Ein Lauf gehört zu diesem Gerät und diesem Tag. */
export const WORKOUT_KEY = 'mm.workout';

/** Gehirnprofil aus allen gespeicherten Versuchen und Leveln. */
export function currentProfile(): BrainProfile {
  const s = getSettings();
  return brainProfile({
    attempts: getAttempts(), enabledCategories: s.enabledCategories, focusLevels: s.focusLevels, focusChimp: s.focusChimp,
    gameLevels: s.gameLevels,
  });
}

/** Skill-Score je aktiver Kategorie (für die Sprint-Kategorie). */
export function currentCategoryScores(): Partial<Record<CategoryId, number | null>> {
  return categoryScores(getAttempts(), getSettings().enabledCategories);
}

/** v18: Geltender Schwerpunkt – die Wahl, sonst der aus der Nutzung abgeleitete (core/emphasis.ts). */
export function currentEmphasis(): Emphasis {
  return emphasisOf(getSettings().emphasis, getSessions());
}

/** v18: Woraus das Workout heute mischt (Training und Rechenspiele: Rechnen, Gehirnjogging: alle Bereiche). */
export const currentWorkoutMode = (): WorkoutMode => workoutModeOf(currentEmphasis());

/** Plan des Tages aus dem aktuellen Stand. */
export function planFor(now: number = Date.now(), profile: BrainProfile = currentProfile()): WorkoutPlan {
  const s = getSettings();
  return planWorkout({
    day: dayKey(now), profile, lastPlayed: lastPlayed(getSessions()), catScores: currentCategoryScores(),
    enabledCategories: s.enabledCategories, caseGoal: s.caseGoal,
    mode: currentWorkoutMode(), rounds: s.dailyGoalRounds,
  });
}

function mixInput(profile: BrainProfile = currentProfile()): MixInput {
  const s = getSettings();
  return {
    profile, lastPlayed: lastPlayed(getSessions()), catScores: currentCategoryScores(),
    enabledCategories: s.enabledCategories, caseGoal: s.caseGoal,
  };
}

/** Gespeicherter Lauf von heute, sonst null (anderer Tag, kaputte Daten, kein Speicher). */
export function loadRun(now: number = Date.now()): WorkoutRun | null {
  try {
    return parseRun(JSON.parse(globalThis.localStorage.getItem(WORKOUT_KEY) ?? 'null'), dayKey(now));
  } catch {
    return null;
  }
}

export function saveRun(run: WorkoutRun): void {
  try { globalThis.localStorage.setItem(WORKOUT_KEY, JSON.stringify(run)); } catch { /* Speicher gesperrt: Lauf nur bis zum Neuladen */ }
}

/**
 * Lauf von heute: der gespeicherte, sonst ein neuer aus dem Plan des Tages. Ein angefangener Lauf behält seinen Plan,
 * auch wenn sich das Profil inzwischen geändert hat (sonst wechselten die Spiele mitten im Workout).
 * v18: Hat sich der Schwerpunkt geändert, beginnt ein neuer Plan (gespielte Runden zählen als Sessions weiter fürs
 * Tagesziel); hat sich nur die Länge geändert, wird der Lauf angepasst und gespeichert.
 */
export function todayRun(now: number = Date.now()): WorkoutRun {
  const saved = loadRun(now);
  const mode = currentWorkoutMode();
  if (saved && saved.plan.mode === mode) {
    // v19: Runden mit ausgemusterten Spielen (Lauf von vor dem Update) neu wählen, dann die Länge anpassen
    const input = mixInput();
    const resized = resizeRun(replaceRetiredRounds(saved, input), getSettings().dailyGoalRounds, input);
    if (resized !== saved) saveRun(resized);
    return resized;
  }
  const profile = currentProfile();
  return startRun(planFor(now, profile), profile);
}

/** v17 Weiter mischen: hängt die nächste Extra-Runde an den Lauf (wenn möglich) und speichert ihn. */
export function mixNext(run: WorkoutRun): WorkoutRun {
  if (!canMix(run)) return run;
  const next = appendMixRound(run, nextMixRound(run, mixInput()));
  saveRun(next);
  return next;
}
