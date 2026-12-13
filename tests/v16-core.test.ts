// v16 Gehirn-Workout: Bereiche, Sprint-Leiter, Gehirnprofil, Workout-Plan (docs/PLAN-v16-gehirn-workout.md)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVE_DOMAINS, DOMAINS, GAMES, RETIRED_DOMAINS, SOON_DOMAINS, domainOf, gameOfSession, gamesOf, isDomainId, isRetiredGame,
  lastPlayed, workoutGamesOf,
} from '../src/core/domains.ts';
import {
  SPRINT_MAX_LEVEL, nextSprintLevel, sprintCleared, sprintConfig, sprintSpec, updateSprintProgress,
} from '../src/core/sprint.ts';
import { brainProfile, chimpScore, levelScore, scoreOf, type ProfileInput } from '../src/core/brain-profile.ts';
import {
  EXTRA_ROUND_GAP, WORKOUT_ROUNDS, domainLastPlayed, extraDomain, gamesByStaleness, parseRun, pickDomains, planWorkout, playedRounds,
  recordRound, runDone, nextRound, sprintCategory, startRun, type PlanInput,
} from '../src/core/workout.ts';
import { mulberry32 } from '../src/core/daily.ts';
import { normalizeGameLevels, normalizeSettings } from '../src/data/schema.ts';
import { modeName } from '../src/core/modes.ts';
import { setLang } from '../src/i18n/index.ts';
import type { Attempt } from '../src/types.ts';

// ---------- Bereiche ----------

test('Bereiche: feste Reihenfolge; v19 vier aktiv, Sprache und Reaktion ausgemustert; jedes Spiel in genau einem Bereich', () => {
  assert.deepEqual([...DOMAINS], ['rechnen', 'gedaechtnis', 'fokus', 'logik', 'sprache', 'reaktion']);
  assert.deepEqual([...ACTIVE_DOMAINS], ['rechnen', 'gedaechtnis', 'fokus', 'logik']);
  assert.deepEqual([...RETIRED_DOMAINS], ['sprache', 'reaktion']);
  assert.deepEqual([...SOON_DOMAINS], [], 'ausgemustert heißt nicht „Bald dabei“');
  assert.ok(isDomainId('fokus'));
  assert.ok(isDomainId('sprache'), 'alte Läufe und Profile mit Sprache bleiben lesbar');
  assert.ok(!isDomainId('mathe'));
  for (const d of ACTIVE_DOMAINS) assert.ok(workoutGamesOf(d).length >= 1, `${d} hat ein Workout-Spiel`);
  assert.deepEqual(gamesOf('rechnen').map((g) => g.id), ['sprint', 'chain', 'estimate', 'verify', 'compare', 'target', 'parallel']);
  assert.deepEqual(gamesOf('gedaechtnis').map((g) => g.id), ['digits', 'lights', 'pattern']);
  assert.deepEqual(gamesOf('fokus').map((g) => g.id), ['grid']);
  assert.deepEqual(gamesOf('logik').map((g) => g.id), ['sequence', 'balance']);
  assert.deepEqual(gamesOf('sprache'), []);
  assert.deepEqual(gamesOf('reaktion'), []);
  assert.equal(new Set(GAMES.map((g) => g.id)).size, GAMES.length);
  for (const g of ['rings', 'fly', 'vanish', 'chimp', 'seen', 'anagram', 'opposite', 'flanker', 'gonogo'] as const) {
    assert.ok(isRetiredGame(g), `${g} ausgemustert`);
  }
  assert.ok(!isRetiredGame('grid') && !isRetiredGame('sprint') && !isRetiredGame('digits'));
  // Ausgemusterte Spiele behalten ihren Bereich: alte Runden haben weiter einen Namen und eine Farbe
  assert.equal(domainOf('vanish'), 'gedaechtnis');
  assert.equal(domainOf('rings'), 'fokus');
  assert.equal(domainOf('flanker'), 'reaktion');
  assert.equal(domainOf('sprint'), 'rechnen');
});

test('Bereiche: Spiel einer Session und zuletzt gespielt', () => {
  assert.equal(gameOfSession('sprint'), 'sprint');
  assert.equal(gameOfSession('focus:grid'), 'grid');
  assert.equal(gameOfSession('chain'), 'chain');
  assert.equal(gameOfSession('pct'), null);
  assert.equal(gameOfSession('race'), null);
  assert.equal(gameOfSession('drill:balance'), 'balance');
  const last = lastPlayed([
    { mode: 'focus:grid', ts: 10 }, { mode: 'focus:grid', ts: 30 }, { mode: 'sprint', ts: 20 }, { mode: 'mixed', ts: 99 },
  ]);
  assert.deepEqual(last, { grid: 30, sprint: 20 });
});

