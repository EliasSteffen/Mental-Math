// App-Prüfung vor dem Merge (.github/workflows/app-store.yml, app-review-poll.yml): Ein Release-PR auf release geht erst
// zu Apple, dann nach release. Ablauf:
//   1. PR auf release geöffnet oder neuer Commit (lane): Ohne Label „live-update“ wartet die Prüfung „Apple-Prüfung“
//      auf den iOS-Build; app-store.yml reicht ihn dann ein (begin → fastlane release auto_release:false → submitted).
//      Mit Label „live-update“ geht nichts zu Apple: Die Prüfung ist sofort grün, solange sich keine nativen Teile
//      geändert haben – nach dem Merge gehen Website und Live-Update wie bisher sofort live.
//   2. Stündlich (poll, app-review-poll.yml) fragt ein eigener Workflow App Store Connect nach dem Stand – aber nur,
//      solange ein Release-PR bei Apple liegt: lane schaltet ihn ein, poll schaltet ihn ab, sobald nichts mehr offen
//      ist. Freigegeben → Prüfung grün, PR mergen, Deploy von release starten (Website + Live-Update) und die Version
//      im App Store freigeben – alles zusammen. Abgelehnt → Prüfung rot und ein Kommentar am PR.
//   3. Nach dem Produktions-Deploy (deploy.yml, tag) bekommt die Version ein Tag v<Version> und ein GitHub-Release.
// Der Stand jeder Einreichung steht im Commit-Status „Apple-Prüfung“ am Kopf des PRs (Version und Build-Nummer in der
// Beschreibung): Mehr Gedächtnis braucht der Ablauf nicht. Eingetragen als erforderliche Prüfung in den Regeln von
// release, lässt sich ein Release erst nach Apples Freigabe mergen. README → Branches, Vorschau & Release.
import { appendFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { ascToken } from './asc-check.ts';
import { RELEASES } from '../src/releases.ts';
import type { Release } from '../src/types.ts';

/** Name des Commit-Status am PR – so in den Regeln von release als erforderliche Prüfung eintragen. */
export const CHECK = 'Apple-Prüfung';
/** Label für Korrekturen ohne App-Store-Version: nur Website und Live-Update. */
export const LIVE_UPDATE_LABEL = 'live-update';
export const DEPLOY_WORKFLOW = 'deploy.yml';
/** Stündliche Abfrage; läuft nur, solange ein Release-PR bei Apple liegt (an- und abgeschaltet per API). */
export const POLL_WORKFLOW = 'app-review-poll.yml';
export const RELEASE_BRANCH = 'release';

/* ---------- Status „Apple-Prüfung“ am PR ---------- */

export type Phase =
  | 'waiting-build' | 'draft' | 'submitting' | 'submitted' | 'waiting' | 'reviewing'
  | 'approved' | 'rejected' | 'withdrawn' | 'mismatch' | 'failed' | 'live-update' | 'native';
export type CommitState = 'pending' | 'success' | 'failure' | 'error';

const PHASES: Readonly<Record<Phase, { text: string; state: CommitState }>> = {
  'waiting-build': { text: 'Wartet auf den iOS-Build', state: 'pending' },
  draft: { text: 'Entwurf – eingereicht wird, sobald der PR bereit ist', state: 'pending' },
  submitting: { text: 'Wird bei Apple eingereicht', state: 'pending' },
  submitted: { text: 'Bei Apple eingereicht', state: 'pending' },
  waiting: { text: 'Wartet auf Apples Prüfung', state: 'pending' },
  reviewing: { text: 'Apple prüft gerade', state: 'pending' },
  approved: { text: 'Von Apple freigegeben', state: 'success' },
  rejected: { text: 'Von Apple abgelehnt', state: 'failure' },
  withdrawn: { text: 'Einreichung zurückgezogen', state: 'error' },
  mismatch: { text: 'In App Store Connect hängt ein anderer Build', state: 'error' },
  failed: { text: 'Einreichung fehlgeschlagen', state: 'error' },
  'live-update': { text: 'Nur Live-Update: ohne App Store, nach dem Merge sofort live', state: 'success' },
  native: { text: 'Native Teile geändert – geht nur über den App Store', state: 'failure' },
};

export interface StatusInfo { phase: Phase; version?: string; build?: number }

/** Beschreibung des Status: „Bei Apple eingereicht · 2.6.0 (Build 131)“ (GitHub erlaubt 140 Zeichen). */
export function formatStatus(s: StatusInfo): { state: CommitState; description: string } {
  const p = PHASES[s.phase];
  const tail = s.version ? ` · ${s.version}${s.build ? ` (Build ${s.build})` : ''}` : '';
  return { state: p.state, description: `${p.text}${tail}`.slice(0, 140) };
}

/** Umkehrung von formatStatus; null für fremde oder fehlende Beschreibungen. */
export function parseStatus(description: string | null | undefined): StatusInfo | null {
  if (!description) return null;
  const phases = (Object.entries(PHASES) as Array<[Phase, { text: string }]>).sort((a, b) => b[1].text.length - a[1].text.length);
  const hit = phases.find(([, p]) => description.startsWith(p.text));
  if (!hit) return null;
  const m = / · (\d+\.\d+\.\d+)(?: \(Build (\d+)\))?$/.exec(description);
  const out: StatusInfo = { phase: hit[0] };
  if (m?.[1]) out.version = m[1];
  if (m?.[2]) out.build = Number(m[2]);
  return out;
}

/* ---------- Spur eines PRs: App Store oder nur Live-Update ---------- */

export type Lane = 'skip' | 'draft' | 'live-update' | 'store';

/** Andere Labels ändern nichts; „live-update“ schaltet die Spur um. Entwürfe gehen noch nicht zu Apple. */
export function laneOf(o: { action: string; label: string | null; labels: readonly string[]; draft: boolean }): Lane {
  if ((o.action === 'labeled' || o.action === 'unlabeled') && o.label !== LIVE_UPDATE_LABEL) return 'skip';
  if (o.labels.includes(LIVE_UPDATE_LABEL)) return 'live-update';
  return o.draft ? 'draft' : 'store';
}

/* ---------- Stand in App Store Connect ---------- */

export interface AscVersion {
  id: string;
  version: string;
  /** appVersionState (neu) oder appStoreState (alt) */
  state: string;
  /** Build-Nummer des zugeordneten Builds */
  build: number | null;
}

export type AscPhase = 'draft' | 'waiting' | 'reviewing' | 'approved' | 'releasing' | 'live' | 'rejected' | 'withdrawn' | 'unknown';

const ASC_PHASE: Readonly<Record<string, AscPhase>> = {
  PREPARE_FOR_SUBMISSION: 'draft',
  READY_FOR_REVIEW: 'draft',
  WAITING_FOR_EXPORT_COMPLIANCE: 'waiting',
  WAITING_FOR_REVIEW: 'waiting',
  IN_REVIEW: 'reviewing',
  // Freigegeben, wartet auf uns (manuelle Veröffentlichung)
  PENDING_DEVELOPER_RELEASE: 'approved',
  // Freigegeben, Apple veröffentlicht selbst
  ACCEPTED: 'releasing',
  PENDING_APPLE_RELEASE: 'releasing',
  PROCESSING_FOR_APP_STORE: 'releasing',
  PROCESSING_FOR_DISTRIBUTION: 'releasing',
  READY_FOR_SALE: 'live',
  READY_FOR_DISTRIBUTION: 'live',
  REJECTED: 'rejected',
  METADATA_REJECTED: 'rejected',
  INVALID_BINARY: 'rejected',
  DEVELOPER_REJECTED: 'withdrawn',
  REPLACED_WITH_NEW_VERSION: 'withdrawn',
};

export const ascPhase = (v: Pick<AscVersion, 'state'>): AscPhase => ASC_PHASE[v.state] ?? 'unknown';

/** Diese Stände fragt poll in App Store Connect nach (abgelehnt auch: Apple kann nach einem Einspruch noch freigeben). */
const POLLED: ReadonlySet<Phase> = new Set<Phase>(['submitted', 'waiting', 'reviewing', 'approved', 'rejected']);

export type Comment = 'rejected' | 'withdrawn' | 'mismatch';
export type Decision =
  | { kind: 'none'; reason: string }
  | { kind: 'status'; status: StatusInfo; comment?: Comment }
  /** Freigegeben: mergen; releaseStore = die Version danach selbst veröffentlichen (sonst tut es Apple) */
  | { kind: 'merge'; releaseStore: boolean };

/** Was mit einem eingereichten PR zu tun ist – aus dem Status am PR und dem Stand in App Store Connect. */
export function decide(recorded: StatusInfo | null, asc: AscVersion | null): Decision {
  if (!recorded || !POLLED.has(recorded.phase) || !recorded.version || !recorded.build) {
    return { kind: 'none', reason: 'nicht eingereicht' };
  }
  if (!asc) return { kind: 'none', reason: `Version ${recorded.version} fehlt in App Store Connect` };
  const phase = ascPhase(asc);
  const same = { version: recorded.version, build: recorded.build };
  if (asc.build !== recorded.build) {
    // Ein anderer Build ist nur ein Fehler, wenn Apple ihn schon prüft oder freigegeben hat
    if (phase === 'draft' || phase === 'unknown') return { kind: 'none', reason: `anderer Build (${asc.build ?? 'keiner'}) in Vorbereitung` };
    return { kind: 'status', status: { phase: 'mismatch', ...same }, comment: 'mismatch' };
  }
  switch (phase) {
    case 'approved': return { kind: 'merge', releaseStore: true };
    case 'releasing':
    case 'live': return { kind: 'merge', releaseStore: false };
    case 'rejected':
      return recorded.phase === 'rejected'
        ? { kind: 'none', reason: 'Ablehnung schon gemeldet' }
        : { kind: 'status', status: { phase: 'rejected', ...same }, comment: 'rejected' };
    case 'withdrawn': return { kind: 'status', status: { phase: 'withdrawn', ...same }, comment: 'withdrawn' };
    case 'waiting':
    case 'reviewing':
      return recorded.phase === phase ? { kind: 'none', reason: 'unverändert' } : { kind: 'status', status: { phase, ...same } };
    default: return { kind: 'none', reason: `Stand in App Store Connect: ${asc.state}` };
  }
}

/* ---------- Texte der Kommentare ---------- */

const ASC_LINK = 'App Store Connect → Apps → Vertrieb';
const marker = (key: string): string => `<!-- app-review:${key} -->`;

export function commentText(kind: Comment | 'submitted' | 'failed' | 'merged' | 'merge-failed', o: {
  version: string; build: number; releaseStore?: boolean; deployUrl?: string; runUrl?: string; message?: string; otherBuild?: number | null;
}): string {
  const v = `${o.version} (Build ${o.build})`;
  switch (kind) {
    case 'submitted':
      return `📮 **Bei Apple eingereicht:** Version ${v}.\n\nNach Apples Freigabe wird dieser PR automatisch gemergt; dann gehen `
        + 'Website, Live-Update und die App-Store-Version gemeinsam live. Ein neuer Commit reicht seinen Build ein und ersetzt diese Einreichung.';
    case 'failed':
      return `⚠️ **Einreichung fehlgeschlagen:** Version ${v}.${o.runUrl ? ` Log: ${o.runUrl}` : ''}\n\n`
        + 'Ursache beheben und pushen oder den Lauf neu starten (Re-run failed jobs).';
    case 'rejected':
      return `❌ **Apple hat Version ${v} abgelehnt.** Begründung: ${ASC_LINK} → App Review.\n\n`
        + 'Korrektur pushen: Der neue Build wird automatisch eingereicht. Reicht eine Antwort an Apple oder eine Änderung der '
        + 'Angaben in App Store Connect, dort neu einreichen – nach der Freigabe wird dieser PR trotzdem automatisch gemergt.';
    case 'withdrawn':
      return `↩️ **Einreichung von ${v} zurückgezogen** (${ASC_LINK}). Neu einreichen: Commit pushen oder den letzten Lauf `
        + 'von „App Store“ neu starten.';
    case 'mismatch':
      return `⚠️ **Anderer Build bei Apple:** An Version ${o.version} hängt in App Store Connect Build ${o.otherBuild ?? '–'}, `
        + `eingereicht war Build ${o.build}. Neu einreichen: Commit pushen oder den letzten Lauf von „App Store“ neu starten.`;
    case 'merged':
      return `✅ **Von Apple freigegeben und gemergt:** Version ${v}.\n\n`
        + `- Website und Live-Update: Deploy von release läuft${o.deployUrl ? ` (${o.deployUrl})` : ''}.\n`
        + (o.releaseStore
          ? '- App Store: Version freigegeben, sie erscheint in den nächsten Stunden.\n'
          : '- App Store: Apple veröffentlicht die Version selbst.\n')
        + '- Danach `release` in `develop` mergen, falls dieser PR ein Hotfix war.';
    case 'merge-failed':
      return `⚠️ **Apple hat Version ${v} freigegeben, aber der Merge ging nicht:** ${o.message ?? 'unbekannter Fehler'}\n\n`
        + 'Von Hand mergen, sobald es geht: Website und Live-Update gehen dann wie gewohnt live, die App-Store-Version gibt die '
        + 'nächste stündliche Abfrage frei. Ein neuer Commit bräuchte dagegen eine neue Einreichung.';
  }
}

/* ---------- GitHub und App Store Connect ---------- */

export interface Pr { number: number; title: string; headSha: string; draft: boolean; labels: string[] }

export interface GithubApi {
  openReleasePrs(): Promise<Pr[]>;
  pr(number: number): Promise<Pr>;
  /** Beschreibung des neuesten Status „Apple-Prüfung“ an einem Commit */
  checkOf(sha: string): Promise<string | null>;
  setCheck(sha: string, s: StatusInfo, url?: string): Promise<void>;
  /** Kommentar, höchstens einmal je Schlüssel (unsichtbare Markierung im Text) */
  commentOnce(pr: number, key: string, body: string): Promise<boolean>;
  merge(pr: Pr): Promise<{ ok: true } | { ok: false; message: string }>;
  dispatch(workflow: string, ref: string): Promise<void>;
  fileAt(path: string, ref: string): Promise<string>;
  /** Workflow ein- oder ausschalten (ausgeschaltet startet auch sein Zeitplan nicht) */
  setWorkflow(workflow: string, enabled: boolean): Promise<void>;
}

export interface AscApi {
  version(versionString: string): Promise<AscVersion | null>;
  release(versionId: string): Promise<void>;
}

type FetchFn = typeof fetch;

export function githubApi(repo: string, token: string, fetchFn: FetchFn = fetch): GithubApi {
  const call = async <T>(method: string, path: string, body?: unknown): Promise<{ status: number; data: T }> => {
    const res = await fetchFn(`https://api.github.com/repos/${repo}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    const data = (text ? JSON.parse(text) : null) as T;
    return { status: res.status, data };
  };
  const ok = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const r = await call<T & { message?: string }>(method, path, body);
    if (r.status >= 300) throw new Error(`GitHub-API ${method} ${path}: HTTP ${r.status} ${r.data?.message ?? ''}`.trim());
    return r.data;
  };
  interface ApiPr { number: number; title: string; draft?: boolean; head: { sha: string }; labels?: Array<{ name: string }> }
  const toPr = (p: ApiPr): Pr => ({ number: p.number, title: p.title, headSha: p.head.sha, draft: !!p.draft, labels: (p.labels ?? []).map((l) => l.name) });
  return {
    openReleasePrs: async () => (await ok<ApiPr[]>('GET', `/pulls?state=open&base=${RELEASE_BRANCH}&per_page=20`)).map(toPr),
    pr: async (n) => toPr(await ok<ApiPr>('GET', `/pulls/${n}`)),
    checkOf: async (sha) => {
      const r = await ok<{ statuses?: Array<{ context: string; description: string | null }> }>('GET', `/commits/${sha}/status?per_page=100`);
      return r.statuses?.find((s) => s.context === CHECK)?.description ?? null;
    },
    setCheck: async (sha, s, url) => {
      const f = formatStatus(s);
      await ok('POST', `/statuses/${sha}`, { state: f.state, context: CHECK, description: f.description, ...(url ? { target_url: url } : {}) });
    },
    commentOnce: async (pr, key, body) => {
      const tag = marker(key);
      for (let page = 1; page <= 10; page++) {
        const list = await ok<Array<{ body?: string }>>('GET', `/issues/${pr}/comments?per_page=100&page=${page}`);
        if (list.some((c) => c.body?.includes(tag))) return false;
        if (list.length < 100) break;
      }
      await ok('POST', `/issues/${pr}/comments`, { body: `${body}\n\n${tag}` });
      return true;
    },
    merge: async (pr) => {
      const r = await call<{ merged?: boolean; message?: string }>('PUT', `/pulls/${pr.number}/merge`, {
        merge_method: 'merge', sha: pr.headSha, commit_title: `Merge pull request #${pr.number}: ${pr.title}`,
      });
      return r.status === 200 && r.data?.merged !== false ? { ok: true } : { ok: false, message: r.data?.message ?? `HTTP ${r.status}` };
    },
    dispatch: async (workflow, ref) => { await ok('POST', `/actions/workflows/${workflow}/dispatches`, { ref }); },
    setWorkflow: async (workflow, enabled) => { await ok('PUT', `/actions/workflows/${workflow}/${enabled ? 'enable' : 'disable'}`); },
    fileAt: async (path, ref) => {
      const r = await ok<{ content: string }>('GET', `/contents/${path}?ref=${encodeURIComponent(ref)}`);
      return Buffer.from(r.content, 'base64').toString('utf8');
    },
  };
}

