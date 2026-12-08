// Zahlenziel (PLAN-v17 §4.6): Erzeuger, Löser, Schritt-Helfer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32 } from '../src/core/daily.ts';
import {
  ALL_OPS, BIG, TARGET_STAGES, applyStep, combine, formatSolution, solve, targetPuzzle, type Step,
} from '../src/core/math/target.ts';

/** Schritte auf den Zahlen abspielen; jeder Zwischenwert muss ganz und ≥ 0 sein. Gibt die letzte Kachel zurück. */
function replay(nums: readonly number[], steps: readonly Step[]): number {
  let pool = [...nums];
  let last = -1;
  for (const s of steps) {
    const ia = pool.indexOf(s.a);
    assert.ok(ia >= 0, `Zahl ${s.a} fehlt`);
    pool.splice(ia, 1);
    const ib = pool.indexOf(s.b);
    assert.ok(ib >= 0, `Zahl ${s.b} fehlt`);
    pool.splice(ib, 1);
    const r = combine(s.a, s.op, s.b);
    assert.equal(r, s.r);
    assert.ok(Number.isInteger(s.r) && s.r >= 0);
    pool = [...pool, s.r];
    last = s.r;
  }
  return last;
}

test('Erzeuger: je Stufe lösbar, Bereiche, Mindestschritte, ganze Zwischenwerte', () => {
  TARGET_STAGES.forEach((st, tier) => {
    const rng = mulberry32(100 + tier);
    for (let k = 0; k < 200; k++) {
      const p = targetPuzzle(tier, rng);
      assert.equal(p.numbers.length, st.count);
      const bigs = p.numbers.filter((n) => BIG.includes(n) && n > st.hi);
      if (st.big) {
        assert.equal(bigs.length, 1);
        assert.equal(p.numbers.filter((n) => n <= st.hi).length, st.count - 1);
      } else {
        assert.ok(p.numbers.every((n) => n >= st.lo && n <= st.hi));
      }
      assert.ok(p.target >= st.tMin && p.target <= st.tMax, `Ziel ${p.target}`);
      assert.ok(!p.numbers.includes(p.target));
      assert.ok(p.solution.length >= st.minSteps);
      assert.ok(p.solution.every((s) => st.ops.includes(s.op)));
      assert.equal(replay(p.numbers, p.solution), p.target);
      // Löser findet exakt so kurz
      assert.equal(solve(p.numbers, p.target, st.ops)?.length, p.solution.length);
    }
  });
});

test('Erzeuger: deterministisch je Seed', () => {
  for (let tier = 0; tier < TARGET_STAGES.length; tier++) {
    assert.deepEqual(targetPuzzle(tier, mulberry32(5)), targetPuzzle(tier, mulberry32(5)));
  }
  assert.notDeepEqual(targetPuzzle(2, mulberry32(5)), targetPuzzle(2, mulberry32(6)));
});

test('Erzeuger: schnell (200 Aufgaben je Stufe)', () => {
  TARGET_STAGES.forEach((_, tier) => {
    const rng = mulberry32(9 + tier);
    const t0 = performance.now();
    for (let k = 0; k < 200; k++) targetPuzzle(tier, rng);
    assert.ok(performance.now() - t0 < 1000, `Stufe ${tier}: ${Math.round(performance.now() - t0)} ms`);
  });
});

test('Löser: bekannte Aufgaben und kürzester Weg', () => {
  const s = solve([7, 8, 2], 54);
  assert.deepEqual(s?.map((x) => x.r), [56, 54]);
  assert.equal(formatSolution(s as Step[]), '8 × 7 = 56, 56 − 2 = 54');
  assert.equal(solve([3, 4], 7)?.length, 1);
  assert.equal(solve([3, 4, 5], 17)?.length, 2);
  // 100 = 25 × 4 in einem Schritt, obwohl längere Wege existieren
  assert.equal(solve([25, 4, 7, 9, 3], 100)?.length, 1);
  // Ziel schon da: leerer Weg
  assert.deepEqual(solve([3, 4], 4), []);
});

test('Löser: unlösbar und eingeschränkte Rechenzeichen', () => {
  assert.equal(solve([1, 1, 1], 50), null);
  assert.equal(solve([2, 3], 1, ['+']), null);
  assert.equal(solve([2, 3], 1)?.length, 1);
  assert.equal(solve([6, 4], 3, ALL_OPS), null);
  assert.equal(solve([6, 3], 2, ['+', '−', '×']), null);
  assert.equal(solve([6, 3], 2)?.length, 1);
});

test('applyStep: gültig und ungültig', () => {
  const ok = applyStep([7, 8, 2], 0, '×', 1);
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.deepEqual(ok.tiles, [2, 56]);
    assert.deepEqual(ok.step, { a: 7, op: '×', b: 8, r: 56 });
  }
  assert.deepEqual(applyStep([3, 5], 0, '−', 1), { ok: false, reason: 'neg' });
  assert.deepEqual(applyStep([5, 3], 0, '−', 1).ok, true);
  assert.deepEqual(applyStep([7, 2], 0, '÷', 1), { ok: false, reason: 'div' });
  assert.deepEqual(applyStep([8, 2], 0, '÷', 1).ok, true);
  assert.deepEqual(applyStep([2, 0], 0, '÷', 1), { ok: false, reason: 'div' });
  assert.deepEqual(applyStep([4, 4], 0, '+', 0), { ok: false, reason: 'same' });
  assert.deepEqual(applyStep([4, 4], 0, '×', 1, ['+', '−']), { ok: false, reason: 'op' });
  // 5 − 5 = 0 ist erlaubt (ganze Zahl ab 0)
  const z = applyStep([5, 5], 0, '−', 1);
  assert.ok(z.ok && z.tiles[0] === 0);
});
