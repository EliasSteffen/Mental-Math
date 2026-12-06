// App-Store-Screenshots: Aufnahme (scripts/record-preview.ts --shots), Gestaltung (scripts/store-screenshots.ts) und
// Upload mit fastlane deliver (fastlane/Fastfile, .github/workflows/app-store.yml).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEVICES, headInjection, parseSays, shotDonePath } from '../scripts/record-preview.ts';
import { IPHONE, MAX_PER_DEVICE, outputName, SCREENSHOTS_DIR, SLIDES, slideHtml } from '../scripts/store-screenshots.ts';
import { localeFolders, METADATA_DIR, notesLang } from '../scripts/store-metadata.ts';
import { TOURS } from '../src/features/tour-scripts.ts';

const read = (p: string): string => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const storeSays = TOURS.store.chapters.flatMap((ch) => ch.steps).flatMap((s) => (s.kind === 'say' ? [s] : []));
const sayName = (text: unknown): string => String(text).replace(/^tour\./, '');

test('SLIDES: je ein Schritt des Store-Rundgangs, vollständig auf Deutsch und Englisch', () => {
  assert.ok(SLIDES.length > 0 && SLIDES.length <= MAX_PER_DEVICE);
  const names = storeSays.map((s) => sayName(s.text));
  assert.equal(new Set(SLIDES.map((s) => s.shot)).size, SLIDES.length, 'jeder Schritt nur einmal');
  assert.equal(new Set(SLIDES.map((s) => s.file)).size, SLIDES.length, 'Dateinamen eindeutig');
  for (const slide of SLIDES) {
    assert.ok(names.includes(slide.shot), `${slide.shot} gibt es im Store-Rundgang nicht`);
    for (const lang of ['de', 'en'] as const) {
      const t = slide.text[lang];
      assert.ok(t.kicker.trim() && t.sub.trim(), `${slide.file}/${lang}: Text fehlt`);
      assert.match(t.title, /<em>.+<\/em>/, `${slide.file}/${lang}: Überschrift ohne Hervorhebung`);
      assert.ok(t.chips.length > 0, `${slide.file}/${lang}: kein Chip`);
      for (const c of t.chips) assert.ok(c.x >= 0 && c.x < IPHONE.w && c.y >= 0 && c.y < IPHONE.h, `${slide.file}/${lang}: Chip außerhalb`);
    }
  }
});

test('englische Screenshots passen für USA, UK, Kanada und Australien: kein math/maths', () => {
  for (const slide of SLIDES) {
    const t = slide.text.en;
    const all = [t.kicker, t.title, t.sub, ...t.chips.map((c) => c.text)].join(' ');
    assert.doesNotMatch(all, /\bmaths?\b/i, slide.file);
  }
});

test('outputName: Reihenfolge über den Namen, JPEG', () => {
  assert.equal(outputName('iphone', 0, 'heute'), 'iphone-01-heute.jpg');
  assert.equal(outputName('ipad', 9), 'ipad-10.jpg');
});

test('slideHtml: Seite in iPhone-Größe mit Text, Bild und Chips der Sprache', () => {
  const slide = SLIDES[0];
  assert.ok(slide);
  const html = slideHtml(slide, 'en', 'file:///shot.png');
  assert.match(html, /<html lang="en">/);
  assert.match(html, new RegExp(`width:${IPHONE.w}px; height:${IPHONE.h}px`));
  assert.ok(html.includes(slide.text.en.kicker) && html.includes(slide.text.en.title));
  assert.ok(html.includes('src="file:///shot.png"'));
  for (const c of slide.text.en.chips) assert.ok(html.includes(c.text));
  assert.ok(!html.includes(slide.text.de.kicker));
});

test('Aufnahme: iPhone ohne Rundgang-Oberfläche (die Texte kommen in den Rahmen), iPad mit', () => {
  assert.deepEqual(DEVICES.map((d) => [d.key, d.shots]), [['iphone-6.9', 'bare'], ['ipad-13', 'caption']]);
  assert.equal(headInjection('de shots', 'caption'), '<meta name="mm-record" content="de shots">');
  assert.match(headInjection('en shots', 'bare'), /^<meta name="mm-record" content="en shots"><style>\.tour-ui\{display:none!important\}<\/style>$/);
  assert.equal(headInjection('de'), '<meta name="mm-record" content="de">');
});

