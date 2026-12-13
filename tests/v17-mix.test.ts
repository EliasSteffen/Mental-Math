// v17 Weiter mischen (docs/PLAN-v17-gedaechtnis-mix-rechnen.md §3, §4.7): nextMixRound, appendMixRound, workoutDone, parseRun
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVE_DOMAINS, DOMAINS, type GameId } from '../src/core/domains.ts';
import {
  MAX_RUN_ROUNDS, appendMixRound, canMix, dropPendingMix, extraRounds, nextMixRound, nextRound, parseRun, planWorkout, recordRound,
  startRun, workoutDone, type MixInput, type PlanInput, type WorkoutRun,
} from '../src/core/workout.ts';

type Scores = Partial<Record<(typeof DOMAINS)[number], number | null>>;
function profileOf(scores: Scores) {
  const domains = ACTIVE_DOMAINS.map((d) => ({ domain: d, score: scores[d] ?? null, n: 1 }));
  const scored = domains.filter((d) => d.score !== null) as { domain: (typeof DOMAINS)[number]; score: number }[];
  const weakest = scored.length >= 2 ? scored.reduce((a, b) => (b.score < a.score ? b : a)).domain : null;
  return { overall: null, domains, weakest };
}
const mixIn = (over: Partial<MixInput> = {}): MixInput => ({
  profile: profileOf({}), lastPlayed: {}, catScores: {}, enabledCategories: null, caseGoal: false, ...over,
});
const planIn = (over: Partial<PlanInput> = {}): PlanInput => ({ day: '2026-12-07', ...mixIn(), ...over });

/** Lauf mit gespielten geplanten Runden. */
function doneRun(over: Partial<PlanInput> = {}): WorkoutRun {
  const plan = planWorkout(planIn(over));
  let run = startRun(plan);
  for (const r of plan.rounds) run = recordRound(run, { game: r.game, from: 1, to: 1, correct: 5, n: 6 });
  return run;
}

/** Hängt n Extra-Runden an und spielt sie. */
function mix(run: WorkoutRun, n: number, input: MixInput = mixIn()): WorkoutRun {
  let r = run;
  for (let i = 0; i < n; i++) {
    const round = nextMixRound(r, input);
    r = appendMixRound(r, round);
    r = recordRound(r, { game: round.game, from: 1, to: 1, correct: 5, n: 6 });
  }
  return r;
}

test('Mischen: nie zweimal derselbe Bereich hintereinander, alle Bereiche reihum', () => {
  for (const day of ['2026-12-07', '2026-12-08', '2026-01-15']) {
    const run = mix(doneRun({ day }), 24);
    const ds = run.plan.rounds.map((r) => r.domain);
    for (let i = 1; i < ds.length; i++) assert.notEqual(ds[i], ds[i - 1], `Runde ${i + 1} (${day})`);
    // jedes Fenster aus so vielen Extra-Runden, wie es Bereiche gibt, deckt alle ab (ohne schwächsten-Sonderfall)
    const w = ACTIVE_DOMAINS.length;
    for (let i = run.plan.base; i + w <= ds.length; i += w) assert.equal(new Set(ds.slice(i, i + w)).size, w, `Fenster ab ${i}`);
    assert.ok(ds.every((d) => ACTIVE_DOMAINS.includes(d)), 'nur aktive Bereiche (v19)');
  }
});

test('Mischen: Bereich mit der längsten Pause kommt dran', () => {
  const run = doneRun();
  const played = new Set(run.plan.rounds.map((r) => r.domain));
  const unplayed = ACTIVE_DOMAINS.filter((d) => !played.has(d));
  const first = nextMixRound(run, mixIn());
  assert.ok(unplayed.includes(first.domain), 'zuerst ein Bereich, der heute noch nicht dran war');
});

test('Mischen: jede dritte Extra-Runde der schwächste Bereich, wenn er nicht gerade dran war', () => {
  const profile = profileOf({ rechnen: 80, gedaechtnis: 80, fokus: 80, logik: 40 });
  const input = mixIn({ profile });
  const run = mix(doneRun({ profile }), 12, input);
  const extras = run.plan.rounds.slice(run.plan.base);
  extras.forEach((r, i) => {
    const prev = run.plan.rounds[run.plan.base + i - 1]!;
    if ((i + 1) % 3 === 0 && prev.domain !== 'logik') assert.equal(r.domain, 'logik', `Extra-Runde ${i + 1}`);
  });
  assert.ok(extras.filter((r) => r.domain === 'logik').length >= 4, 'der schwächste kommt öfter');
  for (let i = 1; i < run.plan.rounds.length; i++) assert.notEqual(run.plan.rounds[i]!.domain, run.plan.rounds[i - 1]!.domain);
});

test('Mischen: gleiche Lage, gleiche Runde; anderer Tag ändert den Seed', () => {
  const run = doneRun();
  assert.deepEqual(nextMixRound(run, mixIn()), nextMixRound(run, mixIn()));
  const seen = new Set<string>();
  for (let d = 1; d <= 20; d++) {
    const r = doneRun({ day: `2026-11-${String(d).padStart(2, '0')}` });
    seen.add(JSON.stringify(nextMixRound(r, mixIn())));
  }
  assert.ok(seen.size > 1);
});

