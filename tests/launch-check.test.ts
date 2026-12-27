// Ladebildschirm beim Öffnen (src/core/launch-check.ts): Rückkehr erst nach langer Pause, Entscheidung, Frist,
// Download mit „Überspringen“, App-Store-Frage, Route über den Neustart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHECK_BUDGET_MS, RESUME_CHECK_AFTER_MS, ROUTE_MAX_AGE_MS, ROUND_ROUTES, SKIP_AFTER_MS,
  isRoundRunning, progressPercent, resumeCheckDue, routeRecord, routeToRestore, runLaunch,
  type LaunchDeps, type Probe, type UpdateOffer,
} from '../src/core/launch-check.ts';

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 13, 9);

test('Konstanten: kurz und schnell (Frist 1,5 s, Überspringen ab 6 s, Rückkehr ab 30 min)', () => {
  assert.equal(CHECK_BUDGET_MS, 1_500);
  assert.equal(SKIP_AFTER_MS, 6_000);
  assert.equal(RESUME_CHECK_AFTER_MS, 30 * MIN);
  assert.equal(ROUTE_MAX_AGE_MS, 60_000);
});

test('isRoundRunning: Runden-Routen samt Unterpfad bzw. Query, Mini-Case und Live-Rennen; sonst nicht', () => {
  assert.ok(ROUND_ROUTES.includes('train') && ROUND_ROUTES.includes('spiel') && ROUND_ROUTES.includes('einstufung'));
  for (const h of [
    '#/train/mult?n=10', '#/train', '#/parallel', '#/chain', '#/custom', '#/custom?k=mul', '#/fokus?spiel=x', '#/workout',
    '#/sprint', '#/spiel/span', '#/einstufung', '#/challenge/abc', '#/case/hotel', '#/case/random', '#/rennen/abc123/live',
  ]) {
    assert.equal(isRoundRunning(h), true, h);
  }
  for (const h of [
    '', '#', '#/', '#/lernen', '#/profil', '#/fortschritt', '#/lernen/mult.2x1', '#/trainer', '#/chainsaw', '#train',
    '#/case', '#/spiele', '#/spiele/rechnen', '#/rennen', '#/rennen/abc123', '#/wettbewerbe',
  ]) {
    assert.equal(isRoundRunning(h), false, h);
  }
});

test('resumeCheckDue: erst nach 30 min im Hintergrund, nie in Runde, Dialog oder Eingabe', () => {
  const base = { hiddenAt: T0, now: T0 + 30 * MIN, hash: '#/', dialogOpen: false, typing: false };
  assert.equal(resumeCheckDue(base), true);
  assert.equal(resumeCheckDue({ ...base, now: T0 + 15_000 }), false, 'nach 15 s: nichts');
  assert.equal(resumeCheckDue({ ...base, now: T0 + 30 * MIN - 1 }), false);
  assert.equal(resumeCheckDue({ ...base, now: T0 + 8 * 60 * MIN }), true);
  assert.equal(resumeCheckDue({ ...base, hiddenAt: null }), false, 'nie im Hintergrund');
  assert.equal(resumeCheckDue({ ...base, hash: '#/train/mult' }), false);
  assert.equal(resumeCheckDue({ ...base, dialogOpen: true }), false);
  assert.equal(resumeCheckDue({ ...base, typing: true }), false);
  assert.equal(resumeCheckDue({ ...base, now: T0 - MIN }), true, 'zurückgestellte Uhr: Pause unbekannt');
});

