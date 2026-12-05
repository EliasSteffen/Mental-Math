// Store-Texte für fastlane deliver (fastlane/Fastfile) vorbereiten und prüfen. Läuft in .github/workflows/app-store.yml
// vor dem Einreichen, lokal mit `npm run store:metadata`:
//  - schreibt „Neu in dieser Version“ (release_notes.txt) für die Version aus package.json in jeden Sprachordner unter
//    fastlane/metadata. Quelle ist src/releases.ts: Deutsch für de-*, sonst Englisch, bis es Übersetzungen gibt.
//  - prüft Pflichtfelder und Apples Höchstlängen, bevor deliver etwas hochlädt.
// Die Sprachordner selbst holt einmalig `bundle exec fastlane download_metadata` (README → iOS-App).
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareVersions, RELEASES } from '../src/releases.ts';
import type { Release } from '../src/types.ts';

const ROOT: string = fileURLToPath(new URL('..', import.meta.url));
export const METADATA_DIR: string = join(ROOT, 'fastlane', 'metadata');

/** Apples Höchstlängen in Zeichen (App Store Connect) */
export const LIMITS: Readonly<Record<string, number>> = {
  name: 30, subtitle: 30, keywords: 100, promotional_text: 170, description: 4000, release_notes: 4000,
};
/** Ohne diese Felder lehnt App Store Connect die Einreichung einer Sprache ab */
export const REQUIRED: readonly string[] = ['name', 'description', 'keywords', 'release_notes'];
/** Ordner unter fastlane/metadata, die keine Sprache sind */
const NON_LOCALE = new Set(['review_information', 'trade_representative_contact_information', 'default']);

export type NotesLang = 'de' | 'en';

/** Welche Sprache aus src/releases.ts eine App-Store-Sprache bekommt: de-DE → de, alles andere (vorerst) → en */
export function notesLang(locale: string): NotesLang {
  return locale.toLowerCase().startsWith('de') ? 'de' : 'en';
}

/** „Neu in dieser Version“: Titel, Leerzeile, Highlights als Aufzählung. Mit `storeSince` (Versionen dazwischen kamen
 *  nie in den Store) folgen alle Versionen nach `storeSince` bis zu dieser, neueste zuerst, durch Leerzeilen getrennt */
export function releaseNotes(release: Release, lang: NotesLang, releases: readonly Release[] = RELEASES): string {
  const block = (r: Release): string => [r.title[lang], '', ...r.highlights.map((h) => `• ${h[lang]}`)].join('\n');
  const since = release.storeSince;
  if (!since) return block(release);
  const covered = releases.filter((r) => compareVersions(r.version, since) > 0 && compareVersions(r.version, release.version) < 0);
  // Versionen mit storeNotes: false (nur Store- oder Technikänderungen) bleiben in der Zusammenfassung weg
  return [release, ...covered].filter((r) => r.storeNotes !== false).map(block).join('\n\n');
}

/** Zeichen so gezählt wie bei Apple (Emoji = 1), ohne Leerraum am Anfang und Ende */
const length = (s: string): number => [...s.trim()].length;

/** Fehler für alle Sprachen (Pflichtfeld fehlt oder leer, Text zu lang); leere Liste = alles in Ordnung */
export function checkTexts(locales: ReadonlyArray<{ locale: string; fields: Readonly<Record<string, string>> }>): string[] {
  if (!locales.length) return ['keine Sprache in fastlane/metadata – einmalig `bundle exec fastlane download_metadata` (README → iOS-App)'];
  const errors: string[] = [];
  for (const { locale, fields } of locales) {
    for (const f of REQUIRED) if (!(fields[f] ?? '').trim()) errors.push(`${locale}/${f}.txt fehlt oder ist leer`);
    for (const [f, max] of Object.entries(LIMITS)) {
      const n = length(fields[f] ?? '');
      if (n > max) errors.push(`${locale}/${f}.txt hat ${n} Zeichen, erlaubt sind ${max}`);
    }
  }
  return errors;
}

/** Sprachordner, die deliver hochlädt (alle Ordner außer den nicht sprachgebundenen), sortiert */
export function localeFolders(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((n) => !NON_LOCALE.has(n) && statSync(join(dir, n)).isDirectory()).sort();
}

function readTexts(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of readdirSync(dir)) if (f.endsWith('.txt')) out[f.slice(0, -4)] = readFileSync(join(dir, f), 'utf8');
  return out;
}

/** Release Notes der Version in jeden Sprachordner schreiben und alle Texte prüfen */
export function prepare(dir: string, version: string, releases: readonly Release[] = RELEASES): { locales: string[]; errors: string[] } {
  const release = releases.find((r) => r.version === version);
  if (!release) return { locales: [], errors: [`src/releases.ts hat keine Release Notes für Version ${version}`] };
  const locales = localeFolders(dir);
  for (const l of locales) writeFileSync(join(dir, l, 'release_notes.txt'), releaseNotes(release, notesLang(l), releases));
  return { locales, errors: checkTexts(locales.map((locale) => ({ locale, fields: readTexts(join(dir, locale)) }))) };
}

function main(): void {
  const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string };
  const { locales, errors } = prepare(METADATA_DIR, version);
  if (errors.length) {
    for (const e of errors) console.log(`::error::Store-Texte: ${e}`);
    process.exit(1);
  }
  for (const l of locales) {
    if (notesLang(l) === 'en' && !l.toLowerCase().startsWith('en')) console.log(`::warning::${l}: Release Notes vorerst auf Englisch`);
  }
  console.log(`Store-Texte für Version ${version} bereit: ${locales.join(', ')}`);
}

if (import.meta.main) main();
