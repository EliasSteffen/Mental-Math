// POST /api/n – anonyme Nutzungsstatistik (docs/PLAN-v13-fundament.md §1.4). Prüft gebündelte Ereignisse gegen den
// Katalog (src/core/nutzung.ts, derselbe Code wie im Client) und reicht sie im Hintergrund an das selbst betriebene
// Umami weiter (POST <UMAMI_URL>/api/send). Antwortet sofort; Umami-Kaltstarts bremsen die App nie. Speichert nichts.
// Die Umami-Adresse und die Website-ID stehen nur in den Pages-Variablen UMAMI_URL und UMAMI_WEBSITE_ID.
import { MAX_AGE_MS, parseBatch } from '../src/core/nutzung.ts';
import type { WireEvent } from '../src/core/nutzung.ts';
import { isAppOrigin } from './app-origin.ts';
import { durableLimiter, memoryLimiter } from './rate-limit.ts';
import type { DoNamespace, LimitCheck, RateLimiter } from './rate-limit.ts';

export interface NutzungEnv {
  UMAMI_URL?: string;
  UMAMI_WEBSITE_ID?: string;
  RATE_LIMITER?: DoNamespace;
}

export interface NutzungDeps {
  fetchImpl?: typeof fetch;
  /** Pages Functions: `context.waitUntil` – die Weiterleitung läuft nach der Antwort weiter */
  waitUntil?: (p: Promise<unknown>) => void;
  now?: () => number;
  /** Zeitlimit je Umami-Aufruf (ms), Standard 5000 */
  timeoutMs?: number;
}

const MAX_BODY = 16 * 1024;
const MIN = 60_000;
const BATCH_TTL_MS = 10 * MIN;
const PER_MIN = 30;
const TIMEOUT_MS = 5_000;
/** Gleichzeitige Aufrufe an Umami je Bündel */
const PARALLEL = 5;
const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };

const err = (status: number, code: string): Response => new Response(JSON.stringify({ error: { code } }), { status, headers: JSON_HEADERS });
const noContent = (): Response => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

/** 30 Bündel/min je IP */
const ipChecks = (ip: string): LimitCheck[] => [{ key: `ip:${ip}:n:min`, windowMs: MIN, max: PER_MIN }];
/** Bündel-Id merken: der erste Treffer zählt, jeder weitere innerhalb von 10 min ist eine Wiederholung. Der „ip“-Parameter trägt die Id. */
const batchChecks = (id: string): LimitCheck[] => [{ key: `b:${id}`, windowMs: BATCH_TTL_MS, max: 1 }];

const ipMemory = memoryLimiter(ipChecks);
const batchMemory = memoryLimiter(batchChecks);
const ipLimiter = (env: NutzungEnv): RateLimiter =>
  env.RATE_LIMITER ? durableLimiter(env.RATE_LIMITER, ipMemory, { name: 'n', checksFor: ipChecks }) : ipMemory;
const batchLimiter = (env: NutzungEnv): RateLimiter =>
  env.RATE_LIMITER ? durableLimiter(env.RATE_LIMITER, batchMemory, { name: 'nb', checksFor: batchChecks }) : batchMemory;

const clean = (v: string | undefined): string => (v ?? '').trim();

/** Basisadresse von Umami: nur http(s), ohne Pfad-Ende-Schrägstrich; sonst null. */
function umamiBase(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.href.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function originOk(req: Request): boolean {
  if (isAppOrigin(req)) return true;
  const origin = req.headers.get('Origin');
  if (!origin) return false;
  try {
    return new URL(origin).host === new URL(req.url).host;
  } catch {
    return false;
  }
}

/** Ein Ereignis → Umami-Nutzlast (`type: 'event'`; ohne `name` ist es ein Seitenaufruf). */
function toPayload(ev: WireEvent, website: string, hostname: string, now: number): Record<string, unknown> {
  const lang = ev.d['l'] === 'en' ? 'en' : 'de';
  const payload: Record<string, unknown> = {
    website, hostname, url: ev.u ?? '/heute', language: lang, title: '', screen: '',
  };
  if (ev.n !== 'page') {
    payload['name'] = ev.n;
    payload['data'] = ev.d;
  } else {
    payload['data'] = ev.d;
  }
  // Nachgeholte Ereignisse behalten ihre Zeit, solange sie nicht zu alt sind (und nicht in der Zukunft liegen)
  if (ev.ts <= now && now - ev.ts < MAX_AGE_MS) payload['timestamp'] = Math.floor(ev.ts / 1000);
  return { type: 'event', payload };
}

async function forward(
  events: readonly WireEvent[], base: string, website: string, req: Request, deps: NutzungDeps, now: number,
): Promise<void> {
  const doFetch = deps.fetchImpl ?? fetch;
  const hostname = new URL(req.url).hostname;
  const ua = req.headers.get('User-Agent') ?? '';
  const ip = req.headers.get('CF-Connecting-IP') ?? '';
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'User-Agent': ua };
  if (ip) headers['X-Client-IP'] = ip;
  const send = async (ev: WireEvent): Promise<void> => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), deps.timeoutMs ?? TIMEOUT_MS);
    try {
      const res = await doFetch(`${base}/api/send`, {
        method: 'POST', headers, body: JSON.stringify(toPayload(ev, website, hostname, now)), signal: ctl.signal,
      });
      if (!res.ok) console.error(`nutzung: umami status ${res.status}`);
    } catch (e) {
      // Nur der Fehlertyp, nie Adresse oder Inhalt
      console.error(`nutzung: umami nicht erreichbar (${e instanceof Error ? e.name : 'unknown'})`);
    } finally {
      clearTimeout(timer);
    }
  };
  for (let i = 0; i < events.length; i += PARALLEL) await Promise.all(events.slice(i, i + PARALLEL).map(send));
}

export async function handleNutzung(req: Request, env: NutzungEnv, deps: NutzungDeps = {}): Promise<Response> {
  if (req.method !== 'POST') return err(405, 'method_not_allowed');
  const base = umamiBase(clean(env.UMAMI_URL));
  const website = clean(env.UMAMI_WEBSITE_ID);
  if (!base || !website) {
    console.error('nutzung: Konfiguration fehlt (UMAMI_URL, UMAMI_WEBSITE_ID)');
    return err(503, 'unavailable');
  }
  if (!originOk(req)) return err(400, 'invalid');
  const now = (deps.now ?? Date.now)();
  const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
  if (await ipLimiter(env).limited(ip, now)) return err(429, 'rate_limited');

  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return err(400, 'invalid');
  }
  if (raw.length > MAX_BODY) return err(413, 'too_large');
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return err(400, 'invalid');
  }
  const batch = parseBatch(body);
  if (!batch) return err(400, 'invalid');

  // Wiederholung desselben Bündels (Client hat die Antwort nicht gesehen): nichts erneut senden
  if (await batchLimiter(env).limited(batch.b, now)) return noContent();

  const job = forward(batch.e, base, website, req, deps, now);
  if (deps.waitUntil) deps.waitUntil(job);
  else void job;
  return noContent();
}
