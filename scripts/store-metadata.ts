// Store-Texte für fastlane deliver (fastlane/Fastfile) vorbereiten und prüfen. Läuft in .github/workflows/app-store.yml
// vor dem Einreichen, lokal mit `npm run store:metadata`:
//  - schreibt „Neu in dieser Version“ (release_notes.txt) für die Version aus package.json in jeden Sprachordner unter
//    fastlane/metadata. Quelle ist src/releases.ts: Deutsch für de-*, sonst Englisch, bis es Übersetzungen gibt.
//  - prüft Pflichtfelder und Apples Höchstlängen, bevor deliver etwas hochlädt.
//  - prüft die Antworten auf Apples Prüfungsfragen: fastlane/age_rating.json (Altersfreigabe) und
//    fastlane/submission.json (Exportkonformität passend zu ios/App/App/Info.plist, Rechte an Inhalten).
// `--promo` prüft nur die Werbetexte (für fastlane promo, .github/workflows/store-promo.yml) und braucht keine Release Notes.
// Die Sprachordner selbst holt einmalig `bundle exec fastlane download_metadata` (README → iOS-App).
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareVersions, RELEASES } from '../src/releases.ts';
import type { Release } from '../src/types.ts';

const ROOT: string = fileURLToPath(new URL('..', import.meta.url));
export const METADATA_DIR: string = join(ROOT, 'fastlane', 'metadata');
export const AGE_RATING_FILE: string = join(ROOT, 'fastlane', 'age_rating.json');
export const SUBMISSION_FILE: string = join(ROOT, 'fastlane', 'submission.json');
const INFO_PLIST: string = join(ROOT, 'ios', 'App', 'App', 'Info.plist');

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

/** Nur die Werbetexte prüfen (sie gehen mit fastlane promo ohne Release live) */
export function checkPromo(dir: string): { locales: string[]; errors: string[] } {
  const locales = localeFolders(dir).filter((l) => existsSync(join(dir, l, 'promotional_text.txt')));
  const max = LIMITS['promotional_text'] ?? 170;
  const errors: string[] = [];
  for (const l of locales) {
    const n = length(readFileSync(join(dir, l, 'promotional_text.txt'), 'utf8'));
    if (n > max) errors.push(`${l}/promotional_text.txt hat ${n} Zeichen, erlaubt sind ${max}`);
  }
  if (!locales.length) errors.push('kein promotional_text.txt in fastlane/metadata');
  return { locales, errors };
}

/* ---------- Prüfungsfragen (fastlane/age_rating.json, fastlane/submission.json) ---------- */

