// Anonyme Nutzungsstatistik (docs/PLAN-v13-fundament.md Paket M): abschließender Ereigniskatalog, Prüfung, Routen-
// Normalisierung und der Puffer-/Bündel-Kern. DOM-frei und ohne Importe: Client (features/nutzung.ts) und Server
// (server/nutzung.ts) benutzen dieselbe Prüfung. Keine Kennung, keine Inhalte – nur Aufzählungswerte und grobe Zahlen.
// Dateiname ist Absicht: Inhaltsblocker blocken Pfade mit bestimmten Wörtern (tests/blocker-safe-paths.test.ts).

export type UsagePlatform = 'ios' | 'web' | 'pwa';
export type UsageLang = 'de' | 'en';

/** Wert eines Datenfelds: Aufzählung, ganze Zahl im Bereich oder kurzer Text nach Muster. */
type ValueSpec =
  | { t: 'enum'; v: readonly string[] }
  | { t: 'num'; v: readonly number[] }
  | { t: 'int'; min: number; max: number }
  | { t: 'str'; re: RegExp; max: number };

interface EventSpec {
  /** Pflichtfelder */
  req: Readonly<Record<string, ValueSpec>>;
  /** Optionale Felder */
  opt?: Readonly<Record<string, ValueSpec>>;
}

const enumOf = (...v: string[]): ValueSpec => ({ t: 'enum', v });
const slug = (max: number): ValueSpec => ({ t: 'str', re: /^[a-z0-9_.:-]+$/, max });

/** Einstiege, deren Antippen gezählt wird (`data-n` am Element). Abschließend – neue Einträge nur per Plan. */
export const TAP_IDS = [
  // Heute: Empfehlung, Kacheln, Kategorien und weitere Modi (Telefon: Sheets)
  'home.hero', 'home.daily', 'home.quests', 'home.case', 'home.mixed', 'home.categories', 'home.modes',
  'home.category', 'home.chain', 'home.parallel', 'home.estimate', 'home.custom', 'home.race', 'home.placement',
  // Zeilen der Sheets „Kategorien“ und „Weitere Modi“
  'sheet.category', 'sheet.placement', 'sheet.chain', 'sheet.parallel', 'sheet.focus', 'sheet.estimate', 'sheet.custom', 'sheet.race',
  // Erfolge: Abschnitte der Übersicht
  'ach.card', 'ach.quests', 'ach.league', 'ach.badges', 'ach.cards', 'ach.shop', 'ach.stats',
  // Wettkampf: Karten und Zeilen
  'compete.daily', 'compete.race', 'compete.duel', 'compete.board', 'compete.boardWeek', 'compete.challenge',
  'compete.group', 'compete.createGroup', 'compete.joinGroup', 'compete.practice',
  // Ergebnis: Knöpfe der Leiste
  'result.again', 'result.done', 'result.retry', 'result.share', 'result.board',
  // v16 Gehirn-Workout (docs/PLAN-v16-gehirn-workout.md): Heute, Spiele, Bereichsseite
  'today.workout', 'today.pick', 'today.case',
  'games.case', 'games.free', 'games.custom', 'games.placement', 'games.duel', 'games.race', 'games.compete',
  'games.sprint', 'games.chain', 'games.estimate', 'games.parallel', 'games.grid', 'games.rings', 'games.fly', 'games.vanish', 'games.chimp',
  'games.sequence', 'games.balance', 'games.anagram', 'games.opposite', 'games.flanker', 'games.gonogo', // v16 B2: Denkspiele
  'games.digits', 'games.lights', 'games.pattern', 'games.seen', 'games.verify', 'games.compare', 'games.target', // v17
  'workout.more', 'workout.finish', 'today.more', // v17 Weiter mischen
  'domain.play',
  // v18 Schwerpunkt (docs/PLAN-v18-schwerpunkt.md): Start-Frage, Heute, Sheet „Mehr“
  'emph.training', 'emph.math', 'emph.brain', 'emph.close', 'today.training', 'today.length', 'sheet.workout',
  'prof.training', 'prof.math', 'prof.brain', // Wechsel unter Profil → Training
] as const;
export type TapId = (typeof TAP_IDS)[number];