// ---------- Sprint ----------

test('Sprint: Stufen und Ziele je Level', () => {
  assert.deepEqual(sprintSpec(1), { level: 1, lvl: 1, target: 8, allowedWrong: 2 });
  assert.equal(sprintSpec(7).lvl, 1);
  assert.equal(sprintSpec(7).target, 20);
  assert.equal(sprintSpec(8).lvl, 2);
  assert.equal(sprintSpec(8).target, 6);
  assert.equal(sprintSpec(15).lvl, 3);
  assert.equal(sprintSpec(20).target, 15);
  assert.equal(sprintSpec(0).level, 1);
  assert.equal(sprintSpec(99).level, SPRINT_MAX_LEVEL);
  assert.equal(sprintSpec(Number.NaN).level, 1);
  assert.deepEqual(sprintConfig(sprintSpec(10), 'pct'), { durationS: 60, cat: 'pct', lvl: 2 });
});

test('Sprint: Aufstieg, Bleiben, Abstieg', () => {
  const s = sprintSpec(5); // Ziel 16, höchstens 3 Fehler
  assert.equal(s.target, 16);
  assert.equal(s.allowedWrong, 3);
  assert.ok(sprintCleared(s, { correct: 16, wrong: 3 }));
  assert.equal(nextSprintLevel(s, { correct: 16, wrong: 3 }), 6);
  assert.equal(nextSprintLevel(s, { correct: 20, wrong: 4 }), 5, 'zu viele Fehler: bleiben');
  assert.equal(nextSprintLevel(s, { correct: 12, wrong: 0 }), 5, '≥ 70 % des Ziels: bleiben');
  assert.equal(nextSprintLevel(s, { correct: 11, wrong: 0 }), 4);
  assert.equal(nextSprintLevel(sprintSpec(1), { correct: 0, wrong: 9 }), 1, 'nicht unter Level 1');
  assert.equal(nextSprintLevel(sprintSpec(20), { correct: 99, wrong: 0 }), 20, 'nicht über Level 20');
  const p = updateSprintProgress(undefined, s, { correct: 16, wrong: 0 });
  assert.deepEqual(p, { level: 6, top: 5, rounds: 1 });
  assert.deepEqual(updateSprintProgress(p, sprintSpec(6), { correct: 3, wrong: 0 }), { level: 5, top: 5, rounds: 2 });
});

test('Einstellungen: gameLevels und caseGoal werden normalisiert', () => {
  assert.deepEqual(normalizeGameLevels(null), {});
  assert.deepEqual(normalizeGameLevels({ sprint: { level: 4, top: 3, rounds: 7 }, grid: { level: 2, top: 1, rounds: 1 } }), {
    sprint: { level: 4, top: 3, rounds: 7 },
  });
  assert.deepEqual(normalizeGameLevels({ sprint: { level: 40, top: 3, rounds: 7 } }), {});
  const s = normalizeSettings({});
  assert.deepEqual(s.gameLevels, {});
  assert.equal(s.caseGoal, false);
  assert.equal(normalizeSettings({ caseGoal: true }).caseGoal, true);
  assert.equal(normalizeSettings({ caseGoal: 'ja' }).caseGoal, false);
});

test('Sprint: Name der Session', () => {
  setLang('de');
  assert.equal(modeName('sprint'), 'Sprint');
  setLang('en');
  assert.equal(modeName('sprint'), 'Sprint');
  setLang('de');
});

// ---------- Gehirnprofil ----------

const EMPTY: ProfileInput = { attempts: [], enabledCategories: null, focusLevels: {}, focusChimp: { best: 0, rounds: 0 }, gameLevels: {} };

test('Profil: Level- und Schimpansen-Werte', () => {
  assert.equal(levelScore(1), 5);
  assert.equal(levelScore(20), 100);
  assert.equal(levelScore(0), 5);
  assert.equal(levelScore(99), 100);
  assert.ok(levelScore(10) > 45 && levelScore(10) < 55);
  assert.equal(chimpScore(0), null);
  assert.equal(chimpScore(4), 5);
  assert.equal(chimpScore(25), 100);
  assert.equal(chimpScore(40), 100);
});

