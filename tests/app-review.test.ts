// App-Prüfung vor dem Merge (scripts/app-review.ts, .github/workflows/app-store.yml und app-review-poll.yml): Release-PR → Apple → Merge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ascApi, ascPhase, awaitsApple, CHECK, decide, DELIVER_STEP, formatStatus, githubApi, lastSubmission, laneOf, LIVE_UPDATE_LABEL, parseStatus,
  pollOnce, POLL_WORKFLOW, releaseBody, tagName,
} from '../scripts/app-review.ts';
import type { AscApi, AscVersion, GithubApi, Phase, Pr, StatusInfo } from '../scripts/app-review.ts';
import { RELEASES } from '../src/releases.ts';

const read = (p: string): string => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

/* ---------- Status am PR ---------- */

test('Status: jede Phase übersteht formatStatus → parseStatus, Beschreibung höchstens 140 Zeichen', () => {
  const phases: Phase[] = ['waiting-build', 'draft', 'submitting', 'submitted', 'waiting', 'reviewing', 'approved', 'rejected', 'withdrawn', 'mismatch', 'failed', 'live-update', 'native'];
  for (const phase of phases) {
    for (const s of [{ phase }, { phase, version: '2.6.0' }, { phase, version: '12.10.3', build: 1234 }] as StatusInfo[]) {
      const f = formatStatus(s);
      assert.ok(f.description.length <= 140, f.description);
      assert.deepEqual(parseStatus(f.description), s, f.description);
    }
  }
  assert.equal(formatStatus({ phase: 'submitted', version: '2.6.0', build: 131 }).description, 'Bei Apple eingereicht · 2.6.0 (Build 131)');
  assert.equal(formatStatus({ phase: 'approved' }).state, 'success');
  assert.equal(formatStatus({ phase: 'rejected' }).state, 'failure');
  assert.equal(formatStatus({ phase: 'live-update' }).state, 'success');
  assert.equal(formatStatus({ phase: 'native' }).state, 'failure');
  assert.equal(formatStatus({ phase: 'waiting-build' }).state, 'pending');
  assert.equal(parseStatus('Irgendein anderer Status'), null);
  assert.equal(parseStatus(null), null);
  assert.equal(CHECK, 'Apple-Prüfung');
});

test('laneOf: Label „live-update“ schaltet um, andere Labels ändern nichts, Entwürfe warten', () => {
  const base = { action: 'opened', label: null, labels: [] as string[], draft: false };
  assert.equal(laneOf(base), 'store');
  assert.equal(laneOf({ ...base, action: 'synchronize', labels: [LIVE_UPDATE_LABEL] }), 'live-update');
  assert.equal(laneOf({ ...base, draft: true }), 'draft');
  assert.equal(laneOf({ ...base, action: 'labeled', label: 'doku', labels: ['doku'] }), 'skip');
  assert.equal(laneOf({ ...base, action: 'labeled', label: LIVE_UPDATE_LABEL, labels: [LIVE_UPDATE_LABEL] }), 'live-update');
  assert.equal(laneOf({ ...base, action: 'unlabeled', label: LIVE_UPDATE_LABEL }), 'store', 'Label entfernt: jetzt zu Apple');
  assert.equal(laneOf({ ...base, action: 'ready_for_review' }), 'store');
});

/* ---------- Entscheidung je PR ---------- */

const asc = (state: string, build: number | null = 131): AscVersion => ({ id: 'v1', version: '2.6.0', state, build });
const sent = (phase: Phase = 'submitted'): StatusInfo => ({ phase, version: '2.6.0', build: 131 });

test('ascPhase: neue und alte Stände von App Store Connect', () => {
  assert.equal(ascPhase({ state: 'WAITING_FOR_REVIEW' }), 'waiting');
  assert.equal(ascPhase({ state: 'IN_REVIEW' }), 'reviewing');
  assert.equal(ascPhase({ state: 'PENDING_DEVELOPER_RELEASE' }), 'approved');
  assert.equal(ascPhase({ state: 'READY_FOR_SALE' }), 'live');
  assert.equal(ascPhase({ state: 'READY_FOR_DISTRIBUTION' }), 'live');
  assert.equal(ascPhase({ state: 'METADATA_REJECTED' }), 'rejected');
  assert.equal(ascPhase({ state: 'DEVELOPER_REJECTED' }), 'withdrawn');
  assert.equal(ascPhase({ state: 'IRGENDWAS_NEUES' }), 'unknown');
});

