import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryAdapter, Repository, SyncEngine, compareMeta, sumByKey } from '../src/vendor/storage.ts';
import { APP_SYNC_SCHEMA, DEVICE_LOCAL_SETTINGS, prefsTime, settingsChange, stripDeviceLocal } from '../src/data/sync-schema.ts';
import { createMeta } from '../src/data/meta.ts';
import type { PullPage, RemoteDoc, RemoteSyncProvider, SyncRecord } from '../src/types.ts';

type Obj = Record<string, unknown>;
const doc = (name: string): { merge: (l: Obj, r: Obj, c: { localUpdatedAt: number | null; remoteUpdatedAt: number }) => Obj } => {
  const d = APP_SYNC_SCHEMA.docs.find((x) => x.name === name);
  if (!d) throw new Error(name);
  return d;
};
const ctx = { localUpdatedAt: 0, remoteUpdatedAt: 0 };

test('Schema: Collections mit Limits, profile nicht enthalten', () => {
  assert.deepEqual(APP_SYNC_SCHEMA.collections, [{ name: 'results', limit: 5000 }, { name: 'sessions', limit: 500 }]);
  assert.ok(!APP_SYNC_SCHEMA.docs.some((d) => d.name === 'profile'));
  assert.equal(APP_SYNC_SCHEMA.docs.find((d) => d.name === 'activity')?.perDevice, true);
});

test('settings: LWW, geräte-lokale Schlüssel bleiben, updatedAt des Gewinners', () => {
  const m = doc('settings').merge;
  const local = { sessionLength: 10, keypad: 'phone', lastSeenVersion: '1.0', updatedAt: 100 };
  const remoteNew = { sessionLength: 30, theme: 'neon', keypad: 'desk', updatedAt: 200 };
  const r1 = m(local, remoteNew, ctx);
  assert.deepEqual(r1, { sessionLength: 30, theme: 'neon', keypad: 'phone', lastSeenVersion: '1.0', updatedAt: 200 });
  const r2 = m(local, { ...remoteNew, updatedAt: 50 }, ctx);
  assert.equal(r2.sessionLength, 10);
  assert.equal(r2.updatedAt, 100);
  assert.equal(m(local, { ...remoteNew, updatedAt: 100 }, ctx).sessionLength, 30); // Gleichstand → Server-Stand (konvergiert)
  assert.ok(!('keypad' in m({ a: 1, updatedAt: 1 }, { a: 2, keypad: 'x', updatedAt: 2 }, ctx)));
  assert.deepEqual(stripDeviceLocal(local), { sessionLength: 10, updatedAt: 100 });
  const spec = APP_SYNC_SCHEMA.docs.find((d) => d.name === 'settings');
  assert.deepEqual(spec?.toRemote?.(local), { sessionLength: 10, updatedAt: 100 });
  assert.equal(spec?.updatedAt?.(local), 100);
  assert.equal(spec?.updatedAt?.({}), null);
  assert.deepEqual([...DEVICE_LOCAL_SETTINGS], [
    'keypad', 'keypadSide', 'lastSeenVersion',
    'lastStoreCheck', 'updateNotifiedVersion', 'updateNotifiedAt', 'reviewAskedVersion', 'reviewAskedAt',
    'onboardingDone', 'usageStats', 'usageAsked', 'usageAskedAt',
  ]);
});

test('dailyResults: mehr Punkte gewinnt, bei Gleichstand früherer ts', () => {
  const m = doc('dailyResults').merge;
  const a = { n: 1, correct: 1, points: 10, timeMs: 1, ts: 5 };
  const b = { n: 2, correct: 2, points: 20, timeMs: 1, ts: 9 };
  assert.deepEqual(m({ d1: a }, { d1: b }, ctx), { d1: b });
  assert.deepEqual(m({ d1: b }, { d1: a }, ctx), { d1: b });
  const c = { ...a, ts: 2 };
  assert.deepEqual(m({ d1: a }, { d1: c }, ctx), { d1: c });
  assert.deepEqual(m({ d1: c }, { d1: a }, ctx), { d1: c });
  assert.deepEqual(m({ d1: a }, { d2: b }, ctx), { d1: a, d2: b });
  assert.deepEqual(m({ d1: a }, { d1: 'kaputt' }, ctx), { d1: a });
});