test('Profil: ohne Daten keine Werte, kein schwächster Bereich', () => {
  const p = brainProfile(EMPTY);
  assert.equal(p.overall, null);
  assert.equal(p.weakest, null);
  assert.deepEqual(p.domains.map((d) => d.domain), [...ACTIVE_DOMAINS]);
  assert.ok(p.domains.every((d) => d.score === null && d.n === 0));
});

test('Profil: Fokus aus der Tafel, Gedächtnis aus den Spannen-Spielen, Rechnen aus dem Sprint als Rückfall', () => {
  const p = brainProfile({
    ...EMPTY,
    // v19: Ringe, Flug, Verschwinden und Schimpanse sind ausgemustert und zählen nicht mehr
    focusLevels: { grid: { level: 20, top: 19, rounds: 5 }, rings: { level: 1, top: 0, rounds: 2 }, vanish: { level: 1, top: 0, rounds: 4 } },
    focusChimp: { best: 25, rounds: 3 },
    gameLevels: { sprint: { level: 1, top: 0, rounds: 1 }, digits: { level: 20, top: 19, rounds: 2 } },
  });
  assert.equal(scoreOf(p, 'fokus'), 100, 'nur die Tafel');
  assert.equal(scoreOf(p, 'gedaechtnis'), 100, 'Verschwinden und Schimpanse zählen nicht');
  assert.equal(p.domains.find((d) => d.domain === 'gedaechtnis')?.n, 2);
  assert.equal(scoreOf(p, 'rechnen'), 5);
  assert.equal(p.weakest, 'rechnen');
  assert.equal(p.overall, Math.round((5 + 100 + 100) / 3));
});

test('Profil: Logik aus den Leveln ihrer Denkspiele; Sprache und Reaktion fehlen (v19)', () => {
  const p = brainProfile({
    ...EMPTY,
    gameLevels: {
      sequence: { level: 20, top: 19, rounds: 4 }, balance: { level: 1, top: 0, rounds: 1 },
      anagram: { level: 5, top: 4, rounds: 3 }, opposite: { level: 1, top: 0, rounds: 2 },
      gonogo: { level: 11, top: 10, rounds: 3 },
    },
  });
  assert.equal(scoreOf(p, 'logik'), Math.round((100 + 5) / 2));
  assert.equal(p.domains.find((d) => d.domain === 'logik')?.n, 5);
  assert.equal(scoreOf(p, 'sprache'), null);
  assert.equal(scoreOf(p, 'reaktion'), null);
  assert.ok(!p.domains.some((d) => d.domain === 'sprache' || d.domain === 'reaktion'));
  assert.equal(p.weakest, null, 'nur ein Bereich mit Wert');
  assert.equal(p.overall, 53);
});

test('Profil: Rechnen aus den Kategorie-Scores', () => {
  const now = Date.now();
  const attempts: Attempt[] = Array.from({ length: 20 }, (_, i) => ({
    id: `a${i}`, ts: now - i, category: 'pct', subtype: 'pct.of', correct: true, timeMs: 2000, targetMs: 8000,
  }) as unknown as Attempt);
  const p = brainProfile({ ...EMPTY, attempts, gameLevels: { sprint: { level: 1, top: 0, rounds: 9 } } });
  const r = scoreOf(p, 'rechnen');
  assert.ok(r !== null && r > 50, `schnell und richtig ergibt einen hohen Wert (${r})`);
});

// ---------- Workout ----------

type Scores = Partial<Record<(typeof DOMAINS)[number], number | null>>;
function profileOf(scores: Scores) {
  const domains = ACTIVE_DOMAINS.map((d) => ({ domain: d, score: scores[d] ?? null, n: 1 }));
  const scored = domains.filter((d) => d.score !== null) as { domain: (typeof DOMAINS)[number]; score: number }[];
  const weakest = scored.length >= 2 ? scored.reduce((a, b) => (b.score < a.score ? b : a)).domain : null;
  return { overall: null, domains, weakest };
}

const input = (over: Partial<PlanInput> = {}): PlanInput => ({
  day: '2026-12-07', profile: profileOf({}), lastPlayed: {}, catScores: {},
  enabledCategories: null, caseGoal: false, ...over,
});
const days = (month: string, n = 28): string[] => Array.from({ length: n }, (_, i) => `2026-${month}-${String(i + 1).padStart(2, '0')}`);

