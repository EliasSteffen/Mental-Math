// Bausteine der Screenshot-Tests: feste Uhr, fester Zufall, Fixture-Meta-Tag, abgeschaltete Außenwelt und die
// Prüfungen je Aufnahme (docs/PLAN-v13-fundament.md §3.2 und §3.4).
import AxeBuilder from '@axe-core/playwright';
import { expect } from '@playwright/test';
import type { Page, TestInfo } from '@playwright/test';
import { AXE_ALLOWLIST } from './axe-allowlist.ts';

/** Fester Zeitpunkt aller Aufnahmen: Donnerstag, 3. Dezember 2026, 09:41 Uhr (Europa/Berlin). */
export const FIXED_NOW = new Date('2026-12-03T09:41:00+01:00');

export interface Opened {
  /** Gesammelte `pageerror` und Konsolenfehler; am Ende leer */
  errors: string[];
}

export interface OpenOptions {
  /** Inhalt des Meta-Tags `mm-fixture` (Name und Optionen, siehe src/features/fixture.ts) */
  fixture: string;
  /** Hash-Route, z. B. '#/lernen' */
  hash: string;
  /** Große Schrift: `--type-scale` 1,3 und Klasse `is-large-text` (src/ui/text-scale.ts) */
  large?: boolean;
  /** Safe Area wie in der iOS-App (px): ersetzt env(safe-area-inset-*) im ausgelieferten CSS, denn Browser kennen keine */
  insets?: { top: number; bottom: number };
}

/** CSS mit festen Insets statt env(safe-area-inset-*); links und rechts 0 (Hochformat). */
export function withInsets(css: string, top: number, bottom: number): string {
  return css.replace(/env\(\s*safe-area-inset-(top|bottom|left|right)\s*(?:,[^()]*)?\)/g,
    (_m, side: string) => `${side === 'top' ? top : side === 'bottom' ? bottom : 0}px`);
}

/** Zufall (mulberry32) mit festem Anfang: Aufgaben, Rennen-Seeds und Mischungen sind in jedem Lauf gleich. */
function seedRandom(): void {
  let a = 20261203;
  const next = (): number => {
    a = (a + 0x6D2B79F5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  Math.random = next;
  // Auch crypto.getRandomValues (Rennen-Seed): gleiche Quelle
  const fill = <T extends ArrayBufferView | null>(arr: T): T => {
    if (arr) {
      const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
      for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(next() * 256);
    }
    return arr;
  };
  Object.defineProperty(crypto, 'getRandomValues', { value: fill, configurable: true });
  // Zufall zurücksetzen, kurz bevor die Aufgaben eines Zustands entstehen (unabhängig davon, was beim Start Zufall verbrauchte)
  Object.defineProperty(window, '__seed', { value: (n: number): void => { a = n >>> 0; }, configurable: true });
}

/** Setzt den Zufall auf einen festen Stand (Zustände, deren Aufgaben erst durch Eingaben entstehen). */
export async function reseed(page: Page, n = 1): Promise<void> {
  await page.evaluate((v) => (window as unknown as { __seed: (n: number) => void }).__seed(v), n);
}

/** Öffnet die App mit Fixture auf der Route; alles Äußere (API, Supabase, Schriften von außen) ist abgeklemmt. */
export async function openApp(page: Page, o: OpenOptions): Promise<Opened> {
  const errors: string[] = [];
  page.on('pageerror', (e) => { errors.push(`pageerror: ${e.message}`); });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

  await page.clock.install({ time: FIXED_NOW });
  await page.addInitScript(seedRandom);

  // Fremde Ziele (Supabase, API der Produktion) antworten leer; es verlässt nichts den Test
  await page.route((url) => !['localhost', '127.0.0.1'].includes(url.hostname), (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/api/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));

  if (o.insets) {
    const { top, bottom } = o.insets;
    await page.route((url) => url.pathname.endsWith('.css'), async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: withInsets(await res.text(), top, bottom) });
    });
  }

  // Das Meta-Tag kommt in die ausgelieferte index.html; die Produktion bleibt unverändert
  const tag = `<meta name="mm-fixture" content="${o.fixture}">`;
  await page.route((url) => url.pathname === '/' || url.pathname.endsWith('/index.html'), async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()).replace('</head>', `${tag}</head>`) });
  });

  await page.goto(`/${o.hash}`);
  await page.waitForSelector('html[data-theme]');
  await page.evaluate(() => document.fonts.ready);
  if (o.large) {
    await page.evaluate(() => {
      document.documentElement.style.setProperty('--type-scale', '1.3');
      document.documentElement.classList.add('is-large-text');
    });
  }
  return { errors };
}

/** Wartet, bis die gezeichnete Seite zur Ruhe gekommen ist (Daten geladen, Schrift fertig). */
export async function settle(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('load');
  await page.waitForTimeout(500);
}

export interface Checks {
  /** Axe: nur serious und critical lassen den Test scheitern */
  axe: boolean;
  /** Bildschirm heißt so in Meldungen und in der Ausnahmeliste */
  screen: string;
  /** Heute: kein senkrechtes Scrollen (nur Telefone, nicht bei „comeback“) */
  noVerticalScroll: boolean;
  theme: string;
}

/** Prüfungen je Aufnahme: keine Fehler, kein Überlauf nach rechts, Heute ohne Scrollen, axe. */
export async function runChecks(page: Page, opened: Opened, c: Checks, info: TestInfo): Promise<void> {
  const m = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth, iw: window.innerWidth, sh: document.documentElement.scrollHeight, ih: window.innerHeight,
  }));
  expect(m.sw, `${c.screen}: waagerechter Überlauf (scrollWidth ${m.sw} > innerWidth ${m.iw})`).toBeLessThanOrEqual(m.iw);
  if (c.noVerticalScroll) {
    expect(m.sh, `${c.screen}: Heute scrollt senkrecht (scrollHeight ${m.sh} > innerHeight ${m.ih})`).toBeLessThanOrEqual(m.ih);
  }
  if (c.axe) {
    const res = await new AxeBuilder({ page }).analyze();
    const allowed = (rule: string, target: string): boolean => AXE_ALLOWLIST.some((a) => a.rule === rule && target.includes(a.target)
      && (a.screens === undefined || a.screens.includes(c.screen)) && (a.themes === undefined || a.themes.includes(c.theme)));
    const bad = res.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => ({ ...v, nodes: v.nodes.filter((n) => !allowed(v.id, n.target.join(' '))) }))
      .filter((v) => v.nodes.length > 0);
    if (res.violations.length) {
      await info.attach('axe.json', { body: JSON.stringify(res.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target) })), null, 1), contentType: 'application/json' });
    }
    expect(bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`), `${c.screen}: axe`).toEqual([]);
  }
  expect(opened.errors, `${c.screen}: Konsole`).toEqual([]);
}
