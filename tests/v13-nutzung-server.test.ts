// v13 M: POST /api/n – Prüfung, Idempotenz, Weitergabe an Umami (Fake-fetch, Fake-waitUntil).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleNutzung } from '../server/nutzung.ts';
import type { NutzungEnv } from '../server/nutzung.ts';

const ENV: NutzungEnv = { UMAMI_URL: 'https://umami.example.test/', UMAMI_WEBSITE_ID: 'site-123' };
const NOW = Date.parse('2026-12-03T09:41:00Z');
let counter = 0;
const newB = (): string => `batch-${String(++counter).padStart(10, '0')}`;
const ev = (over: Record<string, unknown> = {}) => ({ n: 'tap', u: '/heute', d: { id: 'home.hero', p: 'web', v: '2.5.0', l: 'de' }, ts: NOW - 1000, ...over });

interface Call { url: string; headers: Record<string, string>; body: { type: string; payload: Record<string, unknown> } }

function rig(fetchImpl?: typeof fetch) {
  const calls: Call[] = [];
  const jobs: Promise<unknown>[] = [];
  const fakeFetch: typeof fetch = fetchImpl ?? (async (url, init) => {
    calls.push({ url: String(url), headers: init?.headers as Record<string, string>, body: JSON.parse(String(init?.body)) });
    return new Response('{}', { status: 200 });
  });
  const deps = { fetchImpl: fakeFetch, waitUntil: (p: Promise<unknown>) => { jobs.push(p); }, now: () => NOW, timeoutMs: 30 };
  return { calls, jobs, deps, settle: () => Promise.all(jobs) };
}

let ipN = 0;
function req(body: unknown, o: { origin?: string | null; ip?: string; method?: string; raw?: string } = {}): Request {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json', 'User-Agent': 'TestAgent/1.0', 'CF-Connecting-IP': o.ip ?? `203.0.113.${++ipN % 250}`,
  };
  const origin = o.origin === undefined ? 'https://mental.example.test' : o.origin;
  if (origin) headers['Origin'] = origin;
  return new Request('https://mental.example.test/api/n', {
    method: o.method ?? 'POST', headers, body: o.method === 'GET' ? undefined : (o.raw ?? JSON.stringify(body)),
  });
}
const code = async (r: Response): Promise<string | undefined> => ((await r.json()) as { error?: { code?: string } }).error?.code;

test('gültiges Bündel: 204 sofort, Weitergabe im Hintergrund mit UA, X-Client-IP und Website-ID', async () => {
  const r = rig();
  const res = await handleNutzung(req({ b: newB(), e: [ev(), ev({ n: 'page', d: { p: 'web', v: '2.5.0', l: 'en' }, u: '/lernen' })] }, { ip: '198.51.100.7' }), ENV, r.deps);
  assert.equal(res.status, 204);
  assert.equal(r.jobs.length, 1, 'waitUntil benutzt');
  await r.settle();
  assert.equal(r.calls.length, 2);
  const c0 = r.calls[0];
  assert.equal(c0?.url, 'https://umami.example.test/api/send');
  assert.equal(c0?.headers['User-Agent'], 'TestAgent/1.0');
  assert.equal(c0?.headers['X-Client-IP'], '198.51.100.7');
  assert.equal(c0?.body.type, 'event');
  assert.equal(c0?.body.payload['website'], 'site-123');
  assert.equal(c0?.body.payload['hostname'], 'mental.example.test');
  assert.equal(c0?.body.payload['name'], 'tap');
  assert.equal(c0?.body.payload['url'], '/heute');
  assert.equal(c0?.body.payload['language'], 'de');
  assert.deepEqual(c0?.body.payload['data'], { id: 'home.hero', p: 'web', v: '2.5.0', l: 'de' });
  assert.equal(c0?.body.payload['timestamp'], Math.floor((NOW - 1000) / 1000));
  const c1 = r.calls[1];
  assert.equal(c1?.body.payload['name'], undefined, 'Seitenaufruf ohne Namen');
  assert.equal(c1?.body.payload['url'], '/lernen');
  assert.equal(c1?.body.payload['language'], 'en');
});

test('alte oder zukünftige Zeitstempel werden nicht übernommen', async () => {
  const r = rig();
  await handleNutzung(req({ b: newB(), e: [ev({ ts: NOW - 8 * 86_400_000 }), ev({ ts: NOW + 60_000 })] }), ENV, r.deps);
  await r.settle();
  assert.equal(r.calls.length, 2);
  for (const c of r.calls) assert.equal(c.body.payload['timestamp'], undefined);
});

test('doppelte Bündel-Id: 204 ohne erneutes Senden', async () => {
  const r = rig();
  const body = { b: newB(), e: [ev()] };
  assert.equal((await handleNutzung(req(body), ENV, r.deps)).status, 204);
  assert.equal((await handleNutzung(req(body), ENV, r.deps)).status, 204);
  await r.settle();
  assert.equal(r.calls.length, 1);
});

