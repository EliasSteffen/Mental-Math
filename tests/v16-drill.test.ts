// v16 B2: Denkspiele (src/core/drill.ts, src/core/drill/*.ts) – Leiter, Erzeuger und Wortlisten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32 } from '../src/core/daily.ts';
import {
  DRILL_GAMES, DRILL_MAX_LEVEL, NEW_DRILL, drillCleared, drillGameOf, drillMode, drillSpec, nextDrillLevel, updateDrillProgress, drillKind,
} from '../src/core/drill.ts';
import { sequenceTrial, SEQUENCE_RULES } from '../src/core/drill/sequence.ts';
import { balanceTrial, panWeight, type Shape } from '../src/core/drill/balance.ts';
import { anagramAccepts, anagramLists, anagramTrial } from '../src/core/drill/anagram.ts';
import { oppositeGroup, oppositeLists, oppositeTrial } from '../src/core/drill/opposite.ts';
import { FLANKER_TIERS, flankerTrial } from '../src/core/drill/flanker.ts';
import { gonogoSchedule, gonogoScore, gonogoTrials, gonogoWindow, GAP_MAX_MS } from '../src/core/drill/gonogo.ts';

const seeds = (n: number): number[] => Array.from({ length: n }, (_, i) => i * 7919 + 13);

/* ---------- Leiter ---------- */

test('Leiter: 20 Level in fünf Stufen, Ziel steigt innerhalb der Stufe, Fehlergrenze ≥ 2', () => {
  for (const game of DRILL_GAMES) {
    for (let level = 1; level <= DRILL_MAX_LEVEL; level++) {
      const s = drillSpec(game, level);
      assert.equal(s.tier, Math.floor((level - 1) / 4));
      assert.equal(s.step, (level - 1) % 4);
      assert.ok(s.target > 0 && s.allowedWrong >= 2, `${game} ${level}`);
      // v17 Spannen-Spiele: Ziel = Startlänge, steigt nur alle zwei Level (eigener Test in v17-foundation.test.ts)
      if (game !== 'gonogo' && drillKind(game) === 'count' && s.step > 0) assert.ok(s.target > drillSpec(game, level - 1).target, `${game} ${level}`);
    }
  }
  assert.equal(drillSpec('sequence', 0).level, 1);
  assert.equal(drillSpec('sequence', 99).level, 20);
  assert.equal(drillSpec('sequence', Number.NaN).level, 1);
});

test('Leiter: Aufstieg mit Ziel und wenigen Fehlern, bleibt ab 70 %, sonst ein Level zurück; Grenzen 1 und 20', () => {
  const s = drillSpec('opposite', 6); // Stufe 1, Schritt 1: Ziel 12, Fehler ≤ 2
  assert.equal(s.target, 12);
  assert.equal(nextDrillLevel(s, { correct: 12, wrong: 2 }), 7);
  assert.equal(nextDrillLevel(s, { correct: 12, wrong: 3 }), 6, 'zu viele Fehler');
  assert.equal(nextDrillLevel(s, { correct: 9, wrong: 0 }), 6, '≥ 70 %');
  assert.equal(nextDrillLevel(s, { correct: 8, wrong: 0 }), 5);
  assert.equal(nextDrillLevel(drillSpec('opposite', 1), { correct: 0, wrong: 9 }), 1);
  assert.equal(nextDrillLevel(drillSpec('opposite', 20), { correct: 99, wrong: 0 }), 20);
  const p = updateDrillProgress(undefined, s, { correct: 13, wrong: 0 });
  assert.deepEqual(p, { level: 7, top: 6, rounds: 1 });
  assert.deepEqual(updateDrillProgress(p, drillSpec('opposite', 7), { correct: 1, wrong: 0 }), { level: 6, top: 6, rounds: 2 });
  assert.ok(drillCleared(s, { correct: 12, wrong: 0 }));
  assert.deepEqual(NEW_DRILL, { level: 1, top: 0, rounds: 0 });
});

test('Session-Modus: drill:<spiel> hin und zurück, Fremdes → null', () => {
  for (const g of DRILL_GAMES) assert.equal(drillGameOf(drillMode(g)), g);
  assert.equal(drillGameOf('drill:xyz'), null);
  assert.equal(drillGameOf('focus:grid'), null);
  assert.equal(drillGameOf('sprint'), null);
});

/* ---------- Zahlenfolgen ---------- */

const diffs = (xs: readonly number[]): number[] => xs.slice(1).map((x, i) => x - (xs[i] as number));

