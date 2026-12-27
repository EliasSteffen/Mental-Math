// App-Store-Screenshots für fastlane deliver: fastlane/screenshots/<Sprache>/, aus dem Store-Rundgang im Simulator.
//   npm run store:screenshots                  → aufnehmen (scripts/record-preview.ts --shots) und gestalten
//   npm run store:screenshots -- --no-capture  → nur gestalten (nach Änderungen an Texten oder Layout hier)
// iPhone 6,9″ (1320 × 2868): App-Bild im iPhone-Rahmen mit Überschrift, Rechenzeichen und Formel-Chips je Sprache.
// iPad 13″ (2064 × 2752): dieselben Schritte als Aufnahme mit den Texten des Rundgangs, wie sie sind.
// Für jede Sprache in fastlane/metadata (de-* → Deutsch, sonst Englisch; die englischen Texte meiden math/maths, damit
// sie für USA, UK, Australien und Kanada passen). Als JPEG, damit das Repo klein bleibt. Das Ergebnis wird committet;
// .github/workflows/app-store.yml lädt es hoch, wenn es sich seit der letzten Einreichung geändert hat.
// Braucht macOS (sips), Google Chrome und für die Aufnahme Xcode mit Simulatoren.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localeFolders, METADATA_DIR, notesLang, type NotesLang } from './store-locales.ts';

const ROOT: string = fileURLToPath(new URL('..', import.meta.url));
export const SCREENSHOTS_DIR: string = join(ROOT, 'fastlane', 'screenshots');
const PREVIEW_DIR = join(ROOT, 'marketing', 'app-store', 'preview');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
/** iPhone 6,9″ – die Größe, die App Store Connect verlangt (kleinere iPhones skaliert Apple selbst) */
export const IPHONE = { w: 1320, h: 2868, dir: 'iphone-6.9' } as const;
/** iPad 13″ */
export const IPAD = { w: 2064, h: 2752, dir: 'ipad-13' } as const;
/** Höchstens so viele Screenshots je Gerät und Sprache (App Store Connect) */
export const MAX_PER_DEVICE = 10;

export interface Chip { text: string; x: number; y: number; rot: number }
export interface SlideText { kicker: string; title: string; sub: string; chips: Chip[] }
export interface Slide { file: string; shot: string; signs: 'a' | 'b'; text: Record<NotesLang, SlideText> }

/** Rechenzeichen im Hintergrund: [Zeichen, x, y, Größe, Drehung, Deckkraft, Farbe] */
const SIGNS: Record<'a' | 'b', ReadonlyArray<readonly [string, number, number, number, number, number, 'lav' | 'vio']>> = {
  a: [
    ['×', 40, 40, 150, 8, 0.2, 'lav'], ['%', 1150, 50, 140, -6, 0.2, 'lav'],
    ['%', 1110, 760, 230, 10, 0.3, 'vio'], ['×', 20, 820, 300, -12, 0.32, 'lav'], ['÷', 1090, 1300, 320, 0, 0.3, 'lav'],
    ['+', 10, 1560, 280, 0, 0.26, 'vio'], ['π', 50, 1990, 200, -8, 0.22, 'lav'], ['√', 1080, 2120, 300, 6, 0.26, 'lav'],
    ['=', 30, 2440, 260, 0, 0.24, 'lav'], ['Σ', 1120, 2560, 220, 0, 0.22, 'vio'],
  ],
  b: [
    ['÷', 50, 50, 140, -8, 0.2, 'lav'], ['+', 1160, 40, 150, 0, 0.2, 'lav'],
    ['%', 10, 780, 300, -10, 0.3, 'lav'], ['×', 1100, 860, 250, 12, 0.3, 'vio'], ['−', 1100, 1500, 300, 0, 0.26, 'lav'],
    ['÷', 0, 1340, 280, 0, 0.28, 'vio'], ['Δ', 30, 2100, 240, -6, 0.24, 'lav'], ['≈', 1070, 2240, 260, 0, 0.26, 'lav'],
    ['∞', 1110, 1900, 170, 0, 0.2, 'lav'], ['²', 120, 2560, 220, 0, 0.22, 'vio'],
  ],
};
const COLORS = { lav: '#C4B5FD', vio: '#8B5CF6' } as const;