test('Workout: drei Runden aus drei verschiedenen Bereichen, je ein Workout-Spiel', () => {
  for (const day of days('01')) {
    const plan = planWorkout(input({ day }));
    assert.equal(plan.extra, null);
    assert.equal(plan.rounds.length, WORKOUT_ROUNDS);
    assert.equal(new Set(plan.rounds.map((r) => r.domain)).size, WORKOUT_ROUNDS);
    for (const r of plan.rounds) assert.ok(workoutGamesOf(r.domain).includes(r.game));
    const sprint = plan.rounds.find((r) => r.game === 'sprint');
    if (sprint) assert.ok(sprint.cat, 'Sprint hat eine Kategorie');
  }
});

test('Workout: gleicher Tag, gleicher Plan; Bereiche und Reihenfolge wechseln über die Tage', () => {
  assert.deepEqual(planWorkout(input()), planWorkout(input()));
  const orders = new Set<string>();
  const seen = new Set<string>();
  for (const day of days('02')) {
    const plan = planWorkout(input({ day }));
    orders.add(plan.rounds.map((r) => r.domain).join());
    for (const r of plan.rounds) seen.add(r.domain);
  }
  assert.ok(orders.size >= 6, `mehrere Pläne (${orders.size})`);
  assert.equal(seen.size, ACTIVE_DOMAINS.length, 'über die Tage kommt jeder Bereich dran');
});

test('Workout: am längsten nicht gespielte Bereiche zuerst', () => {
  const now = 1_000_000;
  const last = { sprint: now, grid: now - 1, digits: now - 2 }; // Logik nie
  assert.equal(domainLastPlayed('rechnen', last), now);
  assert.equal(domainLastPlayed('logik', last), -Infinity);
  assert.equal(domainLastPlayed('gedaechtnis', { vanish: now }), -Infinity, 'ausgemusterte Spiele zählen nicht');
  for (const day of days('03')) {
    const plan = planWorkout(input({ day, lastPlayed: last }));
    assert.deepEqual(new Set(plan.rounds.map((r) => r.domain)), new Set(['logik', 'gedaechtnis', 'fokus']));
  }
});

test('Workout: schwächster Bereich ist dabei – erst ab Abstand 8; mit Ziel Case auch Rechnen', () => {
  assert.equal(extraDomain(profileOf({ rechnen: 60, gedaechtnis: 53, fokus: 55 })), null);
  assert.equal(extraDomain(profileOf({ rechnen: 60, gedaechtnis: 60 - EXTRA_ROUND_GAP, fokus: 55 })), 'gedaechtnis');
  assert.equal(extraDomain(profileOf({ rechnen: 60 })), null, 'ein Wert reicht nicht');
  const recent = { digits: 99, lights: 99, pattern: 99 }; // Gedächtnis gerade gespielt: ohne Extra wäre es nicht dabei
  for (const day of days('04', 20)) {
    const plan = planWorkout(input({ day, lastPlayed: recent, profile: profileOf({ rechnen: 70, gedaechtnis: 40, fokus: 60 }) }));
    assert.equal(plan.extra, 'gedaechtnis');
    assert.equal(plan.rounds.length, WORKOUT_ROUNDS);
    assert.ok(plan.rounds.some((r) => r.domain === 'gedaechtnis'));
    const withCase = planWorkout(input({ day, lastPlayed: { ...recent, sprint: 99 }, caseGoal: true, profile: profileOf({ rechnen: 70, gedaechtnis: 40, fokus: 60 }) }));
    assert.deepEqual(new Set(withCase.rounds.map((r) => r.domain)).has('rechnen'), true);
    assert.ok(withCase.rounds.some((r) => r.domain === 'gedaechtnis'));
  }
});

test('Workout: Bereichswahl hält die Regeln für jeden Zufall', () => {
  for (let seed = 1; seed < 200; seed++) {
    const ds = pickDomains({ extra: 'fokus', caseGoal: true, lastPlayed: {} }, mulberry32(seed));
    assert.equal(ds.length, WORKOUT_ROUNDS);
    assert.equal(new Set(ds).size, WORKOUT_ROUNDS);
    assert.ok(ds.includes('fokus') && ds.includes('rechnen'));
  }
});

