// v17 Fundament (docs/PLAN-v17-gedaechtnis-mix-rechnen.md): Spannen-Leiter, Startlevel der Rechen-Spiele,
// Gehirnprofil (Gedächtnis und Rechnen mit den neuen Spielen) und die Registrierung aller Denkspiele.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SPAN_MAX_LEVEL, SPAN_STRIKES, createSpanRun, nextSpanLevel, spanGain, spanSlow, spanSpec, spanStart, spanTrialDone, updateSpanProgress,
} from '../src/core/span.ts';
import { DRILL_DOMAIN, DRILL_GAMES, SPAN_DRILLS, drillDurationS, drillKind, drillSpec, isDrillGame } from '../src/core/drill.ts';
import { GAMES, domainOf } from '../src/core/domains.ts';
import { MATH_LADDER_GAMES, MEMORY_DRILLS, brainProfile, levelFromScore, levelScore, mathStartLevel, scoreOf } from '../src/core/brain-profile.ts';
import { normalizeGameLevels } from '../src/data/schema.ts';
import { TAP_IDS } from '../src/core/nutzung.ts';
import { dict as de } from '../src/i18n/locales/de/index.ts';
import { dict as en } from '../src/i18n/locales/en/index.ts';
import type { FocusProgress } from '../src/types.ts';

const V17 = ['digits', 'lights', 'pattern', 'seen', 'chain', 'estimate', 'verify', 'compare', 'target'] as const;

/* ---------- Spannen-Leiter ---------- */

test('Spanne: Startlänge 3 … 12, ungerade Level langsam, Grenzen 1 und 20', () => {
  assert.equal(spanStart(1), 3);
  assert.equal(spanStart(2), 3);
  assert.equal(spanStart(3), 4);
  assert.equal(spanStart(20), 12);
  assert.equal(spanStart(0), 3);
  assert.equal(spanStart(99), 12);
  assert.ok(spanSlow(1) && !spanSlow(2) && spanSlow(19) && !spanSlow(20));
  assert.deepEqual(spanSpec(Number.NaN), { level: 1, start: 3, slow: true });
  for (const game of SPAN_DRILLS) {
    for (let level = 1; level <= SPAN_MAX_LEVEL; level++) {
      const s = drillSpec(game, level);
      assert.equal(s.target, spanStart(level), `${game} ${level}`);
      assert.equal(s.allowedWrong, SPAN_STRIKES - 1);
    }
  }
});

test('Spanne: geschafft → Länge + 1, sonst Fehler bei gleicher Länge, nach 3 Fehlern vorbei', () => {
  let run = createSpanRun(spanSpec(5)); // Start 5
  run = spanTrialDone(run, true);
  assert.deepEqual([run.len, run.best, run.strikes], [6, 5, 0]);
  run = spanTrialDone(run, false);
  assert.deepEqual([run.len, run.best, run.strikes, run.done], [6, 5, 1, false]);
  run = spanTrialDone(run, true);
  assert.deepEqual([run.len, run.best], [7, 6]);
  run = spanTrialDone(spanTrialDone(run, false), false);
  assert.equal(run.done, true);
  assert.equal(run.trials, 5);
  assert.equal(spanTrialDone(run, true), run, 'nach dem Ende ändert sich nichts');
});

test('Spanne: Level aus h = best − Start (+2, +1, 0, −2), Rekord und top', () => {
  const s = spanSpec(7); // Start 6
  assert.equal(spanGain(s, 0), -1);
  assert.equal(spanGain(s, 5), -1);
  assert.equal(nextSpanLevel(s, 0), 5);
  assert.equal(nextSpanLevel(s, 6), 7);
  assert.equal(nextSpanLevel(s, 7), 8);
  assert.equal(nextSpanLevel(s, 9), 9);
  assert.equal(nextSpanLevel(spanSpec(1), 0), 1);
  assert.equal(nextSpanLevel(spanSpec(20), 15), 20);
  const a = updateSpanProgress(undefined, s, 8);
  assert.deepEqual(a, { level: 9, top: 7, rounds: 1, best: 8 });
  const b = updateSpanProgress(a, spanSpec(9), 7); // Start 7
  assert.deepEqual(b, { level: 9, top: 7, rounds: 2, best: 8 }, 'Rekord bleibt, Level bleibt bei h = 0');
  assert.deepEqual(updateSpanProgress(undefined, spanSpec(1), 0), { level: 1, top: 0, rounds: 1 });
});

test('Spanne: best übersteht das Speichern (normalizeGameLevels)', () => {
  const out = normalizeGameLevels({ digits: { level: 5, top: 4, rounds: 3, best: 9 }, lights: { level: 2, top: 0, rounds: 1, best: 0 } });
  assert.equal((out.digits as FocusProgress).best, 9);
  assert.equal((out.lights as FocusProgress).best, undefined, 'best 0 fällt weg');
});

/* ---------- Spiele, Bereiche, Dauer ---------- */