/** Je Schritt des Store-Rundgangs (src/features/tour-scripts.ts, STORE) ein gerahmtes iPhone-Bild */
export const SLIDES: readonly Slide[] = [
  {
    file: 'heute', shot: 'store1', signs: 'a',
    text: {
      de: {
        kicker: 'Für Consulting-Interviews',
        title: 'Kopfrechnen, das im <em>Case</em> sitzt',
        sub: '15 Minuten am Tag – mit Tagesziel, Serie und einer Empfehlung, was heute dran ist.',
        chips: [{ text: '<b>12</b> Tage Serie', x: 880, y: 1000, rot: 4 }, { text: '10 % von 190 = <b>19</b>', x: 760, y: 1540, rot: -3 }],
      },
      en: {
        kicker: 'For consulting interviews',
        title: 'Numbers that hold up in the <em>case</em>',
        sub: '15 minutes a day – with a daily goal, a streak and a recommendation for what to train today.',
        chips: [{ text: '<b>12</b>-day streak', x: 860, y: 1000, rot: 4 }, { text: '10% of 190 = <b>19</b>', x: 780, y: 1540, rot: -3 }],
      },
    },
  },
  {
    file: 'aufgabe', shot: 'store2', signs: 'b',
    text: {
      de: {
        kicker: 'Training mit Zielzeit',
        title: 'Rechnen wie im <em>Interview</em>',
        sub: 'Prozente, Wachstum, Break-even, große Zahlen – schnell, sicher und ohne Taschenrechner.',
        chips: [{ text: '75 × 8 = ¾ × 800 = <b>600</b>', x: 610, y: 1130, rot: 3 }],
      },
      en: {
        kicker: 'Timed training',
        title: 'Calculate like in the <em>interview</em>',
        sub: 'Percentages, growth, break-even, large numbers – fast, accurate and without a calculator.',
        chips: [{ text: '75 × 8 = ¾ × 800 = <b>600</b>', x: 610, y: 1130, rot: 3 }],
      },
    },
  },
  {
    file: 'fehler', shot: 'store3', signs: 'a',
    text: {
      de: {
        kicker: 'Fehler-Diagnose',
        title: 'Sieht, <em>was</em> schiefging',
        sub: 'Eine Null zu viel, Prozentpunkte verwechselt? Du erfährst sofort, warum – mit dem Lösungsweg zu deiner Aufgabe.',
        chips: [{ text: '18² = 16 × 20 + 2² = <b>324</b>', x: 40, y: 1700, rot: -4 }],
      },
      en: {
        kicker: 'Error diagnosis',
        title: 'Shows <em>what</em> went wrong',
        sub: 'One zero too many, mixed up percentage points? You see why right away – with the solution path for your task.',
        chips: [{ text: '18² = 16 × 20 + 2² = <b>324</b>', x: 40, y: 1700, rot: -4 }],
      },
    },
  },
  {
    file: 'lernen', shot: 'store4', signs: 'b',
    text: {
      de: {
        kicker: 'Lernbereich',
        title: 'Die <em>Tricks</em> der Profis',
        sub: 'Methode, Vorgehen und typische Fehler für jeden Aufgabentyp – mit Beispiel zum Mitrechnen.',
        chips: [{ text: '47 × 6 = 240 + 42 = <b>282</b>', x: 560, y: 1870, rot: 3 }],
      },
      en: {
        kicker: 'Learning section',
        title: 'The <em>tricks</em> of the pros',
        sub: 'Method, steps and typical mistakes for every task type – with an example to work through.',
        chips: [{ text: '47 × 6 = 240 + 42 = <b>282</b>', x: 560, y: 1870, rot: 3 }],
      },
    },
  },
  {
    file: 'wettkampf', shot: 'store5', signs: 'a',
    text: {
      de: {
        kicker: 'Wettkampf',
        title: 'Miss dich mit <em>anderen</em>',
        sub: 'Daily Challenge, Ligen und Raketen-Rennen mit deiner Gruppe – Ranglisten mit kostenlosem Konto.',
        chips: [{ text: '<b>128</b> Teilnehmende heute', x: 640, y: 1130, rot: 4 }],
      },
      en: {
        kicker: 'Compete',
        title: 'Measure up against <em>others</em>',
        sub: 'Daily Challenge, leagues and rocket races with your group – leaderboards with a free account.',
        chips: [{ text: '<b>128</b> participants today', x: 640, y: 1130, rot: 4 }],
      },
    },
  },
  {
    file: 'fortschritt', shot: 'store6', signs: 'b',
    text: {
      de: {
        kicker: 'Fortschritt',
        title: 'Besser werden, <em>sichtbar</em>',
        sub: 'Level, Orden, Trick-Karten und Quests – du siehst, wie du besser wirst.',
        chips: [{ text: '<b>38</b> / 49 Trick-Karten', x: 640, y: 1860, rot: 3 }],
      },
      en: {
        kicker: 'Progress',
        title: 'Watch yourself <em>improve</em>',
        sub: 'Levels, badges, trick cards and quests – you see yourself getting better.',
        chips: [{ text: '<b>38</b> / 49 trick cards', x: 660, y: 1860, rot: 3 }],
      },
    },
  },
];