test('Schema-Ablehnungen: 400 invalid', async () => {
  const r = rig();
  const bad: unknown[] = [
    { e: [ev()] }, { b: 'zukurz', e: [ev()] }, { b: newB(), e: [] }, { b: newB(), e: Array.from({ length: 26 }, () => ev()) },
    { b: newB(), e: [ev({ n: 'geheim' })] }, { b: newB(), e: [ev({ d: { id: 'home.hero', p: 'web', v: '1', l: 'de', name: 'Anna' } })] },
    { b: newB(), e: [ev({ u: '/rennen/ABCD1234/live' })] }, { b: newB(), e: [ev({ d: { id: 'home.nope', p: 'web', v: '1', l: 'de' } })] },
    [], 'text', null,
  ];
  for (const b of bad) {
    const res = await handleNutzung(req(b), ENV, r.deps);
    assert.equal(res.status, 400, JSON.stringify(b).slice(0, 60));
    assert.equal(await code(res), 'invalid');
  }
  const broken = await handleNutzung(req(null, { raw: '{nicht json' }), ENV, r.deps);
  assert.equal(broken.status, 400);
  await r.settle();
  assert.equal(r.calls.length, 0);
});

test('zu großer Body: 413 too_large', async () => {
  const r = rig();
  const res = await handleNutzung(req(null, { raw: JSON.stringify({ b: newB(), e: [ev({ pad: 'x'.repeat(20_000) })] }) }), ENV, r.deps);
  assert.equal(res.status, 413);
  assert.equal(await code(res), 'too_large');
});

test('fremde Herkunft und falsche Methode', async () => {
  const r = rig();
  const body = { b: newB(), e: [ev()] };
  assert.equal((await handleNutzung(req(body, { origin: 'https://evil.example.test' }), ENV, r.deps)).status, 400);
  assert.equal((await handleNutzung(req(body, { origin: null }), ENV, r.deps)).status, 400);
  assert.equal((await handleNutzung(req(body, { origin: 'capacitor://localhost' }), ENV, r.deps)).status, 204, 'native App');
  assert.equal((await handleNutzung(req(body, { method: 'GET' }), ENV, r.deps)).status, 405);
});

test('Drosselung: 30 Bündel/min je IP, danach 429 rate_limited', async () => {
  const r = rig();
  const ip = '192.0.2.99';
  for (let i = 0; i < 30; i++) assert.equal((await handleNutzung(req({ b: newB(), e: [ev()] }, { ip }), ENV, r.deps)).status, 204);
  const res = await handleNutzung(req({ b: newB(), e: [ev()] }, { ip }), ENV, r.deps);
  assert.equal(res.status, 429);
  assert.equal(await code(res), 'rate_limited');
  assert.equal((await handleNutzung(req({ b: newB(), e: [ev()] }, { ip: '192.0.2.100' }), ENV, r.deps)).status, 204, 'andere IP');
});

test('fehlende Konfiguration: 503 unavailable, nichts wird gesendet', async () => {
  const r = rig();
  const body = { b: newB(), e: [ev()] };
  const envs: NutzungEnv[] = [{}, { UMAMI_URL: 'https://u.example.test' }, { UMAMI_WEBSITE_ID: 'x' }, { UMAMI_URL: 'ftp://x', UMAMI_WEBSITE_ID: 'x' }, { UMAMI_URL: 'kein url', UMAMI_WEBSITE_ID: 'x' }];
  const orig = console.error;
  console.error = () => {};
  try {
    for (const env of envs) {
      const res = await handleNutzung(req(body), env, r.deps);
      assert.equal(res.status, 503);
      assert.equal(await code(res), 'unavailable');
    }
  } finally {
    console.error = orig;
  }
  assert.equal(r.jobs.length, 0);
});

test('Umami nicht erreichbar, Fehlerstatus oder Zeitüberschreitung: trotzdem 204, nur Code im Log', async () => {
  const logs: string[] = [];
  const orig = console.error;
  console.error = (...a: unknown[]) => { logs.push(a.join(' ')); };
  try {
    const hang: typeof fetch = (_url, init) => new Promise((_res, rej) => {
      init?.signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    });
    const down: typeof fetch = async () => { throw new TypeError('fetch failed https://umami.example.test'); };
    const five: typeof fetch = async () => new Response('x', { status: 502 });
    for (const impl of [hang, down, five]) {
      const r = rig(impl);
      const res = await handleNutzung(req({ b: newB(), e: [ev()] }), ENV, r.deps);
      assert.equal(res.status, 204);
      await r.settle();
    }
  } finally {
    console.error = orig;
  }
  assert.equal(logs.length, 3);
  assert.ok(logs.every((l) => !l.includes('umami.example.test')), 'Adresse nie im Log');
});

test('ohne waitUntil läuft die Weitergabe trotzdem (Node)', async () => {
  const calls: string[] = [];
  const res = await handleNutzung(req({ b: newB(), e: [ev()] }), ENV, {
    fetchImpl: (async (url) => { calls.push(String(url)); return new Response('{}'); }) as typeof fetch, now: () => NOW,
  });
  assert.equal(res.status, 204);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(calls.length, 1);
});