test('Route: höchstens 60 s alt, nur App-Routen, Unsinn ergibt null', () => {
  const rec = routeRecord('#/duell?d=abc', T0);
  assert.equal(routeToRestore(rec, T0 + 5_000), '#/duell?d=abc');
  assert.equal(routeToRestore(rec, T0 + ROUTE_MAX_AGE_MS), '#/duell?d=abc');
  assert.equal(routeToRestore(rec, T0 + ROUTE_MAX_AGE_MS + 1), null, 'zu alt');
  assert.equal(routeToRestore(rec, T0 - 1), null, 'aus der Zukunft');
  for (const raw of [null, '', 'kein json', '5', 'null', '{"hash":"#/x"}', '{"hash":"https://evil.test/#/","at":1}', '{"hash":"#/a b","at":1}']) {
    assert.equal(routeToRestore(raw, T0), null, String(raw));
  }
  assert.equal(routeToRestore(routeRecord('#/', T0), T0), '#/');
});

test('progressPercent: ganze Prozent, begrenzt, ohne Dateien 0', () => {
  assert.equal(progressPercent(0, 10), 0);
  assert.equal(progressPercent(3, 10), 30);
  assert.equal(progressPercent(2, 3), 66);
  assert.equal(progressPercent(10, 10), 100);
  assert.equal(progressPercent(12, 10), 100);
  assert.equal(progressPercent(1, 0), 0);
  assert.equal(progressPercent(Number.NaN, 10), 0);
});

/* ---------- runLaunch mit künstlicher Uhr ---------- */

const flush = (): Promise<void> => new Promise((r) => setImmediate(r));

interface Clock { wait(ms: number): Promise<void>; tick(ms: number): Promise<void> }

function clock(): Clock {
  let now = 0;
  const timers: Array<{ at: number; fire: () => void }> = [];
  return {
    wait: (ms) => new Promise<void>((fire) => { timers.push({ at: now + ms, fire }); }),
    async tick(ms) {
      const end = now + ms;
      for (;;) {
        await flush();
        timers.sort((a, b) => a.at - b.at);
        const next = timers[0];
        if (!next || next.at > end) break;
        timers.shift();
        now = next.at;
        next.fire();
      }
      now = end;
      await flush();
    },
  };
}

/** Steuerbarer Download: Fortschritt melden, fertig oder fehlgeschlagen. */
interface Download { offer: UpdateOffer; step(done: number, total: number): void; finish(): void; fail(): void; started: boolean }

function download(version: string | null = '2.8.0'): Download {
  let report: ((d: number, t: number) => void) | null = null;
  let ok: (() => void) | null = null;
  let ko: ((e: Error) => void) | null = null;
  const d: Download = {
    started: false,
    offer: {
      version,
      download: (onProgress) => {
        d.started = true;
        report = onProgress;
        return new Promise<void>((resolve, reject) => { ok = resolve; ko = reject; });
      },
    },
    step: (done, total) => { report?.(done, total); },
    finish: () => { ok?.(); },
    fail: () => { ko?.(new Error('Hash passt nicht')); },
  };
  return d;
}

interface Harness {
  deps: LaunchDeps;
  log: string[];
  clock: Clock;
  skip(): void;
  answer(yes: boolean): void;
}

function harness(o: {
  skip?: boolean; online?: boolean; staged?: boolean; probe?: Promise<Probe>; store?: Promise<string | null>;
  apply?: boolean; valid?: () => boolean;
} = {}): Harness {
  const log: string[] = [];
  const c = clock();
  let onSkip: (() => void) | null = null;
  let onAnswer: ((yes: boolean) => void) | null = null;
  const deps: LaunchDeps = {
    skip: o.skip ?? false,
    online: () => o.online ?? true,
    staged: () => { log.push('staged?'); return Promise.resolve(o.staged ?? false); },
    probe: () => { log.push('probe'); return o.probe ?? Promise.resolve({ kind: 'none' }); },
    storeQuestion: () => { log.push('store?'); return o.store ?? Promise.resolve(null); },
    apply: () => { log.push('apply'); return Promise.resolve(o.apply ?? true); },
    openStore: () => { log.push('openStore'); },
    valid: o.valid ?? (() => true),
    wait: c.wait,
    ui: {
      show: () => { log.push('show'); },
      loading: (v) => { log.push(`loading ${v ?? '-'}`); },
      progress: (d, t) => { log.push(`progress ${d}/${t}`); },
      offerSkip: (fn) => { onSkip = fn; log.push('offerSkip'); },
      applying: () => { log.push('applying'); },
      askStore: (v) => { log.push(`ask ${v}`); return new Promise<boolean>((r) => { onAnswer = r; }); },
    },
  };
  return {
    deps, log, clock: c,
    skip: () => { assert.ok(onSkip, 'kein „Überspringen“'); onSkip(); },
    answer: (yes) => { assert.ok(onAnswer, 'keine Frage'); onAnswer(yes); },
  };
}

