// Feature-Schalter (v14 Fokus, docs/PLAN-v14-fokus.md §2): erst ausblenden, später löschen.
// Ausgeschaltetes läuft nicht im Hintergrund weiter (keine Quest-Erzeugung, keine Truhen-XP, keine neuen Trick-Karten),
// damit keine XP aus unsichtbaren Quellen kommt. Gekauftes und Gewonnenes bleibt. Wieder einschalten = ein Wert + Live-Update.

export const FEATURES = {
  /** Quests des Tages und Wochentruhen */
  quests: false,
  /** Trick-Karten (Sammeln, Anzeigen, Belohnungen) */
  trickCards: false,
  /** „Nächstes Ziel“-Zeile auf Heute (bleibt Teil der Fortschrittszeile im Ergebnis) */
  homeNextGoal: false,
  /** Der Rundgang startet nicht mehr von selbst (bleibt unter Profil → Hilfe) */
  autoTour: false,
  /** Hinweis-Blase am Profil-Knopf nach dem Update auf v11 */
  navHint: false,
  /** Belohnungs-Intro nach dem Update auf v10 */
  rewardsIntro: false,
  /** Liga (v16: aus; der Vergleich mit anderen kommt als Perzentil ins Gehirnprofil, docs/PLAN-v16-gehirn-workout.md §0) */
  league: false,
  /** v16: XP sichtbar (Level, „+120 XP“ im Ergebnis, Reparatur der Serie mit XP). Gesammelt wird weiter. */
  xp: false,
  /** v16: Shop (Themes, Rahmen, Freezes für XP) */
  shop: false,
} as const;

export type FeatureId = keyof typeof FEATURES;

/** Ist das Feature sichtbar und aktiv? */
export const on = (id: FeatureId): boolean => FEATURES[id];