/** Dateiname im Ausgabeordner; die Reihenfolge in App Store Connect folgt dem Namen */
export function outputName(device: 'iphone' | 'ipad', index: number, file?: string): string {
  return `${device}-${String(index + 1).padStart(2, '0')}${file ? `-${file}` : ''}.jpg`;
}

/** Seite für Chrome: Hintergrund, Rechenzeichen, Überschrift, iPhone-Rahmen mit App-Bild, Chips */
export function slideHtml(slide: Slide, lang: NotesLang, imageUrl: string): string {
  const s = slide.text[lang];
  const signs = SIGNS[slide.signs].map(([ch, x, y, size, rot, op, c]) =>
    `<span class="sign" style="left:${x}px;top:${y}px;font-size:${size}px;transform:rotate(${rot}deg);opacity:${op};color:${COLORS[c]}">${ch}</span>`).join('');
  const chips = s.chips.map((c) =>
    `<div class="chip" style="left:${c.x}px;top:${c.y}px;transform:rotate(${c.rot}deg)">${c.text}</div>`).join('');
  const { w: W, h: H } = IPHONE;
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><style>
  * { box-sizing:border-box; }
  html, body { margin:0; width:${W}px; height:${H}px; overflow:hidden; background:#0F0E15;
    font-family:-apple-system, "SF Pro Display", system-ui, sans-serif; -webkit-font-smoothing:antialiased; }
  .bg { position:absolute; inset:0; background:
    radial-gradient(900px 760px at 88% 14%, rgba(139,92,246,.42), transparent 70%),
    radial-gradient(1000px 900px at 6% 88%, rgba(124,58,237,.34), transparent 70%),
    linear-gradient(180deg, #17142A 0%, #0F0E15 55%, #120F1F 100%); }
  .grid { position:absolute; inset:0;
    background-image:linear-gradient(rgba(196,181,253,.06) 2px, transparent 2px), linear-gradient(90deg, rgba(196,181,253,.06) 2px, transparent 2px);
    background-size:110px 110px; -webkit-mask-image:radial-gradient(1200px 1700px at 50% 55%, #000 30%, transparent 85%); }
  .sign { position:absolute; line-height:1; font-weight:700; }
  .head { position:absolute; top:170px; left:90px; right:90px; text-align:center; color:#fff; }
  .kicker { display:inline-block; font-size:40px; font-weight:700; letter-spacing:.08em; text-transform:uppercase; color:#C4B5FD;
    padding:14px 34px; border:2px solid rgba(196,181,253,.35); border-radius:999px; background:rgba(139,92,246,.12); }
  h1 { font-size:114px; line-height:1.04; font-weight:800; letter-spacing:-.022em; margin:40px 0 0; }
  h1 em { font-style:normal; background:linear-gradient(95deg, #DDD3FF 0%, #A78BFA 45%, #8B5CF6 100%); -webkit-background-clip:text; color:transparent; }
  .sub { font-size:46px; line-height:1.32; color:rgba(255,255,255,.74); margin:34px auto 0; max-width:1060px; font-weight:500; }
  .phone { position:absolute; left:50%; top:790px; width:930px; transform:translateX(-50%); padding:22px; border-radius:150px;
    background:linear-gradient(145deg, #5A5864 0%, #2A2932 30%, #1B1A21 70%, #45434E 100%);
    box-shadow:0 90px 170px rgba(0,0,0,.6), 0 0 0 2px rgba(255,255,255,.08), inset 0 0 0 3px rgba(255,255,255,.10); }
  .phone::before { content:""; position:absolute; inset:10px; border-radius:140px; background:#050507; }
  .phone img { position:relative; display:block; width:100%; height:auto; border-radius:128px; }
  .chip { position:absolute; z-index:5; font-size:46px; font-weight:600; color:#1E2227; background:#FFFFFF; padding:26px 42px;
    border-radius:30px; box-shadow:0 34px 70px rgba(15,10,40,.45), 0 0 0 1px rgba(255,255,255,.6); white-space:nowrap;
    font-variant-numeric:tabular-nums; }
  .chip b { color:#6D28D9; font-weight:800; }
</style></head><body>
  <div class="bg"></div><div class="grid"></div>${signs}
  <div class="head"><span class="kicker">${s.kicker}</span><h1>${s.title}</h1><p class="sub">${s.sub}</p></div>
  <div class="phone"><img src="${imageUrl}" alt=""></div>${chips}
</body></html>`;
}

/* ---------- Ausführen (macOS) ---------- */

function size(file: string): string {
  const out = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file], { encoding: 'utf8' });
  const w = /pixelWidth: (\d+)/.exec(out)?.[1];
  const h = /pixelHeight: (\d+)/.exec(out)?.[1];
  return `${w}x${h}`;
}

/** PNG → JPEG (App Store Connect: keine Transparenz) mit Größenprüfung */
function toJpeg(src: string, out: string, expect: { w: number; h: number }): void {
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '90', src, '--out', out], { stdio: 'ignore' });
  const got = size(out);
  if (got !== `${expect.w}x${expect.h}`) throw new Error(`${out}: ${got} statt ${expect.w}x${expect.h}`);
}

/** HTML-Seite in iPhone-Größe als PNG. Chrome bricht gelegentlich beim Beenden ab („Teardown watchdog expired“),
 *  nachdem das Bild geschrieben ist – zählt also nur, ob es da ist. */
function chromeShot(page: string, png: string, profile: string): void {
  rmSync(png, { force: true });
  try {
    execFileSync(CHROME, [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--allow-file-access-from-files',
      `--user-data-dir=${profile}`, `--window-size=${IPHONE.w},${IPHONE.h}`, '--virtual-time-budget=3000', `--screenshot=${png}`, `file://${page}`,
    ], { stdio: 'ignore' });
  } catch (e) {
    if (!existsSync(png)) throw e;
  }
}

function renderLang(lang: NotesLang, work: string): string[] {
  const raw = join(PREVIEW_DIR, lang, IPHONE.dir);
  const files: string[] = [];
  SLIDES.forEach((slide, i) => {
    const shot = join(raw, `${slide.shot}.png`);
    if (!existsSync(shot)) throw new Error(`${shot} fehlt – zuerst aufnehmen (ohne --no-capture)`);
    const page = join(work, `${lang}-${slide.file}.html`);
    const png = join(work, `${lang}-${slide.file}.png`);
    writeFileSync(page, slideHtml(slide, lang, `file://${shot}`));
    chromeShot(page, png, join(work, 'chrome'));
    const out = join(work, `${lang}-${outputName('iphone', i, slide.file)}`);
    toJpeg(png, out, IPHONE);
    files.push(out);
  });
  // iPad: dieselben Schritte, mit den Texten des Rundgangs im Bild (der Schlusstext zeigt nur noch einmal Heute)
  const ipadRaw = join(PREVIEW_DIR, lang, IPAD.dir);
  SLIDES.forEach((slide, i) => {
    const shot = join(ipadRaw, `${slide.shot}.png`);
    if (!existsSync(shot)) throw new Error(`${shot} fehlt – zuerst aufnehmen (ohne --no-capture)`);
    const out = join(work, `${lang}-${outputName('ipad', i)}`);
    toJpeg(shot, out, IPAD);
    files.push(out);
  });
  return files;
}

function main(): void {
  if (!existsSync(CHROME)) throw new Error(`Google Chrome fehlt: ${CHROME}`);
  const locales = localeFolders(METADATA_DIR);
  if (!locales.length) throw new Error('keine Sprache in fastlane/metadata (README → App-Store-Einreichung)');
  const langs = [...new Set(locales.map(notesLang))];
  if (!process.argv.includes('--no-capture')) {
    execFileSync('node', [join(ROOT, 'scripts', 'record-preview.ts'), '--shots', ...langs], { cwd: ROOT, stdio: 'inherit' });
  }
  const work = mkdtempSync(join(tmpdir(), 'mm-store-shots-'));
  try {
    const rendered = new Map(langs.map((l) => [l, renderLang(l, work)] as const));
    for (const locale of locales) {
      const lang = notesLang(locale);
      const dir = join(SCREENSHOTS_DIR, locale);
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(dir, { recursive: true });
      for (const f of rendered.get(lang) ?? []) copyFileSync(f, join(dir, f.slice(work.length + 1 + lang.length + 1)));
      console.log(`${locale}: ${readdirSync(dir).length} Screenshots`);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  console.log(`Fertig: ${SCREENSHOTS_DIR} – prüfen und committen; app-store.yml lädt sie beim nächsten Release hoch.`);
}

if (import.meta.main) main();
