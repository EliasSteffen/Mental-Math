// v14 Abschluss P1 (docs/PLAN-v14-abschluss.md §4): Einstellungen mit „Erweitert“, alte Adressen, Rundgang und Texte.
// Die Ansicht (src/views/settings.ts) braucht das DOM; geprüft wird daher ihr Aufbau im Quelltext, die Adressen im Kern.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PROFILE_GROUPS, PROFILE_SECTIONS, profileSection, sectionAlias } from '../src/core/profile-sections.ts';
import { dict as de } from '../src/i18n/locales/de/index.ts';
import { dict as en } from '../src/i18n/locales/en/index.ts';

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8');
const settingsSrc = read('../src/views/settings.ts');

/** Rumpf der Funktion `name` (bis zur ersten Zeile, die nur „}“ ist). */
function body(src: string, name: string): string {
  const start = src.indexOf(`\nfunction ${name}(`);
  assert.ok(start >= 0, `function ${name} fehlt`);
  return src.slice(start, src.indexOf('\n}\n', start));
}

/** Schlüssel der Beschriftungen (`label: t('settings.x')`) im Rumpf von `name`. */
const labels = (name: string): string[] =>
  [...body(settingsSrc, name).matchAll(/label: t\('settings\.(\w+)'\)/g)].map((m) => m[1] ?? '');

test('Bereiche: sechs in fester Reihenfolge, „Erweitert“ vor Daten und Hilfe', () => {
  assert.deepEqual([...PROFILE_SECTIONS], ['training', 'erinnerungen', 'darstellung', 'erweitert', 'daten', 'hilfe']);
  assert.match(settingsSrc, /PROFILE_SECTIONS\.map\(\(id\) => \(\{ id, \.\.\.SECTION_DEFS\[id\] \}\)\)/, 'Menü folgt der Reihenfolge aus core');
});

test('v16: Menü in zwei Gruppen mit Überschrift, zusammen genau alle Bereiche in derselben Reihenfolge', () => {
  assert.deepEqual(PROFILE_GROUPS.flatMap((g) => g.sections), [...PROFILE_SECTIONS]);
  assert.deepEqual(PROFILE_GROUPS.map((g) => g.id), ['einstellungen', 'hilfe']);
  for (const k of ['groupProgress', 'groupSettings', 'groupHelp'] as const) {
    assert.ok(de.brain[k] && en.brain[k], k);
  }
});

test('Alte Adressen: „runde“ und „eingabe“ führen nach „erweitert“, Unbekanntes zur Profil-Startseite', () => {
  assert.equal(profileSection('runde'), 'erweitert');
  assert.equal(profileSection('eingabe'), 'erweitert');
  for (const id of PROFILE_SECTIONS) assert.equal(profileSection(id), id);
  for (const id of ['', 'xyz', 'constructor', 'toString', undefined, null]) assert.equal(profileSection(id), null, String(id));
  assert.equal(sectionAlias('training'), null, 'heutige Bereiche sind keine Aliasse');
  assert.equal(sectionAlias('constructor'), null);
});

test('Router: schreibt alte Bereiche in der Adresszeile um und zeigt „Erweitert“', () => {
  const src = read('../src/router.ts');
  assert.match(src, /path === 'profil' \? sectionAlias\(parts\[1\]\)/, 'canonicalize');
  assert.match(src, /section: p1 \? sectionAlias\(p1\) \?\? p1 : null/, 'parseRoute');
});

test('Training und Darstellung zeigen zusammen mit Erinnerungen höchstens 12 Einstellungen', () => {
  // v18: Schwerpunkt (eine Auswahl aus drei Zeilen) und Tagesziel bzw. Länge des Workouts als eigene Bausteine
  assert.match(body(settingsSrc, 'trainingGroup'), /emphasisGroup\(/);
  assert.match(body(settingsSrc, 'goalStepper'), /'emph\.length' : 'settings\.dailyGoal'/);
  assert.deepEqual(labels('trainingGroup'), ['difficulty', 'roundLength']);
  assert.equal(labels('categoriesRow')[0], 'categories', 'eine Zeile, die Auswahl liegt im Sheet');
  assert.deepEqual(labels('appearanceGroup'), ['theme', 'language', 'haptics', 'sound']);
  // + Schwerpunkt, + Tagesziel, + Kategorien, + Erinnerungen
  const visible = 2 + labels('trainingGroup').length + 1 + labels('appearanceGroup').length + 1;
  assert.equal(visible, 10);
  assert.ok(visible <= 12);
  assert.doesNotMatch(body(settingsSrc, 'trainingGroup'), /#\/einstufung/);
});

test('„Erweitert“: vier Gruppen mit Überschrift, keine Option entfällt', () => {
  assert.match(settingsSrc, /body: \(s\) => \[roundGroup\(s\), inputGroup\(s\), lookGroup\(s\), placementGroup\(s\)\]/);
  assert.match(body(settingsSrc, 'roundGroup'), /return group\(t\('settings\.inRound'\)/);
  assert.match(body(settingsSrc, 'inputGroup'), /return group\(t\('settings\.input'\)/);
  assert.match(body(settingsSrc, 'lookGroup'), /return group\(t\('settings\.groupLook'\)/);
  assert.match(body(settingsSrc, 'placementGroup'), /return group\(t\('settings\.groupPlacement'\)[\s\S]*href: '#\/einstufung'/);
  assert.deepEqual(labels('roundGroup'), ['timerDisplay', 'autoFail', 'timer', 'autoSubmit', 'autoAdvance', 'estimate', 'ghost', 'breathe']);
  assert.deepEqual(labels('inputGroup'), ['keypad', 'numpadLayout', 'keypadSide']);
  assert.deepEqual(labels('lookGroup'), ['oled', 'confetti']);
  assert.deepEqual(labels('placementGroup'), ['placement']);
});

test('Rundgang: zeigt „Erweitert“, keine Wege mehr zu den alten Bereichen', () => {
  const src = read('../src/features/tour-scripts.ts');
  assert.doesNotMatch(src, /sectionRow\('(runde|eingabe)'\)|#\/profil\/(runde|eingabe)/);
  assert.match(src, /tap\(sectionRow\('erweitert'\)\)/);
  assert.match(src, /go\('#\/profil\/erweitert'\)/, 'iPad-Kapitel: Position des Tastenfelds');
});

test('Texte de/en: „Erweitert“, Einstufungstest unter Profil → Erweitert, alte Texte entfernt', () => {
  const cases = [[de, 'Erweitert', /Profil → Erweitert/], [en, 'Advanced', /Profile → Advanced/]] as const;
  for (const [d, word, foot] of cases) {
    assert.equal(d.settings.advanced, word);
    for (const k of ['introAdvanced', 'summaryAdvanced', 'groupLook', 'groupPlacement'] as const) assert.ok(d.settings[k].trim(), k);
    assert.match(d.placement.foot, foot);
    assert.ok(d.tour.settingsAdvanced.trim());
    const settings: Record<string, string> = d.settings;
    const tour: Record<string, string> = d.tour;
    for (const k of ['introRound', 'introInput']) assert.equal(settings[k], undefined, k);
    for (const k of ['settingsRound', 'settingsInput']) assert.equal(tour[k], undefined, k);
  }
});