test('Mischen: Spiel im Bereich ist das am längsten nicht gespielte Workout-Spiel', () => {
  const run = doneRun();
  const round = nextMixRound(run, mixIn({ lastPlayed: { vanish: 5, digits: 1, lights: 9, pattern: 7, seen: 8 } }));
  if (round.domain === 'gedaechtnis') assert.equal(round.game, 'digits');
  assert.ok(round.game);
});

test('Mischen: Ziel Case wählt in Rechnen nur Sprint (mit Case-Kategorie) oder Schätzen', () => {
  const profile = profileOf({ rechnen: 40, gedaechtnis: 80, fokus: 80, logik: 80, sprache: 80, reaktion: 80 });
  const input = mixIn({ caseGoal: true, profile });
  const run = mix(doneRun({ caseGoal: true, profile }), 30, input);
  let rechnen = 0;
  for (const r of run.plan.rounds) {
    if (r.domain !== 'rechnen') continue;
    rechnen++;
    assert.ok(r.game === 'sprint' || r.game === 'estimate', `Spiel ${r.game}`);
    if (r.game === 'sprint') assert.ok(r.cat === 'biz' || r.cat === 'exhibit', `Kategorie ${r.cat}`);
  }
  assert.ok(rechnen >= 2);
  // ohne Ziel kommen auch die anderen Formate dran
  const free = mix(doneRun(), 36);
  const games = new Set<GameId>(free.plan.rounds.filter((r) => r.domain === 'rechnen').map((r) => r.game));
  assert.ok(games.size >= 2);
});

test('Lauf: base, appendMixRound, workoutDone, nextRound', () => {
  const plan = planWorkout(planIn());
  assert.equal(plan.base, plan.rounds.length);
  let run = startRun(plan);
  assert.ok(!workoutDone(run));
  assert.equal(appendMixRound(run, { domain: 'logik', game: 'sequence' }), run, 'vor Ende des Workouts nicht möglich');
  for (const r of plan.rounds) run = recordRound(run, { game: r.game, from: 1, to: 1, correct: 1, n: 1 });
  assert.ok(workoutDone(run) && canMix(run));
  const next = nextMixRound(run, mixIn());
  const withMix = appendMixRound(run, next);
  assert.equal(withMix.plan.rounds.length, plan.base + 1);
  assert.equal(withMix.plan.base, plan.base);
  assert.ok(workoutDone(withMix), 'Extra-Runden ändern „geschafft“ nicht');
  assert.equal(nextRound(withMix), next);
  assert.ok(!canMix(withMix), 'offene Runde: nicht noch eine anhängen');
  assert.deepEqual(dropPendingMix(withMix), run);
  const played = recordRound(withMix, { game: next.game, from: 1, to: 1, correct: 2, n: 2 });
  assert.equal(extraRounds(played), 1);
  assert.equal(nextRound(played), null);
  assert.equal(extraRounds(recordRound(withMix, { game: next.game, from: 1, to: 1, correct: 0, n: 0, skipped: true })), 0);
});

test('parseRun: base bleibt erhalten, ältere Läufe ohne base, bis 100 Runden', () => {
  const run = mix(doneRun(), 4);
  assert.equal(run.plan.rounds.length, run.plan.base + 4);
  assert.deepEqual(parseRun(JSON.parse(JSON.stringify(run)), run.plan.day), run);
  const old = JSON.parse(JSON.stringify(doneRun())) as { plan: { base?: number } };
  delete old.plan.base;
  const parsed = parseRun(old, '2026-12-07');
  assert.equal(parsed?.plan.base, 3, 'alter Lauf: base = Anzahl gespeicherter Runden');
  assert.ok(parsed && workoutDone(parsed));
  const bad = JSON.parse(JSON.stringify(run)) as { plan: { base: number } };
  bad.plan.base = 99;
  assert.equal(parseRun(bad, run.plan.day)?.plan.base, run.plan.rounds.length, 'base über der Rundenzahl fällt zurück');
  const big = JSON.parse(JSON.stringify(run)) as { plan: { rounds: unknown[] } };
  big.plan.rounds = Array.from({ length: MAX_RUN_ROUNDS }, () => ({ domain: 'logik', game: 'sequence' }));
  assert.equal(parseRun(big, run.plan.day)?.plan.rounds.length, MAX_RUN_ROUNDS);
  big.plan.rounds.push({ domain: 'logik', game: 'sequence' });
  assert.equal(parseRun(big, run.plan.day), null);
});

test('Lauf: bei 100 Runden kein Weiter mischen mehr', () => {
  const run = doneRun();
  const full: WorkoutRun = {
    ...run,
    plan: { ...run.plan, rounds: Array.from({ length: MAX_RUN_ROUNDS }, () => ({ domain: 'logik' as const, game: 'sequence' as const })) },
    results: Array.from({ length: MAX_RUN_ROUNDS }, () => ({ game: 'sequence' as const, from: 1, to: 1, correct: 1, n: 1 })),
  };
  assert.ok(!canMix(full));
  assert.equal(appendMixRound(full, { domain: 'logik', game: 'sequence' }), full);
});
