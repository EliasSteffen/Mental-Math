// Hinweise auf dem Ergebnis einer Runde (v13, DOM-frei): Erinnerung anbieten, Konto anbieten, Freund herausfordern.
// Hier stehen alle Regeln – wann welche Art erscheint, Vorrang, Pausen, Obergrenzen. Die Karten selbst melden die Pakete
// über features/nudge.ts an. Höchstens ein Hinweis je Ergebnis und höchstens einer am Tag (alle Arten zusammen).
// Die Merker liegen geräte-lokal in localStorage (nicht in den Einstellungen, nicht im Sync).
import { dayKey } from './progress.ts';

export type NudgeKind = 'reminder' | 'account' | 'duel';
/** Reihenfolge = Vorrang */
export const NUDGE_KINDS: readonly NudgeKind[] = ['reminder', 'account', 'duel'];

/** Merker je Art (localStorage `mm.nudge.<kind>`) */
export interface OfferState {
  /** So oft schon gezeigt (beim Hinweis „Herausfordern“: seit dem letzten Teilen) */
  shown: number;
  /** Zuletzt gezeigt (ms; 0 = nie) */
  lastAt: number;
  /** Erledigt (angenommen oder „Nein danke“): nie wieder zeigen */
  done: boolean;
}

export const NO_OFFER: OfferState = { shown: 0, lastAt: 0, done: false };

const DAY_MS = 86_400_000;

/** Erinnerung: höchstens zweimal, das zweite Mal frühestens zwei Tage nach dem ersten. */
export const REMINDER_MAX = 2;
export const REMINDER_PAUSE_MS = 2 * DAY_MS;
/** Konto: höchstens dreimal, je drei Tage Pause; nach der Daily ab der 2. Runde, sonst ab 3 Runden an 2 Tagen. */
export const ACCOUNT_MAX = 3;
export const ACCOUNT_PAUSE_MS = 3 * DAY_MS;
export const ACCOUNT_MIN_ROUNDS_DAILY = 2;
export const ACCOUNT_MIN_ROUNDS = 3;
export const ACCOUNT_MIN_DAYS = 2;
/** Herausfordern: nach guten Runden ab der 2. Runde, je zwei Tage Pause, höchstens viermal in Folge ohne Teilen. */
export const DUEL_MAX = 4;
export const DUEL_PAUSE_MS = 2 * DAY_MS;
export const DUEL_MIN_ROUNDS = 2;
export const DUEL_MIN_ACCURACY = 0.8;
/** Modi ohne Hinweis „Herausfordern“: schon ein Duell, persönliche Wiederholungen bzw. der Einstufungstest */
export const DUEL_SKIP_MODES: readonly string[] = ['duel', 'retry', 'review', 'warmup', 'placement'];

export interface NudgeRound {
  /** Session-Modus ('all', 'daily', Kategorie, Subtyp, 'chain', 'case:…', 'parallel', 'duel', 'retry', 'review', 'warmup' …) */
  mode: string;
  n: number;
  correct: number;
  /** Beginn der Runde (ms) – Uhrzeit-Vorschlag der Erinnerung */
  startedAt: number;
  /** Neue Bestzeit in dieser Runde */
  newBest: boolean;
  /** Gewertete Runde (Daily mit Konto, Wettbewerb) */
  ranked: boolean;
}

export interface NudgeInput {
  now: number;
  round: NudgeRound;
  /** alle abgeschlossenen Runden inkl. dieser (getSessions()) */
  sessions: ReadonlyArray<{ ts: number; n: number }>;
  /** Rundgang mit Demo-Daten */
  demo: boolean;
  reminder: { available: boolean; enabled: boolean; denied: boolean; state: OfferState };
  account: { available: boolean; state: OfferState };
  duel: { state: OfferState };
}

/** Abgeschlossene Runden (mit Aufgaben und gültigem Zeitpunkt). */
function playedRounds(sessions: NudgeInput['sessions']): number[] {
  return sessions.filter((s) => s.n > 0 && Number.isFinite(s.ts)).map((s) => s.ts);
}

const since = (now: number, state: OfferState): number => now - state.lastAt;