export const ROUND_SOURCES = ['hero', 'tile', 'sheet', 'lernen', 'reminder', 'shortcut', 'share', 'other'] as const;
export type RoundSource = (typeof ROUND_SOURCES)[number];

export const ONB_STEPS = ['welcome', 'tour_skip', 'tour_done', 'placement_start', 'placement_done', 'account_offer', 'first_round'] as const;
export const REMINDER_KINDS = ['daily', 'streak', 'review', 'tip'] as const;
export const ERROR_WHERE = ['boot', 'route', 'global', 'promise'] as const;

/** Ereigniskatalog (§1.2). `page` ist der Seitenaufruf und steht nicht hier. */
const CATALOG: Readonly<Record<string, EventSpec>> = {
  day_active: {
    req: {
      k: { t: 'str', re: /^\d{4}-W\d{2}$/, max: 8 },
      t: { t: 'int', min: 0, max: 400 },
    },
  },
  onb: { req: { s: enumOf(...ONB_STEPS) } },
  round: {
    req: {
      m: slug(40), c: slug(24), n: { t: 'int', min: 0, max: 100 },
      acc: { t: 'num', v: [0, 25, 50, 75, 100] }, src: enumOf(...ROUND_SOURCES),
    },
  },
  tap: { req: { id: enumOf(...TAP_IDS) } },
  reminder: { req: { a: enumOf('on', 'off', 'opened') }, opt: { kind: enumOf(...REMINDER_KINDS) } },
  share: { req: { kind: enumOf('card', 'duel', 'race', 'group') } },
  account: { req: { a: enumOf('created', 'signed_in', 'deleted') } },
  review_ask: { req: {} },
  error: {
    req: {
      fp: { t: 'str', re: /^[a-z0-9]{4,16}$/, max: 16 },
      msg: { t: 'str', re: /^[^\u0000-\u001f\u007f]*$/, max: 120 },
      at: { t: 'str', re: /^[\w./:@-]*$/, max: 80 },
      r: { t: 'str', re: /^[a-z0-9/-]*$/, max: 40 },
      w: enumOf(...ERROR_WHERE),
      b: { t: 'str', re: /^[\w.-]*$/, max: 24 },
    },
  },
};

export const EVENT_NAMES: readonly string[] = ['page', ...Object.keys(CATALOG)];

/** Automatische Felder jedes Ereignisses: Plattform, Version, Sprache. */
const AUTO: Readonly<Record<string, ValueSpec>> = {
  p: enumOf('ios', 'web', 'pwa'),
  v: { t: 'str', re: /^[\w.+-]+$/, max: 24 },
  l: enumOf('de', 'en'),
};

export type DataValue = string | number;
export type EventData = Record<string, DataValue>;

/** Ereignis auf der Leitung und im Puffer. */
export interface WireEvent {
  /** Name aus dem Katalog oder `page` */
  n: string;
  /** Seite (normalisierte Route), bei `page` Pflicht */
  u?: string;
  d: EventData;
  /** Zeitpunkt (ms) */
  ts: number;
}

export interface Batch { b: string; e: WireEvent[] }

/** Normalisierte Route: nur Namen, keine IDs, Codes oder Query. */
export const URL_RE = /^\/[a-z0-9-]{1,24}(\/[a-z0-9-]{1,24}){0,2}$/;

export const MAX_BUFFER = 200;
export const MAX_BATCH = 25;
/** Ereignisse, die älter sind, schickt der Server ohne Zeitstempel weiter (Zeit der Annahme). */
export const MAX_AGE_MS = 7 * 86_400_000;

function valueOk(spec: ValueSpec, v: unknown): boolean {
  switch (spec.t) {
    case 'enum': return typeof v === 'string' && spec.v.includes(v);
    case 'num': return typeof v === 'number' && spec.v.includes(v);
    case 'int': return typeof v === 'number' && Number.isInteger(v) && v >= spec.min && v <= spec.max;
    case 'str': return typeof v === 'string' && v.length <= spec.max && spec.re.test(v);
  }
}

