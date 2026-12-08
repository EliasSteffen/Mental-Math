// v17 Rechnen mit Eingabe: Kette (Spezifikation je Stufe) und Schätzen (Toleranz, Aufgabentypen je Stufe).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chainDrillTask, chainSpecFor, chainTrace } from '../src/core/math/chain-drill.ts';
import { ESTIMATE_TOLERANCE, estimateAccepts, estimateLevel, estimateSubtypes, estimateTask, estimateTolerance } from '../src/core/math/estimate.ts';
import { mulberry32 } from '../src/core/daily.ts';
import type { ChainOp } from '../src/types.ts';

const STEPS = [4, 5, 6, 7, 8];
const CAPS = [60, 120, 200, 400, 400];
const OPS: ChainOp[][] = [['+', '−'], ['+', '−', '×'], ['+', '−', '×', '÷'], ['+', '−', '×', '÷'], ['+', '−', '×', '÷']];

test('Kette je Stufe: Schritte, Rechenarten, Obergrenze, ganzzahlig, Division ohne Rest', () => {
  for (let tier = 0; tier < 5; tier++) {
    const rng = mulberry32(100 + tier);
    for (let i = 0; i < 300; i++) {
      const task = chainDrillTask(tier, rng);
      assert.equal(task.steps.length, STEPS[tier]);
      assert.ok(task.start >= 1 && task.start <= (CAPS[tier] as number));
      let cur = task.start;
      for (const s of task.steps) {
        assert.ok((OPS[tier] as ChainOp[]).includes(s.op), `Stufe ${tier}: ${s.op}`);
        if (s.op === '÷') assert.equal(cur % s.value, 0, 'Division ohne Rest');
        cur = s.op === '+' ? cur + s.value : s.op === '−' ? cur - s.value : s.op === '×' ? cur * s.value : cur / s.value;
        assert.ok(Number.isInteger(cur) && cur >= 0 && cur <= (CAPS[tier] as number), `Stufe ${tier}: ${cur}`);
      }
      assert.equal(cur, task.result);
      assert.equal(chainTrace(task).at(-1), task.result);
      for (const op of OPS[tier] as ChainOp[]) if (op === '×' || op === '÷') assert.ok(task.steps.some((s) => s.op === op));
    }
  }
});

test('Kette: Zeit je Schritt sinkt von 1,6 auf 0,8 s, Ergebnis deterministisch', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((t) => chainSpecFor(t).stepMs), [1600, 1400, 1200, 1000, 800]);
  assert.deepEqual(chainDrillTask(3, mulberry32(7)), chainDrillTask(3, mulberry32(7)));
  assert.equal(chainSpecFor(99).steps, 8);
  assert.equal(chainSpecFor(-3).steps, 4);
});

test('Schätzen: Toleranz je Stufe', () => {
  assert.deepEqual([...ESTIMATE_TOLERANCE], [0.10, 0.08, 0.06, 0.05, 0.04]);
  assert.equal(estimateTolerance(0), 0.1);
  assert.equal(estimateTolerance(4), 0.04);
  assert.equal(estimateTolerance(9), 0.04);
  for (let tier = 0; tier < 5; tier++) assert.equal(estimateTask(tier, mulberry32(3)).tolerance.rel, estimateTolerance(tier));
});

test('Schätzen: Grenzen werden angenommen, knapp daneben nicht', () => {
  for (let tier = 0; tier < 5; tier++) {
    const rng = mulberry32(20 + tier);
    for (let i = 0; i < 100; i++) {
      const task = estimateTask(tier, rng);
      if (task.kind === 'choice' || task.unit !== '') continue;
      const e = task.expected;
      const tol = estimateTolerance(tier);
      assert.ok(estimateAccepts(task, e, tier));
      assert.ok(estimateAccepts(task, e * (1 + tol * 0.99), tier));
      assert.ok(estimateAccepts(task, e * (1 - tol * 0.99), tier));
      assert.ok(!estimateAccepts(task, e * (1 + tol * 1.05), tier));
      assert.ok(!estimateAccepts(task, e * (1 - tol * 1.05), tier));
    }
  }
});

test('Schätzen: Aufgabentypen und Schwierigkeit je Stufe', () => {
  assert.deepEqual(estimateSubtypes(0), ['est.mult', 'est.pct']);
  assert.deepEqual(estimateSubtypes(1), ['est.mult', 'est.pct', 'est.div']);
  for (const t of [2, 3, 4]) assert.deepEqual(estimateSubtypes(t), ['est.mult', 'est.pct', 'est.div', 'big.mult', 'big.div']);
  assert.deepEqual([0, 1, 2, 3, 4].map(estimateLevel), [1, 1, 1, 2, 3]);
  for (let tier = 0; tier < 5; tier++) {
    const allowed = new Set<string>(estimateSubtypes(tier));
    const seen = new Set<string>();
    const rng = mulberry32(50 + tier);
    for (let i = 0; i < 200; i++) {
      const task = estimateTask(tier, rng);
      assert.ok(allowed.has(task.subtype), `Stufe ${tier}: ${task.subtype}`);
      assert.equal(task.level, estimateLevel(tier));
      seen.add(task.subtype);
    }
    assert.equal(seen.size, allowed.size);
  }
});

test('Schätzen: deterministisch mit festem Zufall', () => {
  const a = estimateTask(2, mulberry32(11));
  const b = estimateTask(2, mulberry32(11));
  assert.equal(a.prompt, b.prompt);
  assert.equal(a.expected, b.expected);
});