test('decide: freigegeben → mergen (und selbst veröffentlichen), abgelehnt → einmal melden', () => {
  assert.deepEqual(decide(sent(), asc('PENDING_DEVELOPER_RELEASE')), { kind: 'merge', releaseStore: true });
  assert.deepEqual(decide(sent('reviewing'), asc('READY_FOR_SALE')), { kind: 'merge', releaseStore: false }, 'schon live (z. B. von Hand veröffentlicht)');
  assert.deepEqual(decide(sent('approved'), asc('PENDING_DEVELOPER_RELEASE')), { kind: 'merge', releaseStore: true }, 'Merge ging beim letzten Mal nicht');
  assert.deepEqual(decide(sent(), asc('REJECTED')), { kind: 'status', status: sent('rejected'), comment: 'rejected' });
  assert.equal(decide(sent('rejected'), asc('REJECTED')).kind, 'none', 'nicht jede halbe Stunde neu melden');
  assert.deepEqual(decide(sent('rejected'), asc('PENDING_DEVELOPER_RELEASE')), { kind: 'merge', releaseStore: true }, 'nach Einspruch freigegeben');
  assert.deepEqual(decide(sent(), asc('IN_REVIEW')), { kind: 'status', status: sent('reviewing') });
  assert.equal(decide(sent('reviewing'), asc('IN_REVIEW')).kind, 'none');
  assert.deepEqual(decide(sent('reviewing'), asc('DEVELOPER_REJECTED')), { kind: 'status', status: sent('withdrawn'), comment: 'withdrawn' });
});

test('decide: nur eingereichte PRs; fremder Build nur dann ein Fehler, wenn Apple ihn prüft', () => {
  assert.equal(decide(null, asc('PENDING_DEVELOPER_RELEASE')).kind, 'none');
  assert.equal(decide(sent('submitting'), asc('PENDING_DEVELOPER_RELEASE')).kind, 'none', 'Einreichung läuft noch');
  assert.equal(decide(sent('waiting-build'), asc('PENDING_DEVELOPER_RELEASE')).kind, 'none');
  assert.equal(decide(sent('failed'), asc('PENDING_DEVELOPER_RELEASE')).kind, 'none');
  assert.equal(decide({ phase: 'submitted', version: '2.6.0' }, asc('PENDING_DEVELOPER_RELEASE')).kind, 'none', 'ohne Build-Nummer');
  assert.equal(decide(sent(), null).kind, 'none');
  assert.deepEqual(decide(sent(), asc('PENDING_DEVELOPER_RELEASE', 129)), { kind: 'status', status: sent('mismatch'), comment: 'mismatch' });
  assert.equal(decide(sent(), asc('PREPARE_FOR_SUBMISSION', 133)).kind, 'none');
});

/* ---------- poll mit Fake-APIs ---------- */

function fakes(o: {
  prs: Pr[]; checks: Record<string, string>; versions: Record<string, AscVersion>; releaseVersion?: string; mergeFails?: string; releaseFails?: boolean;
}) {
  const calls: string[] = [];
  const comments = new Map<string, string>();
  const gh: GithubApi = {
    openReleasePrs: async () => o.prs,
    pr: async (n) => o.prs.find((p) => p.number === n)!,
    checkOf: async (sha) => o.checks[sha] ?? null,
    setCheck: async (sha, s) => { calls.push(`check ${sha} ${formatStatus(s).description}`); },
    commentOnce: async (pr, key, body) => {
      if (comments.has(key)) return false;
      comments.set(key, body);
      calls.push(`comment #${pr} ${key.split(':')[0]}`);
      return true;
    },
    merge: async (pr) => {
      calls.push(`merge #${pr.number} ${pr.headSha}`);
      return o.mergeFails ? { ok: false, message: o.mergeFails } : { ok: true };
    },
    dispatch: async (wf, ref) => { calls.push(`dispatch ${wf} ${ref}`); },
    fileAt: async () => JSON.stringify({ version: o.releaseVersion ?? '2.5.3' }),
    setWorkflow: async (wf, on) => { calls.push(`${on ? 'enable' : 'disable'} ${wf}`); },
  };
  const store: AscApi = {
    version: async (v) => o.versions[v] ?? null,
    release: async (id) => {
      if (o.releaseFails) throw new Error('HTTP 409');
      calls.push(`release ${id}`);
    },
  };
  return { gh, store, calls, comments };
}

