// v18 Schwerpunkt (docs/PLAN-v18-schwerpunkt.md): Wahl und Ableitung, Sync-Regel, Workout mit Länge und Bereichen,
// Anpassen eines angefangenen Laufs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVE_DOMAINS, DOMAINS, domainOf, workoutGamesOf, type GameId } from '../src/core/domains.ts';
import { derivedEmphasis, emphasisAskStep, emphasisOf, isMathFirst, workoutDomains, workoutModeOf, type EmphasisAskInput } from '../src/core/emphasis.ts';
import {
  MAX_WORKOUT_ROUNDS, WORKOUT_ROUNDS, appendMixRound, clampRounds, nextMixRound, nextSprintCategory, parseRun, planWorkout,
  recordRound, resizeRun, startRun, type MixInput, type PlanInput, type WorkoutRun,
} from '../src/core/workout.ts';
import { normalizeEmphasis, normalizeSettings } from '../src/data/schema.ts';
import { APP_SYNC_SCHEMA, settingsChange } from '../src/data/sync-schema.ts';
import { cardWindow, modeRows } from '../src/views/home-data.ts';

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
const planIn = (over: Partial<PlanInput> = {}): PlanInput => ({ day: '2026-12-14', ...mixIn(), ...over });
const DAYS = Array.from({ length: 30 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
const ses = (...modes: string[]) => modes.map((mode) => ({ mode }));

/** v19: Spiele wiederholen sich in einem Bereich erst, wenn er keine neuen mehr hat (Fokus hat nur die Tafel). */
function assertFreshGames(rounds: readonly { domain: (typeof DOMAINS)[number]; game: GameId }[], msg: string): void {
  for (const d of new Set(rounds.map((r) => r.domain))) {
    const games = rounds.filter((r) => r.domain === d).map((r) => r.game);
    assert.equal(new Set(games).size, Math.min(games.length, workoutGamesOf(d).length), `${msg}: ${d} ${games.join(',')}`);
  }
}

/* ---------- Schwerpunkt ---------- */

test('Ableitung: Spiele außerhalb von Rechnen → Gehirnjogging, Rechenspiele aus 2.6 → Rechenspiele, sonst Training', () => {
  assert.equal(derivedEmphasis([]), 'training', 'neu: Training');
  assert.equal(derivedEmphasis(ses('mult', 'pct', 'daily', 'chain', 'parallel', 'case:breakeven')), 'training', 'nur Training und alte Modi');
  assert.equal(derivedEmphasis(ses('mult', 'sprint')), 'math');
  assert.equal(derivedEmphasis(ses('drill:estimate')), 'math');
  assert.equal(derivedEmphasis(ses('sprint', 'focus:grid')), 'brain');
  assert.equal(derivedEmphasis(ses('drill:anagram')), 'brain');
  assert.equal(derivedEmphasis(ses('focus:chimp', 'mult')), 'brain');
});

test('Geltender Schwerpunkt: Wahl vor Ableitung; Workout-Modus und Bereiche', () => {
  assert.equal(emphasisOf({ mode: 'training', ts: 1 }, ses('focus:grid')), 'training');
  assert.equal(emphasisOf(null, ses('focus:grid')), 'brain');
  assert.equal(workoutModeOf('training'), 'math');
  assert.equal(workoutModeOf('math'), 'math');
  assert.equal(workoutModeOf('brain'), 'brain');
  assert.deepEqual(workoutDomains('math'), ['rechnen']);
  assert.deepEqual([...workoutDomains('brain')], [...ACTIVE_DOMAINS]);
  assert.ok(!workoutDomains('brain').includes('sprache') && !workoutDomains('brain').includes('reaktion'), 'v19 ausgemustert');
  assert.equal(isMathFirst('training'), true);
  assert.equal(isMathFirst('brain'), false);
});

test('Gespeicherte Wahl: nur bekannte Werte mit Zeitpunkt, sonst null; Standard null', () => {
  assert.deepEqual(normalizeEmphasis({ mode: 'math', ts: 5 }), { mode: 'math', ts: 5 });
  for (const bad of [null, 'math', { mode: 'x', ts: 1 }, { mode: 'math' }, { mode: 'math', ts: -1 }, { mode: 'math', ts: Number.NaN }, []]) {
    assert.equal(normalizeEmphasis(bad), null, JSON.stringify(bad));
  }
  assert.equal(normalizeSettings({}).emphasis, null);
  assert.deepEqual(normalizeSettings({ emphasis: { mode: 'brain', ts: 9 } }).emphasis, { mode: 'brain', ts: 9 });
});

test('Sync: Die Wahl ist Fortschritt – neuester Zeitpunkt gewinnt, ein Gerät ohne Wahl löscht sie nie', () => {
  const spec = APP_SYNC_SCHEMA.docs.find((d) => d.name === 'settings');
  assert.ok(spec);
  const ctx = { localUpdatedAt: 0, remoteUpdatedAt: 0 };
  const chosen = { mode: 'math', ts: 100 };
  // Remote hat neuere Vorlieben, aber keine Wahl: Die lokale Wahl bleibt
  const a = spec.merge({ theme: 'night', emphasis: chosen, updatedAt: 10, prefsAt: 10, prefsDocAt: 10 }, { theme: 'neon', emphasis: null, updatedAt: 20, prefsAt: 20, prefsDocAt: 20 }, ctx);
  assert.deepEqual(a.emphasis, chosen);
  assert.equal(a.theme, 'neon');
  // Beide gewählt: die neuere Wahl gewinnt, egal welche Seite
  const newer = { mode: 'brain', ts: 200 };
  assert.deepEqual(spec.merge({ emphasis: newer, updatedAt: 1 }, { emphasis: chosen, updatedAt: 50 }, ctx).emphasis, newer);
  assert.deepEqual(spec.merge({ emphasis: chosen, updatedAt: 50 }, { emphasis: newer, updatedAt: 1 }, ctx).emphasis, newer);
  // Ältere App ohne das Feld: Die Wahl bleibt
  assert.deepEqual(spec.merge({ emphasis: chosen, updatedAt: 1 }, { theme: 'sand', updatedAt: 50 }, ctx).emphasis, chosen);
  // Eine Wahl ist eine Fortschritts-Änderung (setzt keine Vorlieben-Uhr)
  assert.equal(settingsChange(normalizeSettings({}), normalizeSettings({ emphasis: chosen })), 'progress');
});

/* ---------- Workout mit Länge ---------- */

test('Länge: Grenzen 1–10, Kaputtes → Standard; ohne Angaben wie bisher (Gehirnjogging, 3 Runden)', () => {
  assert.equal(clampRounds(0), 1);
  assert.equal(clampRounds(12), MAX_WORKOUT_ROUNDS);
  assert.equal(clampRounds(5), 5);
  assert.equal(clampRounds(2.5), WORKOUT_ROUNDS);
  assert.equal(clampRounds('7'), WORKOUT_ROUNDS);
  for (const day of DAYS) {
    const plain = planWorkout(planIn({ day }));
    assert.deepEqual(plain, planWorkout(planIn({ day, mode: 'brain', rounds: 3 })));
    assert.equal(plain.mode, 'brain');
    assert.equal(plain.base, 3);
  }
});

test('Gehirnjogging: N Runden, jeder Bereich vor dem zweiten Durchgang, Spiele verschieden, keine zwei gleichen Bereiche hintereinander', () => {
  for (const n of [1, 3, 6, 7, 10]) {
    for (const day of DAYS) {
      const plan = planWorkout(planIn({ day, rounds: n, mode: 'brain' }));
      assert.equal(plan.rounds.length, n);
      assert.equal(plan.base, n);
      const domains = plan.rounds.map((r) => r.domain);
      const firstPass = domains.slice(0, Math.min(n, ACTIVE_DOMAINS.length));
      assert.equal(new Set(firstPass).size, firstPass.length, `${day} ${n}: erster Durchgang ohne Doppel`);
      assertFreshGames(plan.rounds, `${day} ${n}`);
      for (let i = 1; i < domains.length; i++) assert.notEqual(domains[i], domains[i - 1], `${day} ${n}: ${domains.join(',')}`);
      for (const r of plan.rounds) assert.equal(domainOf(r.game), r.domain);
    }
  }
});

test('Rechen-Workout: nur Rechnen, verschiedene Rechenspiele, erst dann Wiederholungen; kein Extra-Bereich', () => {
  for (const n of [1, 3, 6, 10]) {
    for (const day of DAYS) {
      const plan = planWorkout(planIn({ day, rounds: n, mode: 'math', profile: profileOf({ rechnen: 80, logik: 20 }) }));
      assert.equal(plan.mode, 'math');
      assert.equal(plan.extra, null);
      assert.equal(plan.rounds.length, n);
      assert.ok(plan.rounds.every((r) => r.domain === 'rechnen'));
      const games = plan.rounds.map((r) => r.game);
      assert.equal(new Set(games).size, Math.min(n, workoutGamesOf('rechnen').length), `${day} ${n}: ${games.join(',')}`);
      for (let i = 1; i < games.length; i++) assert.notEqual(games[i], games[i - 1], 'kein Spiel zweimal hintereinander');
      assert.ok(!games.includes('parallel' as GameId), 'Parallel hat keine Leiter');
    }
  }
});

test('Rechen-Workout mit Ziel Case Interview: Sprint und Schätzen im Wechsel, Sprint in Business und Exhibits', () => {
  const plan = planWorkout(planIn({ rounds: 6, mode: 'math', caseGoal: true }));
  const games = plan.rounds.map((r) => r.game);
  assert.ok(games.every((g) => g === 'sprint' || g === 'estimate'), games.join(','));
  for (let i = 1; i < games.length; i++) assert.notEqual(games[i], games[i - 1]);
  const cats = plan.rounds.filter((r) => r.game === 'sprint').map((r) => r.cat);
  assert.deepEqual(new Set(cats), new Set(['biz', 'exhibit']));
  for (let i = 1; i < cats.length; i++) assert.notEqual(cats[i], cats[i - 1], 'Kategorie wechselt');
});

test('Weitere Sprint-Kategorie: zuerst noch nicht gespielte, dann die schwächste; nie die letzte doppelt', () => {
  const input = { catScores: { mult: 90, div: 30, pct: 50 }, enabledCategories: null, caseGoal: false };
  const first = nextSprintCategory(input, ['div']);
  assert.notEqual(first, 'div');
  assert.equal(nextSprintCategory({ ...input, caseGoal: true }, ['biz']), 'exhibit');
  assert.equal(nextSprintCategory({ ...input, caseGoal: true }, ['biz', 'exhibit']), 'biz');
});

test('Weiter mischen im Rechen-Workout bleibt bei Rechnen und wechselt das Spiel', () => {
  let run: WorkoutRun = startRun(planWorkout(planIn({ rounds: 2, mode: 'math' })));
  for (const r of run.plan.rounds) run = recordRound(run, { game: r.game, from: 1, to: 1, correct: 5, n: 6 });
  for (let i = 0; i < 8; i++) {
    const next = nextMixRound(run, mixIn());
    assert.equal(next.domain, 'rechnen');
    assert.notEqual(next.game, run.plan.rounds[run.plan.rounds.length - 1]?.game, 'nicht dasselbe Spiel direkt nochmal');
    run = recordRound(appendMixRound(run, next), { game: next.game, from: 1, to: 1, correct: 5, n: 6 });
  }
});

/* ---------- Länge eines angefangenen Laufs ---------- */

test('Länger: Runden kommen dazu, die gespielten bleiben; kürzer: nur ungespielte fallen weg', () => {
  const plan = planWorkout(planIn({ rounds: 3, mode: 'brain' }));
  let run = recordRound(startRun(plan), { game: plan.rounds[0]!.game, from: 1, to: 2, correct: 5, n: 6 });
  const longer = resizeRun(run, 6, mixIn());
  assert.equal(longer.plan.base, 6);
  assert.equal(longer.plan.rounds.length, 6);
  assert.deepEqual(longer.plan.rounds.slice(0, 3), plan.rounds, 'geplante Runden bleiben');
  assert.deepEqual(longer.results, run.results);
  assertFreshGames(longer.plan.rounds, 'neue Runden mit anderen Spielen');
  run = recordRound(run, { game: plan.rounds[1]!.game, from: 1, to: 1, correct: 5, n: 6 });
  const shorter = resizeRun(run, 1, mixIn());
  assert.equal(shorter.plan.base, 2, 'nie unter die gespielten Runden');
  assert.deepEqual(shorter.plan.rounds, plan.rounds.slice(0, 2));
  assert.equal(resizeRun(run, 3, mixIn()), run, 'gleiche Länge: unverändert');
});

test('Mit Extra-Runden gilt eine neue Länge erst morgen; eine angehängte, ungespielte Extra-Runde fällt beim Verlängern weg', () => {
  const plan = planWorkout(planIn({ rounds: 2, mode: 'math' }));
  let run = startRun(plan);
  for (const r of plan.rounds) run = recordRound(run, { game: r.game, from: 1, to: 1, correct: 5, n: 6 });
  const pending = appendMixRound(run, nextMixRound(run, mixIn()));
  const longer = resizeRun(pending, 4, mixIn());
  assert.equal(longer.plan.base, 4);
  assert.equal(longer.plan.rounds.length, 4);
  const played = recordRound(pending, { game: pending.plan.rounds[2]!.game, from: 1, to: 1, correct: 5, n: 6 });
  assert.equal(resizeRun(played, 5, mixIn()), played);
});

test('Lauf speichern und lesen: Modus bleibt; alte Läufe ohne Modus sind Gehirnjogging; Rechen-Lauf mit fremdem Bereich ist kaputt', () => {
  const plan = planWorkout(planIn({ rounds: 4, mode: 'math' }));
  const run = startRun(plan);
  assert.deepEqual(parseRun(JSON.parse(JSON.stringify(run)), plan.day), run);
  const old = JSON.parse(JSON.stringify(startRun(planWorkout(planIn()))));
  delete old.plan.mode;
  assert.equal(parseRun(old, old.plan.day)?.plan.mode, 'brain');
  const bad = JSON.parse(JSON.stringify(run));
  bad.plan.rounds[0] = { domain: 'fokus', game: 'grid' };
  assert.equal(parseRun(bad, plan.day), null);
});

test('Workout-Karte: bis drei Runden alle, darüber die nächsten zwei, am Ende die letzten zwei', () => {
  assert.deepEqual(cardWindow(1, 0), { from: 0, to: 1 });
  assert.deepEqual(cardWindow(3, 2), { from: 0, to: 3 });
  assert.deepEqual(cardWindow(7, 0), { from: 0, to: 2 });
  assert.deepEqual(cardWindow(7, 4), { from: 4, to: 6 });
  assert.deepEqual(cardWindow(7, 6), { from: 5, to: 7 });
  assert.deepEqual(cardWindow(7, 7), { from: 5, to: 7 }, 'geschafft: die letzten zwei');
  assert.deepEqual(cardWindow(10, 3), { from: 3, to: 5 });
});

test('Sheet „Mehr“ (Training): das Rechen-Workout steht vorn, die Fokus-Spiele sind raus', () => {
  assert.equal(modeRows({ placementRow: false })[0], 'workout');
  assert.ok(!(modeRows({ placementRow: true }) as string[]).includes('focus'));
});

test('Start-Frage: nur ohne Wahl, auf einer ruhigen Tab-Startseite, nach dem ersten Abgleich; Neulinge fragt die Begrüßung', () => {
  const calm: EmphasisAskInput = { hasChoice: false, welcomePending: false, quiet: false, tabStart: true, overlay: false, syncPending: false };
  assert.equal(emphasisAskStep(calm), 'show');
  assert.equal(emphasisAskStep({ ...calm, hasChoice: true }), 'drop', 'gewählt (auch per Sync): nie mehr');
  assert.equal(emphasisAskStep({ ...calm, welcomePending: true }), 'wait', 'Neuling: Die Begrüßung fragt');
  assert.equal(emphasisAskStep({ ...calm, quiet: true }), 'wait', 'Rundgang, Aufnahme, Screenshot');
  assert.equal(emphasisAskStep({ ...calm, tabStart: false }), 'wait', 'in einer Runde oder über einer Einladung');
  assert.equal(emphasisAskStep({ ...calm, overlay: true }), 'retry', 'nie über einem anderen Dialog');
  assert.equal(emphasisAskStep({ ...calm, syncPending: true }), 'retry', 'mit Konto erst den Abgleich abwarten');
  assert.equal(emphasisAskStep({ ...calm, hasChoice: true, overlay: true }), 'drop');
});

test('Start-Frage: Tipp-IDs der Antworten sind im Katalog der Nutzungsstatistik', async () => {
  const { TAP_IDS } = await import('../src/core/nutzung.ts');
  for (const id of ['emph.training', 'emph.math', 'emph.brain', 'emph.close', 'today.training', 'today.length', 'sheet.workout', 'prof.training', 'prof.math', 'prof.brain']) {
    assert.ok((TAP_IDS as readonly string[]).includes(id), id);
  }
  assert.ok((TAP_IDS as readonly string[]).includes('sheet.focus'), 'alte Id bleibt (ältere Bundles senden sie noch)');
});