/** Häufigkeit in Apples Fragebogen zur Altersfreigabe (App Store Connect API, ageRatingDeclarations) */
export const AGE_RATING_LEVELS: readonly string[] = ['NONE', 'INFREQUENT_OR_MILD', 'FREQUENT_OR_INTENSE', 'INFREQUENT', 'FREQUENT'];
/** Fragen nach der Häufigkeit – alle Pflicht, damit beim Einreichen keine offen ist */
export const AGE_RATING_LEVEL_KEYS: readonly string[] = [
  'alcoholTobaccoOrDrugUseOrReferences', 'contests', 'gamblingSimulated', 'gunsOrOtherWeapons', 'horrorOrFearThemes',
  'matureOrSuggestiveThemes', 'medicalOrTreatmentInformation', 'profanityOrCrudeHumor', 'sexualContentGraphicAndNudity',
  'sexualContentOrNudity', 'violenceCartoonOrFantasy', 'violenceRealistic', 'violenceRealisticProlongedGraphicOrSadistic',
];
/** Ja/Nein-Fragen – Pflicht */
export const AGE_RATING_BOOL_KEYS: readonly string[] = [
  'advertising', 'ageAssurance', 'datingAndRelationships', 'gambling', 'healthOrWellnessTopics', 'lootBox', 'messagingAndChat',
  'parentalControls', 'sharedLocation', 'unrestrictedWebAccess', 'userGeneratedContent',
];
/** Weitere Felder, die download_metadata mitbringen kann (optional) */
const AGE_RATING_OPTIONAL: Readonly<Record<string, (v: unknown) => boolean>> = {
  socialMedia: (v) => typeof v === 'boolean',
  socialMediaAgeRestricted: (v) => typeof v === 'boolean',
  ageRatingOverrideV2: (v) => typeof v === 'string' && ['NONE', 'NINE_PLUS', 'THIRTEEN_PLUS', 'SIXTEEN_PLUS', 'EIGHTEEN_PLUS', 'UNRATED'].includes(v),
  koreaAgeRatingOverride: (v) => typeof v === 'string' && ['NONE', 'FIFTEEN_PLUS', 'NINETEEN_PLUS'].includes(v),
  kidsAgeBand: (v) => v === null || (typeof v === 'string' && ['FIVE_AND_UNDER', 'SIX_TO_EIGHT', 'NINE_TO_ELEVEN'].includes(v)),
  developerAgeRatingInfoUrl: (v) => v === null || (typeof v === 'string' && /^https:\/\//.test(v)),
};
/** Angaben beim Einreichen, die fastlane deliver versteht (submission_information) */
const SUBMISSION_KEYS: readonly string[] = ['export_compliance_uses_encryption', 'content_rights_contains_third_party_content'];

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Altersfreigabe: jede Frage beantwortet, nur bekannte Schlüssel, nur erlaubte Werte */
export function checkAgeRating(json: unknown): string[] {
  if (!isRecord(json)) return ['age_rating.json: erwartet ein Objekt'];
  const errors: string[] = [];
  for (const k of AGE_RATING_LEVEL_KEYS) {
    const v = json[k];
    if (v === undefined) errors.push(`age_rating.json: Frage ${k} fehlt`);
    else if (typeof v !== 'string' || !AGE_RATING_LEVELS.includes(v)) errors.push(`age_rating.json: ${k} = ${JSON.stringify(v)}, erlaubt: ${AGE_RATING_LEVELS.join(', ')}`);
  }
  for (const k of AGE_RATING_BOOL_KEYS) {
    const v = json[k];
    if (v === undefined) errors.push(`age_rating.json: Frage ${k} fehlt`);
    else if (typeof v !== 'boolean') errors.push(`age_rating.json: ${k} muss true oder false sein`);
  }
  for (const [k, v] of Object.entries(json)) {
    if (AGE_RATING_LEVEL_KEYS.includes(k) || AGE_RATING_BOOL_KEYS.includes(k)) continue;
    const ok = AGE_RATING_OPTIONAL[k];
    if (!ok) errors.push(`age_rating.json: unbekannte Frage ${k}`);
    else if (!ok(v)) errors.push(`age_rating.json: ${k} = ${JSON.stringify(v)} ist kein gültiger Wert`);
  }
  return errors;
}

/** Exportkonformität aus Info.plist (ITSAppUsesNonExemptEncryption); null = nicht gesetzt */
export function plistEncryption(plist: string): boolean | null {
  const m = /<key>ITSAppUsesNonExemptEncryption<\/key>\s*<(true|false)\s*\/>/.exec(plist);
  return m ? m[1] === 'true' : null;
}

/** Angaben beim Einreichen: beide Fragen beantwortet, Verschlüsselung wie im Info.plist des Builds */
export function checkSubmission(json: unknown, encryption: boolean | null): string[] {
  if (!isRecord(json)) return ['submission.json: erwartet ein Objekt'];
  const errors: string[] = [];
  for (const k of SUBMISSION_KEYS) if (typeof json[k] !== 'boolean') errors.push(`submission.json: ${k} muss true oder false sein`);
  for (const k of Object.keys(json)) if (!SUBMISSION_KEYS.includes(k)) errors.push(`submission.json: unbekannter Schlüssel ${k}`);
  const uses = json['export_compliance_uses_encryption'];
  if (typeof uses === 'boolean' && encryption !== null && uses !== encryption) {
    errors.push(`submission.json: export_compliance_uses_encryption = ${uses}, Info.plist sagt ITSAppUsesNonExemptEncryption = ${encryption}`);
  }
  return errors;
}

function readJson(path: string): unknown {
  try { return JSON.parse(readFileSync(path, 'utf8')) as unknown; } catch (e) { return { __error: (e as Error).message }; }
}

/** Beide Dateien prüfen; fehlt eine, lässt fastlane die Angabe in App Store Connect, wie sie ist (Warnung) */
export function checkReviewAnswers(files = { ageRating: AGE_RATING_FILE, submission: SUBMISSION_FILE, plist: INFO_PLIST }): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (existsSync(files.ageRating)) errors.push(...checkAgeRating(readJson(files.ageRating)));
  else warnings.push('fastlane/age_rating.json fehlt – die Altersfreigabe bleibt, wie sie in App Store Connect steht');
  if (existsSync(files.submission)) {
    const encryption = existsSync(files.plist) ? plistEncryption(readFileSync(files.plist, 'utf8')) : null;
    errors.push(...checkSubmission(readJson(files.submission), encryption));
  } else warnings.push('fastlane/submission.json fehlt – Exportkonformität und Rechte an Inhalten bleiben, wie sie sind');
  return { errors, warnings };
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
  if (process.argv.includes('--promo')) {
    const { locales, errors } = checkPromo(METADATA_DIR);
    for (const e of errors) console.log(`::error::Werbetext: ${e}`);
    if (errors.length) process.exit(1);
    console.log(`Werbetexte bereit: ${locales.join(', ')}`);
    return;
  }
  const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string };
  const { locales, errors } = prepare(METADATA_DIR, version);
  const review = checkReviewAnswers();
  for (const w of review.warnings) console.log(`::warning::Prüfungsfragen: ${w}`);
  if (errors.length || review.errors.length) {
    for (const e of errors) console.log(`::error::Store-Texte: ${e}`);
    for (const e of review.errors) console.log(`::error::Prüfungsfragen: ${e}`);
    process.exit(1);
  }
  for (const l of locales) {
    if (notesLang(l) === 'en' && !l.toLowerCase().startsWith('en')) console.log(`::warning::${l}: Release Notes vorerst auf Englisch`);
  }
  console.log(`Store-Texte für Version ${version} bereit: ${locales.join(', ')}`);
}

if (import.meta.main) main();
