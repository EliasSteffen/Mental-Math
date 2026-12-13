// Screenshot-Tests (docs/PLAN-v13-fundament.md §3). Läuft nur im Playwright-Docker-Image gegen `dist/` (npm run test:visual).
// VISUAL_SET wählt die Projekte: 'default' (Standard, Bildvergleich), 'themes' (wöchentlich, alle 8 Themes) oder
// 'appstore' (App-Store-Rohbilder nach marketing/app-store/raw/, kein Vergleich).
import { defineConfig, devices } from '@playwright/test';
import type { Project } from '@playwright/test';

const PORT = 5233;
const SET = process.env.VISUAL_SET ?? 'default';

const webkitPhone = devices['iPhone 14'];
const webkitIpad = devices['iPad Pro 11'];

/** Telefon: WebKit, Touch, Seitenmaße frei wählbar (Referenzbilder mit Faktor 2 halten die Dateien klein). */
const phone = (name: string, width: number, height: number, scale = 2): Project => ({
  name, testMatch: 'screens.spec.ts',
  use: { ...webkitPhone, viewport: { width, height }, screen: { width, height }, deviceScaleFactor: scale },
});

const defaults: Project[] = [
  phone('iphone-390', 390, 844),
  phone('iphone-375', 375, 667),
  {
    name: 'ipad-820', testMatch: 'screens.spec.ts',
    use: { ...webkitIpad, viewport: { width: 820, height: 1180 }, screen: { width: 820, height: 1180 }, deviceScaleFactor: 1 },
  },
  { name: 'desktop-1280', testMatch: 'screens.spec.ts', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 } },
  // v18: Heute ohne Scrollen auch mit Safe Area (Notch, Home-Indicator) wie in der iOS-App; nur Prüfungen, keine Bilder
  { name: 'iphone-insets', testMatch: 'insets.spec.ts', use: { ...webkitPhone, deviceScaleFactor: 1 } },
];

const projects: Record<string, Project[]> = {
  default: defaults,
  // Wöchentlich: alle Themes auf dem Standard-Telefon; Bilder als Artefakt, Prüfungen (Fehler, Überlauf, axe) wie sonst
  themes: [phone('themes-390', 390, 844)],
  // App Store: 1290×2796 (6,9″ iPhone, 430×932 pt ×3) und 2048×2732 (13″ iPad, 1024×1366 pt ×2)
  appstore: [
    { name: 'appstore', testMatch: 'appstore.spec.ts', use: { ...webkitPhone, viewport: { width: 430, height: 932 }, screen: { width: 430, height: 932 }, deviceScaleFactor: 3 } },
    { name: 'appstore-ipad', testMatch: 'appstore.spec.ts', use: { ...webkitIpad, viewport: { width: 1024, height: 1366 }, screen: { width: 1024, height: 1366 }, deviceScaleFactor: 2 } },
  ],
};

export default defineConfig({
  testDir: 'tests/visual',
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: 0,
  workers: process.env['VISUAL_WORKERS'] ? Number(process.env['VISUAL_WORKERS']) : 4,
  timeout: 120_000, // Emulation (arm64-Host) und volle Rechner sind langsam
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: 'disabled', caret: 'hide', stylePath: './tests/visual/screenshot.css' },
  },
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    colorScheme: 'light',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  },
  webServer: {
    command: `python3 -m http.server ${PORT} -d dist`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env['CI'],
    timeout: 30_000,
    stdout: 'ignore',
    stderr: 'ignore', // python3 -m http.server schreibt sein Zugriffsprotokoll nach stderr
  },
  projects: projects[SET] ?? defaults,
});
