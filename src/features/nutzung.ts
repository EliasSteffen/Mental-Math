// Anonyme Nutzungsstatistik, Client (docs/PLAN-v13-fundament.md Paket M): puffert Ereignisse in localStorage, sendet sie
// gebündelt an /api/n (eigene Domain; der Server reicht an Umami weiter) und zählt Seitenaufrufe und Antippen von
// Einstiegen (`data-n`). Keine Kennung, keine Inhalte. Blockiert nie und wirft nie nach außen. Standard an (Opt-out):
// Abschalter unter Profil → Hilfe; aus → nichts wird gepuffert oder gesendet (core/nutzung.ts usageAllowed).
// Kern und Katalog: src/core/nutzung.ts.
import {
  createTracker, normalizeRoute, PLAY_PAGES, roundData, stripReminderSrc, TAP_IDS, USAGE_CHOICE, usageAllowed,
} from '../core/nutzung.ts';
import type { Batch, EventData, RoundSource, SendResult, Tracker, TrackerDeps, UsagePlatform } from '../core/nutzung.ts';
import { CATEGORIES, SUBTYPES } from '../core/catalog.ts';
import { BUILD_INFO } from '../generated/build-info.ts';
import { getAttempts, getSessions, getSettings, isDemoData, onChange, onSessionAdded, setDeviceSettings } from '../data/storage.ts';
import { getLang } from '../i18n/index.ts';
import { apiUrl, isNative } from '../platform/index.ts';

const FLUSH_MS = 60_000;
/** So lange nach einem Antippen gilt der Einstieg als Quelle der Runde, die gleich beginnt. */
const SRC_WINDOW_MS = 3_000;

const store = (): Storage | null => {
  try { return globalThis.localStorage ?? null; } catch { return null; }
};

function platform(): UsagePlatform {
  if (isNative()) return 'ios';
  const nav = globalThis.navigator as (Navigator & { standalone?: boolean }) | undefined;
  const standalone = nav?.standalone === true || (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches);
  return standalone ? 'pwa' : 'web';
}

/** Demo-Daten (Rundgang), Store-Aufnahme (`mm-record`) und Screenshot-Tests (`mm-fixture`): nie senden. */
const quiet = (): boolean =>
  isDemoData() || document.querySelector('meta[name="mm-record"], meta[name="mm-fixture"]') !== null;

function newId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function send(batch: Batch): Promise<SendResult> {
  try {
    const res = await fetch(apiUrl('/api/n'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(batch), keepalive: true,
    });
    if (res.ok) return 'ok';
    if (res.status === 400 || res.status === 413) return 'drop'; // ungültig: nie wieder versuchen
    if (res.status === 503) return 'pause';
    return 'retry'; // 429, 5xx
  } catch {
    return 'retry'; // offline
  }
}

const deps: TrackerDeps = {
  now: () => Date.now(),
  load: (k) => { try { return store()?.getItem(k) ?? null; } catch { return null; } },
  save: (k, v) => { try { if (v === null) store()?.removeItem(k); else store()?.setItem(k, v); } catch { /* Speicher voll */ } },
  enabled: () => {
    try { return usageAllowed(getSettings()) && !quiet(); } catch { return false; }
  },
  context: () => ({ p: platform(), v: BUILD_INFO.version, l: getLang() }),
  send,
  newId,
};

let tracker: Tracker = createTracker(deps);

/** Für Tests: Tracker mit eigenen Abhängigkeiten ersetzen. */
export function _setTracker(t: Tracker): void { tracker = t; }

/** Darf jetzt gezählt und gemeldet werden (nicht ausgeschaltet, kein Rundgang, keine Aufnahme)? Auch für die Fehlerberichte. */
export function usageEnabled(): boolean { return deps.enabled(); }

/** Ereignis melden (Katalog: src/core/nutzung.ts); unbekannte oder ungültige werden verworfen, nie ein Fehler. */
export function track(name: string, data: EventData = {}): void {
  tracker.track(name, data);
}

/** Teilen melden – nur wenn es geklappt hat (nicht bei Abbruch oder Fehler). */
export function trackShare(kind: 'card' | 'duel' | 'race' | 'group', result: string): void {
  if (result === 'shared' || result === 'copied' || result === 'saved') tracker.track('share', { kind });
}

/* ---------- Quelle einer Runde ---------- */

let pending: { src: RoundSource; ts: number } | null = null;
let roundSrc: RoundSource | null = null;

