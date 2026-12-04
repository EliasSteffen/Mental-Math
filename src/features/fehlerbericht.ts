// Fehlerberichte (docs/PLAN-v13-fundament.md Paket F): erfasst unbehandelte Fehler, den Fehlerpfad des Routers und
// Startfehler und meldet sie als Ereignis `error` über die Nutzungsstatistik (features/nutzung.ts → /api/n → Umami).
// Nur ein Fingerabdruck, eine gekürzte und bereinigte Meldung und die Stelle (Datei:Zeile unter /js/) – keine Stacks,
// keine Daten. Gedrosselt: je Fingerabdruck 1× je App-Start, höchstens 10 je Start und 30 je Tag. Wirft nie nach außen.
// Der Abschalter der Statistik gilt auch hier (track() sendet dann nichts).
import { normalizeRoute } from '../core/nutzung.ts';
import type { EventData } from '../core/nutzung.ts';
import { BUILD_INFO } from '../generated/build-info.ts';
import { track, usageEnabled } from './nutzung.ts';

export type ErrorWhere = 'boot' | 'route' | 'global' | 'promise';

export const MAX_PER_START = 10;
export const MAX_PER_DAY = 30;
export const MAX_MSG = 120;

export interface ErrorInfo { name: string; message: string; stack: string }

/** Beliebigen geworfenen Wert als Fehlerbeschreibung lesen. */
export function describeError(x: unknown): ErrorInfo {
  if (x instanceof Error) return { name: x.name || 'Error', message: String(x.message ?? ''), stack: String(x.stack ?? '') };
  if (x !== null && typeof x === 'object') {
    const o = x as { name?: unknown; message?: unknown; stack?: unknown };
    if (typeof o.message === 'string') {
      return { name: typeof o.name === 'string' ? o.name : 'Error', message: o.message, stack: typeof o.stack === 'string' ? o.stack : '' };
    }
  }
  return { name: 'Error', message: typeof x === 'string' ? x : '', stack: '' };
}

/** Text aus `public/js/boot-guard.js` („Name: Meldung\n<Stack>“ bzw. „Laden fehlgeschlagen: <Adresse>“) → Beschreibung. */
export function parseBootError(text: string): ErrorInfo {
  const [first = '', ...rest] = text.split('\n');
  const m = /^([A-Za-z]*Error|DOMException|Error):\s*(.*)$/.exec(first);
  return m ? { name: m[1] ?? 'Error', message: m[2] ?? '', stack: rest.join('\n') } : { name: 'Error', message: first, stack: rest.join('\n') };
}

const EXTENSION = /(?:safari-web-extension|chrome-extension|moz-extension|safari-extension):\/\//;

/** Fehler, die nichts über die App sagen: abgebrochene Vorgänge, Erweiterungen, Browser-Rauschen. */
export function isIgnored(info: ErrorInfo): boolean {
  if (info.name === 'AbortError' || /\bAbortError\b/.test(info.message) || /^The (?:operation|user aborted a request)/.test(info.message)) return true;
  if (EXTENSION.test(info.stack) || EXTENSION.test(info.message)) return true;
  return /^ResizeObserver loop/.test(info.message);
}

/** Meldung für den Versand: ohne Adressen mit Query/Hash, Mail-Adressen und lange Zahlen; Leerraum zusammengefasst; ≤ 120 Zeichen. */
export function sanitizeMessage(raw: string, max: number = MAX_MSG): string {
  let s = String(raw)
    // Adressen: Herkunft entfällt, Pfad bleibt, Query und Hash fallen weg
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s/?#'")\]]*([^\s?#'")\]]*)[^\s'")\]]*/gi, '$1')
    .replace(/[^\s@'"]+@[^\s@'"]+\.[a-z]{2,}/gi, '#')
    .replace(/\d{5,}/g, '#')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length > max) s = `${s.slice(0, max - 1)}…`;
  return s;
}

/** Oberster eigener Stack-Rahmen (nur unter /js/) als `Pfad:Zeile`; sonst ''. Chrome, Safari und Firefox. */
export function topFrame(stack: string): string {
  for (const line of stack.split('\n')) {
    if (EXTENSION.test(line)) continue;
    const m = /(\/js\/[\w./-]+\.js):(\d+)(?::\d+)?/.exec(line);
    if (m) return `${m[1]}:${m[2]}`;
  }
  return '';
}

/** Für den Fingerabdruck: Zahlen, Hex-Folgen und lange Kennungen durch `#` ersetzen. */
function canonical(message: string): string {
  return sanitizeMessage(message, 400)
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '#')
    .replace(/\b(?=[A-Za-z]*\d)[A-Za-z0-9]{8,}\b/g, '#')
    .replace(/\d+/g, '#');
}

/** 53-Bit-Hash (cyrb53) als kurzer Text aus a–z, 0–9. */
function hash(s: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36).padStart(10, '0');
}

/**
 * Fingerabdruck aus Name, Meldung (Zahlen und Kennungen als `#`) und der Datei des obersten eigenen Rahmens – ohne Zeilennummer,
 * damit derselbe Fehler über Releases hinweg derselbe bleibt, solange die Datei gleich heißt.
 */
export function fingerprint(info: ErrorInfo): string {
  const file = topFrame(info.stack).replace(/:\d+$/, '');
  return hash(`${info.name}|${canonical(info.message)}|${file}`);
}

