// Das tägliche Gehirn-Workout (v16, docs/PLAN-v16-gehirn-workout.md §3), DOM-frei.
// Ein Plan sind drei Runden aus drei verschiedenen Bereichen (etwa fünf Minuten; seit den Denkspielen gibt es sechs
// Bereiche). Fest dabei sind der schwächste Bereich, wenn er ≥ 8 hinter dem stärksten liegt, und mit Ziel Case Interview
// Rechnen; die übrigen Plätze bekommen die Bereiche, die am längsten Pause hatten (Gleichstand löst der Tag). Im Bereich
// kommt das am längsten nicht gespielte Spiel dran; die Reihenfolge der Runden wechselt mit dem Tag.
// Der Lauf (welche Runden gespielt sind) liegt geräte-lokal; Laden und Speichern macht features/workout.ts.
// v17 (docs/PLAN-v17-gedaechtnis-mix-rechnen.md §3/§4.7): „Weiter mischen“ hängt beliebig viele Extra-Runden an den Lauf
// (nextMixRound, appendMixRound); mit Ziel Case Interview wählt Rechnen nur zwischen Sprint und Schätzen.
// v18 (docs/PLAN-v18-schwerpunkt.md §2): Die Länge ist einstellbar (= Tagesziel in Runden, 1–10), und der Schwerpunkt
// legt die Bereiche fest (Rechen-Workout nur Rechnen, Gehirnjogging alle). Gibt es mehr Runden als Bereiche, kommt jeder
// Bereich erneut dran, mit einem Spiel, das im Plan noch fehlt; ein Spiel wiederholt sich erst, wenn keins mehr frei ist.
import type { CategoryId, FocusProgress } from '../types.ts';
import { CATEGORIES, mixCategories } from './catalog.ts';
import { mulberry32, seedFromString } from './daily.ts';
import { GAMES, gamesOf, isActiveDomain, isDomainId, isRetiredGame, workoutGamesOf, type DomainId, type GameId } from './domains.ts';
import { isWorkoutMode, workoutDomains, type WorkoutMode } from './emphasis.ts';
import type { BrainProfile } from './brain-profile.ts';

/** Runden je Workout, wenn nichts eingestellt ist (Standard-Tagesziel). */
export const WORKOUT_ROUNDS = 3;
/** v18: Grenzen der einstellbaren Länge (wie das Tagesziel `dailyGoalRounds`). */
export const MIN_WORKOUT_ROUNDS = 1;
export const MAX_WORKOUT_ROUNDS = 10;
/** Länge auf die Grenzen bringen (Kaputtes → Standard). */
export const clampRounds = (n: unknown): number =>
  (typeof n === 'number' && Number.isInteger(n) ? Math.min(MAX_WORKOUT_ROUNDS, Math.max(MIN_WORKOUT_ROUNDS, n)) : WORKOUT_ROUNDS);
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
  /** v18: Rechen-Workout oder Gehirnjogging (ältere Läufe: Gehirnjogging) */
  mode: WorkoutMode;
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
  /** v18: Woraus gemischt wird (Standard Gehirnjogging) */
  mode?: WorkoutMode;
  /** v18: Anzahl der geplanten Runden (Standard WORKOUT_ROUNDS) */
  rounds?: number;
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

/**
 * v18: Kategorie eines weiteren Sprints im selben Lauf: zuerst eine, die heute noch nicht dran war (ungespielte in
 * Katalog-Reihenfolge, dann die mit dem niedrigsten Wert); sind alle durch, beginnt die Reihe von vorn, aber nie mit der
 * zuletzt gespielten. Ohne Zufall, damit derselbe Lauf dieselben Runden ergibt.
 */
export function nextSprintCategory(input: Pick<PlanInput, 'catScores' | 'enabledCategories' | 'caseGoal'>, used: readonly CategoryId[]): CategoryId {
  const pool: CategoryId[] = input.caseGoal ? [...CASE_CATEGORIES] : mixCategories(input.enabledCategories).map((c) => c.id);
  if (pool.length === 0) return 'mult';
  const last = used[used.length - 1];
  const open = pool.filter((c) => !used.includes(c));
  const candidates = open.length > 0 ? open : pool.length > 1 ? pool.filter((c) => c !== last) : pool;
  const rank = (c: CategoryId): number => (typeof input.catScores[c] === 'number' ? (input.catScores[c] as number) : -1);
  return [...candidates].sort((a, b) => rank(a) - rank(b) || pool.indexOf(a) - pool.indexOf(b))[0]!;
}