test('Zahlenfolgen: ganze Zahlen, mindestens vier Glieder, Antwort folgt der Regel', () => {
  for (let tier = 0; tier <= 4; tier++) {
    for (const seed of seeds(150)) {
      const tr = sequenceTrial(tier, mulberry32(seed));
      const all = [...tr.shown, tr.answer];
      assert.ok(tr.shown.length >= 4, `${tr.rule}`);
      assert.ok(all.every((x) => Number.isInteger(x) && x >= 0 && x <= 9999), `${tr.rule} ${all}`);
      const d = diffs(all);
      switch (tr.rule) {
        case 'add': case 'sub': case 'addBig':
          assert.equal(new Set(d).size, 1, `${tr.rule} ${all}`); break;
        case 'double': case 'triple': {
          const k = tr.rule === 'double' ? 2 : 3;
          all.slice(1).forEach((x, i) => assert.equal(x, (all[i] as number) * k)); break;
        }
        case 'growing': assert.equal(new Set(diffs(d)).size, 1, `${all}`); break;
        case 'alternate': assert.equal(new Set(d.filter((_, i) => i % 2 === 0)).size, 1); assert.equal(new Set(d.filter((_, i) => i % 2 === 1)).size, 1); break;
        case 'fibonacci': all.slice(2).forEach((x, i) => assert.equal(x, (all[i] as number) + (all[i + 1] as number))); break;
        case 'squares': all.forEach((x) => assert.equal(Math.sqrt(x) % 1, 0)); break;
        case 'interleaved': {
          const odd = all.filter((_, i) => i % 2 === 0); const even = all.filter((_, i) => i % 2 === 1);
          assert.equal(new Set(diffs(odd)).size, 1); assert.equal(new Set(diffs(even)).size, 1); break;
        }
        case 'doublingGap': d.slice(1).forEach((x, i) => assert.equal(x, (d[i] as number) * 2)); break;
        default: break; // squaresPlus, affine: über die Erzeugung geprüft (ganze Zahlen im Bereich)
      }
    }
  }
  assert.equal(SEQUENCE_RULES.length, 5);
});

/* ---------- Waage ---------- */

test('Waage: jede Waage im Gleichgewicht, gesuchte Form eindeutig bestimmt', () => {
  for (let tier = 0; tier <= 4; tier++) {
    for (const seed of seeds(60)) {
      const tr = balanceTrial(tier, mulberry32(seed));
      for (const s of tr.scales) assert.equal(panWeight(s.left, tr.values), panWeight(s.right, tr.values));
      assert.equal(tr.values[tr.ask], tr.answer);
      assert.ok(tr.answer >= 1 && tr.answer <= 20);
      // Alle Belegungen 1 … 30 durchprobieren: Die gesuchte Form hat in jeder passenden Belegung denselben Wert
      const shapes = Object.keys(tr.values) as Shape[];
      const found = new Set<number>();
      const assign = (i: number, vals: Partial<Record<Shape, number>>): void => {
        if (i === shapes.length) {
          if (tr.scales.every((s) => panWeight(s.left, vals) === panWeight(s.right, vals))) found.add(vals[tr.ask] as number);
          return;
        }
        for (let v = 1; v <= 30; v++) assign(i + 1, { ...vals, [shapes[i] as Shape]: v });
      };
      assign(0, {});
      assert.deepEqual([...found], [tr.answer], `Stufe ${tier}, Seed ${seed}`);
    }
  }
});

/* ---------- Wortsalat ---------- */

test('Wortsalat: Listen je Länge 4–8, nur A–Z, keine Dubletten und keine Anagramme untereinander', () => {
  for (const lang of ['de', 'en'] as const) {
    const lists = anagramLists(lang);
    assert.equal(lists.length, 5);
    const seen = new Map<string, string>();
    lists.forEach((list, tier) => {
      assert.ok(list.length >= 25, `${lang} ${tier}: ${list.length}`);
      for (const w of list) {
        assert.equal(w.length, tier + 4, `${lang} ${w}`);
        assert.match(w, /^[A-Z]+$/, w);
        const key = [...w].sort().join('');
        assert.ok(!seen.has(key), `${lang}: ${w} / ${seen.get(key)}`);
        seen.set(key, w);
      }
    });
  }
});

test('Wortsalat: gemischt, nie das Wort selbst, dieselben Buchstaben; keine Wiederholung in einer Runde', () => {
  for (const lang of ['de', 'en'] as const) {
    for (let tier = 0; tier <= 4; tier++) {
      const used = new Set<string>();
      const rng = mulberry32(tier + 1);
      for (let i = 0; i < 20; i++) {
        const tr = anagramTrial(tier, rng, lang, used);
        assert.notEqual(tr.letters.join(''), tr.answer);
        assert.equal([...tr.letters].sort().join(''), [...tr.answer].sort().join(''));
        assert.ok(anagramAccepts(tr, tr.answer.toLowerCase(), lang));
        assert.ok(!anagramAccepts(tr, tr.letters.join(''), lang));
      }
      assert.equal(used.size, 20, 'jedes Wort nur einmal');
    }
  }
});