const srcOfTap = (id: string): RoundSource => (id === 'home.hero' ? 'hero' : id.startsWith('home.') ? 'tile' : id.startsWith('sheet.') ? 'sheet' : 'other');

function playEntry(url: string, prev: string | null): void {
  if (!PLAY_PAGES.includes(url)) return;
  if (pending && Date.now() - pending.ts < SRC_WINDOW_MS) {
    roundSrc = pending.src;
    pending = null;
  } else if (prev === null || !PLAY_PAGES.includes(prev)) {
    roundSrc = prev === '/duell' ? 'share' : null;
  }
}

/** Seitenaufruf melden (Router, nach jedem Routenwechsel). Gleiche Seite hintereinander zählt einmal. */
export function notePage(hash: string): void {
  try {
    playEntry(normalizeRoute(hash), tracker.currentPage());
    tracker.page(hash);
  } catch { /* nie nach außen */ }
}

/**
 * `?src=reminder` aus der Adresse lesen und entfernen (Router, vor dem Zeichnen). Liefert die bereinigte Route oder null,
 * wenn nichts zu tun war.
 */
export function takeReminderSrc(hash: string): string | null {
  const r = stripReminderSrc(hash);
  if (r.kind === null) return null;
  try {
    tracker.track('reminder', { a: 'opened', kind: r.kind });
    pending = { src: 'reminder', ts: Date.now() };
  } catch { /* nie nach außen */ }
  return r.hash;
}

/* ---------- Start ---------- */

const KNOWN_TAPS: readonly string[] = TAP_IDS;

function onClick(e: MouseEvent): void {
  try {
    const target = e.target instanceof Element ? e.target : null;
    const el = target?.closest('[data-n]');
    const id = el?.getAttribute('data-n') ?? '';
    if (id && KNOWN_TAPS.includes(id)) {
      tracker.track('tap', { id });
      pending = { src: srcOfTap(id), ts: Date.now() };
      return;
    }
    // „Üben“ aus einer Lernen-Seite: Quelle „lernen“
    const link = target?.closest('a[href^="#/train"]');
    if (link && (tracker.currentPage() ?? '').startsWith('/lernen')) pending = { src: 'lernen', ts: Date.now() };
  } catch { /* nie nach außen */ }
}

const categoryOf = (mode: string): string => {
  if (Object.hasOwn(SUBTYPES, mode)) return SUBTYPES[mode]?.category ?? 'all';
  return CATEGORIES.some((c) => c.id === mode) ? mode : 'all';
};

/** Erster Nutzungstag: frühester Versuch bzw. früheste Runde (lokaler Verlauf); null bei leerem Verlauf. */
function firstUseTs(): number | null {
  let min = Infinity;
  for (const a of getAttempts()) if (a.ts > 0 && a.ts < min) min = a.ts;
  for (const s of getSessions()) if (s.ts > 0 && s.ts < min) min = s.ts;
  return Number.isFinite(min) ? min : null;
}

let started = false;

/** Statistik starten (nach initStorage und Router). Mehrfach aufrufbar. */
export function startUsage(): void {
  if (started) return;
  started = true;
  try {
    tracker.dayActive(firstUseTs);
    document.addEventListener('click', onClick, true);
    onSessionAdded((s) => {
      try {
        tracker.track('round', roundData(s, categoryOf, roundSrc ?? 'other'));
        roundSrc = null;
        if (getSessions().length === 1) tracker.track('onb', { s: 'first_round' });
      } catch { /* nie nach außen */ }
    });
    // Abschalter: Puffer sofort leeren
    onChange(() => { if (!deps.enabled()) tracker.clear(); });
    const flush = (): void => { void tracker.flush(); };
    setInterval(flush, FLUSH_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
      else tracker.dayActive(firstUseTs);
    });
    window.addEventListener('pagehide', flush);
    flush();
  } catch { /* nie nach außen */ }
}

/**
 * Schalter unter Profil → Hilfe (views/settings.ts): die eigene Wahl festhalten (nur dieses Gerät). Aus → Puffer leeren;
 * wieder an → die Seite, auf der man gerade ist, und den heutigen Tag melden (vorher war ja nichts gezählt).
 */
export function setUsageStats(on: boolean): void {
  setDeviceSettings({ usageStats: on, usageAsked: USAGE_CHOICE, usageAskedAt: Date.now() });
  if (!on) { tracker.clear(); return; }
  try {
    if (typeof location !== 'undefined') tracker.page(location.hash);
    tracker.dayActive(firstUseTs);
  } catch { /* nie nach außen */ }
}