test('parallel: Maximum, nextStart lokal', () => {
  const m = doc('parallel').merge;
  const l = { nextStart: 3, bestChains: 2, bestCorrectStreak: 5, rounds: 7 };
  const r = { nextStart: 4, bestChains: 4, bestCorrectStreak: 1, rounds: 9 };
  assert.deepEqual(m(l, r, ctx), { nextStart: 3, bestChains: 4, bestCorrectStreak: 5, rounds: 9 });
  assert.deepEqual(m({}, {}, ctx), { bestChains: 0, bestCorrectStreak: 0, rounds: 0, nextStart: 2 });
});

test('chainBest, activity, reviews', () => {
  assert.deepEqual(doc('chainBest').merge({ 1: 5, 2: 3 }, { 2: 8, 3: 1 }, ctx), { 1: 5, 2: 8, 3: 1 });
  assert.deepEqual(doc('activity').merge({ a: 1, b: 9 }, { a: 4 }, ctx), { a: 4, b: 9 });
  const l = { 'pct.of': { box: 1, dueAt: 1, lastTs: 10 }, x: { box: 1, dueAt: 1, lastTs: 5 } };
  const r = { 'pct.of': { box: 2, dueAt: 2, lastTs: 20 } };
  assert.deepEqual(doc('reviews').merge(l, r, ctx), { 'pct.of': r['pct.of'], x: l.x });
});

// ---------- Ende-zu-Ende: zwei Geräte + Fake-Server ----------
class FakeServer {
  counter = 0;
  recs = new Map<string, { rec: SyncRecord; seq: number }>();
  docs = new Map<string, { doc: RemoteDoc; seq: number }>();
  pushedDocs: string[] = [];
  provider(): RemoteSyncProvider {
    return {
      name: 'fake',
      upsertRecords: (c, items) => {
        for (const it of items) {
          const key = `${c}/${it.id}`;
          const cur = this.recs.get(key);
          if (!cur || compareMeta(it, cur.rec) > 0) this.recs.set(key, { rec: it, seq: ++this.counter });
        }
        return Promise.resolve();
      },
      upsertDocs: (docs) => {
        for (const d of docs) {
          this.pushedDocs.push(d.name);
          const cur = this.docs.get(d.name);
          if (!cur || d.updatedAt > cur.doc.updatedAt || (d.updatedAt === cur.doc.updatedAt && d.deviceId >= cur.doc.deviceId)) {
            this.docs.set(d.name, { doc: d, seq: ++this.counter });
          }
        }
        return Promise.resolve();
      },
      pull: (cursor) => {
        const from = cursor === null ? 0 : Number(cursor);
        const records: PullPage['records'] = [];
        for (const [key, v] of this.recs) if (v.seq > from) records.push({ collection: key.split('/')[0] ?? '', item: v.rec });
        const docs = [...this.docs.values()].filter((v) => v.seq > from).map((v) => v.doc);
        return Promise.resolve({ records, docs, cursor: String(this.counter), hasMore: false });
      },
      deleteAll: () => Promise.resolve(),
    };
  }
}

interface Device { repo: Repository; engine: SyncEngine; id: string }
function device(id: string, server: FakeServer, clock: { t: number }): Device {
  const repo = new Repository(new MemoryAdapter(), { now: () => clock.t });
  repo.adapter.set('deviceId', id);
  const engine = new SyncEngine(repo, { schema: APP_SYNC_SCHEMA, deviceId: () => id, now: () => clock.t });
  engine.setProvider(server.provider());
  return { repo, engine, id };
}
const activityView = (d: Device): Record<string, number> => {
  const remote = d.repo.getDoc<Record<string, Record<string, number>>>('activityRemote') ?? {};
  return sumByKey(d.repo.getDoc('activity'), ...Object.values(remote));
};

