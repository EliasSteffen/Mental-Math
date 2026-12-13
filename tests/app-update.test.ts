// Neue Version im App Store (features/app-update.ts): Drossel, Versionsvergleich, einmal je Version. Die Frage stellt
// der Ladebildschirm (core/launch-check.ts, features/launch.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STORE_CHECK_INTERVAL_MS, isNewer, shouldCheck, shouldNotify, storeVersionOf } from '../src/features/app-update.ts';
import { APP_BUNDLE_ID, APP_STORE_ID, APP_STORE_URL, fetchStoreVersion, openStorePage, requestStoreReview } from '../src/platform/index.ts';
import { appStorePlugin } from '../src/platform/native.ts';
import { getSettings, getSyncState, invalidateCache, resetAll, setDeviceSettings, setSettings } from '../src/data/storage.ts';

const H = 3_600_000;
const T0 = Date.UTC(2026, 10, 1, 12);

test('shouldCheck: noch nie, nach ≥ 24 h oder bei zurückgestellter Uhr', () => {
  assert.equal(STORE_CHECK_INTERVAL_MS, 24 * H);
  assert.equal(shouldCheck(T0, 0), true);
  assert.equal(shouldCheck(T0, T0), false);
  assert.equal(shouldCheck(T0 + 24 * H - 1, T0), false);
  assert.equal(shouldCheck(T0 + 24 * H, T0), true);
  assert.equal(shouldCheck(T0 - 1, T0), true);
  assert.equal(shouldCheck(T0, Number.NaN), true);
});

test('isNewer: SemVer-Vergleich, ungültige Angaben nie neuer', () => {
  assert.equal(isNewer('1.15.0', '1.14.0'), true);
  assert.equal(isNewer('1.10.0', '1.9.9'), true);
  assert.equal(isNewer('2.0', '1.99.99'), true);
  assert.equal(isNewer('1.14.0', '1.14.0'), false);
  assert.equal(isNewer('1.13.9', '1.14.0'), false);
  assert.equal(isNewer('', '1.14.0'), false);
  assert.equal(isNewer('1.15.0-beta', '1.14.0'), false);
  assert.equal(isNewer('1.15.0', ''), false);
});

test('shouldNotify (v14): neuere Version, einmal je Version – dieselbe nie erneut', () => {
  const base = { store: '1.15.0', current: '1.14.0', notifiedVersion: '' };
  assert.equal(shouldNotify(base), true);
  assert.equal(shouldNotify({ ...base, store: '1.14.0' }), false, 'nicht neuer');
  const same = { ...base, notifiedVersion: '1.15.0' };
  assert.equal(shouldNotify(same), false, 'dieselbe Version schon gemeldet');
  assert.equal(shouldNotify({ ...same, store: '1.15.1' }), true, 'neuere Version sofort');
  assert.equal(shouldNotify({ ...same, current: '1.15.0', notifiedVersion: '' }), false, 'schon aktualisiert');
});

test('storeVersionOf: Objekt oder JSON-Text, sonst null', () => {
  assert.equal(storeVersionOf({ resultCount: 1, results: [{ version: '1.15.0' }] }), '1.15.0');
  assert.equal(storeVersionOf('{"resultCount":1,"results":[{"version":" 1.16.2 "}]}'), '1.16.2');
  assert.equal(storeVersionOf({ resultCount: 0, results: [] }), null, 'noch nicht im Store');
  for (const bad of [null, undefined, 5, '', 'kein json', {}, { results: 'x' }, { results: [null] }, { results: [{ version: 3 }] }, { results: [{ version: 'neu' }] }]) {
    assert.equal(storeVersionOf(bad), null, JSON.stringify(bad));
  }
});

test('Konstanten: Bundle-ID wie capacitor.config.json, App-Store-Link aus der ID', () => {
  const cfg = JSON.parse(readFileSync(new URL('../capacitor.config.json', import.meta.url), 'utf8')) as { appId: string };
  assert.equal(APP_BUNDLE_ID, cfg.appId);
  assert.match(APP_STORE_ID, /^\d+$/);
  assert.equal(APP_STORE_URL, `https://apps.apple.com/app/id${APP_STORE_ID}`);
});

test('Website: App-Store-Funktionen ohne Wirkung', async () => {
  assert.equal(await requestStoreReview(), false);
  assert.equal(await openStorePage(true), undefined);
  assert.equal(await fetchStoreVersion(), null);
});

test('appStorePlugin: await liefert ein schlichtes Objekt (kein Proxy-then), Aufrufe gehen ans Plugin', async () => {
  const p = await appStorePlugin();
  assert.equal(typeof (p as unknown as { then?: unknown }).then, 'undefined');
  assert.equal(await appStorePlugin(), p);
  const code = await p.requestReview().then(() => 'ok', (e: { code?: unknown }) => e.code);
  assert.equal(code, 'UNIMPLEMENTED');
});

test('setDeviceSettings: nur geräte-lokale Schlüssel, ohne neues updatedAt und ohne Outbox (schlägt im Sync-LWW nichts)', () => {
  const raw = new Map<string, string>();
  const ls = {
    get length() { return raw.size; },
    clear() { raw.clear(); },
    key: (i: number) => [...raw.keys()][i] ?? null,
    getItem: (k: string) => raw.get(k) ?? null,
    setItem: (k: string, v: string) => { raw.set(k, String(v)); },
    removeItem: (k: string) => { raw.delete(k); },
  } as Storage;
  resetAll();
  (globalThis as { localStorage?: Storage }).localStorage = ls;
  invalidateCache();
  try {
    setSettings({ theme: 'oled' });
    const doc = (): Record<string, unknown> => JSON.parse(raw.get('mm:v3:doc:settings') ?? '{}') as Record<string, unknown>;
    const updatedAt = doc().updatedAt;
    const pending = getSyncState().pending.length;
    assert.equal(typeof updatedAt, 'number');
    const s = setDeviceSettings({ lastStoreCheck: 123, reviewAskedVersion: '1.15.0', theme: 'neon' });
    assert.equal(s.lastStoreCheck, 123);
    assert.equal(s.reviewAskedVersion, '1.15.0');
    assert.equal(s.theme, 'oled', 'synchronisierte Einstellung bleibt unverändert');
    assert.equal(doc().updatedAt, updatedAt);
    assert.equal(doc().lastStoreCheck, 123);
    assert.equal(getSyncState().pending.length, pending);
    assert.equal(getSettings().lastStoreCheck, 123);
  } finally {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    invalidateCache();
    resetAll();
  }
});