test('Workout: im Bereich das am längsten nicht gespielte Spiel', () => {
  assert.deepEqual(gamesByStaleness('fokus', {}), ['grid']);
  assert.deepEqual(gamesByStaleness('logik', {}), ['sequence', 'balance']);
  assert.deepEqual(gamesByStaleness('logik', { sequence: 30, balance: 10 }), ['balance', 'sequence']);
  assert.deepEqual(gamesByStaleness('gedaechtnis', { digits: 5 }), ['lights', 'pattern', 'digits']);
  assert.deepEqual(gamesByStaleness('reaktion', {}), [], 'ausgemustert: keine Spiele');
  const plan = planWorkout(input({ profile: profileOf({ rechnen: 70, gedaechtnis: 70, logik: 20 }), lastPlayed: { sequence: 30, balance: 10 } }));
  assert.deepEqual(plan.rounds.filter((r) => r.domain === 'logik').map((r) => r.game), ['balance']);
});

test('Workout: Sprint übt die schwächste Kategorie, mit Ziel Case eine Case-Kategorie', () => {
  const rng = mulberry32(1);
  assert.equal(sprintCategory({ catScores: { pct: 20, mult: 80, div: 70 }, enabledCategories: ['pct', 'mult', 'div'], caseGoal: false }, rng), 'pct');
  assert.equal(sprintCategory({ catScores: { pct: 20, mult: null, div: 70 }, enabledCategories: ['pct', 'mult', 'div'], caseGoal: false }, rng), 'mult', 'ohne Versuche zuerst');
  assert.equal(sprintCategory({ catScores: { biz: 90, exhibit: 30, pct: 1 }, enabledCategories: null, caseGoal: true }, rng), 'exhibit');
  for (let s = 0; s < 20; s++) {
    const c = sprintCategory({ catScores: {}, enabledCategories: null, caseGoal: false }, mulberry32(s));
    assert.equal(c, 'mult', 'neu: Grundlagen zuerst (Einmaleins ist Drill, kein Sprint)');
  }
  assert.equal(sprintCategory({ catScores: { biz: 40 }, enabledCategories: null, caseGoal: true }, rng), 'exhibit', 'Case: ohne Versuche zuerst');
});

test('Workout-Lauf: Runden eintragen, fertig, gespeicherten Lauf prüfen', () => {
  const plan = planWorkout(input());
  let run = startRun(plan);
  assert.equal(nextRound(run), plan.rounds[0]);
  for (const r of plan.rounds) run = recordRound(run, { game: r.game, from: 1, to: 2, correct: 5, n: 6 });
  assert.ok(runDone(run));
  assert.equal(nextRound(run), null);
  assert.equal(recordRound(run, { game: 'grid', from: 1, to: 1, correct: 0, n: 0 }).results.length, plan.rounds.length);
  const raw: unknown = JSON.parse(JSON.stringify(run));
  assert.deepEqual(parseRun(raw, plan.day), run);
  assert.equal(parseRun(raw, '2026-12-08'), null, 'anderer Tag: neuer Plan');
  assert.equal(parseRun({ plan: { day: plan.day, rounds: [{ domain: 'x', game: 'grid' }] }, results: [] }, plan.day), null);
  assert.equal(parseRun('kaputt', plan.day), null);
  const bad = JSON.parse(JSON.stringify(run)) as { results: { from: number }[] };
  bad.results[0]!.from = 50;
  assert.equal(parseRun(bad, plan.day), null);
});

test('Workout-Lauf: Profil beim Start und übersprungene Runden überstehen das Speichern', () => {
  const profile = profileOf({ rechnen: 60, gedaechtnis: null, fokus: 40 });
  const plan = planWorkout(input({ profile }));
  let run = startRun(plan, { ...profile, overall: 50 });
  assert.deepEqual(run.start, { overall: 50, domains: { rechnen: 60, gedaechtnis: null, fokus: 40, logik: null } });
  run = recordRound(run, { game: plan.rounds[0]!.game, from: 3, to: 3, correct: 0, n: 0, skipped: true });
  run = recordRound(run, { game: plan.rounds[1]!.game, from: 3, to: 4, correct: 9, n: 9 });
  assert.equal(playedRounds(run), 1);
  assert.deepEqual(parseRun(JSON.parse(JSON.stringify(run)), plan.day), run);
  assert.equal(parseRun({ ...run, start: { overall: 500, domains: {} } }, plan.day)?.start, undefined, 'kaputter Start fällt weg');
});
