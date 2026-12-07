// v16: Wie ein Seitenwechsel in den Browser-Verlauf geht (DOM-frei). Ziel: „Zurück“ – Wisch vom Rand, Browser-Taste,
// iOS-Geste – führt immer eine Ebene hinauf und nie in einen anderen Tab oder in eine beendete Runde.
//   - Tab-Startseiten (Heute, Spiele, Lernen, Profil) ersetzen den Verlauf: Tabwechsel legen keine Einträge an.
//   - Unterseiten kommen obendrauf (push); zurück zur Seite davor heißt history.back().
//   - Eine Runde (Training, Workout, Sprint, Fokus-Spiel …) verlässt man ohne Spur: Ziel ersetzt sie bzw. geht zurück.
// Umsetzung im Router (navigate, Klicks auf Links); der Verlauf der Web-Schicht steht in core/swipe-back.ts.
import { isSessionPath, normalizePath } from './swipe-back.ts';
import { tabStartOf } from './tab-swipe.ts';

export type NavStep =
  /** neuer Eintrag (Standard für Links) */
  | { kind: 'push' }
  /** aktuellen Eintrag ersetzen */
  | { kind: 'replace' }
  /** steps Einträge zurück (history.go), danach ggf. den erreichten Eintrag durch das Ziel ersetzen */
  | { kind: 'back'; steps: number; thenReplace: boolean };

/**
 * entries: Verlauf der Web-Schicht (normalisierte Pfade, ältester zuerst, letzter = aktuelle Seite); to: Ziel-Hash.
 * Gleiche Seite (Pfad und Query) entscheidet der Aufrufer (neu zeichnen).
 */
export function navStep(entries: readonly string[], to: string): NavStep {
  const target = normalizePath(to);
  const hasQuery = to.includes('?');
  const n = entries.length;
  const current = entries[n - 1] ?? null;
  const previous = entries[n - 2] ?? null;
  if (current === null) return { kind: 'push' };
  // Zurück zur Seite davor (Zurück-Link, „Fertig“ einer Runde, die von dort gestartet wurde)
  if (previous !== null && previous === target) return { kind: 'back', steps: 1, thenReplace: hasQuery };
  // Tab-Startseite: an den Anfang des Verlaufs der App und dort ersetzen – der Tab beginnt ohne Vorgeschichte
  if (tabStartOf(target) !== null) {
    if (n <= 1) return { kind: 'replace' };
    return { kind: 'back', steps: n - 1, thenReplace: entries[0] !== target || hasQuery };
  }
  // Aus einer Runde heraus: die Runde bleibt nicht im Verlauf
  if (isSessionPath(current)) return { kind: 'replace' };
  // Hinauf zu einer Elternseite, die nicht direkt davor liegt (z. B. nach einem Direktlink)
  if (target !== '' && current.startsWith(`${target}/`)) return { kind: 'replace' };
  return { kind: 'push' };
}