test('Zwei Geräte konvergieren (Versuche, Runden, Einstellungen, Aktivität); Profil wird nie hochgeladen', async () => {
  const server = new FakeServer();
  const clock = { t: 1000 };
  const a = device('dev-a', server, clock);
  const b = device('dev-b', server, clock);

  const attempt = (dev: Device, id: string): SyncRecord => ({
    ...createMeta(clock.t, dev.id, id), ts: clock.t, sessionId: 's1', mode: 'all', category: 'pct', subtype: 'pct.of',
    prompt: '', unit: '', expected: 1, given: 1, correct: true, errorType: null, timeMs: 1, targetMs: 2, weight: 1, points: 10,
  });
  a.repo.upsert('results', attempt(a, 'r-a'));
  b.repo.upsert('results', attempt(b, 'r-b'));
  a.repo.upsert('sessions', { ...createMeta(clock.t, 'dev-a', 's-a'), ts: 1, mode: 'all', n: 1, correct: 1, points: 1, avgTimeMs: 1 });
  a.repo.putDoc('profile', { ...createMeta(clock.t, 'dev-a'), displayName: 'Geheim', cloudUserId: null, schemaVersion: 3 });
  a.repo.putDoc('settings', { sessionLength: 10, keypad: 'phone', updatedAt: 1000 });
  clock.t = 2000;
  b.repo.putDoc('settings', { sessionLength: 40, keypad: 'desk', updatedAt: 2000 });
  a.repo.putDoc('activity', { '2026-06-10': 1000 });
  b.repo.putDoc('activity', { '2026-06-10': 500, '2026-06-11': 200 });

  for (let i = 0; i < 3; i++) {
    clock.t += 10;
    await a.engine.syncNow();
    await b.engine.syncNow();
  }

  for (const d of [a, b]) {
    assert.deepEqual(d.repo.list<SyncRecord>('results').map((x) => x.id).sort(), ['r-a', 'r-b']);
    assert.deepEqual(d.repo.list<SyncRecord>('sessions').map((x) => x.id), ['s-a']);
    assert.equal(d.repo.getDoc<Obj>('settings')?.sessionLength, 40);
    assert.deepEqual(activityView(d), { '2026-06-10': 1500, '2026-06-11': 200 });
  }
  // Geräte-lokale Einstellungen bleiben pro Gerät
  assert.equal(a.repo.getDoc<Obj>('settings')?.keypad, 'phone');
  assert.equal(b.repo.getDoc<Obj>('settings')?.keypad, 'desk');
  assert.ok(!('keypad' in (server.docs.get('settings')?.doc.data ?? {})));
  // Eigene Aktivität unverändert, fremde im activityRemote
  assert.deepEqual(a.repo.getDoc('activity'), { '2026-06-10': 1000 });
  assert.deepEqual(a.repo.getDoc('activityRemote'), { 'dev-b': { '2026-06-10': 500, '2026-06-11': 200 } });
  // Profil nie auf dem Server
  assert.ok(!server.pushedDocs.includes('profile'));
  assert.ok(![...server.docs.keys()].some((n) => n.startsWith('profile')));
  assert.equal(a.engine.pendingCount(), 0);
  assert.equal(b.engine.pendingCount(), 0);
});

// ---------- Fortschritt in den Einstellungen (Fokus, Spiele, XP, …) geht beim Sync nicht verloren ----------