function reminderDue(i: NudgeInput, rounds: number): boolean {
  const r = i.reminder;
  if (!r.available || r.enabled || r.denied || r.state.done || r.state.shown >= REMINDER_MAX || rounds < 1) return false;
  return r.state.shown === 0 || since(i.now, r.state) >= REMINDER_PAUSE_MS;
}

function accountDue(i: NudgeInput, rounds: number[]): boolean {
  const a = i.account;
  if (!a.available || a.state.done || a.state.shown >= ACCOUNT_MAX) return false;
  if (a.state.shown > 0 && since(i.now, a.state) < ACCOUNT_PAUSE_MS) return false;
  if (i.round.mode === 'daily' && rounds.length >= ACCOUNT_MIN_ROUNDS_DAILY) return true;
  return rounds.length >= ACCOUNT_MIN_ROUNDS && new Set(rounds.map((ts) => dayKey(ts))).size >= ACCOUNT_MIN_DAYS;
}

/** Gute Runde: mindestens 80 % richtig oder eine neue Bestzeit. */
export function goodRound(round: Pick<NudgeRound, 'n' | 'correct' | 'newBest'>): boolean {
  return round.newBest || (round.n > 0 && round.correct / round.n >= DUEL_MIN_ACCURACY);
}

function duelDue(i: NudgeInput, rounds: number): boolean {
  const d = i.duel.state;
  if (DUEL_SKIP_MODES.includes(i.round.mode) || !goodRound(i.round) || rounds < DUEL_MIN_ROUNDS) return false;
  if (d.done || d.shown >= DUEL_MAX) return false;
  return d.shown === 0 || since(i.now, d) >= DUEL_PAUSE_MS;
}

/** Heute schon ein Hinweis (gleicher lokaler Kalendertag, gleich welcher Art)? */
export function nudgedToday(now: number, states: readonly OfferState[]): boolean {
  const today = dayKey(now);
  return states.some((s) => s.lastAt > 0 && dayKey(s.lastAt) === today);
}

/** Welche Arten auf diesem Ergebnis erlaubt sind, in der Reihenfolge des Vorrangs. */
export function eligibleNudges(i: NudgeInput): NudgeKind[] {
  if (i.demo || i.round.ranked || i.round.n <= 0) return [];
  if (nudgedToday(i.now, [i.reminder.state, i.account.state, i.duel.state])) return [];
  const rounds = playedRounds(i.sessions);
  const due: Record<NudgeKind, boolean> = {
    reminder: reminderDue(i, rounds.length),
    account: accountDue(i, rounds),
    duel: duelDue(i, rounds.length),
  };
  return NUDGE_KINDS.filter((k) => due[k]);
}

/** Welcher Hinweis auf diesem Ergebnis erscheint (Vorrang reminder > account > duel) oder null. */
export function pickNudge(i: NudgeInput): NudgeKind | null {
  return eligibleNudges(i)[0] ?? null;
}

/** Merker nach dem Zeigen. */
export function recordShown(state: OfferState, now: number): OfferState {
  return { ...state, shown: state.shown + 1, lastAt: now };
}

/* ---------- Speicher ---------- */

export const nudgeKey = (kind: NudgeKind): string => `mm.nudge.${kind}`;

export function parseOffer(raw: string | null): OfferState {
  try {
    const v: unknown = JSON.parse(raw ?? 'null');
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return { ...NO_OFFER };
    const o = v as Record<string, unknown>;
    const n = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0);
    return { shown: Math.floor(n(o.shown)), lastAt: n(o.lastAt), done: o.done === true };
  } catch {
    return { ...NO_OFFER };
  }
}

export type NudgeStorage = Pick<Storage, 'getItem' | 'setItem'>;

function store(s?: NudgeStorage | null): NudgeStorage | null {
  if (s !== undefined) return s;
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

export function readOffer(kind: NudgeKind, s?: NudgeStorage | null): OfferState {
  try { return parseOffer(store(s)?.getItem(nudgeKey(kind)) ?? null); } catch { return { ...NO_OFFER }; }
}

export function writeOffer(kind: NudgeKind, state: OfferState, s?: NudgeStorage | null): void {
  try { store(s)?.setItem(nudgeKey(kind), JSON.stringify(state)); } catch { /* ohne Speicher: höchstens einmal mehr zeigen */ }
}
