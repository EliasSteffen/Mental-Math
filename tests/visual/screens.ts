// Die Bildschirme der Screenshot-Tests: Route, Datenstand und Eingaben bis zum aufgenommenen Zustand.
import type { Page } from '@playwright/test';
import { FIXED_NOW, reseed } from './support.ts';

export interface Screen {
  id: string;
  hash: string;
  /** Name und Optionen des Datenstands (src/features/fixture.ts) */
  fixture: string;
  /** Heute: ohne senkrechtes Scrollen auf Telefonen */
  home?: boolean;
  /** Die Uhr steht nach `drive` still: Das Bild entsteht vor allen Prüfungen, danach läuft sie weiter */
  frozen?: boolean;
  /** Eingaben bis zum Zustand, der aufgenommen wird */
  drive?: (page: Page) => Promise<void>;
}

const TRAIN = '#/train/mult.2x1?n=5';

async function answer(page: Page): Promise<void> {
  await page.waitForSelector('.train-q');
  await page.waitForTimeout(450); // Doppeltipp-Schutz (ui/dock.ts): Klicks in den ersten 300 ms nach dem Erscheinen zählen nicht
  await page.locator('.numpad-key[data-key="7"]').click();
  await page.locator('.numpad-check').click();
  await page.waitForSelector('.sheet');
}

export const SCREENS: readonly Screen[] = [
  { id: 'heute-neu', hash: '#/', fixture: 'neu', home: true },
  { id: 'heute-aktiv', hash: '#/', fixture: 'aktiv', home: true },
  { id: 'heute-comeback', hash: '#/', fixture: 'comeback' },
  // v18 Schwerpunkt: Training wie vor 2.6 (neu: Einstufungstest) und Rechen-Workout; Gehirnjogging sind die Bilder oben
  { id: 'heute-training', hash: '#/', fixture: 'aktiv emph=training', home: true },
  { id: 'heute-training-neu', hash: '#/', fixture: 'neu emph=training', home: true },
  { id: 'heute-rechnen', hash: '#/', fixture: 'aktiv emph=math', home: true },
  { id: 'heute-lang', hash: '#/', fixture: 'aktiv goal=7', home: true }, // sieben Runden: Karte zeigt zwei und „+5 weitere“
  // v18: Start-Frage für Bestandsnutzer (wartet mit Konto bis zu 2,5 s auf den Abgleich, dann 1,6 s nach dem Zeichnen)
  { id: 'schwerpunkt', hash: '#/', fixture: 'aktiv emph=none', drive: async (p) => { await p.waitForSelector('dialog.modal[open] .emph-ask', { timeout: 15_000 }); await p.waitForTimeout(500); } },
  // v13 M: Einwilligungsfrage (ui/usage-consent.ts) – erscheint 1,2 s nach dem Zeichnen, dann Einblenden abwarten
  { id: 'einwilligung', hash: '#/', fixture: 'neu frage', drive: async (p) => { await p.waitForSelector('dialog.modal[open] .consent'); await p.waitForTimeout(500); } },
  { id: 'training', hash: TRAIN, fixture: 'aktiv', drive: async (p) => { await p.waitForSelector('.train-q'); } },
  { id: 'feedback', hash: TRAIN, fixture: 'aktiv', drive: answer },
  {
    id: 'ergebnis', hash: '#/train/mult.2x1?n=1', fixture: 'aktiv',
    drive: async (p) => { await answer(p); await p.waitForTimeout(450); await p.locator('.sheet .btn.primary').click(); await p.waitForSelector('.sheet', { state: 'detached' }); },
  },
  { id: 'lernen', hash: '#/lernen', fixture: 'aktiv' },
  { id: 'lernen-detail', hash: '#/lernen/mult.2x1', fixture: 'aktiv' },
  { id: 'erfolge', hash: '#/erfolge', fixture: 'voll' },
  { id: 'statistik', hash: '#/fortschritt', fixture: 'aktiv' },
  { id: 'wettkampf-abgemeldet', hash: '#/wettbewerbe', fixture: 'aktiv out' },
  { id: 'wettkampf-angemeldet', hash: '#/wettbewerbe', fixture: 'aktiv' },
  { id: 'profil', hash: '#/profil', fixture: 'voll' },
  // v18: Rechenprofil oben (Schwerpunkt Rechenspiele) und Profil → Training mit Schwerpunkt und Länge
  { id: 'profil-rechnen', hash: '#/profil', fixture: 'voll emph=math' },
  { id: 'profil-training', hash: '#/profil/training', fixture: 'aktiv emph=math' },
  // v16: Spiele nach Bereichen, Bereichsseite und Übergang im Workout (der Shop ist aus, core/features.ts)
  { id: 'spiele', hash: '#/spiele', fixture: 'aktiv' },
  { id: 'bereich', hash: '#/spiele/fokus', fixture: 'aktiv' },
  // v17: Gedächtnis und Rechnen mit den neuen Spielen, Einführung eines Rechenspiels mit Leiter
  { id: 'bereich-gedaechtnis', hash: '#/spiele/gedaechtnis', fixture: 'aktiv' },
  { id: 'bereich-rechnen', hash: '#/spiele/rechnen', fixture: 'aktiv' },
  { id: 'spiel-zahlenziel', hash: '#/spiel/target', fixture: 'aktiv' },
  { id: 'workout', hash: '#/workout', fixture: 'aktiv', drive: async (p) => { await p.waitForSelector('.wo-next'); } },
  {
    // Zeit angehalten und gezielt vorgespult: Der Rennstand ist in jedem Lauf derselbe
    id: 'rennen', hash: '#/rennen/reihum', fixture: 'aktiv', frozen: true,
    drive: async (p) => {
      // Der Doppeltipp-Schutz (ui/dock.ts) verwirft Klicks in den ersten 300 ms nach dem Erscheinen
      const next = async (): Promise<void> => { await p.waitForTimeout(450); await reseed(p); await p.locator('.dock .btn.primary').click(); };
      await next(); // Einrichtung → „Los geht's“ → Übergabe an Spieler 1
      await p.waitForTimeout(450);
      await p.clock.pauseAt(new Date(FIXED_NOW.getTime() + 5 * 60_000));
      await p.locator('.dock .btn.primary').click({ force: true }); // „Bereit“ (bei angehaltener Uhr gibt es keine Animationsbilder)
      await p.clock.runFor(7_000);
    },
  },
];
