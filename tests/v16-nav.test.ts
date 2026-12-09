// v16: Verlauf nur hinauf, nie quer (core/nav-mode.ts) – Tabwechsel ersetzen, Unterseiten kommen obendrauf, aus Runden
// geht es ohne Spur hinaus; und der Verlauf der Web-Schicht kann mehrere Schritte zurück (drop).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { navStep } from '../src/core/nav-mode.ts';
import { createNavHistory, isSessionPath } from '../src/core/swipe-back.ts';

test('Tabwechsel legen keinen Eintrag an', () => {
  assert.deepEqual(navStep([''], '#/spiele'), { kind: 'replace' });
  assert.deepEqual(navStep(['spiele'], '#/profil'), { kind: 'replace' });
  // aus einer Unterseite: zurück an den Anfang, dort ersetzen
  assert.deepEqual(navStep(['spiele', 'spiele/fokus'], '#/lernen'), { kind: 'back', steps: 1, thenReplace: true });
  assert.deepEqual(navStep(['profil', 'fortschritt', 'fortschritt/statistik'], '#/'), { kind: 'back', steps: 2, thenReplace: true });
  // derselbe Tab: nur zurück
  assert.deepEqual(navStep(['spiele', 'spiele/fokus'], '#/spiele'), { kind: 'back', steps: 1, thenReplace: false });
  assert.deepEqual(navStep(['spiele', 'wettbewerbe', 'wettbewerbe/gruppen'], '#/spiele'), { kind: 'back', steps: 2, thenReplace: false });
});

test('Unterseiten kommen obendrauf, zurück zur Seite davor ist history.back()', () => {
  assert.deepEqual(navStep(['spiele'], '#/spiele/fokus'), { kind: 'push' });
  assert.deepEqual(navStep(['profil'], '#/fortschritt'), { kind: 'push' });
  assert.deepEqual(navStep(['lernen', 'lernen/mult.2x1'], '#/lernen/mult.2x1/schritte'), { kind: 'push' });
  assert.deepEqual(navStep(['profil', 'erfolge', 'erfolge/orden'], '#/erfolge'), { kind: 'back', steps: 1, thenReplace: false });
});

test('Runden bleiben nicht im Verlauf', () => {
  // Start einer Runde ist ein Eintrag; „Fertig“ zur Seite davor geht zurück
  assert.deepEqual(navStep(['spiele', 'spiele/fokus'], '#/fokus?spiel=grid'), { kind: 'push' });
  assert.deepEqual(navStep(['spiele', 'spiele/fokus', 'fokus'], '#/spiele/fokus'), { kind: 'back', steps: 1, thenReplace: false });
  assert.deepEqual(navStep(['', 'workout'], '#/'), { kind: 'back', steps: 1, thenReplace: false });
  // anderes Ziel: die Runde wird ersetzt
  assert.deepEqual(navStep(['spiele', 'spiele/rechnen', 'train/mult'], '#/train/retry'), { kind: 'replace' });
  assert.deepEqual(navStep(['spiele', 'spiele/rechnen', 'sprint'], '#/lernen/mult.2x1'), { kind: 'replace' });
  // „Weiterspielen“ nach dem Workout: Tab Spiele ohne Vorgeschichte
  assert.deepEqual(navStep(['', 'workout'], '#/spiele'), { kind: 'back', steps: 1, thenReplace: true });
  assert.equal(isSessionPath('/fokus'), true, 'v16: ?spiel= startet direkt ein Spiel');
});

test('Elternseite nach einem Direktlink ersetzt; Ziel mit Query ersetzt nach dem Zurück', () => {
  assert.deepEqual(navStep(['lernen/x/schritte'], '#/lernen/x'), { kind: 'replace' });
  assert.deepEqual(navStep(['spiele', 'spiele/rechnen'], '#/spiele?x=1'), { kind: 'back', steps: 1, thenReplace: true });
  assert.deepEqual(navStep([], '#/spiele'), { kind: 'push' });
});

test('Verlauf der Web-Schicht: drop vor einem Mehrschritt-Zurück', () => {
  const h = createNavHistory();
  for (const p of ['#/spiele', '#/wettbewerbe', '#/wettbewerbe/gruppen']) h.report(p);
  h.drop(2);
  assert.deepEqual(h.entries(), ['spiele']);
  h.report('#/spiele'); // der erreichte Eintrag: kein neuer
  assert.deepEqual(h.entries(), ['spiele']);
  h.report('#/lernen', true); // dort ersetzt
  assert.deepEqual(h.entries(), ['lernen']);
  h.drop(5);
  assert.deepEqual(h.entries(), ['lernen'], 'der unterste Eintrag bleibt');
});