test('settings: Fortschritt pro Feld zusammengeführt, auch wenn das andere Dokument neuer ist', () => {
  const m = doc('settings').merge;
  const local = {
    theme: 'night', updatedAt: 100,
    focusLevels: { grid: { level: 7, top: 8, rounds: 30 }, rings: { level: 2, top: 2, rounds: 3 } },
    gameLevels: { sprint: { level: 4, top: 5, rounds: 12, best: 9 } },
    focusChimp: { best: 11, rounds: 4 },
    xp: { earned: 900, seen: 900, bonus: 50, spent: 0 },
    purchases: { 'theme:neon': 50 }, cards: { 'pct.of': 40 }, badges: { streak: { tier: 2, ts: 70 } },
    freezesBought: [10, 30], streakRepairs: ['2026-12-01'], comebackDays: [],
    questLog: { '2026-12-08': { picks: ['a1', 'b2', 'c3'], done: ['a1'] } }, chests: { '2026-12-07': 1 },
    league: { tier: 3, peak: 4, ts: 90 }, placement: { theta: 2, ts: 60 }, lpSeen: 120, celebrated: '2026-12-08',
  };
  const remote = {
    theme: 'paper', updatedAt: 500, // z. B. nach einem Update (lastSeenVersion) auf einem anderen Gerät geschrieben
    focusLevels: { grid: { level: 1, top: 1, rounds: 0 }, fly: { level: 3, top: 3, rounds: 5 } },
    gameLevels: { sprint: { level: 6, top: 6, rounds: 2, best: 4 }, zukunft: { level: 2, top: 2, rounds: 1 } },
    focusChimp: { best: 0, rounds: 0 },
    xp: { earned: 300, seen: 1200, bonus: 10, spent: 20 },
    purchases: { 'theme:neon': 80, 'frame:gold': 90 }, cards: {}, badges: { streak: { tier: 1, ts: 20 }, rounds: { tier: 1, ts: 5 } },
    freezesBought: [30, 99], streakRepairs: [], comebackDays: ['2026-12-05'],
    questLog: { '2026-12-08': { picks: ['a1', 'b2', 'c3'], done: ['b2'] }, '2026-12-09': { picks: ['x', 'y', 'z'], done: [] } },
    chests: { '2026-12-07': 2 },
    league: { tier: 2, peak: 2, ts: 400 }, placement: null, lpSeen: 80, celebrated: '2026-12-01',
  };
  const out = m(local, remote, ctx);
  assert.equal(out.theme, 'paper'); // Vorlieben: LWW, das andere Gerät ist neuer
  assert.deepEqual(out.focusLevels, {
    grid: { level: 7, top: 8, rounds: 30 }, rings: { level: 2, top: 2, rounds: 3 }, fly: { level: 3, top: 3, rounds: 5 },
  });
  assert.deepEqual(out.gameLevels, {
    sprint: { level: 4, top: 6, rounds: 12, best: 9 }, zukunft: { level: 2, top: 2, rounds: 1 }, // unbekanntes Spiel bleibt
  });
  assert.deepEqual(out.focusChimp, { best: 11, rounds: 4 });
  assert.deepEqual(out.xp, { earned: 900, seen: 1200, bonus: 50, spent: 20 });
  assert.deepEqual(out.purchases, { 'theme:neon': 50, 'frame:gold': 90 });
  assert.deepEqual(out.cards, { 'pct.of': 40 });
  assert.deepEqual(out.badges, { streak: { tier: 2, ts: 70 }, rounds: { tier: 1, ts: 5 } });
  assert.deepEqual(out.freezesBought, [10, 30, 99]);
  assert.deepEqual(out.streakRepairs, ['2026-12-01']);
  assert.deepEqual(out.comebackDays, ['2026-12-05']);
  assert.deepEqual(out.questLog, {
    '2026-12-08': { picks: ['a1', 'b2', 'c3'], done: ['a1', 'b2'] }, '2026-12-09': { picks: ['x', 'y', 'z'], done: [] },
  });
  assert.deepEqual(out.chests, { '2026-12-07': 2 });
  assert.deepEqual(out.league, { tier: 2, peak: 4, ts: 400 });
  assert.deepEqual(out.placement, { theta: 2, ts: 60 });
  assert.equal(out.lpSeen, 80); // folgt dem neueren Dokument
  assert.equal(out.celebrated, '2026-12-08');
  // weicht vom Server-Stand ab → neuer als dieser, damit der Upload den LWW-Guard passiert
  assert.equal(out.updatedAt, 501);
  assert.equal(out.prefsDocAt, 501);
  assert.equal(out.prefsAt, 500);
  // kommutativ im Inhalt
  const back = m(remote, local, ctx);
  for (const k of ['focusLevels', 'gameLevels', 'focusChimp', 'xp', 'purchases', 'badges', 'freezesBought', 'questLog', 'league']) {
    assert.deepEqual(back[k], out[k], k);
  }
  // idempotent: dasselbe noch einmal ändert nichts, und die Uhren des Server-Stands bleiben
  assert.deepEqual(m(out, out, ctx), out);
});

test('settings: Vorlieben per prefsAt – gespielter Fortschritt schlägt keine neuere Vorliebe eines anderen Geräts', () => {
  const m = doc('settings').merge;
  // Gerät A hat um 100 das Theme geändert; Gerät B hat um 300 nur gespielt (Fortschritt), Vorlieben zuletzt um 50
  const a = { theme: 'neon', updatedAt: 100, prefsAt: 100, prefsDocAt: 100, focusLevels: {} };
  const b = { theme: 'paper', updatedAt: 300, prefsAt: 50, prefsDocAt: 300, focusLevels: { grid: { level: 2, top: 2, rounds: 1 } } };
  const onB = m(b, a, ctx);
  assert.equal(onB.theme, 'neon');
  assert.deepEqual(onB.focusLevels, b.focusLevels);
  assert.equal(onB.prefsAt, 100);
  assert.equal(onB.updatedAt, 300);
  const onA = m(a, onB, ctx);
  assert.equal(onA.theme, 'neon');
  assert.deepEqual(onA.focusLevels, b.focusLevels);
  assert.equal(onA.updatedAt, 300); // gleich dem Server-Stand → nichts hochzuladen
});

