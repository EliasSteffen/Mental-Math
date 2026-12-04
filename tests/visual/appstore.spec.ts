// App-Store-Rohbilder (docs/PLAN-v13-fundament.md §3.5): Theme paper, Deutsch und Englisch, Datenstand „voll“.
// Schreibt nach marketing/app-store/raw/<projekt>/<sprache>/<nr>-<bildschirm>.png (der Ordner liegt nicht in Git);
// `build.mjs` rahmt die Bilder wie bisher. Kein Bildvergleich. Aufruf: npm run test:visual:appstore
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from '@playwright/test';
import { SCREENS } from './screens.ts';
import { openApp, settle } from './support.ts';

const SHOTS = ['heute-aktiv', 'training', 'feedback', 'lernen-detail', 'erfolge', 'statistik', 'wettkampf-angemeldet', 'rennen'];
const OUT = join(import.meta.dirname, '..', '..', 'marketing', 'app-store', 'raw');

test.describe('App Store', () => {
  for (const lang of ['de', 'en'] as const) {
    SHOTS.forEach((id, i) => {
      test(`${lang}-${id}`, async ({ page }, info) => {
        const screen = SCREENS.find((s) => s.id === id);
        if (!screen) throw new Error(`Unbekannter Bildschirm ${id}`);
        // Alles freigeschaltet: „voll“ statt des Datenstands der Vergleichsbilder
        const base = screen.fixture.replace(/^\S+/, 'voll');
        await openApp(page, { fixture: `${base} theme=paper lang=${lang}`, hash: screen.hash });
        await screen.drive?.(page);
        await settle(page);
        const dir = join(OUT, info.project.name, lang);
        mkdirSync(dir, { recursive: true });
        await page.screenshot({ path: join(dir, `${String(i + 1).padStart(2, '0')}-${id}.png`), animations: 'disabled', caret: 'hide' });
      });
    });
  }
});