const never = <T>(): Promise<T> => new Promise<T>(() => undefined);

test('Ohne Prüfung (Probelauf, Screenshot-Tests, Store-Video): nichts fragen, nichts zeigen', async () => {
  const h = harness({ skip: true, staged: true });
  assert.equal(await runLaunch(h.deps), 'skip');
  assert.deepEqual(h.log, []);
});

test('Fertig bereit: sofort anwenden, ohne Netz und ohne Download', async () => {
  const h = harness({ staged: true, online: false });
  assert.equal(await runLaunch(h.deps), 'updated');
  assert.deepEqual(h.log, ['staged?', 'show', 'applying', 'apply']);
});

test('Fertig bereit, aber nicht mehr passend (kein Neustart): weiter mit der Prüfung', async () => {
  const h = harness({ staged: true, apply: false });
  assert.equal(await runLaunch(h.deps), 'none');
  assert.deepEqual(h.log, ['staged?', 'show', 'applying', 'apply', 'probe', 'store?']);
});

test('Offline: App öffnet sofort, kein Netzversuch', async () => {
  const h = harness({ online: false });
  assert.equal(await runLaunch(h.deps), 'offline');
  assert.deepEqual(h.log, ['staged?']);
});

test('Nichts Neues: öffnen, ohne etwas zu zeigen; Prüfung und App Store laufen parallel', async () => {
  const h = harness();
  assert.equal(await runLaunch(h.deps), 'none');
  assert.deepEqual(h.log, ['staged?', 'probe', 'store?']);
});

test('Frist: hängt die Prüfung, öffnet die App nach 1,5 s', async () => {
  const h = harness({ probe: never(), store: never() });
  let out: string | null = null;
  void runLaunch(h.deps).then((r) => { out = r; });
  await h.clock.tick(CHECK_BUDGET_MS - 1);
  assert.equal(out, null);
  await h.clock.tick(1);
  assert.equal(out, 'timeout');
  assert.deepEqual(h.log, ['staged?', 'probe', 'store?']);
});

test('Fehler in der Prüfung gilt als „nichts Neues“', async () => {
  const h = harness({ probe: Promise.reject(new Error('kaputt')), store: Promise.reject(new Error('kaputt')) });
  assert.equal(await runLaunch(h.deps), 'none');
});

test('Update: laden mit Fortschritt, dann Neustart in die neue Version', async () => {
  const d = download('2.8.0');
  const h = harness({ probe: Promise.resolve({ kind: 'offer', offer: d.offer }) });
  let out: string | null = null;
  void runLaunch(h.deps).then((r) => { out = r; });
  await h.clock.tick(0);
  assert.ok(d.started);
  d.step(1, 4);
  d.step(4, 4);
  d.finish();
  await h.clock.tick(0);
  assert.equal(out, 'updated');
  assert.deepEqual(h.log, ['staged?', 'probe', 'store?', 'show', 'loading 2.8.0', 'progress 1/4', 'progress 4/4', 'applying', 'apply']);
});

test('Update ohne bekannte Version (Website): Titel ohne Version', async () => {
  const d = download(null);
  const h = harness({ probe: Promise.resolve({ kind: 'offer', offer: d.offer }) });
  const p = runLaunch(h.deps);
  await h.clock.tick(0);
  d.finish();
  assert.equal(await p, 'updated');
  assert.ok(h.log.includes('loading -'));
});

