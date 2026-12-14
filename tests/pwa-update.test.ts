// Neue Version der Website in anderen Tabs (features/pwa-update.ts): genau ein Neuladen, nie mitten in einer Runde;
// der Tab, der sie selbst anwendet (Ladebildschirm), lädt sofort neu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReloadFlow, isRoundRunning, type ReloadFlowDeps } from '../src/features/pwa-update.ts';

test('isRoundRunning: kommt aus core/launch-check.ts (eine Liste für Ladebildschirm und Tabs)', () => {
  assert.equal(isRoundRunning('#/train/mult?n=10'), true);
  assert.equal(isRoundRunning('#/'), false);
});

function harness(): { deps: ReloadFlowDeps; log: string[]; setHash(h: string): void } {
  let hash = '#/';
  const log: string[] = [];
  return {
    deps: { hash: () => hash, reload: () => { log.push('reload'); } },
    log,
    setHash: (h) => { hash = h; },
  };
}

test('Selbst angewendet: controllerchange lädt sofort neu, auch mitten in einer Runde, und nur einmal', () => {
  const h = harness();
  h.setHash('#/train/mult');
  const flow = createReloadFlow(h.deps, true);
  flow.request();
  flow.controllerChanged();
  flow.controllerChanged();
  flow.routeChanged();
  flow.reloadNow();
  assert.deepEqual(h.log, ['reload']);
});

test('Ersatz: kommt kein controllerchange, lädt reloadNow einmal neu', () => {
  const h = harness();
  const flow = createReloadFlow(h.deps, true);
  flow.request();
  flow.reloadNow();
  flow.reloadNow();
  assert.deepEqual(h.log, ['reload']);
});

test('Erstinstallation: clients.claim (controllerchange) lädt nicht neu', () => {
  const h = harness();
  const flow = createReloadFlow(h.deps, false);
  flow.controllerChanged();
  flow.routeChanged();
  assert.deepEqual(h.log, []);
  // Danach ist die Seite kontrolliert: eine neue Version aus einem anderen Tab lädt neu
  flow.controllerChanged();
  assert.deepEqual(h.log, ['reload']);
});

test('Anderer Tab hat aktualisiert: hier neu laden – während einer Runde erst danach', () => {
  const idle = harness();
  createReloadFlow(idle.deps, true).controllerChanged();
  assert.deepEqual(idle.log, ['reload']);

  const busy = harness();
  busy.setHash('#/parallel');
  const b = createReloadFlow(busy.deps, true);
  b.controllerChanged();
  assert.deepEqual(busy.log, []);
  busy.setHash('#/parallel?x=1');
  b.routeChanged();
  assert.deepEqual(busy.log, []);
  busy.setHash('#/');
  b.routeChanged();
  b.routeChanged();
  assert.deepEqual(busy.log, ['reload']);
});

test('Ohne neue Version: Routenwechsel lädt nie neu', () => {
  const h = harness();
  const flow = createReloadFlow(h.deps, true);
  flow.routeChanged();
  h.setHash('#/profil');
  flow.routeChanged();
  assert.deepEqual(h.log, []);
});
