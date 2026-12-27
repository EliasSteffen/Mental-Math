// Heute passt auch in der iOS-App ohne Scrollen. Dort belegen Statusleiste und Home-Indicator die Safe Area, die
// Browser nicht kennen: openApp ersetzt env(safe-area-inset-*) im CSS durch die Werte echter iPhones (Hochformat).
// Bis 2.7 sah das nur der Bildvergleich ohne Insets, und Heute scrollte auf iPhones mit Notch (src/ui/fit-height.ts).
import { expect, test } from '@playwright/test';
import { SCREENS } from './screens.ts';
import { openApp, settle } from './support.ts';

const DEVICES = [
  { name: 'iPhone SE', w: 375, h: 667, top: 20, bottom: 0 },
  { name: 'iPhone 13 mini', w: 375, h: 812, top: 50, bottom: 34 },
  { name: 'iPhone 14', w: 390, h: 844, top: 47, bottom: 34 },
  { name: 'iPhone 15', w: 393, h: 852, top: 59, bottom: 34 },
  { name: 'iPhone 16 Pro', w: 402, h: 874, top: 62, bottom: 34 },
  { name: 'iPhone 16 Pro Max', w: 440, h: 956, top: 62, bottom: 34 },
] as const;

const HOME = SCREENS.filter((s) => s.home === true);

for (const d of DEVICES) {
  test.describe(d.name, () => {
    test.use({ viewport: { width: d.w, height: d.h }, screen: { width: d.w, height: d.h } });
    for (const s of HOME) {
      test(s.id, async ({ page }) => {
        const opened = await openApp(page, { fixture: s.fixture, hash: s.hash, insets: { top: d.top, bottom: d.bottom } });
        await s.drive?.(page);
        await settle(page);
        const m = await page.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: window.innerHeight }));
        expect(m.sh, `${s.id} scrollt auf dem ${d.name} (scrollHeight ${m.sh} > innerHeight ${m.ih})`).toBeLessThanOrEqual(m.ih);
        expect(opened.errors, `${s.id}: Konsole`).toEqual([]);
      });
    }
  });
}