test('prefsTime und settingsChange', () => {
  assert.equal(prefsTime({ updatedAt: 300, prefsAt: 50, prefsDocAt: 300 }), 50);
  assert.equal(prefsTime({ updatedAt: 400, prefsAt: 50, prefsDocAt: 300 }), 400); // ältere App hat danach geschrieben
  assert.equal(prefsTime({ updatedAt: 70 }), 70);
  assert.equal(prefsTime({}), 0);
  assert.equal(settingsChange({ theme: 'a', keypad: 'on' }, { theme: 'a', keypad: 'off', lastSeenVersion: '2.6.1' }), 'none');
  assert.equal(settingsChange({ focusLevels: {} }, { focusLevels: { grid: { level: 2, top: 2, rounds: 1 } } }), 'progress');
  assert.equal(settingsChange({ theme: 'a', xp: { earned: 1 } }, { theme: 'b', xp: { earned: 2 } }), 'prefs');
  assert.equal(settingsChange({ updatedAt: 1 }, { updatedAt: 2 }), 'none');
});

test('Ende-zu-Ende: neues/aktualisiertes Gerät überschreibt Fokus- und Spiel-Level nicht mehr', async () => {
  const server = new FakeServer();
  const clock = { t: 1000 };
  const a = device('dev-a', server, clock);
  const b = device('dev-b', server, clock);
  const grid = { level: 9, top: 9, rounds: 40 };
  const sprint = { level: 5, top: 6, rounds: 20 };
  a.repo.putDoc('settings', {
    theme: 'neon', focusLevels: { grid }, gameLevels: { sprint }, focusChimp: { best: 12, rounds: 3 },
    updatedAt: 1000, prefsAt: 1000, prefsDocAt: 1000,
  });
  await a.engine.syncNow();

  // B: frisch installiert bzw. gerade aktualisiert – Standardwerte, aber jüngeres Dokument (früher: lastSeenVersion,
  // Tagesquests oder ein eigenes Spiel setzten updatedAt) und ein eigenes Fokus-Spiel
  clock.t = 5000;
  b.repo.putDoc('settings', {
    theme: 'system', focusLevels: { fly: { level: 2, top: 2, rounds: 1 } }, gameLevels: {}, focusChimp: { best: 0, rounds: 0 },
    updatedAt: 5000, prefsAt: 0, prefsDocAt: 5000,
  });
  for (let i = 0; i < 4; i++) {
    clock.t += 10;
    await b.engine.syncNow();
    await a.engine.syncNow();
  }
  for (const d of [a, b]) {
    const s = d.repo.getDoc<Obj>('settings') ?? {};
    assert.equal(s.theme, 'neon', d.id);
    assert.deepEqual(s.focusLevels, { grid, fly: { level: 2, top: 2, rounds: 1 } }, d.id);
    assert.deepEqual(s.gameLevels, { sprint }, d.id);
    assert.deepEqual(s.focusChimp, { best: 12, rounds: 3 }, d.id);
    assert.equal(d.engine.pendingCount(), 0, d.id);
  }
  // konvergiert: weitere Runden laden nichts mehr hoch
  const pushes = server.pushedDocs.length;
  for (let i = 0; i < 3; i++) {
    clock.t += 10;
    await a.engine.syncNow();
    await b.engine.syncNow();
  }
  assert.equal(server.pushedDocs.length, pushes);
});

test('Ende-zu-Ende: ältere App-Version überschreibt den Fortschritt – die neue holt ihn zurück', async () => {
  const server = new FakeServer();
  const clock = { t: 1000 };
  const a = device('dev-a', server, clock);
  const grid = { level: 9, top: 9, rounds: 40 };
  a.repo.putDoc('settings', { theme: 'neon', focusLevels: { grid }, updatedAt: 1000, prefsAt: 1000, prefsDocAt: 1000 });
  await a.engine.syncNow();
  // Alte App (reines LWW): übernimmt das Dokument, ändert das Theme und schreibt alten Fortschritt mit neuem updatedAt
  clock.t = 2000;
  await server.provider().upsertDocs([{
    name: 'settings', deviceId: 'dev-old', updatedAt: 2000,
    data: { theme: 'ocean', focusLevels: {}, updatedAt: 2000, prefsAt: 1000, prefsDocAt: 1000 },
  }]);
  clock.t = 3000;
  await a.engine.syncNow();
  const s = a.repo.getDoc<Obj>('settings') ?? {};
  assert.equal(s.theme, 'ocean'); // Vorliebe der alten App zählt (updatedAt ≠ prefsDocAt)
  assert.deepEqual(s.focusLevels, { grid });
  const up = server.docs.get('settings')?.doc;
  assert.deepEqual(up?.data.focusLevels, { grid });
  assert.equal(up?.updatedAt, 2001);
});
