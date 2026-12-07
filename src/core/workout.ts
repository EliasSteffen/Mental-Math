// Das tägliche Gehirn-Workout (v16, docs/PLAN-v16-gehirn-workout.md §3), DOM-frei.
// Ein Plan sind 3–4 Runden: je ein Spiel aus jedem aktiven Bereich, der schwächste Bereich (Abstand ≥ 8 zum stärksten)
// bekommt eine zweite Runde. Nie zweimal derselbe Bereich hintereinander; die Reihenfolge wechselt mit dem Tag.
// Der Lauf (welche Runden gespielt sind) liegt geräte-lokal; Laden und Speichern macht features/workout.ts.
import type { CategoryId, FocusProgress } from '../types.ts';
import { CATEGORIES, mixCategories } from './catalog.ts';
import { mulberry32, seedFromString } from './daily.ts';
import { ACTIVE_DOMAINS, isDomainId, workoutGamesOf, type DomainId, type GameId } from './domains.ts';
import type { BrainProfile } from './brain-profile.ts';

/** Abstand zum stärksten Bereich, ab dem der schwächste eine zweite Runde bekommt. */
export const EXTRA_ROUND_GAP = 8;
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
  /** Bereich mit zweiter Runde; null = ausgewogen */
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

/** Bereich mit zweiter Runde: der schwächste, wenn er ≥ EXTRA_ROUND_GAP hinter dem stärksten liegt. */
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

/** Reihenfolge der Bereiche: jeder aktive einmal, der Extra-Bereich zweimal und nie direkt hintereinander. */
export function domainOrder(extra: DomainId | null, rng: () => number): DomainId[] {
  const order = shuffle(ACTIVE_DOMAINS, rng);
  if (!extra) return order;
  const others = order.filter((d) => d !== extra);
  // Muster mit zwei nicht benachbarten Plätzen für den Extra-Bereich (x = Extra, o = einer der anderen)
  const patterns = [['x', 'o', 'x', 'o'], ['x', 'o', 'o', 'x'], ['o', 'x', 'o', 'x']] as const;
  const p = patterns[Math.floor(rng() * patterns.length)]!;
  let k = 0;
  return p.map((slot) => (slot === 'x' ? extra : others[k++]!));
}

export function planWorkout(input: PlanInput): WorkoutPlan {
  const rng = mulberry32(seedFromString(`workout:${input.day}`));
  const extra = extraDomain(input.profile);
  const order = domainOrder(extra, rng);
  const used: Partial<Record<DomainId, number>> = {};
  const cat = sprintCategory(input, rng);
  const rounds = order.map((domain): WorkoutRound => {
    const games = gamesByStaleness(domain, input.lastPlayed);
    const k = used[domain] ?? 0;
    used[domain] = k + 1;
    const game = games[k % games.length]!;
    return game === 'sprint' ? { domain, game, cat } : { domain, game };
  });
  return { day: input.day, rounds, extra };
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
export const recordRound = (run: WorkoutRun, r: RoundResult): WorkoutRun =>
  runDone(run) ? run : { ...run, results: [...run.results, r] };

/** Level eines Spiels aus dem gespeicherten Fortschritt (neu = 1). */
export const levelOf = (p: FocusProgress | undefined): number => p?.level ?? 1;

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isInt = (x: unknown, lo: number, hi: number): x is number => Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi;
const GAME_IDS: readonly string[] = ['sprint', 'chain', 'estimate', 'parallel', 'grid', 'rings', 'fly', 'vanish', 'chimp'];
const isGame = (x: unknown): x is GameId => typeof x === 'string' && GAME_IDS.includes(x);
const isCat = (x: unknown): x is CategoryId => typeof x === 'string' && CATEGORIES.some((c) => c.id === x);

/** Gespeicherten Lauf prüfen; null bei kaputten Daten oder einem anderen Tag. */
export function parseRun(raw: unknown, day: string): WorkoutRun | null {
  if (!isObj(raw) || !isObj(raw.plan) || raw.plan.day !== day || !Array.isArray(raw.plan.rounds) || !Array.isArray(raw.results)) return null;
  const rounds: WorkoutRound[] = [];
  for (const r of raw.plan.rounds) {
    if (!isObj(r) || !isDomainId(r.domain) || !isGame(r.game)) return null;
    rounds.push(isCat(r.cat) ? { domain: r.domain, game: r.game, cat: r.cat } : { domain: r.domain, game: r.game });
  }
  if (rounds.length < 1 || rounds.length > 6) return null;
  const results: RoundResult[] = [];
  for (const r of raw.results) {
    if (!isObj(r) || !isGame(r.game) || !isInt(r.from, 1, 20) || !isInt(r.to, 1, 20) || !isInt(r.correct, 0, 1000) || !isInt(r.n, 0, 1000)) return null;
    results.push({ game: r.game, from: r.from, to: r.to, correct: r.correct, n: r.n, ...(r.skipped === true ? { skipped: true as const } : {}) });
  }
  const extra = isDomainId(raw.plan.extra) ? raw.plan.extra : null;
  const run: WorkoutRun = { plan: { day, rounds, extra }, results: results.slice(0, rounds.length) };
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