test('Langsamer Download: „Überspringen“ erst nach 6 s; danach öffnet die App, der Download läuft weiter', async () => {
  const d = download();
  const h = harness({ probe: Promise.resolve({ kind: 'offer', offer: d.offer }) });
  let out: string | null = null;
  void runLaunch(h.deps).then((r) => { out = r; });
  await h.clock.tick(SKIP_AFTER_MS - 1);
  assert.equal(h.log.includes('offerSkip'), false);
  await h.clock.tick(1);
  assert.equal(h.log.includes('offerSkip'), true);
  h.skip();
  await h.clock.tick(0);
  assert.equal(out, 'skipped');
  const before = h.log.length;
  d.step(3, 4); // läuft im Hintergrund weiter, ohne Anzeige
  d.finish();
  await h.clock.tick(0);
  assert.equal(h.log.length, before, 'kein Fortschritt und kein Neustart mehr');
});

test('Schneller Download: kein „Überspringen“ mehr nach dem Ende', async () => {
  const d = download();
  const h = harness({ probe: Promise.resolve({ kind: 'offer', offer: d.offer }) });
  const p = runLaunch(h.deps);
  await h.clock.tick(0);
  d.finish();
  assert.equal(await p, 'updated');
  await h.clock.tick(SKIP_AFTER_MS);
  assert.equal(h.log.includes('offerSkip'), false);
});

test('Download fehlgeschlagen: App öffnet mit der laufenden Version', async () => {
  const d = download();
  const h = harness({ probe: Promise.resolve({ kind: 'offer', offer: d.offer }) });
  const p = runLaunch(h.deps);
  await h.clock.tick(0);
  d.fail();
  assert.equal(await p, 'failed');
  assert.equal(h.log.includes('apply'), false);
});

test('Not-Aus reset aus der Prüfung: ohne Download anwenden', async () => {
  const h = harness({ probe: Promise.resolve({ kind: 'staged' }) });
  assert.equal(await runLaunch(h.deps), 'updated');
  assert.deepEqual(h.log, ['staged?', 'probe', 'store?', 'show', 'applying', 'apply']);
});

test('App Store neuer: fragen; „Aktualisieren“ öffnet den Store, „Später“ nicht', async () => {
  for (const yes of [true, false]) {
    const h = harness({ store: Promise.resolve('2.9.0') });
    const p = runLaunch(h.deps);
    await h.clock.tick(0);
    h.answer(yes);
    assert.equal(await p, 'store');
    assert.deepEqual(h.log, ['staged?', 'probe', 'store?', 'show', 'ask 2.9.0', ...(yes ? ['openStore'] : [])]);
  }
});

test('Live-Update geht vor: dann keine App-Store-Frage', async () => {
  const d = download();
  const h = harness({ probe: Promise.resolve({ kind: 'offer', offer: d.offer }), store: Promise.resolve('2.9.0') });
  const p = runLaunch(h.deps);
  await h.clock.tick(0);
  d.finish();
  assert.equal(await p, 'updated');
  assert.equal(h.log.some((l) => l.startsWith('ask')), false);
});

test('App-Store-Abfrage hängt: Frist gilt auch für sie', async () => {
  const h = harness({ store: never() });
  let out: string | null = null;
  void runLaunch(h.deps).then((r) => { out = r; });
  await h.clock.tick(CHECK_BUDGET_MS);
  assert.equal(out, 'none');
});

test('Rückkehr: Beginnt während der Prüfung eine Runde, wird das Ergebnis verworfen', async () => {
  const d = download();
  let valid = true;
  const h = harness({ probe: Promise.resolve({ kind: 'offer', offer: d.offer }), valid: () => valid });
  valid = false;
  assert.equal(await runLaunch(h.deps), 'none');
  assert.equal(d.started, false);
  assert.equal(h.log.includes('show'), false);
});