test('Registrierung: alle neuen Spiele sind Denkspiele mit Bereich, Eintrag in GAMES, Workout und Tipp-Id', () => {
  for (const g of V17) {
    assert.ok(isDrillGame(g), g);
    assert.ok(DRILL_GAMES.includes(g), g);
    const info = GAMES.find((x) => x.id === g);
    assert.ok(info, `GAMES ${g}`);
    assert.equal(info.href, `#/spiel/${g}`);
    assert.equal(info.workout, true, `${g} im Workout`);
    assert.equal(domainOf(g), DRILL_DOMAIN[g]);
    assert.ok((TAP_IDS as readonly string[]).includes(`games.${g}`), `Tipp-Id games.${g}`);
  }
  assert.deepEqual(V17.filter((g) => DRILL_DOMAIN[g] === 'gedaechtnis'), ['digits', 'lights', 'pattern', 'seen']);
  assert.deepEqual(V17.filter((g) => DRILL_DOMAIN[g] === 'rechnen'), ['chain', 'estimate', 'verify', 'compare', 'target']);
  for (const id of ['workout.more', 'workout.finish', 'today.more']) assert.ok((TAP_IDS as readonly string[]).includes(id), id);
});

test('Dauer und Leiter-Art: Spannen-Spiele, Kette und Zahlenziel 90 s, sonst 60 s', () => {
  assert.deepEqual([...SPAN_DRILLS], ['digits', 'lights', 'pattern']);
  for (const g of DRILL_GAMES) {
    assert.equal(drillKind(g), SPAN_DRILLS.includes(g) ? 'span' : 'count');
    const s90 = SPAN_DRILLS.includes(g) || g === 'chain' || g === 'target';
    assert.equal(drillDurationS(g), s90 ? 90 : 60, g);
  }
});

test('Texte: Name, Unterzeile und Anleitung je Denkspiel in de und en; Spannen-Spiele mit Länge', () => {
  const dd = de.drill as Record<string, string>;
  const ed = en.drill as Record<string, string>;
  for (const g of DRILL_GAMES) {
    for (const k of ['title', 'sub', 'intro']) {
      assert.ok(dd[`${g}.${k}`], `de drill.${g}.${k}`);
      assert.ok(ed[`${g}.${k}`], `en drill.${g}.${k}`);
    }
  }
  for (const g of SPAN_DRILLS) assert.ok(dd[`${g}.len`]?.includes('{n}') && ed[`${g}.len`]?.includes('{n}'), `${g}.len`);
  const dw = de.wissen as Record<string, string>;
  for (const g of DRILL_GAMES) {
    for (const k of ['idea', 'step1', 'step2', 'step3', 'level', 'tip']) assert.ok(dw[`${g}.${k}`], `de wissen.${g}.${k}`);
  }
  assert.ok(dw['claim.rechnen'] && dw.ladderSpan);
});

/* ---------- Gehirnprofil und Startlevel ---------- */

test('Startlevel Rechnen: zwei unter dem Level des Rechenwerts, mindestens 1; ohne Wert 1', () => {
  assert.equal(mathStartLevel(null), 1);
  assert.equal(mathStartLevel(5), 1);
  assert.equal(mathStartLevel(100), 18);
  assert.equal(mathStartLevel(levelScore(10)), 8);
  assert.equal(levelFromScore(levelScore(13)), 13);
});

test('Profil: Gedächtnis zählt die Spannen-Spiele und Schon gesehen? mit', () => {
  assert.deepEqual([...MEMORY_DRILLS], ['digits', 'lights', 'pattern', 'seen']);
  const p = brainProfile({
    attempts: [], enabledCategories: null, focusLevels: {}, focusChimp: { best: 0, rounds: 0 },
    gameLevels: { digits: { level: 20, top: 20, rounds: 2 } },
  });
  assert.equal(scoreOf(p, 'gedaechtnis'), 100);
});

test('Profil: Rechnen ohne Training = Mittel der Leiter-Spiele; mit Training (2 × Rechenwert + Leiter) / 3', () => {
  assert.deepEqual([...MATH_LADDER_GAMES], ['sprint', 'chain', 'estimate', 'verify', 'compare', 'target']);
  const only = brainProfile({
    attempts: [], enabledCategories: null, focusLevels: {}, focusChimp: { best: 0, rounds: 0 },
    gameLevels: { verify: { level: 1, top: 0, rounds: 1 }, compare: { level: 20, top: 20, rounds: 1 }, chain: { level: 9, top: 0, rounds: 0 } },
  });
  assert.equal(scoreOf(only, 'rechnen'), Math.round((levelScore(1) + levelScore(20)) / 2), 'ungespielte (rounds 0) zählen nicht');
  const none = brainProfile({ attempts: [], enabledCategories: null, focusLevels: {}, focusChimp: { best: 0, rounds: 0 }, gameLevels: {} });
  assert.equal(scoreOf(none, 'rechnen'), null);
});