const pr = (o: Partial<Pr> = {}): Pr => ({ number: 50, title: 'Release 2.6.0', headSha: 'h1', draft: false, labels: [], ...o });
const check = (s: StatusInfo): string => formatStatus(s).description;

test('poll: freigegeben → Status grün, mergen, Deploy von release, App-Store-Version freigeben, Kommentar', async () => {
  const f = fakes({ prs: [pr()], checks: { h1: check(sent('reviewing')) }, versions: { '2.6.0': asc('PENDING_DEVELOPER_RELEASE') } });
  const { lines, pending } = await pollOnce(f.gh, f.store, { log: () => {} });
  assert.deepEqual(f.calls, [
    'check h1 Von Apple freigegeben · 2.6.0 (Build 131)',
    'merge #50 h1',
    'dispatch deploy.yml release',
    'release v1',
    'comment #50 merged',
  ]);
  assert.match(lines[0] ?? '', /gemergt/);
  assert.equal(pending, false, 'alles erledigt: Abfrage darf aus');
});

test('poll: Merge scheitert → Kommentar, kein Deploy, App Store bleibt zu', async () => {
  const f = fakes({ prs: [pr()], checks: { h1: check(sent()) }, versions: { '2.6.0': asc('PENDING_DEVELOPER_RELEASE') }, mergeFails: 'Merge conflict' });
  await pollOnce(f.gh, f.store, { log: () => {} });
  assert.deepEqual(f.calls, ['check h1 Von Apple freigegeben · 2.6.0 (Build 131)', 'merge #50 h1', 'comment #50 merge-failed']);
  assert.match(f.comments.get('merge-failed:h1') ?? '', /Merge conflict/);
});

test('poll: abgelehnt → Status rot und Kommentar; Entwürfe und „live-update“ fragt poll nicht ab', async () => {
  const f = fakes({
    prs: [pr(), pr({ number: 51, headSha: 'h2', draft: true }), pr({ number: 52, headSha: 'h3', labels: [LIVE_UPDATE_LABEL] })],
    checks: { h1: check(sent('waiting')), h2: check(sent()), h3: check(sent()) },
    versions: { '2.6.0': asc('REJECTED') },
  });
  await pollOnce(f.gh, f.store, { log: () => {} });
  assert.deepEqual(f.calls, ['check h1 Von Apple abgelehnt · 2.6.0 (Build 131)', 'comment #50 rejected']);
});

test('poll: von Hand gemergt und freigegeben → nur die App-Store-Version freigeben; nie doppelt', async () => {
  const manual = fakes({ prs: [], checks: {}, versions: { '2.6.0': asc('PENDING_DEVELOPER_RELEASE') }, releaseVersion: '2.6.0' });
  const { lines } = await pollOnce(manual.gh, manual.store, { log: () => {} });
  assert.deepEqual(manual.calls, ['release v1']);
  assert.match(lines[0] ?? '', /schon auf release/);

  // In diesem Lauf gemergt: release hat jetzt dieselbe Version – kein zweiter Freigabe-Auftrag
  const same = fakes({ prs: [pr()], checks: { h1: check(sent()) }, versions: { '2.6.0': asc('PENDING_DEVELOPER_RELEASE') }, releaseVersion: '2.6.0' });
  await pollOnce(same.gh, same.store, { log: () => {} });
  assert.equal(same.calls.filter((c) => c.startsWith('release')).length, 1);

  // Live (READY_FOR_SALE) oder in Prüfung: nichts freigeben
  const live = fakes({ prs: [], checks: {}, versions: { '2.5.3': asc('READY_FOR_SALE') } });
  await pollOnce(live.gh, live.store, { log: () => {} });
  assert.deepEqual(live.calls, []);
});

