// Das tägliche Gehirn-Workout (v16, docs/PLAN-v16-gehirn-workout.md §3), DOM-frei.
// Ein Plan sind drei Runden aus drei verschiedenen Bereichen (etwa fünf Minuten; seit den Denkspielen gibt es sechs
// Bereiche). Fest dabei sind der schwächste Bereich, wenn er ≥ 8 hinter dem stärksten liegt, und mit Ziel Case Interview
// Rechnen; die übrigen Plätze bekommen die Bereiche, die am längsten Pause hatten (Gleichstand löst der Tag). Im Bereich
// kommt das am längsten nicht gespielte Spiel dran; die Reihenfolge der Runden wechselt mit dem Tag.
// Der Lauf (welche Runden gespielt sind) liegt geräte-lokal; Laden und Speichern macht features/workout.ts.
// v17 (docs/PLAN-v17-gedaechtnis-mix-rechnen.md §3/§4.7): „Weiter mischen“ hängt beliebig viele Extra-Runden an den Lauf
// (nextMixRound, appendMixRound); mit Ziel Case Interview wählt Rechnen nur zwischen Sprint und Schätzen.
import type { CategoryId, FocusProgress } from '../types.ts';
import { CATEGORIES, mixCategories } from './catalog.ts';
import { mulberry32, seedFromString } from './daily.ts';
import { ACTIVE_DOMAINS, GAMES, gamesOf, isDomainId, workoutGamesOf, type DomainId, type GameId } from './domains.ts';
import type { BrainProfile } from './brain-profile.ts';

/** Runden je Workout (je ein Bereich). */
export const WORKOUT_ROUNDS = 3;
/** Abstand zum stärksten Bereich, ab dem der schwächste sicher dabei ist. */
export const EXTRA_ROUND_GAP = 8;
/** v17: Obergrenze der Runden eines Tages (Schutz vor kaputten Daten, kein echtes Limit). */
export const MAX_RUN_ROUNDS = 100;
/** Jede wievielte Extra-Runde in den schwächsten Bereich geht. */
export const MIX_WEAKEST_EVERY = 3;
/** Case-Kategorien für den Sprint mit Ziel „Case Interview“. */
export const CASE_CATEGORIES: readonly CategoryId[] = ['biz', 'exhibit'];

export interface WorkoutRound {
  domain: DomainId;
  game: GameId;
  /** Nur Sprint: geübte Kategorie */
  cat?: CategoryId;
}

export interface WorkoutPlan {
  /** Berliner Tag (YYYY-MM-DD), für den der Plan gilt */
  day: string;
  rounds: WorkoutRound[];
  /** v17: Anzahl der geplanten Runden (3); alles danach sind Extra-Runden vom Weiter mischen */
  base: number;
  /** Schwächster Bereich, der deshalb heute dabei ist; null = ausgewogen */
  extra: DomainId | null;
}

export interface PlanInput {
  day: string;
  profile: BrainProfile;
  /** Zuletzt gespielt je Spiel (ms), aus domains.ts lastPlayed */
  lastPlayed: Partial<Record<GameId, number>>;
  /** Skill-Score je Kategorie (brain-profile.ts categoryScores) */
  catScores: Partial<Record<CategoryId, number | null>>;
  enabledCategories: CategoryId[] | null;
  caseGoal: boolean;
}

/** Bereich, der sicher dabei ist: der schwächste, wenn er ≥ EXTRA_ROUND_GAP hinter dem stärksten liegt. */
export function extraDomain(profile: BrainProfile): DomainId | null {
  const scored = profile.domains.filter((d) => d.score !== null).map((d) => d.score as number);
  if (!profile.weakest || scored.length < 2) return null;
  const weak = profile.domains.find((d) => d.domain === profile.weakest)?.score ?? null;
  return weak !== null && Math.max(...scored) - weak >= EXTRA_ROUND_GAP ? profile.weakest : null;
}

