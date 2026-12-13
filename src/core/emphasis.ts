// Schwerpunkt (v18, docs/PLAN-v18-schwerpunkt.md), DOM-frei: Wofür jemand Calchead nutzt. Er bestimmt, was Heute
// zeigt und woraus das Workout mischt:
// - training: einfach rechnen wie vor 2.6 („Dein nächster Schritt“ → Jetzt üben); das Workout sind Rechenspiele
// - math: Workout aus Rechenspielen
// - brain: Gehirnjogging, Workout aus allen Bereichen (wie 2.6)
// Gewählt wird einmal beim Start (Einführung bzw. Start-Frage) und jederzeit unter Profil → Training. Ohne Wahl gilt ein
// Wert, der aus der bisherigen Nutzung folgt (derivedEmphasis).
import type { Emphasis, EmphasisChoice, Session } from '../types.ts';
import { ACTIVE_DOMAINS, domainOf, gameOfSession, type DomainId } from './domains.ts';

export type { Emphasis, EmphasisChoice };
/** Reihenfolge in der Frage und im Profil. */
export const EMPHASES: readonly Emphasis[] = ['training', 'math', 'brain'];
export const isEmphasis = (x: unknown): x is Emphasis => typeof x === 'string' && (EMPHASES as readonly string[]).includes(x);

/** Woraus das Workout mischt: nur Rechnen oder alle Bereiche. Im Training ist das Workout das Rechen-Workout. */
export type WorkoutMode = 'math' | 'brain';
export const workoutModeOf = (e: Emphasis): WorkoutMode => (e === 'brain' ? 'brain' : 'math');
export const isWorkoutMode = (x: unknown): x is WorkoutMode => x === 'math' || x === 'brain';

/** Bereiche eines Workouts. */
export const workoutDomains = (mode: WorkoutMode): readonly DomainId[] => (mode === 'math' ? ['rechnen'] : ACTIVE_DOMAINS);

/** Rechnet Calchead für diesen Schwerpunkt zuerst? (Heute, Spiele, Profil) */
export const isMathFirst = (e: Emphasis): boolean => e !== 'brain';

/**
 * Schwerpunkt aus der bisherigen Nutzung (für alle, die noch nicht gewählt haben): Wer ein Spiel außerhalb von Rechnen
 * gespielt hat (Fokus, Gedächtnis, Logik, Sprache, Reaktion – alle erst seit 2.6), nutzt Gehirnjogging. Wer nur die
 * Rechenspiele aus 2.6 gespielt hat (Sprint und die Rechenspiele mit Leiter), nutzt Rechenspiele. Alle anderen – vor
 * allem Nutzer aus der Zeit vor 2.6 und neue – rechnen im Training. Kette (#/chain) und Parallel gab es schon vorher.
 */
export function derivedEmphasis(sessions: readonly Pick<Session, 'mode'>[]): Emphasis {
  let math = false;
  for (const s of sessions) {
    const game = gameOfSession(s.mode);
    if (!game) continue;
    if (domainOf(game) !== 'rechnen') return 'brain';
    if (s.mode === 'sprint' || s.mode.startsWith('drill:')) math = true;
  }
  return math ? 'math' : 'training';
}

/** Gilt: die Wahl, sonst der abgeleitete Wert. */
export function emphasisOf(choice: EmphasisChoice | null | undefined, sessions: readonly Pick<Session, 'mode'>[]): Emphasis {
  return choice && isEmphasis(choice.mode) ? choice.mode : derivedEmphasis(sessions);
}

// ---------- v18: Start-Frage (ui/emphasis-ask.ts) ----------

export interface EmphasisAskInput {
  /** Schwerpunkt schon gewählt (auf diesem oder per Sync von einem anderen Gerät) */
  hasChoice: boolean;
  /** Neuling vor der Begrüßung: Den fragt die Begrüßung selbst (app.ts), vor dem Rundgang */
  welcomePending: boolean;
  /** Rundgang, Demo-Daten, Store-Aufnahme oder Screenshot-Test: nicht fragen */
  quiet: boolean;
  /** Tab-Startseite (nie mitten in einer Runde oder über einer Einladung) */
  tabStart: boolean;
  /** Dialog, Sheet, Toast oder Hinweis liegt darüber */
  overlay: boolean;
  /** Mit Konto: Der erste Abgleich dieses Starts steht noch aus (höchstens ein paar Sekunden) */
  syncPending: boolean;
}

/**
 * Bestandsnutzer (router.ts nach jedem Zeichnen): 'show' jetzt fragen, 'retry' kurz darauf erneut prüfen, 'wait' beim
 * nächsten Zeichnen einer Seite, 'drop' nie mehr (gewählt).
 */
export function emphasisAskStep(i: EmphasisAskInput): 'show' | 'retry' | 'wait' | 'drop' {
  if (i.hasChoice) return 'drop';
  if (i.quiet || i.welcomePending || !i.tabStart) return 'wait';
  return i.overlay || i.syncPending ? 'retry' : 'show';
}