const ASC = 'https://api.appstoreconnect.apple.com/v1';

export function ascApi(o: { bundleId: string; token: () => string; fetchFn?: FetchFn }): AscApi {
  const fetchFn = o.fetchFn ?? fetch;
  const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const res = await fetchFn(`${ASC}${path}`, {
      method,
      headers: { Authorization: `Bearer ${o.token()}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    const data = (text ? JSON.parse(text) : {}) as T & { errors?: Array<{ detail?: string }> };
    if (!res.ok) throw new Error(`App Store Connect ${method} ${path.split('?')[0]}: HTTP ${res.status} ${data.errors?.[0]?.detail ?? ''}`.trim());
    return data;
  };
  let appId: string | null = null;
  const app = async (): Promise<string> => {
    if (appId) return appId;
    const r = await call<{ data?: Array<{ id: string }> }>('GET', `/apps?filter[bundleId]=${encodeURIComponent(o.bundleId)}&fields[apps]=bundleId`);
    appId = r.data?.[0]?.id ?? null;
    if (!appId) throw new Error(`Keine App mit Bundle-ID ${o.bundleId} in App Store Connect`);
    return appId;
  };
  interface ApiVersion {
    id: string;
    attributes?: { versionString?: string; appVersionState?: string | null; appStoreState?: string | null };
    relationships?: { build?: { data?: { id: string } | null } };
  }
  return {
    version: async (versionString) => {
      const r = await call<{ data?: ApiVersion[]; included?: Array<{ id: string; type: string; attributes?: { version?: string } }> }>('GET',
        `/apps/${await app()}/appStoreVersions?filter[versionString]=${encodeURIComponent(versionString)}&filter[platform]=IOS&include=build&limit=5`);
      const v = r.data?.find((x) => x.attributes?.versionString === versionString);
      if (!v) return null;
      const buildId = v.relationships?.build?.data?.id;
      const build = r.included?.find((x) => x.type === 'builds' && x.id === buildId)?.attributes?.version;
      return {
        id: v.id, version: versionString,
        state: v.attributes?.appVersionState ?? v.attributes?.appStoreState ?? 'UNKNOWN',
        build: build && /^\d+$/.test(build) ? Number(build) : null,
      };
    },
    release: async (versionId) => {
      await call('POST', '/appStoreVersionReleaseRequests', {
        data: { type: 'appStoreVersionReleaseRequests', relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: versionId } } } },
      });
    },
  };
}

/* ---------- poll: Stand abfragen, freigegebene PRs mergen ---------- */

export interface PollOptions { runUrl?: string; deployUrl?: string; log: (line: string) => void }

/** Liegt dieser Release-PR bei Apple (oder geht gleich hin)? Entwürfe und „live-update“ brauchen keine Abfrage. */
export const awaitsApple = (pr: Pr): boolean => !pr.draft && !pr.labels.includes(LIVE_UPDATE_LABEL);

export interface PollResult {
  /** Zeilen für die Zusammenfassung */
  lines: string[];
  /** Noch etwas offen (ein Release-PR bei Apple oder eine Freigabe im App Store, die nicht ging)? Sonst: Abfrage aus. */
  pending: boolean;
}

/** Ein Durchgang: alle offenen Release-PRs, danach eine schon gemergte, freigegebene Version. */
export async function pollOnce(gh: GithubApi, asc: AscApi, o: PollOptions): Promise<PollResult> {
  const out: string[] = [];
  const handled = new Set<string>();
  /** Release-PRs bei Apple, die nach diesem Lauf noch offen sind (oder deren App-Store-Freigabe nicht ging) */
  const open = new Set<number>();
  let storeOpen = false;
  for (const pr of await gh.openReleasePrs()) {
    if (!awaitsApple(pr)) continue;
    open.add(pr.number);
    const recorded = parseStatus(await gh.checkOf(pr.headSha));
    const v = recorded?.version && POLLED.has(recorded.phase) ? await asc.version(recorded.version) : null;
    const d = decide(recorded, v);
    const name = `#${pr.number}${recorded?.version ? ` (${recorded.version})` : ''}`;
    o.log(`${name}: ${v ? `App Store Connect ${v.state}, Build ${v.build ?? '–'}` : 'keine Version'} → ${d.kind === 'none' ? d.reason : d.kind}`);
    if (d.kind === 'none' || !recorded?.version || !recorded.build) continue;
    const info = { version: recorded.version, build: recorded.build };
    if (d.kind === 'status') {
      await gh.setCheck(pr.headSha, d.status, o.runUrl);
      if (d.comment) await gh.commentOnce(pr.number, `${d.comment}:${pr.headSha}`, commentText(d.comment, { ...info, otherBuild: v?.build ?? null }));
      out.push(`${name}: ${formatStatus(d.status).description}`);
      continue;
    }
    // Freigegeben: Prüfung grün, mergen, dann Deploy (Website + Live-Update) und App Store gemeinsam
    handled.add(recorded.version);
    await gh.setCheck(pr.headSha, { phase: 'approved', ...info }, o.runUrl);
    const merged = await gh.merge(pr);
    if (!merged.ok) {
      await gh.commentOnce(pr.number, `merge-failed:${pr.headSha}`, commentText('merge-failed', { ...info, message: merged.message }));
      out.push(`${name}: freigegeben, Merge fehlgeschlagen (${merged.message})`);
      continue;
    }
    await gh.dispatch(DEPLOY_WORKFLOW, RELEASE_BRANCH);
    let released = !d.releaseStore;
    if (d.releaseStore && v) {
      try {
        await asc.release(v.id);
        released = true;
      } catch (e) {
        o.log(`::warning::App-Store-Version ${recorded.version} nicht freigegeben: ${(e as Error).message} – der nächste Lauf versucht es wieder.`);
      }
    }
    await gh.commentOnce(pr.number, `merged:${pr.headSha}`, commentText('merged', { ...info, releaseStore: d.releaseStore, deployUrl: o.deployUrl }));
    // Ging die Freigabe nicht, holt sie der nächste Lauf nach (release hat dann diese Version, siehe unten)
    if (released) open.delete(pr.number);
    out.push(`${name}: freigegeben und gemergt, Deploy gestartet${d.releaseStore ? (released ? ', App-Store-Version freigegeben' : ', App Store folgt') : ''}`);
  }

  // Schon gemergt (von Hand), von Apple freigegeben: die App-Store-Version zieht nach – release ist ja schon live
  let current = '';
  try {
    current = (JSON.parse(await gh.fileAt('package.json', RELEASE_BRANCH)) as { version: string }).version;
  } catch (e) {
    o.log(`::warning::Version auf ${RELEASE_BRANCH} nicht lesbar: ${(e as Error).message}`);
  }
  if (current && !handled.has(current)) {
    const v = await asc.version(current);
    if (v && ascPhase(v) === 'approved') {
      try {
        await asc.release(v.id);
        out.push(`${current}: schon auf ${RELEASE_BRANCH}, von Apple freigegeben – App-Store-Version freigegeben`);
      } catch (e) {
        storeOpen = true;
        o.log(`::warning::App-Store-Version ${current} nicht freigegeben: ${(e as Error).message}`);
      }
    }
  }
  return { lines: out, pending: open.size > 0 || storeOpen };
}

/* ---------- Screenshots: seit der letzten erfolgreichen Einreichung geändert? ---------- */

/** Schritt in app-store.yml, der einreicht – gleich benannt wie vor dem Umbau (Push auf release), damit die Suche weiterreicht. */
export const DELIVER_STEP = 'Zur Prüfung einreichen (fastlane deliver)';

export interface RunsApi {
  /** erfolgreiche Läufe von app-store.yml (Pull Requests und frühere Pushes auf release), neueste zuerst */
  successfulRuns(): Promise<Array<{ id: number; headSha: string }>>;
  /** Ergebnis von DELIVER_STEP in einem Lauf (null: Schritt fehlt) */
  deliverConclusion(runId: number): Promise<string | null>;
}

/**
 * Commit der letzten Einreichung, die wirklich zu Apple ging. Vergleichsbasis für die Screenshots: Eine gescheiterte
 * oder übersprungene Einreichung (2.5.0, Label-Änderungen) lud keine hoch, die nächste muss sie nachholen.
 */
export async function lastSubmission(api: RunsApi): Promise<string | null> {
  for (const run of await api.successfulRuns()) {
    if ((await api.deliverConclusion(run.id)) === 'success') return run.headSha;
  }
  return null;
}

function runsApi(repo: string, token: string, fetchFn: FetchFn = fetch): RunsApi {
  const get = async <T>(path: string): Promise<T> => {
    const res = await fetchFn(`https://api.github.com/repos/${repo}${path}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    });
    if (!res.ok) throw new Error(`GitHub-API ${path}: HTTP ${res.status}`);
    return (await res.json()) as T;
  };
  interface ApiRun { id: number; head_sha: string }
  return {
    successfulRuns: async () => {
      const lists = await Promise.all(['pull_request', 'push'].map((event) =>
        get<{ workflow_runs: ApiRun[] }>(`/actions/workflows/app-store.yml/runs?event=${event}&status=success&per_page=30`)));
      return lists.flatMap((l) => l.workflow_runs).sort((a, b) => b.id - a.id).map((r) => ({ id: r.id, headSha: r.head_sha }));
    },
    deliverConclusion: async (runId) => {
      const r = await get<{ jobs?: Array<{ steps?: Array<{ name: string; conclusion: string | null }> }> }>(`/actions/runs/${runId}/jobs?per_page=100`);
      for (const job of r.jobs ?? []) {
        const step = job.steps?.find((x) => x.name === DELIVER_STEP);
        if (step) return step.conclusion;
      }
      return null;
    },
  };
}

/* ---------- tag: Tag und GitHub-Release nach dem Produktions-Deploy ---------- */

/** Text des GitHub-Releases: Highlights auf Deutsch und Englisch, dazu der Weg (App Store oder nur Live-Update). */
export function releaseBody(release: Release | undefined, liveUpdateOnly: boolean): string {
  const way = liveUpdateOnly
    ? '**Nur Live-Update:** Website und Live-Update der App, ohne neue App-Store-Version.'
    : '**App Store:** Website, Live-Update und App-Store-Version (nach Apples Freigabe).';
  if (!release) return way;
  const block = (lang: 'de' | 'en'): string => [`### ${release.title[lang]}`, ...release.highlights.map((h) => `- ${h[lang]}`)].join('\n');
  return [way, block('de'), block('en')].join('\n\n');
}

export const tagName = (version: string): string => `v${version}`;

/* ---------- CLI (CI) ---------- */

const env = (name: string): string => (process.env[name] ?? '').trim();

function output(values: Record<string, string>): void {
  const file = process.env.GITHUB_OUTPUT;
  for (const [k, v] of Object.entries(values)) {
    console.log(`${k}=${v}`);
    if (file) appendFileSync(file, `${k}=${v}\n`);
  }
}

function summary(lines: string[]): void {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file && lines.length) appendFileSync(file, `${lines.join('\n')}\n`);
}

const packageVersion = (): string => (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version;

function runUrl(): string {
  const server = env('GITHUB_SERVER_URL') || 'https://github.com';
  return env('GITHUB_RUN_ID') ? `${server}/${env('GITHUB_REPOSITORY')}/actions/runs/${env('GITHUB_RUN_ID')}` : '';
}

function github(): GithubApi {
  const repo = env('GITHUB_REPOSITORY');
  const token = env('GITHUB_TOKEN');
  if (!repo || !token) throw new Error('GITHUB_REPOSITORY und GITHUB_TOKEN werden gebraucht');
  return githubApi(repo, token);
}

const hasAscKey = (): boolean => !!(env('ASC_KEY_ID') && env('ASC_ISSUER_ID') && (process.env.ASC_KEY_P8?.trim() || env('ASC_KEY_PATH')));

/** Stündliche Abfrage ein- oder ausschalten; scheitert das (etwa vor dem ersten Merge nach develop), nur eine Warnung. */
async function switchPoll(gh: GithubApi, enabled: boolean): Promise<boolean> {
  try {
    await gh.setWorkflow(POLL_WORKFLOW, enabled);
    console.log(`Abfrage ${POLL_WORKFLOW}: ${enabled ? 'eingeschaltet' : 'ausgeschaltet'}`);
    return true;
  } catch (e) {
    console.log(`::warning::${POLL_WORKFLOW} nicht ${enabled ? 'eingeschaltet' : 'ausgeschaltet'}: ${(e as Error).message}`);
    return false;
  }
}

function appStore(): AscApi {
  const keyId = env('ASC_KEY_ID');
  const issuerId = env('ASC_ISSUER_ID');
  const pem = process.env.ASC_KEY_P8?.trim() ? process.env.ASC_KEY_P8 : env('ASC_KEY_PATH') ? readFileSync(env('ASC_KEY_PATH'), 'utf8') : '';
  if (!keyId || !issuerId || !pem) throw new Error('App-Store-Connect-Schlüssel fehlt: ASC_KEY_ID, ASC_ISSUER_ID und ASC_KEY_P8');
  const { appId } = JSON.parse(readFileSync(new URL('../capacitor.config.json', import.meta.url), 'utf8')) as { appId: string };
  return ascApi({ bundleId: appId, token: () => ascToken({ keyId, issuerId, pem, now: Date.now() }) });
}

/** Fingerprint der nativen Teile auf release und im PR (ios/native-version.json; npm test hält ihn aktuell). */
function nativeChanged(): boolean {
  const read = (json: string): string => (JSON.parse(json) as { fingerprint: string }).fingerprint;
  const head = read(readFileSync(new URL('../ios/native-version.json', import.meta.url), 'utf8'));
  const base = read(execFileSync('git', ['show', `origin/${RELEASE_BRANCH}:ios/native-version.json`], { encoding: 'utf8' }));
  return head !== base;
}

/** PR geöffnet, neuer Commit oder Label geändert: Spur bestimmen und den Status setzen. Ausgabe submit=true → einreichen. */
async function cmdLane(): Promise<void> {
  const lane = laneOf({
    action: env('PR_ACTION'), label: env('PR_LABEL') || null,
    labels: (JSON.parse(env('PR_LABELS') || '[]') as Array<{ name: string }>).map((l) => l.name),
    draft: env('PR_DRAFT') === 'true',
  });
  const sha = env('HEAD_SHA');
  const gh = github();
  const version = packageVersion();
  console.log(`Spur: ${lane} (Version ${version})`);
  if (lane === 'live-update') {
    const native = nativeChanged();
    await gh.setCheck(sha, { phase: native ? 'native' : 'live-update', version }, runUrl());
    if (native) console.log(`::error::Label ${LIVE_UPDATE_LABEL}: Die nativen Teile unterscheiden sich von ${RELEASE_BRANCH} – das geht nur über den App Store.`);
    summary([`### ${CHECK}: ${native ? 'native Teile geändert, nur über den App Store' : 'nur Live-Update, ohne App Store'}`]);
  } else if (lane === 'draft') {
    await gh.setCheck(sha, { phase: 'draft', version }, runUrl());
  } else if (lane === 'store') {
    await gh.setCheck(sha, { phase: 'waiting-build', version }, runUrl());
    await switchPoll(gh, true); // Ab jetzt stündlich nachsehen, bis der PR durch ist
  }
  output({ submit: String(lane === 'store'), version });
}

/** Vor dem Einreichen: noch der neueste Commit des PRs und nicht schon eingereicht? Dann Status „wird eingereicht“. */
async function cmdBegin(): Promise<void> {
  const gh = github();
  const sha = env('HEAD_SHA');
  const build = Number(env('BUILD'));
  const version = packageVersion();
  const pr = await gh.pr(Number(env('PR_NUMBER')));
  if (pr.headSha !== sha) {
    console.log(`Der PR hat inzwischen einen neueren Commit (${pr.headSha.slice(0, 7)}) – dessen Lauf reicht ein.`);
    output({ skip: 'true' });
    return;
  }
  const done = parseStatus(await gh.checkOf(sha));
  if (done && done.build === build && done.version === version && POLLED.has(done.phase)) {
    console.log(`Version ${version} (Build ${build}) ist schon eingereicht (${done.phase}).`);
    output({ skip: 'true' });
    return;
  }
  await gh.setCheck(sha, { phase: 'submitting', version, build }, runUrl());
  output({ skip: 'false' });
}

/** Nach fastlane: eingereicht (oder fehlgeschlagen) – Status und ein Kommentar am PR. */
async function cmdFinish(ok: boolean): Promise<void> {
  const gh = github();
  const sha = env('HEAD_SHA');
  const info = { version: packageVersion(), build: Number(env('BUILD')) };
  await gh.setCheck(sha, { phase: ok ? 'submitted' : 'failed', ...info }, runUrl());
  await gh.commentOnce(Number(env('PR_NUMBER')), `${ok ? 'submitted' : 'failed'}:${sha}:${info.build}`, commentText(ok ? 'submitted' : 'failed', { ...info, runUrl: runUrl() }));
  summary([ok
    ? `### Bei Apple eingereicht: Version ${info.version} (Build ${info.build})\nNach der Freigabe wird der PR automatisch gemergt (Workflow „App-Prüfung abfragen“, stündlich).`
    : `### Einreichung fehlgeschlagen: Version ${info.version} (Build ${info.build})`]);
}

/**
 * Stündlich (app-review-poll.yml): Stand abfragen; ist danach nichts mehr offen, schaltet sich die Abfrage selbst ab.
 * Der nächste Release-PR schaltet sie wieder ein (lane). Öffnet er genau während des Abschaltens, schaltet poll sie zurück.
 */
async function cmdPoll(): Promise<void> {
  const repo = env('GITHUB_REPOSITORY');
  const gh = github();
  let result: PollResult;
  if (hasAscKey()) {
    result = await pollOnce(gh, appStore(), {
      runUrl: runUrl(),
      deployUrl: repo ? `https://github.com/${repo}/actions/workflows/${DEPLOY_WORKFLOW}?query=branch%3A${RELEASE_BRANCH}` : '',
      log: (l) => console.log(l),
    });
  } else {
    console.log('::warning::Übersprungen: Secrets für App Store Connect fehlen (README → iOS-App)');
    result = { lines: [], pending: (await gh.openReleasePrs()).some(awaitsApple) };
  }
  const lines = [...result.lines];
  if (!result.pending && await switchPoll(gh, false)) {
    if ((await gh.openReleasePrs()).some(awaitsApple)) await switchPoll(gh, true);
    else lines.push('Kein Release-PR bei Apple: Abfrage ausgeschaltet, der nächste Release-PR schaltet sie wieder ein.');
  }
  summary(lines.length ? ['### App-Prüfung', ...lines.map((l) => `- ${l}`)] : ['### App-Prüfung', 'Nichts zu tun.']);
}

/** Gibt den Commit der letzten erfolgreichen Einreichung aus (leer: keine gefunden → Screenshots hochladen). */
async function cmdShotsBase(): Promise<void> {
  const base = await lastSubmission(runsApi(env('GITHUB_REPOSITORY'), env('GITHUB_TOKEN')));
  console.error(base ? `Letzte erfolgreiche Einreichung: ${base}` : 'Keine erfolgreiche Einreichung gefunden');
  process.stdout.write(base ?? '');
}

/** Nach dem Produktions-Deploy: Tag v<Version> mit GitHub-Release, falls es ihn noch nicht gibt. */
async function cmdTag(): Promise<void> {
  const repo = env('GITHUB_REPOSITORY');
  const token = env('GITHUB_TOKEN');
  const sha = env('GITHUB_SHA');
  const version = packageVersion();
  const tag = tagName(version);
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  const api = `https://api.github.com/repos/${repo}`;
  const exists = await fetch(`${api}/git/ref/tags/${tag}`, { headers });
  if (exists.ok) {
    console.log(`Tag ${tag} gibt es schon.`);
    return;
  }
  const prs = (await (await fetch(`${api}/commits/${sha}/pulls`, { headers })).json().catch(() => [])) as Array<{ base?: { ref?: string }; labels?: Array<{ name: string }> }>;
  const pr = Array.isArray(prs) ? prs.find((p) => p.base?.ref === RELEASE_BRANCH) : undefined;
  const liveUpdateOnly = !!pr?.labels?.some((l) => l.name === LIVE_UPDATE_LABEL);
  const release = RELEASES.find((r) => r.version === version);
  const res = await fetch(`${api}/releases`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tag_name: tag, target_commitish: sha, name: release ? `${version} – ${release.title.de}` : version,
      body: releaseBody(release, liveUpdateOnly), make_latest: 'true',
    }),
  });
  if (!res.ok) throw new Error(`GitHub-Release ${tag}: HTTP ${res.status} ${await res.text()}`);
  console.log(`Tag ${tag} und GitHub-Release angelegt (${liveUpdateOnly ? 'nur Live-Update' : 'App Store'}).`);
  summary([`### Tag ${tag}`, liveUpdateOnly ? 'Nur Live-Update' : 'App Store']);
}

async function main(): Promise<void> {
  const cmd = process.argv[2] ?? '';
  const commands: Record<string, () => Promise<void>> = {
    lane: cmdLane, begin: cmdBegin, submitted: () => cmdFinish(true), failed: () => cmdFinish(false), poll: cmdPoll, tag: cmdTag,
    'shots-base': cmdShotsBase,
  };
  const run = commands[cmd];
  if (!run) {
    console.log(`::error::app-review.ts: Befehl ${Object.keys(commands).join(' | ')}`);
    process.exit(1);
  }
  try {
    await run();
  } catch (e) {
    console.log(`::error::${(e as Error).message}`);
    process.exit(1);
  }
}

if (import.meta.main) await main();