/* ---------- Gegenteil ---------- */

test('Gegenteil: vier verschiedene Antworten, genau eine ist das Gegenteil, ab Stufe 3 mit Falle', () => {
  for (const lang of ['de', 'en'] as const) {
    for (const group of oppositeLists(lang)) {
      const words = group.map((e) => e[0]);
      assert.equal(new Set(words).size, words.length, `${lang}: Wörter doppelt`);
      assert.ok(group.length >= 20, `${lang}: ${group.length}`);
    }
    for (let tier = 0; tier <= 4; tier++) {
      for (const seed of seeds(80)) {
        const tr = oppositeTrial(tier, mulberry32(seed), lang);
        assert.equal(tr.options.length, 4);
        assert.equal(new Set(tr.options).size, 4, `${tr.word}: ${tr.options}`);
        assert.ok(!tr.options.includes(tr.word));
        const entry = oppositeLists(lang).flat().find((e) => e[0] === tr.word);
        assert.ok(entry, tr.word);
        assert.equal(tr.options[tr.answer], entry[1]);
      }
    }
  }
  assert.deepEqual([0, 1, 2, 3, 4].map(oppositeGroup), [0, 0, 1, 1, 2]);
  // Falle: Stufe 4 bietet das ähnliche Wort an, sofern die Aufgabe aus Stufe 4 stammt
  const rng = mulberry32(5);
  let withNear = 0;
  for (let i = 0; i < 40; i++) {
    const tr = oppositeTrial(4, rng, 'de');
    const e = OPPOSITE_ALL_DE.find((x) => x[0] === tr.word);
    if (e?.[3] && tr.options.includes(e[3])) withNear++;
  }
  assert.ok(withNear >= 20, `Falle ${withNear}/40`);
});
const OPPOSITE_ALL_DE = oppositeLists('de').flat();

/* ---------- Pfeile ---------- */

test('Pfeile: Anzahl je Stufe, der mittlere Pfeil ist die Antwort, passend = alle gleich', () => {
  for (let tier = 0; tier <= 4; tier++) {
    let incongruent = 0;
    const rng = mulberry32(tier + 7);
    for (let i = 0; i < 400; i++) {
      const tr = flankerTrial(tier, rng);
      const mid = Math.floor(tr.arrows.length / 2);
      assert.equal(tr.arrows[mid], tr.answer);
      assert.equal(tr.congruent, tr.arrows.every((a) => a === tr.answer));
      assert.ok(FLANKER_TIERS.some((t) => t.count === tr.arrows.length));
      if (!tr.congruent) incongruent++;
    }
    // Mischung mit leichteren Stufen: Anteil störender Pfeile höchstens so hoch wie in der Stufe
    assert.ok(incongruent / 400 <= (FLANKER_TIERS[tier]?.incongruent ?? 1) + 0.06, `Stufe ${tier}: ${incongruent}`);
  }
});

/* ---------- Los/Stopp ---------- */

test('Los/Stopp: fester Takt passt in 60 s, erst Los, nie drei Stopps hintereinander, Ziel = alle bis auf ein Zehntel', () => {
  for (let level = 1; level <= 20; level++) {
    const sched = gonogoSchedule(level, mulberry32(level));
    assert.equal(sched.length, gonogoTrials(level));
    assert.equal(sched[0]?.stop, false);
    for (let i = 2; i < sched.length; i++) assert.ok(!(sched[i]?.stop && sched[i - 1]?.stop && sched[i - 2]?.stop));
    assert.ok(sched.every((x) => x.windowMs === gonogoWindow(level)));
    const total = sched.reduce((s, x) => s + x.gapMs + x.windowMs, 0);
    assert.ok(total <= 60_000 + sched.length * (GAP_MAX_MS - 500), `Level ${level}: ${total}`);
    const spec = drillSpec('gonogo', level);
    assert.equal(spec.target + spec.allowedWrong, sched.length);
    if (level > 1) assert.ok(gonogoWindow(level) <= gonogoWindow(level - 1));
  }
  assert.deepEqual(gonogoScore({ hits: 20, misses: 2, falseAlarms: 1, correctRejections: 8 }), { correct: 28, wrong: 3 });
});
