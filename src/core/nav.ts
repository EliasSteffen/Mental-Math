// Navigation (v11 N, v14 Fokus, v16 Gehirn-Workout), DOM-frei: Route → Tab, gemerkter letzter Tab.
// v16 (docs/PLAN-v16-gehirn-workout.md §1): Heute · Spiele · Lernen · Profil. Spiele bündelt die Bereiche, Case Interview
// und „Mit Freunden“ (Duell, Rennen, Gruppen – früher Tab Wettkampf). Profil ist ein normaler Tab mit Gehirnprofil;
// Fortschritt (#/fortschritt) und Erfolge (#/erfolge) sind seine Unterseiten. Workout und Sprint laufen im Fokus-Modus.

export type TabId = 'today' | 'games' | 'learn' | 'profile';

/** Namen der Routen des Routers (src/router.ts). */
export type RouteName =
  | 'today' | 'progress' | 'profile' | 'achievements' | 'learn' | 'chain' | 'case' | 'parallel' | 'focus' | 'custom'
  | 'compete' | 'board' | 'challenge' | 'placement' | 'duel' | 'quests' | 'train'
  | 'race' | 'race-reihum' // v12 R1: Raketen-Rennen (Übersicht, „Reihum“ im Fokus-Modus)
  | 'race-group' // v12 R2: Geister-Rennen einer Gruppe (Fokus-Modus)
  | 'race-live' // v12 R3: Live-Rennen (Fokus-Modus)
  | 'games' | 'domain' // v16: Spiele (#/spiele) und ein Bereich (#/spiele/<bereich>)
  | 'workout' | 'sprint' // v16: Tages-Workout und Rechenspiel Sprint (Fokus-Modus)
  | 'drill'; // v16 B2: Denkspiele (#/spiel/<spiel>, Fokus-Modus)

export interface ShellState {
  /** Aktiver Tab; null = kein Tab */
  tab: TabId | null;
  /** Seite ohne Tab-Leiste auf dem Telefon, Seitenleiste auf dem iPad bleibt (v11 Profil; seit v16 ungenutzt) */
  modal: boolean;
}

/** Tab einer Route; Training, Ketten, Parallel, Fokus-Spiele, Workout, Sprint, Spiel eines Mini-Cases: kein Tab (Fokus-Modus). */
export function shellOf(name: RouteName, o: { caseId?: string | null } = {}): ShellState {
  switch (name) {
    case 'today': case 'custom': case 'quests': return { tab: 'today', modal: false };
    case 'case': return { tab: o.caseId ? null : 'games', modal: false }; // Auswahl mit Tab, Spiel im Fokus-Modus
    case 'games': case 'domain': return { tab: 'games', modal: false };
    case 'compete': case 'board': case 'challenge': case 'duel': case 'race': return { tab: 'games', modal: false }; // v16: Mit Freunden
    case 'learn': return { tab: 'learn', modal: false };
    case 'profile': case 'progress': case 'achievements': return { tab: 'profile', modal: false }; // v16: Profil ist ein Tab
    default: return { tab: null, modal: false };
  }
}

/**
 * v14: Seiten ausgeschalteter Features (src/core/features.ts) leiten auf die Erfolge-Übersicht um, damit Lesezeichen,
 * alte Erinnerungs- und Teilen-Links nicht brechen. `parts` = Pfad ohne „#/“, an „/“ geteilt; null = keine Umleitung.
 */
export function switchedOffRedirect(parts: readonly string[], isOn: (id: 'quests' | 'trickCards' | 'league' | 'shop') => boolean): string | null {
  if (parts[0] === 'quests' && !isOn('quests')) return '#/erfolge';
  if (parts[0] === 'erfolge' && parts[1] === 'karten' && !isOn('trickCards')) return '#/erfolge';
  if (parts[0] === 'erfolge' && parts[1] === 'liga' && !isOn('league')) return '#/erfolge'; // v16
  if (parts[0] === 'erfolge' && parts[1] === 'shop' && !isOn('shop')) return '#/erfolge'; // v16
  return null;
}

export const tabOf = (name: RouteName, o: { caseId?: string | null } = {}): TabId | null => shellOf(name, o).tab;

/** Sitzungsspeicher-Schlüssel des zuletzt gezeigten Tab-Hashs. */
export const LAST_TAB_KEY = 'mm.lastTab';

/** Gemerkten Hash prüfen: nur Adressen innerhalb der App, nie das Profil selbst (v11: „Schließen“ des Profils). */
export function lastTabHash(stored: string | null | undefined, fallback = '#/'): string {
  if (typeof stored !== 'string' || !/^#\/\S*$/.test(stored) || stored.length > 200) return fallback;
  if (/^#\/(profil|settings)(\/|\?|$)/.test(stored)) return fallback;
  return stored;
}