test('poll: noch offen nur mit Release-PR bei Apple oder ausstehender App-Store-Freigabe', async () => {
  const run = async (o: Parameters<typeof fakes>[0]): Promise<boolean> => (await pollOnce(fakes(o).gh, fakes(o).store, { log: () => {} })).pending;
  // Kein PR, nur Entwürfe oder nur Live-Updates: nichts abzufragen
  assert.equal(await run({ prs: [], checks: {}, versions: {} }), false);
  assert.equal(await run({ prs: [pr({ draft: true }), pr({ number: 52, labels: [LIVE_UPDATE_LABEL] })], checks: {}, versions: {} }), false);
  // Wartet auf den Build, bei Apple, abgelehnt (Antwort an Apple möglich), Merge gescheitert: weiter abfragen
  assert.equal(await run({ prs: [pr()], checks: { h1: check({ phase: 'waiting-build', version: '2.6.0' }) }, versions: {} }), true);
  assert.equal(await run({ prs: [pr()], checks: { h1: check(sent('waiting')) }, versions: { '2.6.0': asc('IN_REVIEW') } }), true);
  assert.equal(await run({ prs: [pr()], checks: { h1: check(sent('rejected')) }, versions: { '2.6.0': asc('REJECTED') } }), true);
  assert.equal(await run({ prs: [pr()], checks: { h1: check(sent()) }, versions: { '2.6.0': asc('PENDING_DEVELOPER_RELEASE') }, mergeFails: 'x' }), true);
  // Gemergt, aber die App-Store-Freigabe ging nicht: der nächste Lauf holt sie nach
  assert.equal(await run({ prs: [pr()], checks: { h1: check(sent()) }, versions: { '2.6.0': asc('PENDING_DEVELOPER_RELEASE') }, releaseFails: true }), true);
  assert.equal(await run({ prs: [], checks: {}, versions: { '2.6.0': asc('PENDING_DEVELOPER_RELEASE') }, releaseVersion: '2.6.0', releaseFails: true }), true);
  // Zwei PRs: einer durch, einer noch bei Apple
  assert.equal(await run({
    prs: [pr(), pr({ number: 51, headSha: 'h2' })],
    checks: { h1: check(sent()), h2: check({ phase: 'waiting', version: '2.7.0', build: 140 }) },
    versions: { '2.6.0': asc('PENDING_DEVELOPER_RELEASE'), '2.7.0': { ...asc('IN_REVIEW', 140), version: '2.7.0' } },
  }), true);
  assert.equal(awaitsApple(pr()), true);
  assert.equal(awaitsApple(pr({ draft: true })), false);
  assert.equal(awaitsApple(pr({ labels: [LIVE_UPDATE_LABEL] })), false);
});

/* ---------- APIs ---------- */

type Call = { url: string; method: string; body: unknown };
function fakeFetch(respond: (c: Call) => { status?: number; body?: unknown }): { fn: typeof fetch; calls: Call[] } {
  const calls: Call[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const c = { url: String(input), method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(c);
    const r = respond(c);
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status ?? 200 });
  }) as typeof fetch;
  return { fn, calls };
}

test('ascApi: Version mit Build-Nummer lesen, Freigabe als appStoreVersionReleaseRequest', async () => {
  const f = fakeFetch((c) => {
    if (c.url.includes('/apps?')) return { body: { data: [{ id: 'APP' }] } };
    if (c.url.includes('/appStoreVersions?')) {
      return {
        body: {
          data: [{ id: 'VER', attributes: { versionString: '2.6.0', appVersionState: 'PENDING_DEVELOPER_RELEASE', appStoreState: 'PENDING_DEVELOPER_RELEASE' }, relationships: { build: { data: { id: 'B' } } } }],
          included: [{ id: 'B', type: 'builds', attributes: { version: '131' } }],
        },
      };
    }
    return { status: 201, body: { data: { id: 'REQ' } } };
  });
  const api = ascApi({ bundleId: 'de.example.app', token: () => 'jwt', fetchFn: f.fn });
  assert.deepEqual(await api.version('2.6.0'), { id: 'VER', version: '2.6.0', state: 'PENDING_DEVELOPER_RELEASE', build: 131 });
  assert.match(f.calls[1]?.url ?? '', /\/apps\/APP\/appStoreVersions\?filter\[versionString\]=2\.6\.0&filter\[platform\]=IOS&include=build/);
  await api.release('VER');
  const req = f.calls.at(-1)!;
  assert.equal(req.method, 'POST');
  assert.match(req.url, /\/v1\/appStoreVersionReleaseRequests$/);
  assert.deepEqual(req.body, { data: { type: 'appStoreVersionReleaseRequests', relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: 'VER' } } } } });
  assert.equal(f.calls.filter((c) => c.url.includes('/apps?')).length, 1, 'App-ID nur einmal nachschlagen');
});

