// v18: Kompaktstufen nach nutzbarer Höhe statt @media (max-height) – Safe Area der iOS-App (src/ui/fit-height.ts)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// dom.ts greift beim Import auf document zu: minimaler Ersatz davor (wie tests/v9-text-scale.test.ts)
(globalThis as { document?: unknown }).document = { getElementById: () => null, body: {} };
const { usableHeight, heightClasses, HEIGHT_STEPS } = await import('../src/ui/fit-height.ts');

const read = (p: string): string => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('usableHeight: Browser ohne Insets unverändert, iPhones ohne Statusleiste und Home-Indicator', () => {
  assert.equal(usableHeight(844, 0, 0), 844);
  assert.equal(usableHeight(667, 20, 0), 667); // iPhone SE: Statusleiste passt in den 44-px-Rand
  assert.equal(usableHeight(812, 50, 34), 770); // 13 mini
  assert.equal(usableHeight(844, 47, 34), 805); // 14
  assert.equal(usableHeight(852, 59, 34), 801); // 15
  assert.equal(usableHeight(874, 62, 34), 820); // 16 Pro
  assert.equal(usableHeight(800, Number.NaN, Number.NaN), 800);
});

test('heightClasses: Stufen aufsteigend, jede tiefere bringt die höheren mit', () => {
  assert.deepEqual(heightClasses(844), []);
  assert.deepEqual(heightClasses(841), []);
  assert.deepEqual(heightClasses(840), ['h-low']);
  assert.deepEqual(heightClasses(805), ['h-low']);
  assert.deepEqual(heightClasses(780), ['h-low', 'h-lower']);
  assert.deepEqual(heightClasses(770), ['h-low', 'h-lower']);
  assert.deepEqual(heightClasses(667), ['h-low', 'h-lower']);
  assert.deepEqual(heightClasses(620), ['h-low', 'h-lower', 'h-lowest']);
  assert.deepEqual(heightClasses(Number.NaN), []);
});

test('heightClasses: die Referenzgrößen der Bildtests behalten ihre Stufen (390 × 844 keine, 375 × 667 zwei)', () => {
  assert.deepEqual(heightClasses(usableHeight(844, 0, 0)), []);
  assert.deepEqual(heightClasses(usableHeight(667, 0, 0)), ['h-low', 'h-lower']);
});

const VIEWS = ['today', 'brain', 'learn', 'progress', 'train'].map((v) => `public/css/views/${v}.css`);

test('CSS: Tab-Seiten und Ergebnis nutzen die Klassen, keine Höhen-Media-Queries mehr', () => {
  const known = new Set(HEIGHT_STEPS.map(([cls]) => cls));
  for (const file of VIEWS) {
    const css = read(file);
    assert.doesNotMatch(css, /@media[^{]*max-height:\s*(800|720|620)px/, `${file}: @media (max-height) statt h-low/h-lower/h-lowest`);
    for (const m of css.matchAll(/html\.(h-[a-z]+)/g)) assert.ok(known.has(m[1] ?? ''), `${file}: unbekannte Stufe ${m[1]}`);
  }
  assert.match(read('public/css/views/today.css'), /html\.h-low /);
  assert.match(read('public/css/views/today.css'), /html\.h-lower/);
  assert.match(read('public/css/views/today.css'), /html\.h-lowest/);
});

test('Probe und Start: .inset-probe misst die Insets, app.ts setzt die Stufen vor dem ersten Rendern', () => {
  assert.match(read('public/css/base.css'), /\.inset-probe\s*\{[^}]*env\(safe-area-inset-top/);
  const app = read('src/app.ts');
  const at = app.indexOf("safely('fit-height'");
  assert.ok(at > 0, 'watchFitHeight wird gestartet');
  assert.ok(at < app.indexOf("safely('lang'"), 'vor Sprache und erstem Rendern');
});