/** Daten des Ereignisses `error` (Katalog: core/nutzung.ts). */
export function buildReport(info: ErrorInfo, where: ErrorWhere, route: string, build: string): EventData {
  const msg = sanitizeMessage(info.name && info.name !== 'Error' ? `${info.name}: ${info.message}` : info.message);
  const r = /^[a-z0-9/-]*$/.test(route) ? route.slice(0, 40) : '';
  return {
    fp: fingerprint(info), msg, at: topFrame(info.stack).slice(0, 80), r, w: where,
    b: /^[\w.-]*$/.test(build) ? build.slice(0, 24) : '',
  };
}

export interface ReporterDeps {
  /** Einwilligung in Statistik und Fehlerberichte (core/nutzung.ts usageAllowed); ohne sie weder zählen noch melden */
  enabled(): boolean;
  /** Bericht übergeben (im Betrieb `track('error', …)`) */
  emit(data: EventData): void;
  now(): number;
  load(key: string): string | null;
  save(key: string, value: string): void;
  route(): string;
  build(): string;
}

export const KEY_DAY = 'mm.f.day';

export interface Reporter {
  /** true, wenn gemeldet wurde (nicht ignoriert, nicht gedrosselt) */
  report(error: unknown, where: ErrorWhere): boolean;
  /** Fehler aus dem Start-Wächter (`window.__mmBootErrors`) übernehmen */
  adoptBootErrors(list: unknown): number;
}

const dayOf = (ts: number): string => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

export function createReporter(deps: ReporterDeps): Reporter {
  const seen = new Set<string>();
  let sentThisStart = 0;

  /** Tageszähler prüfen und erhöhen; false = Tagesgrenze erreicht. */
  const countDay = (): boolean => {
    const today = dayOf(deps.now());
    let n = 0;
    try {
      const raw: unknown = JSON.parse(deps.load(KEY_DAY) ?? 'null');
      if (raw !== null && typeof raw === 'object') {
        const o = raw as { d?: unknown; n?: unknown };
        if (o.d === today && typeof o.n === 'number' && Number.isFinite(o.n)) n = o.n;
      }
    } catch { /* kaputter Zähler: von vorn */ }
    if (n >= MAX_PER_DAY) return false;
    try { deps.save(KEY_DAY, JSON.stringify({ d: today, n: n + 1 })); } catch { /* Speicher voll: weiter ohne Zähler */ }
    return true;
  };

  const api: Reporter = {
    report(error, where) {
      try {
        if (!deps.enabled()) return false; // ohne Einwilligung auch keinen Tageszähler auf dem Gerät
        const info = describeError(error);
        if (isIgnored(info)) return false;
        const data = buildReport(info, where, deps.route(), deps.build());
        const fp = String(data['fp']);
        if (seen.has(fp)) return false;
        if (sentThisStart >= MAX_PER_START) return false;
        if (!countDay()) return false;
        seen.add(fp);
        sentThisStart++;
        deps.emit(data);
        return true;
      } catch {
        return false; // der Fehlerbericht darf selbst nie zum Fehler werden
      }
    },
    adoptBootErrors(list) {
      if (!Array.isArray(list)) return 0;
      let n = 0;
      for (const x of list) {
        if (typeof x !== 'string') continue;
        if (api.report(parseBootError(x), 'boot')) n++;
      }
      return n;
    },
  };
  return api;
}

/* ---------- Betrieb ---------- */

const store = (): Storage | null => {
  try { return globalThis.localStorage ?? null; } catch { return null; }
};

const reporter = createReporter({
  enabled: () => usageEnabled(),
  emit: (data) => { track('error', data); },
  now: () => Date.now(),
  load: (k) => { try { return store()?.getItem(k) ?? null; } catch { return null; } },
  save: (k, v) => { try { store()?.setItem(k, v); } catch { /* egal */ } },
  route: () => normalizeRoute(typeof location !== 'undefined' ? location.hash : ''),
  build: () => BUILD_INFO.build,
});

/** Bis die Daten geladen sind, kann `track()` noch nicht prüfen, ob die Statistik an ist: Berichte warten hier. */
let ready = false;
const waiting: Array<{ error: unknown; where: ErrorWhere }> = [];

/** Fehler melden (Router, Start, globale Handler). Wirft nie. */
export function reportError(error: unknown, where: ErrorWhere): void {
  try {
    if (!ready) {
      if (waiting.length < MAX_PER_START) waiting.push({ error, where });
      return;
    }
    reporter.report(error, where);
  } catch { /* nie nach außen */ }
}

/** Nach `initStorage()`: Wartende Berichte und die Startfehler des Wächters übernehmen, ab jetzt direkt melden. */
export function startErrorReportsReady(): void {
  try {
    ready = true;
    for (const w of waiting.splice(0)) reporter.report(w.error, w.where);
    reporter.adoptBootErrors((globalThis as { __mmBootErrors?: unknown }).__mmBootErrors);
  } catch { /* nie nach außen */ }
}

let installed = false;

/** Früh beim Start: globale Handler setzen (vor allem anderen in app.ts). */
export function startErrorReports(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  try {
    window.addEventListener('error', (e: ErrorEvent) => {
      const t = e.target;
      // Ressourcen (Skripte, Stylesheets), die nicht laden: oft ein Inhaltsblocker – als Startfehler melden
      if (t && t !== window && t instanceof Element) {
        const url = t.getAttribute('src') ?? t.getAttribute('href') ?? '';
        if (url && (t.tagName === 'SCRIPT' || t.tagName === 'LINK')) reportError({ name: 'Error', message: `Laden fehlgeschlagen: ${url}` }, 'boot');
        return;
      }
      reportError(e.error ?? { name: 'Error', message: e.message }, 'global');
    }, true);
    window.addEventListener('unhandledrejection', (e: PromiseRejectionEvent) => { reportError(e.reason, 'promise'); });
  } catch { /* nie nach außen */ }
}