/** Workout-Spiele eines Bereichs, das am längsten nicht gespielte zuerst (nie gespielt = ganz vorn, sonst feste Folge). */
export function gamesByStaleness(domain: DomainId, last: Partial<Record<GameId, number>>): GameId[] {
  const games = workoutGamesOf(domain);
  return games
    .map((g, i) => ({ g, i, ts: last[g] ?? -Infinity }))
    .sort((a, b) => a.ts - b.ts || a.i - b.i)
    .map((x) => x.g);
}

/** Spiel einer Rechen-/Bereichsrunde: das am längsten nicht gespielte; mit Ziel Case Interview in Rechnen nur Sprint oder Schätzen (§4.7). */
export function pickGame(domain: DomainId, last: Partial<Record<GameId, number>>, caseGoal: boolean): GameId {
  const ordered = gamesByStaleness(domain, last);
  if (caseGoal && domain === 'rechnen') {
    const allowed = ordered.filter((g) => g === 'sprint' || g === 'estimate');
    if (allowed.length > 0) return allowed[0]!;
  }
  return ordered[0]!;
}

/**
 * Kategorie des Sprints: mit Ziel Case Interview die schwächere Case-Kategorie, sonst die schwächste Mix-Kategorie.
 * Kategorien ohne Versuche kommen zuerst, und zwar in Katalog-Reihenfolge (Grundlagen vor Business und Exhibits);
 * sonst der niedrigste Wert, Gleichstand löst der Tag auf.
 */
export function sprintCategory(input: Pick<PlanInput, 'catScores' | 'enabledCategories' | 'caseGoal'>, rng: () => number): CategoryId {
  const pool: CategoryId[] = input.caseGoal ? [...CASE_CATEGORIES] : mixCategories(input.enabledCategories).map((c) => c.id);
  const fresh = pool.find((c) => typeof input.catScores[c] !== 'number');
  if (fresh) return fresh;
  const score = (c: CategoryId): number => input.catScores[c] ?? 0;
  const min = Math.min(...pool.map(score));
  const weakest = pool.filter((c) => score(c) === min);
  return weakest[Math.floor(rng() * weakest.length)] ?? pool[0] ?? 'mult';
}

