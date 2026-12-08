// Store-Texte für fastlane deliver (scripts/store-metadata.ts) und die Einreichung in app-store.yml.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  AGE_RATING_BOOL_KEYS, AGE_RATING_LEVEL_KEYS, checkAgeRating, checkPromo, checkReviewAnswers, checkSubmission, checkTexts, LIMITS,
  localeFolders, notesLang, plistEncryption, prepare, releaseNotes,
} from '../scripts/store-metadata.ts';
import { RELEASES } from '../src/releases.ts';
import type { Release } from '../src/types.ts';

const release: Release = {
  version: '9.9.0', date: '2026-12-03',
  title: { de: 'Neuer Titel', en: 'New title' },
  highlights: [{ de: 'Erstens', en: 'First' }, { de: 'Zweitens', en: 'Second' }],
};

function metadataDir(locales: Record<string, Record<string, string>>): string {
  const dir = mkdtempSync(join(tmpdir(), 'store-metadata-'));
  for (const [locale, fields] of Object.entries(locales)) {
    mkdirSync(join(dir, locale));
    for (const [f, text] of Object.entries(fields)) writeFileSync(join(dir, locale, `${f}.txt`), text);
  }
  return dir;
}
const complete = { name: 'Kopfrechner', description: 'Rechnen im Kopf', keywords: 'kopfrechnen,mathe' };

test('notesLang: Deutsch für de-*, sonst (vorerst) Englisch', () => {
  assert.equal(notesLang('de-DE'), 'de');
  assert.equal(notesLang('en-US'), 'en');
  assert.equal(notesLang('fr-FR'), 'en');
});

test('releaseNotes: Titel, Leerzeile, Highlights als Aufzählung', () => {
  assert.equal(releaseNotes(release, 'de'), 'Neuer Titel\n\n• Erstens\n• Zweitens');
  assert.equal(releaseNotes(release, 'en'), 'New title\n\n• First\n• Second');
});

test('releaseNotes mit storeSince: nimmt Versionen mit, die nie im Store waren', () => {
  const hl = [{ de: 'a', en: 'a' }, { de: 'b', en: 'b' }];
  const r = (version: string, storeSince?: string): Release => ({ version, date: '2026-12-05', title: { de: `T${version}`, en: `T${version}` }, highlights: hl, ...(storeSince ? { storeSince } : {}) });
  const list = [r('3.1.1', '3.0.0'), r('3.1.0'), r('3.0.1'), r('3.0.0'), r('2.9.0')];
  assert.equal(releaseNotes(list[0]!, 'de', list), ['T3.1.1', 'T3.1.0', 'T3.0.1'].map((t) => `${t}\n\n• a\n• b`).join('\n\n'));
  assert.equal(releaseNotes(list[1]!, 'de', list), 'T3.1.0\n\n• a\n• b');
  // Echte Daten: 2.5.0 kam nie in den Store, 2.5.1 trägt ihre Neuerungen mit
  const v251 = RELEASES.find((x) => x.version === '2.5.1')!;
  const v250 = RELEASES.find((x) => x.version === '2.5.0')!;
  assert.ok(releaseNotes(v251, 'en').includes(v250.highlights[0]!.en));
});

test('jede Version in src/releases.ts passt in Apples Grenze für „Neu in dieser Version“', () => {
  for (const r of RELEASES) {
    for (const lang of ['de', 'en'] as const) {
      const n = [...releaseNotes(r, lang)].length;
      assert.ok(n <= (LIMITS['release_notes'] ?? 0), `${r.version} (${lang}): ${n} Zeichen`);
    }
  }
});

test('checkTexts: Pflichtfelder, Höchstlängen, keine Sprache', () => {
  assert.deepEqual(checkTexts([{ locale: 'de-DE', fields: { ...complete, release_notes: 'Neu' } }]), []);
  const errors = checkTexts([{ locale: 'de-DE', fields: { name: 'K'.repeat(31), description: ' ', keywords: 'a', release_notes: 'Neu' } }]);
  assert.ok(errors.some((e) => e.includes('de-DE/name.txt hat 31 Zeichen')));
  assert.ok(errors.some((e) => e.includes('de-DE/description.txt fehlt')));
  // Emoji zählt wie bei Apple als ein Zeichen
  assert.deepEqual(checkTexts([{ locale: 'en-US', fields: { ...complete, name: '🧠'.repeat(30), release_notes: 'x' } }]), []);
  assert.match(checkTexts([])[0] ?? '', /download_metadata/);
});