/** Sprint-Kategorie einer weiteren Runde: die erste des Laufs nach sprintCategory, jede weitere nach nextSprintCategory. */
function sprintCatFor(input: Pick<PlanInput, 'catScores' | 'enabledCategories' | 'caseGoal'>, used: readonly CategoryId[], rng: () => number): CategoryId {
  return used.length === 0 ? sprintCategory(input, rng) : nextSprintCategory(input, used);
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
 * Bereiche des Workouts in der Reihenfolge des Tages: erst so viele verschiedene, wie es Runden bzw. Bereiche gibt –
 * zuerst der Extra-Bereich, mit Ziel Case Interview Rechnen, dann die Bereiche mit der längsten Pause (nie gespielt
 * zuerst; Gleichstand löst der Zufall). v18: Gibt es mehr Runden als Bereiche, folgen weitere Durchgänge in derselben
 * Rangfolge (jeder Durchgang neu gemischt, nicht zweimal derselbe Bereich hintereinander, wo vermeidbar).
 */
export function pickDomains(
  o: { extra: DomainId | null; caseGoal: boolean; lastPlayed: Partial<Record<GameId, number>>; domains?: readonly DomainId[]; rounds?: number },
  rng: () => number,
): DomainId[] {
  const domains = o.domains ?? workoutDomains('brain');
  const n = o.rounds ?? WORKOUT_ROUNDS;
  const first = Math.min(n, domains.length);
  const picked: DomainId[] = [];
  if (o.extra && domains.includes(o.extra)) picked.push(o.extra);
  if (o.caseGoal && domains.includes('rechnen') && !picked.includes('rechnen')) picked.push('rechnen');
  const rest = shuffle(domains.filter((d) => !picked.includes(d)), rng)
    .map((d, i) => ({ d, i, ts: domainLastPlayed(d, o.lastPlayed) }))
    .sort((a, b) => a.ts - b.ts || a.i - b.i);
  for (const x of rest) {
    if (picked.length >= first) break;
    picked.push(x.d);
  }
  const ranked = picked.slice(0, first);
  let out = shuffle(ranked, rng);
  let passStart = 0;
  while (out.length < n && ranked.length > 0) {
    const pass = shuffle(ranked.slice(0, n - out.length), rng);
    const last = out.length - 1;
    if (pass[0] === out[last]) {
      if (pass.length > 1) [pass[0], pass[1]] = [pass[1]!, pass[0]!];
      else out = moveOffEnd(out, passStart, pass[0]!);
    }
    passStart = out.length;
    out.push(...pass);
  }
  return out;
}

const noRepeats = <T>(xs: readonly T[]): boolean => xs.every((x, i) => i === 0 || x !== xs[i - 1]);

/** Letzten Platz eines Durchgangs (ab `from`) mit einem früheren tauschen, damit `next` nicht direkt danach doppelt kommt. */
function moveOffEnd<T>(seq: readonly T[], from: number, next: T): T[] {
  const last = seq.length - 1;
  for (let k = last - 1; k >= from; k--) {
    if (seq[k] === next) continue;
    const cand = [...seq];
    [cand[k], cand[last]] = [cand[last]!, cand[k]!];
    if (noRepeats([...cand, next])) return cand;
  }
  return [...seq];
}

/** Größter endlicher Zeitpunkt (Startwert für „gerade im Plan“), mindestens 0. */
function latest(last: Partial<Record<GameId, number>>): number {
  return Math.max(0, ...Object.values(last).filter((v): v is number => typeof v === 'number' && Number.isFinite(v)));
}

export function planWorkout(input: PlanInput): WorkoutPlan {
  const rng = mulberry32(seedFromString(`workout:${input.day}`));
  const mode: WorkoutMode = input.mode ?? 'brain';
  const n = clampRounds(input.rounds ?? WORKOUT_ROUNDS);
  // Der schwächste Bereich zählt nur, wenn es mehrere Bereiche gibt
  const extra = mode === 'brain' ? extraDomain(input.profile) : null;
  const order = pickDomains({ extra, caseGoal: input.caseGoal, lastPlayed: input.lastPlayed, domains: workoutDomains(mode), rounds: n }, rng);
  // Spiele, die im Plan schon vorkommen, gelten als gerade gespielt: So kommt erst jedes andere Spiel dran
  const lp: Partial<Record<GameId, number>> = { ...input.lastPlayed };
  let ts = latest(lp);
  const cats: CategoryId[] = [];
  const rounds = order.map((domain): WorkoutRound => {
    const game = pickGame(domain, lp, input.caseGoal);
    lp[game] = ++ts;
    if (game !== 'sprint') return { domain, game };
    const cat = sprintCatFor(input, cats, rng);
    cats.push(cat);
    return { domain, game, cat };
  });
  return { day: input.day, mode, rounds, base: rounds.length, extra };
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
  const domains = workoutDomains(run.plan.mode);
  // v18: Mit nur einem Bereich (Rechen-Workout) bleibt es bei diesem
  const others = domains.filter((d) => d !== lastDomain);
  const pool = shuffle(others.length > 0 ? others : domains, rng)
    .map((d, i) => ({ d, i, ts: pause(d) }))
    .sort((a, b) => a.ts - b.ts || a.i - b.i);
  let domain = pool[0]!.d;
  if (run.plan.mode === 'brain' && (n - run.plan.base) % MIX_WEAKEST_EVERY === 0) {
    const weak = extraDomain(input.profile);
    if (weak && weak !== lastDomain && domains.includes(weak)) domain = weak;
  }
  const game = pickGame(domain, lp, input.caseGoal);
  if (game !== 'sprint') return { domain, game };
  const used = rounds.filter((r) => r.game === 'sprint' && r.cat).map((r) => r.cat as CategoryId);
  return { domain, game, cat: sprintCatFor(input, used, rng) };
}

/**
 * v18: Länge eines angefangenen Laufs an die Einstellung anpassen. Länger: Runden kommen dazu (Auswahl wie beim
 * Weiter mischen). Kürzer: ungespielte Runden fallen weg, gespielte nie. Laufen schon Extra-Runden, gilt die neue Länge
 * erst ab morgen. Eine angehängte, noch nicht gespielte Extra-Runde fällt beim Verlängern weg.
 */
export function resizeRun(run: WorkoutRun, rounds: number, input: MixInput): WorkoutRun {
  const want = clampRounds(rounds);
  const { base } = run.plan;
  if (want === base || run.results.length > base) return run;
  if (want < base) {
    const nb = Math.max(want, run.results.length);
    return nb === base ? run : { ...run, plan: { ...run.plan, rounds: run.plan.rounds.slice(0, nb), base: nb } };
  }
  let out: WorkoutRun = { ...run, plan: { ...run.plan, rounds: run.plan.rounds.slice(0, base) } };
  while (out.plan.rounds.length < want) {
    const next = nextMixRound(out, input);
    out = { ...out, plan: { ...out.plan, rounds: [...out.plan.rounds, next] } };
  }
  return { ...out, plan: { ...out.plan, base: want } };
}

/**
 * v19 (docs/PLAN-v19-aufgaben.md): Ein Lauf von vor dem Update kann noch ungespielte Runden mit ausgemusterten Spielen
 * oder Bereichen enthalten. Die fallen weg und werden wie beim Weiter mischen neu gewählt; gespielte Runden bleiben, eine
 * angehängte, ungespielte Extra-Runde entfällt. Ohne solche Runden bleibt der Lauf unverändert (gleiches Objekt).
 */
export function replaceRetiredRounds(run: WorkoutRun, input: MixInput): WorkoutRun {
  const played = run.results.length;
  const stale = (r: WorkoutRound): boolean => isRetiredGame(r.game) || !isActiveDomain(r.domain);
  if (!run.plan.rounds.slice(played).some(stale)) return run;
  const want = Math.max(run.plan.base, played);
  let out: WorkoutRun = { ...run, plan: { ...run.plan, rounds: run.plan.rounds.slice(0, played) } };
  while (out.plan.rounds.length < want) {
    const next = nextMixRound(out, input);
    out = { ...out, plan: { ...out.plan, rounds: [...out.plan.rounds, next] } };
  }
  return out;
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
  // v18: Läufe aus 2.6/2.7 ohne Modus waren Gehirnjogging; ein Rechen-Workout enthält nur Rechnen
  const mode: WorkoutMode = isWorkoutMode(raw.plan.mode) ? raw.plan.mode : 'brain';
  if (mode === 'math' && rounds.some((r) => r.domain !== 'rechnen')) return null;
  const run: WorkoutRun = { plan: { day, mode, rounds, base, extra }, results: results.slice(0, rounds.length) };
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
