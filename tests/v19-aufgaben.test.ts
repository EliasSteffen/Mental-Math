// v19 Aufgaben aufräumen (docs/PLAN-v19-aufgaben.md): ausgemusterte Spiele und Bereiche, Ersatz in alten Läufen,
// Aufgaben ohne Unsinn (gekürzte Brüche, kein Faktor 1 im Einmaleins).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVE_DOMAINS, GAMES, LISTED_GAMES, isRetiredGame, lastPlayed, type DomainId, type GameId } from '../src/core/domains.ts';
import { derivedEmphasis } from '../src/core/emphasis.ts';
import { planWorkout, recordRound, replaceRetiredRounds, startRun, type MixInput, type WorkoutRun } from '../src/core/workout.ts';
import { generate } from '../src/core/generators/index.ts';
import { reducedNumerators } from '../src/core/generators/frac.ts';
import { mulberry32 } from '../src/core/daily.ts';

const profile = { overall: null, domains: ACTIVE_DOMAINS.map((d) => ({ domain: d, score: null, n: 0 })), weakest: null };
const mixIn: MixInput = { profile, lastPlayed: {}, catScores: {}, enabledCategories: null, caseGoal: false };
const DAYS = Array.from({ length: 30 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

test('Angeboten werden 13 Spiele in vier Bereichen; die übrigen neun sind ausgemustert', () => {
  assert.equal(LISTED_GAMES.length, 13);
  assert.equal(GAMES.length - LISTED_GAMES.length, 9);
  assert.ok(LISTED_GAMES.every((g) => ACTIVE_DOMAINS.includes(g.domain)));
});

test('Workout: nie ein ausgemustertes Spiel oder ein ausgemusterter Bereich, in keiner Länge', () => {
  for (const mode of ['brain', 'math'] as const) {
    for (const rounds of [1, 3, 6, 10]) {
      for (const day of DAYS) {
        const plan = planWorkout({ day, ...mixIn, mode, rounds });
        for (const r of plan.rounds) {
          assert.ok(!isRetiredGame(r.game), `${mode} ${rounds} ${day}: ${r.game}`);
          assert.ok(ACTIVE_DOMAINS.includes(r.domain), `${mode} ${rounds} ${day}: ${r.domain}`);
        }
      }
    }
  }
});

test('Alter Lauf: ungespielte Runden mit ausgemusterten Spielen werden ersetzt, gespielte bleiben', () => {
  const plan = planWorkout({ day: '2026-12-14', ...mixIn, mode: 'brain', rounds: 3 });
  // Lauf von vor dem Update: Pfeile gespielt, Wortsalat und Ringe noch offen
  const old: WorkoutRun = {
    ...startRun(plan),
    plan: {
      ...plan,
      rounds: [
        { domain: 'reaktion', game: 'flanker' },
        { domain: 'sprache', game: 'anagram' },
        { domain: 'fokus', game: 'rings' },
      ],
    },
  };
  const played = recordRound(old, { game: 'flanker', from: 3, to: 4, correct: 20, n: 22 });
  const fixed = replaceRetiredRounds(played, mixIn);
  assert.equal(fixed.plan.base, 3);
  assert.equal(fixed.plan.rounds.length, 3);
  assert.deepEqual(fixed.plan.rounds[0], { domain: 'reaktion', game: 'flanker' }, 'gespielt bleibt');
  assert.deepEqual(fixed.results, played.results);
  for (const r of fixed.plan.rounds.slice(1)) {
    assert.ok(!isRetiredGame(r.game) && ACTIVE_DOMAINS.includes(r.domain), JSON.stringify(r));
  }
  assert.notEqual(fixed.plan.rounds[1]!.domain, fixed.plan.rounds[2]!.domain);
});

test('Alter Lauf ohne ausgemusterte offene Runden bleibt unverändert', () => {
  const run = startRun(planWorkout({ day: '2026-12-14', ...mixIn, mode: 'brain', rounds: 4 }));
  assert.equal(replaceRetiredRounds(run, mixIn), run);
  // Nur gespielte ausgemusterte Runden: nichts zu tun
  const plan = { ...run.plan, rounds: [{ domain: 'reaktion' as DomainId, game: 'gonogo' as GameId }, ...run.plan.rounds.slice(1)] };
  const played = recordRound({ ...run, plan }, { game: 'gonogo', from: 1, to: 1, correct: 30, n: 33 });
  assert.equal(replaceRetiredRounds(played, mixIn), played);
});

test('Alte Runden behalten ihr Spiel und ihren Bereich: Schwerpunkt-Ableitung und „zuletzt gespielt“', () => {
  assert.equal(derivedEmphasis([{ mode: 'drill:flanker' }]), 'brain');
  assert.equal(derivedEmphasis([{ mode: 'focus:rings' }]), 'brain');
  assert.deepEqual(lastPlayed([{ mode: 'drill:anagram', ts: 5 }]), { anagram: 5 });
});

test('Bruchteil von: nur gekürzte Brüche („2/3 von 192“, nie „8/12 von 192“)', () => {
  assert.deepEqual(reducedNumerators(12), [1, 5, 7, 11]);
  assert.deepEqual(reducedNumerators(2), [1]);
  const rng = mulberry32(19);
  for (let i = 0; i < 600; i++) {
    const task = generate('frac.of', rng, { level: ((i % 3) + 1) as 1 | 2 | 3 });
    const { n, d } = task.params as { n: number; d: number };
    assert.equal(gcd(n, d), 1, task.prompt);
    assert.ok(n >= 1 && n < d, task.prompt);
  }
});

test('Einmaleins: kein Faktor 1 („1 × 2“ ist keine Aufgabe)', () => {
  const rng = mulberry32(7);
  for (let i = 0; i < 600; i++) {
    for (const basic of [false, true]) {
      const level = ((i % 3) + 1) as 1 | 2 | 3;
      for (const sub of ['table.mul', 'table.div'] as const) {
        const task = generate(sub, rng, { level, basic });
        const { a, b } = task.params as { a: number; b: number };
        assert.ok(a >= 2 && b >= 2, `${sub}: ${task.prompt}`);
      }
    }
  }
});

test('Router: alte Links auf ausgemusterte Spiele führen zur Tafel bzw. zur Spieleliste', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/router.ts', import.meta.url), 'utf8');
  assert.match(src, /isFocusGame\(g\) && !isRetiredGame\(g\) \? g : 'grid'/);
  assert.match(src, /isDrillGame\(p1\) && !isRetiredGame\(p1\) \? \{ name: 'drill', game: p1 \} : \{ name: 'games' \}/);
});