test('prepare: schreibt Release Notes in jede Sprache, ignoriert Kontaktdaten-Ordner', () => {
  const dir = metadataDir({ 'de-DE': complete, 'en-US': complete, 'fr-FR': complete, review_information: { email_address: 'x' } });
  try {
    assert.deepEqual(localeFolders(dir), ['de-DE', 'en-US', 'fr-FR']);
    const r = prepare(dir, '9.9.0', [release]);
    assert.deepEqual(r, { locales: ['de-DE', 'en-US', 'fr-FR'], errors: [] });
    assert.equal(readFileSync(join(dir, 'de-DE', 'release_notes.txt'), 'utf8'), releaseNotes(release, 'de'));
    assert.equal(readFileSync(join(dir, 'fr-FR', 'release_notes.txt'), 'utf8'), releaseNotes(release, 'en'));
    assert.match(prepare(dir, '1.0.0', [release]).errors[0] ?? '', /keine Release Notes für Version 1\.0\.0/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('prepare: fehlende Sprachordner oder Pflichtfelder halten die Einreichung an', () => {
  const empty = mkdtempSync(join(tmpdir(), 'store-metadata-'));
  const partial = metadataDir({ 'de-DE': { name: 'Kopfrechner' } });
  try {
    assert.equal(prepare(join(empty, 'fehlt'), '9.9.0', [release]).errors.length, 1);
    assert.ok(prepare(partial, '9.9.0', [release]).errors.some((e) => e.includes('de-DE/description.txt')));
  } finally {
    rmSync(empty, { recursive: true, force: true });
    rmSync(partial, { recursive: true, force: true });
  }
});

test('öffentliches Repo: Kontaktdaten für die Prüfung und erzeugte Release Notes sind ignoriert', () => {
  const ignore = readFileSync(new URL('../.gitignore', import.meta.url), 'utf8');
  assert.match(ignore, /^fastlane\/metadata\/review_information\/$/m);
  assert.match(ignore, /^fastlane\/metadata\/trade_representative_contact_information\/$/m);
  assert.match(ignore, /^fastlane\/metadata\/\*\/release_notes\.txt$/m);
  const fastfile = readFileSync(new URL('../fastlane/Fastfile', import.meta.url), 'utf8');
  assert.match(fastfile, /PRIVATE_METADATA = %w\[review_information trade_representative_contact_information\]/);
});

test('Fastfile: setzt die App-Namen aus name.txt vor deliver – neue Sprachen erben sonst den der Hauptsprache', () => {
  const fastfile = readFileSync(new URL('../fastlane/Fastfile', import.meta.url), 'utf8');
  assert.match(fastfile, /Dir\.glob\(File\.join\(metadata_dir, '\*', 'name\.txt'\)\)/);
  assert.match(fastfile, /loc\.update\(attributes: \{ name: name \}\)/);
  assert.match(fastfile, /info\.create_app_info_localization\(attributes: \{ locale: locale, name: name \}\)/);
  // Ohne Version in Vorbereitung gibt es keine bearbeitbare App-Information: erst die Version anlegen wie deliver (2.6.0)
  assert.match(fastfile, /def ensure_app_names\(version\)\n/);
  assert.match(fastfile, /app\.ensure_version!\(version, platform: ios\)/);
  assert.match(fastfile, /info = edit_app_info\(app, version\)/);
  // Nach der Anmeldung, vor deliver (das legt sonst zuerst die Sprachen an)
  const login = fastfile.indexOf('app_store_connect_api_key(key_id:');
  const names = fastfile.indexOf('\n    ensure_app_names(version)\n');
  const deliver = fastfile.indexOf('\n    deliver(');
  assert.ok(login > 0 && names > login && deliver > names, 'ensure_app_names zwischen Anmeldung und deliver');
});

test('releaseNotes: Versionen mit storeNotes: false fehlen in der Zusammenfassung', () => {
  const hl = [{ de: 'a', en: 'a' }, { de: 'b', en: 'b' }];
  const r = (version: string, extra: Partial<Release> = {}): Release => ({ version, date: '2026-12-05', title: { de: `T${version}`, en: `T${version}` }, highlights: hl, ...extra });
  const list = [r('3.1.2', { storeSince: '3.0.0', storeNotes: false }), r('3.1.1', { storeNotes: false }), r('3.1.0'), r('3.0.0')];
  assert.equal(releaseNotes(list[0]!, 'en', list), 'T3.1.0\n\n• a\n• b');
  // Echte Daten: Im Store stehen für 2.5.3 nur 2.5.1 (neuer Name) und 2.5.0
  const v = (x: string): Release => RELEASES.find((y) => y.version === x)!;
  const notes = releaseNotes(v('2.5.3'), 'de');
  assert.ok(notes.startsWith(`${v('2.5.1').title.de}\n\n`), notes.slice(0, 80));
  assert.ok(notes.includes(`\n\n${v('2.5.0').title.de}\n\n`));
  assert.ok(!notes.includes(v('2.5.3').title.de) && !notes.includes(v('2.5.2').title.de));
});

test('Fastfile: keine typografischen Anführungszeichen – fastlane ersetzt sie vor dem Einlesen durch gerade', () => {
  // fastlane/lib/fastlane/fast_file.rb: content.tr!('“”‘’‛', …) – in einem String in "…" bricht das die Syntax (2.5.2)
  const fastfile = readFileSync(new URL('../fastlane/Fastfile', import.meta.url), 'utf8');
  const lines = fastfile.split('\n').map((l, i) => `${i + 1}: ${l}`).filter((l) => /[“”‘’‛]/.test(l));
  assert.deepEqual(lines, []);
});

test('app-store.yml: Gate → Texte prüfen → fastlane mit der Build-Nummer des Gates', () => {
  const read = (p: string): string => readFileSync(new URL(`../.github/workflows/${p}`, import.meta.url), 'utf8');
  const wf = read('app-store.yml');
  assert.match(wf, /uses: \.\/\.github\/workflows\/release-gate\.yml/);
  assert.match(wf, /BUILD: \$\{\{ needs\.release-gate\.outputs\.build \}\}/);
  const check = wf.indexOf('node scripts/store-metadata.ts');
  const deliver = wf.indexOf('bundle exec fastlane release build:"$BUILD"');
  assert.ok(check > 0 && deliver > check, 'Texte vor dem Einreichen prüfen');
  // Das Gate gibt die Build-Nummer weiter und bricht beim selben Push weder Deploy noch App Store ab
  const gate = read('release-gate.yml');
  assert.match(gate, /value: \$\{\{ jobs\.ios-build\.outputs\.build \}\}/);
  assert.match(gate, /build: \$\{\{ steps\.gate\.outputs\.build \}\}/);
  assert.match(gate, /group: release-gate-\$\{\{ github\.workflow \}\}-/);
  // ios.yml lädt mit der Lauf-Nummer als Build-Nummer hoch – die reicht app-store.yml ein
  assert.match(read('ios.yml'), /BUILD: \$\{\{ github\.run_number \}\}/);
});

/* ---------- Prüfungsfragen und Werbetext (fastlane release / promo) ---------- */

const allNone = (): Record<string, unknown> => ({
  ...Object.fromEntries(AGE_RATING_LEVEL_KEYS.map((k) => [k, 'NONE'])),
  ...Object.fromEntries(AGE_RATING_BOOL_KEYS.map((k) => [k, false])),
});

test('checkAgeRating: jede Frage beantwortet, nur bekannte Schlüssel und Werte', () => {
  assert.deepEqual(checkAgeRating(allNone()), []);
  assert.deepEqual(checkAgeRating({ ...allNone(), kidsAgeBand: null, ageRatingOverrideV2: 'NONE', socialMedia: false }), []);
  const missing = allNone();
  delete missing['contests'];
  assert.match(checkAgeRating(missing)[0] ?? '', /contests fehlt/);
  assert.match(checkAgeRating({ ...allNone(), violenceRealistic: 2 })[0] ?? '', /violenceRealistic/);
  assert.match(checkAgeRating({ ...allNone(), lootBox: 'NO' })[0] ?? '', /lootBox muss true oder false/);
  // Veraltete Schlüssel (gamblingAndContests) nimmt die API nicht mehr an
  assert.match(checkAgeRating({ ...allNone(), gamblingAndContests: false })[0] ?? '', /unbekannte Frage gamblingAndContests/);
  assert.equal(checkAgeRating([]).length, 1);
});

test('checkSubmission: beide Fragen beantwortet, Verschlüsselung wie im Info.plist', () => {
  const ok = { export_compliance_uses_encryption: false, content_rights_contains_third_party_content: true };
  assert.deepEqual(checkSubmission(ok, false), []);
  assert.deepEqual(checkSubmission(ok, null), []);
  assert.match(checkSubmission(ok, true)[0] ?? '', /Info\.plist/);
  assert.match(checkSubmission({ export_compliance_uses_encryption: false }, false)[0] ?? '', /content_rights/);
  assert.match(checkSubmission({ ...ok, add_id_info_uses_idfa: false }, false)[0] ?? '', /unbekannter Schlüssel/);
});

test('plistEncryption: liest ITSAppUsesNonExemptEncryption', () => {
  assert.equal(plistEncryption('<key>ITSAppUsesNonExemptEncryption</key>\n\t<false/>'), false);
  assert.equal(plistEncryption('<key>ITSAppUsesNonExemptEncryption</key><true/>'), true);
  assert.equal(plistEncryption('<key>CFBundleName</key><string>App</string>'), null);
});

test('Repo: Altersfreigabe und Angaben beim Einreichen sind vollständig und passen zum Info.plist', () => {
  assert.deepEqual(checkReviewAnswers(), { errors: [], warnings: [] });
});

test('checkPromo: nur Werbetexte, bis 170 Zeichen, ohne Release Notes', () => {
  const dir = metadataDir({ 'de-DE': { promotional_text: 'Kurz' }, 'en-US': { promotional_text: 'x'.repeat(171) }, 'en-GB': { name: 'ohne' } });
  try {
    const r = checkPromo(dir);
    assert.deepEqual(r.locales, ['de-DE', 'en-US']);
    assert.equal(r.errors.length, 1);
    assert.match(r.errors[0] ?? '', /en-US\/promotional_text\.txt hat 171 Zeichen/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Fastfile: release beantwortet die Prüfungsfragen aus dem Repo, promo setzt nur den Werbetext', () => {
  const fastfile = readFileSync(new URL('../fastlane/Fastfile', import.meta.url), 'utf8');
  assert.match(fastfile, /app_rating_config_path: rating/);
  assert.match(fastfile, /submission_information: submission/);
  assert.match(fastfile, /lane :promo do/);
  // promo ändert ausschließlich promotionalText – nie Beschreibung, Keywords oder URLs der Version im Store
  const promo = fastfile.slice(fastfile.indexOf('lane :promo do'), fastfile.indexOf('lane :download_metadata'));
  assert.deepEqual([...promo.matchAll(/attributes: \{ (\w+):/g)].map((m) => m[1]), ['promotionalText']);
  assert.doesNotMatch(promo, /deliver\(/);
});

test('store-promo.yml: Werbetext-Änderungen auf develop und release gehen ohne Release live', () => {
  const wf = readFileSync(new URL('../.github/workflows/store-promo.yml', import.meta.url), 'utf8');
  assert.match(wf, /branches: \[develop, release\]/);
  assert.match(wf, /fastlane\/metadata\/\*\/promotional_text\.txt/);
  const check = wf.indexOf('node scripts/store-metadata.ts --promo');
  const promo = wf.indexOf('bundle exec fastlane promo');
  assert.ok(check > 0 && promo > check, 'Werbetexte vor dem Hochladen prüfen');
  // Nie gleichzeitig mit einer Einreichung (gleiche Gruppe wie app-store.yml)
  assert.match(wf, /group: app-store\n\s+cancel-in-progress: false/);
});