test('githubApi: mergt per Merge-Commit nur den geprüften Kopf; Kommentar höchstens einmal; Status mit Kontext', async () => {
  const f = fakeFetch((c) => {
    if (c.url.endsWith('/merge')) return { body: { merged: true } };
    if (c.url.includes('/comments?')) return { body: [{ body: 'alt\n\n<!-- app-review:merged:h1 -->' }] };
    return { status: 201, body: {} };
  });
  const gh = githubApi('o/r', 't', f.fn);
  assert.deepEqual(await gh.merge(pr()), { ok: true });
  assert.deepEqual(f.calls[0]?.body, { merge_method: 'merge', sha: 'h1', commit_title: 'Merge pull request #50: Release 2.6.0' });
  assert.equal(await gh.commentOnce(50, 'merged:h1', 'x'), false);
  assert.equal(await gh.commentOnce(50, 'rejected:h1', 'Abgelehnt'), true);
  assert.match(String((f.calls.at(-1)?.body as { body: string }).body), /Abgelehnt\n\n<!-- app-review:rejected:h1 -->/);
  await gh.setCheck('h1', sent(), 'https://run');
  assert.deepEqual(f.calls.at(-1)?.body, { state: 'pending', context: 'Apple-Prüfung', description: 'Bei Apple eingereicht · 2.6.0 (Build 131)', target_url: 'https://run' });

  const conflict = githubApi('o/r', 't', fakeFetch(() => ({ status: 405, body: { message: 'Pull Request is not mergeable' } })).fn);
  assert.deepEqual(await conflict.merge(pr()), { ok: false, message: 'Pull Request is not mergeable' });

  // Abfrage ein- und ausschalten
  const wf = fakeFetch(() => ({ status: 204 }));
  const sw = githubApi('o/r', 't', wf.fn);
  await sw.setWorkflow(POLL_WORKFLOW, true);
  await sw.setWorkflow(POLL_WORKFLOW, false);
  assert.deepEqual(wf.calls.map((c) => `${c.method} ${c.url}`), [
    'PUT https://api.github.com/repos/o/r/actions/workflows/app-review-poll.yml/enable',
    'PUT https://api.github.com/repos/o/r/actions/workflows/app-review-poll.yml/disable',
  ]);
  await assert.rejects(githubApi('o/r', 't', fakeFetch(() => ({ status: 404, body: { message: 'Not Found' } })).fn).setWorkflow(POLL_WORKFLOW, true), /HTTP 404/);
});

test('lastSubmission: neueste Einreichung, die wirklich zu Apple ging (übersprungene und gescheiterte zählen nicht)', async () => {
  const steps: Record<number, string | null> = { 9: null, 8: 'skipped', 7: 'success', 6: 'success' };
  const base = await lastSubmission({
    successfulRuns: async () => [{ id: 9, headSha: 'label' }, { id: 8, headSha: 'skip' }, { id: 7, headSha: 'ok' }, { id: 6, headSha: 'alt' }],
    deliverConclusion: async (id) => steps[id] ?? null,
  });
  assert.equal(base, 'ok');
  assert.equal(await lastSubmission({ successfulRuns: async () => [], deliverConclusion: async () => null }), null);
  // Derselbe Schrittname wie vor dem Umbau: Die Suche findet auch die letzte Einreichung nach einem Push auf release
  assert.ok(read('.github/workflows/app-store.yml').includes(`- name: ${DELIVER_STEP}`));
  assert.ok(read('.github/workflows/app-store.yml').includes('node scripts/app-review.ts shots-base'));
});

/* ---------- Tag und GitHub-Release ---------- */

test('releaseBody: Weg und Highlights in beiden Sprachen', () => {
  const r = RELEASES[0]!;
  const body = releaseBody(r, false);
  assert.match(body, /App Store/);
  assert.ok(body.includes(`### ${r.title.de}`) && body.includes(`### ${r.title.en}`));
  for (const h of r.highlights) assert.ok(body.includes(`- ${h.de}`) && body.includes(`- ${h.en}`));
  assert.match(releaseBody(r, true), /Nur Live-Update/);
  assert.match(releaseBody(undefined, true), /^\*\*Nur Live-Update/);
  assert.equal(tagName('2.6.0'), 'v2.6.0');
});

