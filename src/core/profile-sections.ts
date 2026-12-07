// Bereiche des Profils (v14 Abschluss, docs/PLAN-v14-abschluss.md §4 P1), DOM-frei: Reihenfolge im Menü und alte Adressen.
// Seit 2.6.0 sind „Während der Runde“ und „Eingabe“ Gruppen von „Erweitert“; ihre alten Adressen führen dorthin, damit
// Lesezeichen, Links aus älteren Versionen und der Rundgang nicht brechen.

/** Bereiche in der Reihenfolge des Menüs (src/views/settings.ts baut seine Liste daraus). */
export const PROFILE_SECTIONS = ['training', 'erinnerungen', 'darstellung', 'erweitert', 'daten', 'hilfe'] as const;
export type ProfileSectionId = typeof PROFILE_SECTIONS[number];

/** v16: Gruppen des Menüs mit Überschrift – Einstellungen, dann Daten & Hilfe (zusammen genau PROFILE_SECTIONS). */
export const PROFILE_GROUPS: readonly { id: 'einstellungen' | 'hilfe'; sections: readonly ProfileSectionId[] }[] = [
  { id: 'einstellungen', sections: ['training', 'erinnerungen', 'darstellung', 'erweitert'] },
  { id: 'hilfe', sections: ['daten', 'hilfe'] },
];

/** Frühere Bereiche (bis 2.5) → heutiger Bereich. */
const SECTION_ALIASES: Readonly<Record<string, ProfileSectionId>> = { runde: 'erweitert', eingabe: 'erweitert' };

/** Neuer Name eines früheren Bereichs; null, wenn `id` kein früherer Bereich ist. */
export function sectionAlias(id: string | null | undefined): ProfileSectionId | null {
  return id && Object.hasOwn(SECTION_ALIASES, id) ? SECTION_ALIASES[id] ?? null : null;
}

/** Bereich zu einem Pfadteil (`#/profil/<id>`): frühere Namen → heutiger Bereich, Unbekanntes → null (Profil-Startseite). */
export function profileSection(id: string | null | undefined): ProfileSectionId | null {
  if (!id) return null;
  return sectionAlias(id) ?? ((PROFILE_SECTIONS as readonly string[]).includes(id) ? id as ProfileSectionId : null);
}
