// Bildvergleich der Bildschirme (docs/PLAN-v13-fundament.md §3.3). Die Matrix hängt vom Projekt ab (playwright.config.ts).
import { expect, test } from '@playwright/test';
import { SCREENS, type Screen } from './screens.ts';
import { openApp, runChecks, settle } from './support.ts';

type Lang = 'de' | 'en';

interface Shot { screen: Screen; theme: string; lang: Lang; large: boolean }

const ALL_THEMES = ['paper', 'night', 'oled', 'aurora', 'neon', 'sunset', 'sand', 'ocean'];
const EN = ['heute-aktiv', 'training', 'ergebnis', 'lernen-detail'];
const LARGE = ['heute-aktiv', 'training', 'ergebnis'];
// v18: Heute je Schwerpunkt und mit langem Workout muss auch hier ohne Scrollen passen; die Start-Frage ohne Abschneiden
const SMALL_PHONE = [
  'heute-neu', 'heute-aktiv', 'heute-comeback', 'heute-training', 'heute-training-neu', 'heute-rechnen', 'heute-lang', 'schwerpunkt',
  'training', 'feedback', 'ergebnis', 'wettkampf-angemeldet', 'profil',
];

/** Aufnahmen des Projekts: Plan §3.3 (Themes, Sprachen, große Schrift, iPad/Desktop nur Papier). */
function matrix(project: string): Shot[] {
  const shots: Shot[] = [];
  const add = (ids: readonly string[], theme: string, lang: Lang, large = false): void => {
    for (const id of ids) {
      const screen = SCREENS.find((s) => s.id === id);
      if (screen) shots.push({ screen, theme, lang, large });
    }
  };
  const all = SCREENS.map((s) => s.id);
  if (project === 'iphone-390') {
    for (const theme of ['paper', 'night', 'neon']) add(all, theme, 'de');
    add(EN, 'paper', 'en');
    add(LARGE, 'paper', 'de', true);
  } else if (project === 'iphone-375') {
    add(SMALL_PHONE, 'paper', 'de');
  } else if (project === 'themes-390') {
    for (const theme of ALL_THEMES) add(all, theme, 'de');
  } else {
    add(all, 'paper', 'de');
  }
  return shots;
}

const PROJECTS = ['iphone-390', 'iphone-375', 'ipad-820', 'desktop-1280', 'themes-390'];
const nameOf = (s: Shot): string => `${s.screen.id}-${s.theme}-${s.lang}${s.large ? '-gross' : ''}`;

// Playwright kennt das Projekt erst im Test: Alle Aufnahmen aller Projekte werden angelegt, fremde übersprungen.
const union = new Map<string, Shot>();
for (const project of PROJECTS) for (const shot of matrix(project)) union.set(nameOf(shot), shot);
const mine = new Map(PROJECTS.map((p) => [p, new Set(matrix(p).map(nameOf))]));

test.describe('Bildschirme', () => {
  for (const [name, shot] of union) {
    test(name, async ({ page }, info) => {
      test.skip(!mine.get(info.project.name)?.has(name), 'nicht Teil der Matrix dieses Projekts');
      const fixture = `${shot.screen.fixture} theme=${shot.theme}${shot.lang === 'en' ? ' lang=en' : ''}`;
      const opened = await openApp(page, { fixture, hash: shot.screen.hash, large: shot.large });
      await shot.screen.drive?.(page);
      const frozen = shot.screen.frozen === true;
      if (!frozen) await settle(page);

      const themes = info.project.name.startsWith('themes');
      const shoot = async (): Promise<void> => {
        if (themes) {
          // Wöchentlicher Lauf über alle Themes: Bilder als Artefakt, kein Vergleich
          await info.attach(`${name}.png`, { body: await page.screenshot(), contentType: 'image/png' });
        } else {
          await expect(page).toHaveScreenshot(`${name}.png`);
        }
      };
      // Bei angehaltener Uhr zuerst das Bild; axe braucht Zeitgeber und liefe sonst nicht
      if (frozen) { await shoot(); await page.clock.resume(); }

      const phone = (page.viewportSize()?.width ?? 1000) < 500;
      await runChecks(page, opened, {
        axe: true, screen: shot.screen.id, theme: shot.theme,
        noVerticalScroll: shot.screen.home === true && phone && !shot.large,
      }, info);
      if (!frozen) await shoot();
    });
  }
});