const isObj = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === 'object' && !Array.isArray(x);

/** Grund der Ablehnung oder null, wenn Name und Daten (ohne automatische Felder) zum Katalog passen. */
export function checkEvent(name: string, data: unknown): string | null {
  const spec = Object.hasOwn(CATALOG, name) ? CATALOG[name] : undefined;
  if (!spec) return `unbekanntes Ereignis „${name}“`;
  if (!isObj(data)) return 'Daten fehlen';
  const opt = spec.opt ?? {};
  for (const [k, v] of Object.entries(data)) {
    const s = Object.hasOwn(spec.req, k) ? spec.req[k] : Object.hasOwn(opt, k) ? opt[k] : undefined;
    if (!s) return `unbekannter Schlüssel „${k}“`;
    if (!valueOk(s, v)) return `ungültiger Wert für „${k}“`;
  }
  for (const k of Object.keys(spec.req)) if (!Object.hasOwn(data, k)) return `Schlüssel „${k}“ fehlt`;
  return null;
}

/** Ein Ereignis der Leitung prüfen (Server und Puffer beim Laden); liefert die bereinigte Kopie oder null. */
export function parseWireEvent(raw: unknown): WireEvent | null {
  if (!isObj(raw) || typeof raw.n !== 'string' || !isObj(raw.d)) return null;
  const { n, u, d, ts } = raw;
  if (u !== undefined && (typeof u !== 'string' || !URL_RE.test(u))) return null;
  if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) return null;
  const own: EventData = {};
  const auto: EventData = {};
  for (const [k, v] of Object.entries(d)) {
    if (typeof v !== 'string' && typeof v !== 'number') return null;
    if (Object.hasOwn(AUTO, k)) {
      const spec = AUTO[k];
      if (!spec || !valueOk(spec, v)) return null;
      auto[k] = v;
    } else {
      own[k] = v;
    }
  }
  if (n === 'page') {
    if (u === undefined || Object.keys(own).length > 0) return null;
  } else if (checkEvent(n, own) !== null) {
    return null;
  }
  const out: WireEvent = { n, d: { ...own, ...auto }, ts: Math.round(ts) };
  if (u !== undefined) out.u = u;
  return out;
}

/** Ganzes Bündel prüfen: `{ b: string(16–40), e: Array(1–25) }`, jedes Ereignis nach Katalog. */
export function parseBatch(raw: unknown): Batch | null {
  if (!isObj(raw)) return null;
  const { b, e } = raw;
  if (typeof b !== 'string' || b.length < 16 || b.length > 40 || !/^[A-Za-z0-9_-]+$/.test(b)) return null;
  if (!Array.isArray(e) || e.length < 1 || e.length > MAX_BATCH) return null;
  const out: WireEvent[] = [];
  for (const x of e) {
    const ev = parseWireEvent(x);
    if (!ev) return null;
    out.push(ev);
  }
  return { b, e: out };
}

/* ---------- Routen ---------- */

/** Erste Pfadsegmente der App → Seitenname (Alias `analyse`/`settings` wie im Router). */
const FIRST: Readonly<Record<string, string>> = {
  lernen: 'lernen', erfolge: 'erfolge', fortschritt: 'fortschritt', analyse: 'fortschritt', profil: 'profil', settings: 'profil',
  chain: 'chain', case: 'case', parallel: 'parallel', fokus: 'fokus', custom: 'custom', wettbewerbe: 'wettbewerbe', einstufung: 'einstufung',
  quests: 'quests', rennen: 'rennen', duell: 'duell', rangliste: 'rangliste', challenge: 'challenge', train: 'train',
};
const ACH_TABS: readonly string[] = ['liga', 'orden', 'karten', 'shop'];

/**
 * Seitenname einer Hash-Route ohne Parameter: `#/rennen/<id>/live` → `/rennen/live`, `#/lernen/pct.of` → `/lernen/detail`,
 * `#/train/mult.2x1?n=5` → `/train`, `#/` → `/heute`. Unbekanntes fällt auf `/heute` (wie der Router).
 */