/* ---------- Workflows ---------- */

test('app-store.yml: reicht im Release-PR ein (manuelle Veröffentlichung), nicht mehr nach dem Push; ohne Zeitplan', () => {
  const wf = read('.github/workflows/app-store.yml');
  const on = wf.slice(wf.indexOf('\non:'), wf.indexOf('\npermissions:'));
  assert.match(on, /pull_request:\n\s+branches: \[release\]/);
  assert.match(on, /types: \[[^\]]*synchronize[^\]]*labeled[^\]]*unlabeled[^\]]*\]/);
  assert.doesNotMatch(on, /push:/, 'eingereicht wird vor dem Merge');
  assert.doesNotMatch(on, /schedule:/, 'abgefragt wird in app-review-poll.yml, nur bei offenem Release-PR');
  assert.match(wf, /node scripts\/app-review\.ts lane/);
  // Die Spur schaltet die Abfrage ein: dafür actions: write
  const lane = wf.slice(wf.indexOf('\n  lane:'), wf.indexOf('\n  release-gate:'));
  assert.match(lane, /actions: write/);
  // Erst prüfen, ob eingereicht werden soll, dann fastlane ohne automatische Veröffentlichung, dann Status
  const begin = wf.indexOf('node scripts/app-review.ts begin');
  const deliver = wf.indexOf('bundle exec fastlane release build:"$BUILD" submit:true auto_release:false');
  const done = wf.indexOf('node scripts/app-review.ts submitted');
  assert.ok(begin > 0 && deliver > begin && done > deliver);
  assert.match(wf, /if: failure\(\) && steps\.begin\.outputs\.skip != 'true'\n\s+run: node scripts\/app-review\.ts failed/);
  // Einreichungen nie gleichzeitig (wie store-promo.yml)
  assert.match(wf, /submit:\n[\s\S]*?concurrency:\n\s+group: app-store\n\s+cancel-in-progress: false/);
  assert.doesNotMatch(wf, /app-review\.ts poll/);
});

test('app-review-poll.yml: stündlich, darf mergen, Status setzen, kommentieren, deploy.yml starten und sich abschalten', () => {
  const wf = read(`.github/workflows/${POLL_WORKFLOW}`);
  const on = wf.slice(wf.indexOf('\non:'), wf.indexOf('\npermissions:'));
  assert.match(on, /schedule:\n\s+# [^\n]*\n\s+- cron: '13 \* \* \* \*'/);
  assert.match(on, /workflow_dispatch:/);
  assert.doesNotMatch(on, /pull_request|push:/);
  const perms = wf.slice(wf.indexOf('\npermissions:'), wf.indexOf('\nconcurrency:'));
  for (const p of ['contents: write', 'pull-requests: write', 'statuses: write', 'actions: write']) assert.ok(perms.includes(p), p);
  assert.match(wf, /concurrency:\n\s+group: app-review-poll\n\s+cancel-in-progress: false/);
  assert.match(wf, /run: node scripts\/app-review\.ts poll/);
  for (const k of ['GITHUB_TOKEN', 'ASC_KEY_ID', 'ASC_ISSUER_ID', 'ASC_KEY_P8']) assert.ok(wf.includes(`${k}: \${{`), k);
});

test('Fastfile und deploy.yml: Veröffentlichung abschaltbar, Tag nach dem Produktions-Deploy', () => {
  const fastfile = read('fastlane/Fastfile');
  assert.match(fastfile, /auto_release = options\[:auto_release\]\.to_s != 'false'/);
  assert.match(fastfile, /automatic_release: auto_release,/);
  const deploy = read('.github/workflows/deploy.yml');
  const tag = deploy.slice(deploy.indexOf('\n  tag:'));
  assert.match(tag, /needs: deploy/);
  assert.match(tag, /if: github\.event_name != 'pull_request' && github\.ref == 'refs\/heads\/release' && needs\.deploy\.result == 'success'/);
  assert.match(tag, /contents: write/);
  assert.match(tag, /node scripts\/app-review\.ts tag/);
  // poll startet den Deploy per Run workflow – deploy.yml muss das auf release erlauben
  assert.match(deploy, /workflow_dispatch:/);
});