test('parseSays: Texte mit und ohne Zeitstempel der App', () => {
  assert.deepEqual(parseSays('mm-record-say tour.store1 1764772800123\nx mm-record-say tour.store2'), [
    { name: 'store1', at: 1764772800123 }, { name: 'store2', at: null },
  ]);
});

test('Handshake: der Rundgang wartet auf die Datei, die das Skript nach jedem Bild in die App legt', () => {
  // App fragt /mm-shot/<name>.done ab (aus dem public-Ordner der App), das Skript legt genau diese Datei an
  assert.equal(shotDonePath('/sim/App.app', 'store3'), '/sim/App.app/public/mm-shot/store3.done');
  const tour = read('src/features/tour.ts');
  assert.match(tour, /`\/mm-shot\/\$\{text\.replace\(\/\^tour\\\.\/, ''\)\}\.done`/);
  assert.match(tour, /console\.info\('mm-record-say', step\.text, Date\.now\(\)\);\n\s+if \(s\.shots\) await waitForShot\(s, step\.text\);/);
});

test('fastlane/screenshots: jede Sprache der Store-Texte hat alle Screenshots', () => {
  const locales = localeFolders(METADATA_DIR);
  assert.ok(locales.length > 0);
  for (const locale of locales) {
    const dir = join(SCREENSHOTS_DIR, locale);
    assert.ok(existsSync(dir), `${locale}: fehlt – npm run store:screenshots`);
    const files = readdirSync(dir).filter((f) => !f.startsWith('.'));
    const iphone = SLIDES.map((s, i) => outputName('iphone', i, s.file));
    for (const f of iphone) assert.ok(files.includes(f), `${locale}/${f} fehlt`);
    const ipad = files.filter((f) => f.startsWith('ipad-'));
    assert.deepEqual(ipad.sort(), SLIDES.map((_, i) => outputName('ipad', i)), `${locale}: iPad-Screenshots`);
    assert.deepEqual(files.filter((f) => !iphone.includes(f) && !ipad.includes(f)), [], `${locale}: fremde Dateien`);
    assert.ok(ipad.every((f) => /^ipad-\d\d\.jpg$/.test(f)));
  }
  // Englisch und Deutsch je gleich (git speichert gleiche Bilder nur einmal)
  const langs = new Map<string, string>();
  for (const locale of locales) {
    const sig = readdirSync(join(SCREENSHOTS_DIR, locale)).sort().join(',');
    const lang = notesLang(locale);
    if (langs.has(lang)) assert.equal(sig, langs.get(lang), locale);
    langs.set(lang, sig);
  }
});

test('Upload: fastlane ersetzt Screenshots nur auf Wunsch, CI wünscht es bei Änderungen seit der letzten erfolgreichen Einreichung', () => {
  const fastfile = read('fastlane/Fastfile');
  assert.match(fastfile, /shots = options\[:screenshots\]\.to_s == 'true'/);
  assert.match(fastfile, /skip_screenshots: !shots,/);
  assert.match(fastfile, /overwrite_screenshots: shots,/);
  assert.match(fastfile, /screenshots_path: screenshots_dir,/);
  const wf = read('.github/workflows/app-store.yml');
  // Basis ist die letzte erfolgreiche Einreichung (scripts/app-review.ts lastSubmission), nicht release: Ein gescheiterter
  // Lauf (2.5.0) lud nie Screenshots hoch, der nächste muss sie nachholen
  assert.match(wf, /BASE=\$\(node scripts\/app-review\.ts shots-base\)/);
  assert.match(wf, /if \[ -z "\$BASE" \]; then\n\s+changed=true/);
  assert.match(wf, /git diff --quiet "\$BASE" HEAD -- fastlane\/screenshots/);
  assert.match(wf, /actions: read/);
  assert.match(wf, /SHOTS: \$\{\{ steps\.shots\.outputs\.changed == 'true' \}\}/);
  assert.match(wf, /bundle exec fastlane release build:"\$BUILD" submit:true auto_release:false screenshots:"\$SHOTS"/);
  // Per Hand (nur Store-Texte): Screenshots auf Wunsch
  assert.match(wf, /screenshots:\n\s+description: .+\n\s+type: boolean\n\s+default: false/);
  assert.match(wf, /bundle exec fastlane release build:"\$BUILD" submit:false screenshots:"\$SHOTS"/);
  const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
  assert.equal(pkg.scripts['store:screenshots'], 'node scripts/store-screenshots.ts');
});