export function normalizeRoute(hash: string): string {
  const raw = String(hash).replace(/^#\/?/, '');
  const [path = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  const p0 = parts[0] ?? '';
  const first = Object.hasOwn(FIRST, p0) ? FIRST[p0] : undefined;
  if (!first) return '/heute';
  const p1 = parts[1];
  switch (first) {
    case 'lernen': return p1 ? '/lernen/detail' : '/lernen';
    case 'erfolge': return p1 && ACH_TABS.includes(p1) ? `/erfolge/${p1}` : '/erfolge';
    case 'profil': return p1 && /^[a-z-]{1,24}$/.test(p1) ? `/profil/${p1}` : '/profil';
    case 'rennen':
      if (p1 === 'reihum') return '/rennen/reihum';
      if (p1 && parts[2] === 'live') return '/rennen/live';
      return p1 ? '/rennen/gruppe' : '/rennen';
    default: return `/${first}`;
  }
}

/* ---------- Erinnerungen (?src=reminder) ---------- */

/** Ziel einer Erinnerung kennzeichnen, damit der Router das Öffnen zählen kann. */
export function withReminderSrc(url: string, kind: string): string {
  return `${url}${url.includes('?') ? '&' : '?'}src=reminder&k=${kind}`;
}

/** `src=reminder` und `k` aus einer Hash-Route entfernen; `kind` ist die Art der Erinnerung (oder null ohne Kennzeichen). */
export function stripReminderSrc(hash: string): { hash: string; kind: string | null } {
  const i = hash.indexOf('?');
  if (i < 0) return { hash, kind: null };
  const q = new URLSearchParams(hash.slice(i + 1));
  if (q.get('src') !== 'reminder') return { hash, kind: null };
  const k = q.get('k') ?? '';
  q.delete('src');
  q.delete('k');
  const rest = q.toString();
  const kind = (REMINDER_KINDS as readonly string[]).includes(k) ? k : 'daily';
  return { hash: `${hash.slice(0, i)}${rest ? `?${rest}` : ''}`, kind };
}

/* ---------- Wiederkehr ohne Kennung ---------- */

const dayNumber = (ts: number): number => {
  const d = new Date(ts);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
};

/** ISO-Woche des (lokalen) Tages: `2026-W49`. */
export function isoWeekKey(ts: number): string {
  const d = new Date(ts);
  const day = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const wd = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - wd); // Donnerstag der Woche bestimmt das Jahr
  const year = day.getUTCFullYear();
  const week = Math.ceil(((day.getTime() - Date.UTC(year, 0, 1)) / 86_400_000 + 1) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** `k` (Kohorte) und `t` (Tage seit dem ersten Nutzungstag, höchstens 400); ohne Verlauf: diese Woche, 0. */
export function dayActiveData(firstTs: number | null, now: number): { k: string; t: number } {
  const first = firstTs !== null && firstTs > 0 && firstTs <= now ? firstTs : now;
  return { k: isoWeekKey(first), t: Math.min(400, Math.max(0, dayNumber(now) - dayNumber(first))) };
}

/** Kalendertag (lokal) als Text, für „höchstens 1× je Tag“. */
export const usageDayKey = (ts: number): string => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/* ---------- Runden ---------- */

/** Aufgaben-Routen: Hier beginnt eine Runde (Quelle der Runde wird beim Betreten festgehalten). */
export const PLAY_PAGES: readonly string[] = ['/train', '/case', '/chain', '/parallel', '/fokus', '/challenge', '/einstufung', '/rennen/reihum', '/rennen/gruppe', '/rennen/live', '/workout', '/sprint', '/spiel']; // v16: Workout, Sprint, Denkspiele

/** Daten des Ereignisses `round`: Modus (ohne Vorlagen-Namen), Kategorie, Anzahl, Trefferquote auf 25 % gerundet. */
export function roundData(
  s: { mode: string; n: number; correct: number }, categoryOf: (mode: string) => string, src: RoundSource,
): EventData {
  const mode = s.mode.startsWith('case:') ? 'case' : s.mode;
  const m = /^[a-z0-9_.:-]{1,40}$/.test(mode) ? mode : 'other';
  const c = /^[a-z0-9_.:-]{1,24}$/.test(categoryOf(mode)) ? categoryOf(mode) : 'all';
  const n = Math.max(0, Math.min(100, Math.round(s.n)));
  const pct = s.n > 0 ? (s.correct / s.n) * 100 : 0;
  const acc = Math.max(0, Math.min(100, Math.round(pct / 25) * 25));
  return { m, c, n, acc, src };
}

/* ---------- Tracker (Puffer, Bündel) ---------- */

export type SendResult = 'ok' | 'drop' | 'retry' | 'pause';

/* ---------- Einwilligung (§ 25 TDDDG, docs/PLAN-v13-fundament.md §5 D1) ---------- */

/**
 * Fassung der Einwilligungsfrage (ui/usage-consent.ts). Erhöhen, wenn sich Zweck oder Umfang wesentlich ändern: Dann
 * gilt eine frühere Antwort nicht mehr, die Statistik ist aus, und die App fragt einmal neu.
 */
export const CONSENT_VERSION = 1;

export interface ConsentState {
  /** Antwort auf die Frage bzw. Schalter im Profil */
  usageStats: boolean;
  /** Fassung der zuletzt beantworteten Frage; 0 = nie gefragt */
  usageAsked: number;
}

/** Darf gezählt, gepuffert und gesendet werden? Nur mit einem Ja auf die aktuelle Fassung der Frage. */
export function usageAllowed(s: ConsentState): boolean {
  return s.usageStats === true && s.usageAsked >= CONSENT_VERSION;
}

export interface ConsentAskInput {
  usageAsked: number;
  /** Begrüßung erledigt – Neulinge fragt die Begrüßung selbst (app.ts), vor allem anderen */
  onboardingDone: boolean;
  /** Rundgang, Demo-Daten, Store-Aufnahme oder Screenshot-Test: nicht fragen */
  quiet: boolean;
  /** Tab-Startseite (Heute, Lernen, Wettkampf, Profil) */
  tabStart: boolean;
  /** Dialog, Sheet, Toast oder Hinweis liegt darüber */
  overlay: boolean;
}

/**
 * Bestandsnutzer (router.ts nach jedem Zeichnen): 'show' jetzt fragen, 'retry' kurz darauf erneut prüfen, 'wait' beim
 * nächsten Zeichnen einer Seite, 'drop' nie mehr (aktuelle Fassung schon beantwortet).
 */
export function consentAskStep(i: ConsentAskInput): 'show' | 'retry' | 'wait' | 'drop' {
  if (i.usageAsked >= CONSENT_VERSION) return 'drop';
  if (i.quiet || !i.onboardingDone || !i.tabStart) return 'wait';
  return i.overlay ? 'retry' : 'show';
}

export interface TrackerDeps {
  now(): number;
  load(key: string): string | null;
  save(key: string, value: string | null): void;
  /** Abschalter; aus → nichts wird gepuffert oder gesendet */
  enabled(): boolean;
  context(): { p: UsagePlatform; v: string; l: UsageLang };
  /** Bündel senden; ok/drop = erledigt, retry = später mit derselben Id, pause = 24 h Pause (503) */
  send(batch: Batch): Promise<SendResult>;
  newId(): string;
  /** Test: unbekannte Ereignisse werfen statt still verworfen zu werden */
  strict?: boolean;
}

export const KEY_BUFFER = 'mm.n.buf';
export const KEY_OUT = 'mm.n.out';
export const KEY_DAY = 'mm.n.day';
export const KEY_PAUSE = 'mm.n.pause';
export const PAUSE_MS = 86_400_000;

export interface Tracker {
  track(name: string, data?: EventData): boolean;
  page(hash: string): void;
  /** `day_active`, höchstens 1× je Kalendertag; `firstTs` (erster Nutzungstag aus dem Verlauf) wird nur bei Bedarf geholt */
  dayActive(firstTs: () => number | null): boolean;
  flush(): Promise<void>;
  /** Puffer und offenes Bündel verwerfen (Abschalter) */
  clear(): void;
  /** Zahl gepufferter Ereignisse (offenes Bündel eingeschlossen) */
  pending(): number;
  /** Aktuelle normalisierte Seite */
  currentPage(): string | null;
}

export function createTracker(deps: TrackerDeps): Tracker {
  let current: string | null = null;
  let flushing = false;

  const readList = (key: string): WireEvent[] => {
    try {
      const raw: unknown = JSON.parse(deps.load(key) ?? '[]');
      if (!Array.isArray(raw)) return [];
      return raw.map(parseWireEvent).filter((x): x is WireEvent => x !== null);
    } catch {
      return [];
    }
  };
  const readOut = (): Batch | null => {
    try {
      const raw: unknown = JSON.parse(deps.load(KEY_OUT) ?? 'null');
      return parseBatch(raw);
    } catch {
      return null;
    }
  };
  const push = (ev: WireEvent): void => {
    try {
      deps.save(KEY_BUFFER, JSON.stringify([...readList(KEY_BUFFER), ev].slice(-MAX_BUFFER)));
    } catch { /* Speicher voll oder gesperrt: Statistik ist nie wichtiger als die App */ }
  };

  const api: Tracker = {
    track(name, data = {}) {
      try {
        if (!deps.enabled()) return false;
        const bad = checkEvent(name, data);
        if (bad !== null) {
          if (deps.strict) throw new Error(`Nutzungsstatistik: ${bad}`);
          return false;
        }
        const ev: WireEvent = { n: name, d: { ...data, ...deps.context() }, ts: deps.now() };
        if (current) ev.u = current;
        push(ev);
        return true;
      } catch (e) {
        if (deps.strict) throw e;
        return false;
      }
    },
    page(hash) {
      try {
        if (!deps.enabled()) return;
        const url = normalizeRoute(hash);
        if (url === current) return;
        current = url;
        push({ n: 'page', u: url, d: { ...deps.context() }, ts: deps.now() });
      } catch { /* nie nach außen */ }
    },
    dayActive(firstTs) {
      try {
        if (!deps.enabled()) return false;
        const key = usageDayKey(deps.now());
        if (deps.load(KEY_DAY) === key) return false;
        deps.save(KEY_DAY, key);
        return api.track('day_active', dayActiveData(firstTs(), deps.now()));
      } catch {
        return false;
      }
    },
    async flush() {
      if (flushing) return;
      flushing = true;
      try {
        if (!deps.enabled()) { api.clear(); return; }
        const until = Number(deps.load(KEY_PAUSE) ?? 0);
        if (until > deps.now()) return;
        for (let i = 0; i < 4; i++) {
          let out = readOut();
          if (!out) {
            const buf = readList(KEY_BUFFER);
            if (buf.length === 0) { deps.save(KEY_OUT, null); return; }
            out = { b: deps.newId(), e: buf.slice(0, MAX_BATCH) };
            deps.save(KEY_OUT, JSON.stringify(out));
            deps.save(KEY_BUFFER, buf.length > MAX_BATCH ? JSON.stringify(buf.slice(MAX_BATCH)) : null);
          }
          const r = await deps.send(out);
          if (r === 'pause') { deps.save(KEY_PAUSE, String(deps.now() + PAUSE_MS)); return; }
          if (r === 'retry') return;
          deps.save(KEY_OUT, null);
        }
      } catch { /* nie nach außen */ } finally {
        flushing = false;
      }
    },
    clear() {
      try {
        deps.save(KEY_BUFFER, null);
        deps.save(KEY_OUT, null);
      } catch { /* egal */ }
    },
    pending() {
      return readList(KEY_BUFFER).length + (readOut()?.e.length ?? 0);
    },
    currentPage: () => current,
  };
  return api;
}
