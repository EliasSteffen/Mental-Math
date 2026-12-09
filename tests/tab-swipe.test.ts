// v14: Wischen zwischen den Tabs – Reihenfolge wie die Tab-Leiste, nur auf Tab-Startseiten, Nachbar je Richtung, Einrasten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RUBBER, TAB_ORDER, dragOffset, neighborTab, tabStartOf, tabSwipeCommits } from '../src/core/tab-swipe.ts';

test('Reihenfolge = Tab-Leiste in index.html und TAB_HREF', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const nav = html.slice(html.indexOf('<nav class="tabbar"'), html.indexOf('</nav>'));
  const inBar = [...nav.matchAll(/data-tab="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(inBar, [...TAB_ORDER]);
  const shell = readFileSync(new URL('../src/ui/shell.ts', import.meta.url), 'utf8');
  const href = shell.slice(shell.indexOf('TAB_HREF'), shell.indexOf('};', shell.indexOf('TAB_HREF')));
  assert.deepEqual([...href.matchAll(/(\w+): '#/g)].map((m) => m[1]), [...TAB_ORDER]);
});

test('Nur Tab-Startseiten wechseln per Wisch', () => {
  assert.equal(tabStartOf(''), 'today');
  assert.equal(tabStartOf('#/'), 'today');
  assert.equal(tabStartOf('#/spiele'), 'games'); // v16
  assert.equal(tabStartOf('#/lernen'), 'learn');
  assert.equal(tabStartOf('#/profil'), 'profile'); // v16: Profil ist ein Tab
  assert.equal(tabStartOf('#/profil?x=1'), 'profile');
  for (const sub of ['#/lernen/mul-2', '#/spiele/fokus', '#/fortschritt', '#/fortschritt/statistik', '#/wettbewerbe', '#/erfolge', '#/profil/training', '#/train/pct.of', '#/rennen', '#/workout']) {
    assert.equal(tabStartOf(sub), null, sub);
  }
});

test('Nach links wischen = nächster Tab, nach rechts = vorheriger; an den Enden keiner', () => {
  assert.equal(neighborTab('today', -40), 'games');
  assert.equal(neighborTab('games', -40), 'learn');
  assert.equal(neighborTab('learn', -40), 'profile');
  assert.equal(neighborTab('profile', -40), null);
  assert.equal(neighborTab('profile', 40), 'learn');
  assert.equal(neighborTab('games', 40), 'today');
  assert.equal(neighborTab('today', 40), null);
  assert.equal(neighborTab('learn', 0), null);
});

test('Ziehen folgt dem Finger, am Ende gedämpft', () => {
  assert.equal(dragOffset(-120, true), -120);
  assert.equal(dragOffset(100, false), 100 * RUBBER);
});

test('Einrasten: weit genug oder schnell genug in Richtung des Nachbarn', () => {
  const w = 390;
  assert.equal(tabSwipeCommits(-200, 0, w, true), true); // weit
  assert.equal(tabSwipeCommits(200, 0, w, true), true);
  assert.equal(tabSwipeCommits(-30, 0, w, true), false); // zu kurz, langsam
  assert.equal(tabSwipeCommits(-60, -1.2, w, true), true); // kurzer, schneller Wisch
  assert.equal(tabSwipeCommits(-60, 1.2, w, true), false); // Finger kehrt um
  assert.equal(tabSwipeCommits(-300, 0, w, false), false); // kein Nachbar
  assert.equal(tabSwipeCommits(0, 0, w, true), false);
});
