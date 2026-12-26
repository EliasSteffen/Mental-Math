// Sprachen der Store-Texte (fastlane/metadata/<Sprache>/) für die Screenshots. Geprüft und hochgeladen werden die Texte von
// der Release-Pipeline (README → iOS-App).
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const METADATA_DIR: string = join(fileURLToPath(new URL('..', import.meta.url)), 'fastlane', 'metadata');
/** Ordner unter fastlane/metadata, die keine Sprache sind */
const NON_LOCALE = new Set(['review_information', 'trade_representative_contact_information', 'default']);

export type NotesLang = 'de' | 'en';

/** Welche App-Sprache eine App-Store-Sprache bekommt: de-DE → de, alles andere (vorerst) → en */
export function notesLang(locale: string): NotesLang {
  return locale.toLowerCase().startsWith('de') ? 'de' : 'en';
}

/** Sprachordner (alle Ordner außer den nicht sprachgebundenen), sortiert */
export function localeFolders(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && !NON_LOCALE.has(e.name)).map((e) => e.name).sort();
}