function shuffle<T>(xs: readonly T[], rng: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Zuletzt gespielt im Bereich (irgendein Spiel des Bereichs); nie gespielt = -Infinity. */
export function domainLastPlayed(domain: DomainId, last: Partial<Record<GameId, number>>): number {
  return Math.max(-Infinity, ...gamesOf(domain).map((g) => last[g.id] ?? -Infinity));
}

/**
 * Bereiche des Workouts: WORKOUT_ROUNDS verschiedene, in der Reihenfolge des Tages. Zuerst der Extra-Bereich, mit Ziel
 * Case Interview Rechnen, dann die Bereiche mit der längsten Pause (nie gespielt zuerst; Gleichstand löst der Zufall).
 */
export function pickDomains(o: { extra: DomainId | null; caseGoal: boolean; lastPlayed: Partial<Record<GameId, number>> }, rng: () => number): DomainId[] {
  const picked: DomainId[] = [];
  if (o.extra) picked.push(o.extra);
  if (o.caseGoal && !picked.includes('rechnen')) picked.push('rechnen');
  const rest = shuffle(ACTIVE_DOMAINS.filter((d) => !picked.includes(d)), rng)
    .map((d, i) => ({ d, i, ts: domainLastPlayed(d, o.lastPlayed) }))
    .sort((a, b) => a.ts - b.ts || a.i - b.i);
  for (const x of rest) {
    if (picked.length >= WORKOUT_ROUNDS) break;
    picked.push(x.d);
  }
  return shuffle(picked, rng);
}

export function planWorkout(input: PlanInput): WorkoutPlan {
  const rng = mulberry32(seedFromString(`workout:${input.day}`));
  const extra = extraDomain(input.profile);
  const order = pickDomains({ extra, caseGoal: input.caseGoal, lastPlayed: input.lastPlayed }, rng);
  const cat = sprintCategory(input, rng);
  const rounds = order.map((domain): WorkoutRound => {
    const game = pickGame(domain, input.lastPlayed, input.caseGoal);
    return game === 'sprint' ? { domain, game, cat } : { domain, game };
  });
  return { day: input.day, rounds, base: rounds.length, extra };
}

// ---------- Lauf ----------

/** Ergebnis einer gespielten Runde (für den Abschluss-Bildschirm). */
export interface RoundResult {
  game: GameId;
  /** Level vor und nach der Runde */
  from: number;
  to: number;
  correct: number;
  n: number;
  /** v17 Spannen-Spiele: längste geschaffte Länge (0 = keine) */
  best?: number;
  /** Übersprungen (zählt nicht als Runde) */
  skipped?: true;
}

/** Profilwerte beim Start des Laufs (für „68 → 69“ am Ende). */
export interface RunStart {
  overall: number | null;
  domains: Partial<Record<DomainId, number | null>>;
}

export interface WorkoutRun {
  plan: WorkoutPlan;
  results: RoundResult[];
  start?: RunStart;
}

export const profileSnapshot = (p: BrainProfile): RunStart =>
  ({ overall: p.overall, domains: Object.fromEntries(p.domains.map((d) => [d.domain, d.score])) });

export const startRun = (plan: WorkoutPlan, profile?: BrainProfile): WorkoutRun =>
  (profile ? { plan, results: [], start: profileSnapshot(profile) } : { plan, results: [] });
/** Wirklich gespielte Runden (ohne übersprungene) */
export const playedRounds = (run: WorkoutRun): number => run.results.filter((r) => !r.skipped).length;
export const runDone = (run: WorkoutRun): boolean => run.results.length >= run.plan.rounds.length;
export const nextRound = (run: WorkoutRun): WorkoutRound | null => run.plan.rounds[run.results.length] ?? null;
/** v17: Das Workout (geplante Runden) ist geschafft; Extra-Runden ändern daran nichts. */
export const workoutDone = (run: WorkoutRun): boolean => run.results.length >= run.plan.base;
/** Gespielte Extra-Runden (ohne übersprungene) */
export const extraRounds = (run: WorkoutRun): number => run.results.slice(run.plan.base).filter((r) => !r.skipped).length;
/** „Weiter mischen“ ist möglich: Workout geschafft, keine Runde offen, unter dem Limit. */
export const canMix = (run: WorkoutRun): boolean => workoutDone(run) && runDone(run) && run.plan.rounds.length < MAX_RUN_ROUNDS;
/** Hängt eine Extra-Runde an (nur wenn canMix; sonst unverändert). */
export const appendMixRound = (run: WorkoutRun, round: WorkoutRound): WorkoutRun =>
  canMix(run) ? { ...run, plan: { ...run.plan, rounds: [...run.plan.rounds, round] } } : run;
/** Streicht eine angehängte, noch nicht gespielte Extra-Runde (bei „Fertig“); die Runde kommt beim nächsten Mal gleich wieder. */
export const dropPendingMix = (run: WorkoutRun): WorkoutRun =>
  run.plan.rounds.length > run.plan.base && run.results.length < run.plan.rounds.length
    ? { ...run, plan: { ...run.plan, rounds: run.plan.rounds.slice(0, Math.max(run.plan.base, run.results.length)) } }
    : run;
export const recordRound = (run: WorkoutRun, r: RoundResult): WorkoutRun =>
  runDone(run) ? run : { ...run, results: [...run.results, r] };

export type MixInput = Pick<PlanInput, 'profile' | 'lastPlayed' | 'catScores' | 'enabledCategories' | 'caseGoal'>;

/**
 * Nächste Extra-Runde (§3.2): Bereich mit der längsten Pause außer dem der letzten Runde (die Runden dieses Laufs zählen
 * als zuletzt gespielt); jede dritte Extra-Runde der schwächste Bereich, wenn er nicht gerade dran war. Spiel: das am
 * längsten nicht gespielte. Seed `mix:<Tag>:<Rundennummer>`, also ergibt dieselbe Lage dieselbe Runde.
 */
export function nextMixRound(run: WorkoutRun, input: MixInput): WorkoutRound {
  const rounds = run.plan.rounds;
  const n = rounds.length + 1;
  const rng = mulberry32(seedFromString(`mix:${run.plan.day}:${n}`));
  // Runden dieses Laufs als jüngste Spielzeiten einrechnen (übersprungene nur für den Bereich, nicht fürs Spiel)
  const finite = Object.values(input.lastPlayed).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const t0 = Math.max(0, ...finite);
  const lp: Partial<Record<GameId, number>> = { ...input.lastPlayed };
  const domainTs: Partial<Record<DomainId, number>> = {};
  rounds.forEach((r, i) => {
    const ts = t0 + 1 + i;
    domainTs[r.domain] = ts;
    if (!run.results[i]?.skipped) lp[r.game] = ts;
  });
  const lastDomain = rounds[rounds.length - 1]?.domain ?? null;
  const pause = (d: DomainId): number => Math.max(domainLastPlayed(d, input.lastPlayed), domainTs[d] ?? -Infinity);
  const pool = shuffle(ACTIVE_DOMAINS.filter((d) => d !== lastDomain), rng)
    .map((d, i) => ({ d, i, ts: pause(d) }))
    .sort((a, b) => a.ts - b.ts || a.i - b.i);
  let domain = pool[0]!.d;
  if ((n - run.plan.base) % MIX_WEAKEST_EVERY === 0) {
    const weak = extraDomain(input.profile);
    if (weak && weak !== lastDomain) domain = weak;
  }
  const game = pickGame(domain, lp, input.caseGoal);
  return game === 'sprint' ? { domain, game, cat: sprintCategory(input, rng) } : { domain, game };
}

/** Level eines Spiels aus dem gespeicherten Fortschritt (neu = 1). */
export const levelOf = (p: FocusProgress | undefined): number => p?.level ?? 1;

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isInt = (x: unknown, lo: number, hi: number): x is number => Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi;
const isGame = (x: unknown): x is GameId => typeof x === 'string' && GAMES.some((g) => g.id === x);
const isCat = (x: unknown): x is CategoryId => typeof x === 'string' && CATEGORIES.some((c) => c.id === x);

/** Gespeicherten Lauf prüfen; null bei kaputten Daten oder einem anderen Tag. */
export function parseRun(raw: unknown, day: string): WorkoutRun | null {
  if (!isObj(raw) || !isObj(raw.plan) || raw.plan.day !== day || !Array.isArray(raw.plan.rounds) || !Array.isArray(raw.results)) return null;
  const rounds: WorkoutRound[] = [];
  for (const r of raw.plan.rounds) {
    if (!isObj(r) || !isDomainId(r.domain) || !isGame(r.game)) return null;
    rounds.push(isCat(r.cat) ? { domain: r.domain, game: r.game, cat: r.cat } : { domain: r.domain, game: r.game });
  }
  if (rounds.length < 1 || rounds.length > MAX_RUN_ROUNDS) return null;
  const results: RoundResult[] = [];
  for (const r of raw.results) {
    if (!isObj(r) || !isGame(r.game) || !isInt(r.from, 1, 20) || !isInt(r.to, 1, 20) || !isInt(r.correct, 0, 1000) || !isInt(r.n, 0, 1000)) return null;
    results.push({
      game: r.game, from: r.from, to: r.to, correct: r.correct, n: r.n,
      ...(isInt(r.best, 0, 99) ? { best: r.best } : {}),
      ...(r.skipped === true ? { skipped: true as const } : {}),
    });
  }
  const extra = isDomainId(raw.plan.extra) ? raw.plan.extra : null;
  // Ältere Läufe haben kein base: alle gespeicherten Runden waren geplant
  const base = isInt(raw.plan.base, 1, rounds.length) ? raw.plan.base : rounds.length;
  const run: WorkoutRun = { plan: { day, rounds, base, extra }, results: results.slice(0, rounds.length) };
  const start = parseStart(raw.start);
  return start ? { ...run, start } : run;
}

const isScore = (x: unknown): x is number | null => x === null || isInt(x, 0, 100);

function parseStart(raw: unknown): RunStart | null {
  if (!isObj(raw) || !isScore(raw.overall) || !isObj(raw.domains)) return null;
  const domains: Partial<Record<DomainId, number | null>> = {};
  for (const [k, v] of Object.entries(raw.domains)) {
    if (!isDomainId(k) || !isScore(v)) return null;
    domains[k] = v;
  }
  return { overall: raw.overall, domains };
}
