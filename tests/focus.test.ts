import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHIMP_COLS, CHIMP_MAX, CHIMP_ROWS, CHIMP_START, CHIMP_STRIKES, FLY_ASPECT, FOCUS_GAMES, FOCUS_MAX_LEVEL, FOCUS_MEMORY_GAMES,
  FOCUS_SEARCH_GAMES, RING_RADII,
  allowedMisses, chimpLayout, chimpMasked, chimpTap, chimpTrialDone, cleared, createChimpRun, createChimpTrial, createFocusPlay,
  createSwarm, focusGameOf, focusMode, focusSpec, foundCount, gridLayout, hiddenCount, isFocusMode, nextLevel, remainingMs,
  ringAngle, ringCountsFor, ringLayout, scoreFocus, stepSwarm, tapValue, tickFocus, tokenPosition, updateChimpStats,
  updateProgress, vanishAt, type ChimpRun, type FocusPlay, type FocusSpec, type Swarm,
} from '../src/core/focus.ts';
import { mulberry32 } from '../src/core/daily.ts';
import { normalizeFocusChimp, normalizeFocusLevels, normalizeSettings } from '../src/data/schema.ts';
import { modeName } from '../src/core/modes.ts';
import { BADGES, countBests } from '../src/core/badges.ts';
import { setLang } from '../src/i18n/index.ts';
import type { Session } from '../src/types.ts';

const LEVELS = Array.from({ length: FOCUS_MAX_LEVEL }, (_, i) => i + 1);
const sorted = (xs: number[]): number[] => [...xs].sort((a, b) => a - b);
const oneTo = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);

/** Spielt alle Zahlen in Reihenfolge, je Treffer stepMs später; misses Fehlgriffe vorweg. */
function playAll(spec: FocusSpec, stepMs: number, misses = 0): FocusPlay {
  let p = createFocusPlay(spec);
  for (let i = 0; i < misses; i += 1) p = tapValue(p, spec.total, 1).play;
  for (let v = 1; v <= p.total; v += 1) p = tapValue(p, v, v * stepMs).play;
  return p;
}

/** Spielt found Zahlen und lässt dann die Zeit ablaufen. */
function playPartial(spec: FocusSpec, found: number): FocusPlay {
  let p = createFocusPlay(spec);
  for (let v = 1; v <= found; v += 1) p = tapValue(p, v, v * 100).play;
  return tickFocus(p, spec.durationMs);
}

test('Level-Leiter: 20 Level je Spielart, wird stetig schwerer', () => {
  assert.deepEqual(FOCUS_GAMES, ['grid', 'rings', 'fly', 'vanish']);
  assert.deepEqual([...FOCUS_SEARCH_GAMES, ...FOCUS_MEMORY_GAMES], ['grid', 'rings', 'fly', 'vanish', 'chimp']);
  for (const game of FOCUS_GAMES) {
    const specs = LEVELS.map((l) => focusSpec(game, l));
    for (const s of specs) {
      assert.equal(s.game, game);
      assert.ok(s.total >= 6 && s.total <= 49, `${game} ${s.level}: ${s.total}`);
      assert.ok(s.durationMs >= 15_000 && s.durationMs <= 120_000 && s.durationMs % 5000 === 0, `${game} ${s.level}: ${s.durationMs}`);
      // nie unmöglich: mindestens 1,4 s je Zahl
      assert.ok(s.durationMs / s.total >= 1400, `${game} ${s.level}: zu knapp`);
    }
    // Zahl der Zahlen steigt nie, außer bei der Tafel innerhalb einer Größe gleich
    for (let i = 1; i < specs.length; i += 1) assert.ok((specs[i]?.total ?? 0) >= (specs[i - 1]?.total ?? 0), `${game}: Zahlen fallen`);
    assert.equal(specs[0]?.fade, true, `${game}: Level 1 markiert Gefundenes`);
    assert.equal(specs[FOCUS_MAX_LEVEL - 1]?.fade, false, `${game}: Level 20 ohne Ausgrauen`);
  }
  // Außerhalb des Bereichs wird geklemmt
  assert.equal(focusSpec('grid', 0).level, 1);
  assert.equal(focusSpec('grid', 99).level, 20);
  assert.equal(focusSpec('fly', Number.NaN).level, 1);
});

test('Tafel: vier Stufen je Größe (blass/viel Zeit, blass/knapp, ohne/viel, ohne/knapp)', () => {
  assert.deepEqual([1, 5, 9, 13, 17].map((l) => focusSpec('grid', l).side), [3, 4, 5, 6, 7]);
  const five = [9, 10, 11, 12].map((l) => focusSpec('grid', l));
  assert.deepEqual(five.map((s) => s.fade), [true, true, false, false]);
  assert.deepEqual(five.map((s) => s.durationMs), [50_000, 40_000, 50_000, 40_000]);
  assert.ok(five.every((s) => s.total === 25));
});

test('Ringe: Zahlen verteilt, Tempo steigt, ab Level 11 schwanken die Ringe', () => {
  for (const l of LEVELS) {
    const s = focusSpec('rings', l);
    assert.equal(s.ringCounts.reduce((a, b) => a + b, 0), s.total);
    assert.equal(s.ringCounts.length, RING_RADII.length);
    assert.ok((s.ringCounts[0] ?? 0) >= 2);
    assert.equal(s.wobble > 0, l > 10);
  }
  assert.deepEqual(ringCountsFor(8), [2, 3, 3]);
  assert.equal(focusSpec('rings', 1).speed, 6);
  assert.equal(focusSpec('rings', 20).speed, 34);
  assert.equal(focusSpec('rings', 20).wobble, 1);
});

test('Ringe: Zahlen überlappen auf keinem Level (auch nicht zwischen den Ringen)', () => {
  for (const l of LEVELS) {
    const s = focusSpec('rings', l);
    const tokenPct = s.token * 100;
    for (let i = 1; i < RING_RADII.length; i += 1) {
      const gap = ((RING_RADII[i] ?? 0) - (RING_RADII[i - 1] ?? 0)) * 50;
      assert.ok(gap > tokenPct, `Level ${l}, Ring ${i}: Abstand ${gap}`);
    }
    s.ringCounts.forEach((count, i) => {
      const r = (RING_RADII[i] ?? 0) * 50;
      const chord = 2 * r * Math.sin(Math.PI / count);
      assert.ok(chord > tokenPct, `Level ${l}, Ring ${i}: Sehne ${chord.toFixed(1)} % bei ${count} Zahlen`);
    });
    assert.ok(50 + (RING_RADII[RING_RADII.length - 1] ?? 0) * 50 + tokenPct / 2 <= 100);
  }
});

test('Ringe: Aufbau, Richtung wechselt von Ring zu Ring, Schwanken kehrt die Richtung zeitweise um', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const spec = focusSpec('rings', 1 + (seed % 20));
    const { rings, tokens } = ringLayout(spec, mulberry32(seed));
    assert.deepEqual(sorted(tokens.map((x) => x.value)), oneTo(spec.total));
    for (let i = 1; i < rings.length; i += 1) {
      assert.equal(Math.sign(rings[i]?.speed ?? 0), -Math.sign(rings[i - 1]?.speed ?? 0));
    }
  }
  assert.deepEqual(ringLayout(focusSpec('rings', 9), mulberry32(3)), ringLayout(focusSpec('rings', 9), mulberry32(3)));
  // Level 20: Winkelgeschwindigkeit wechselt das Vorzeichen; Level 5: nie
  const signs = (level: number): Set<number> => {
    const ring = ringLayout(focusSpec('rings', level), mulberry32(11)).rings[0];
    assert.ok(ring);
    const out = new Set<number>();
    for (let t = 0; t < 20_000; t += 100) {
      const d = ringAngle(ring, t + 50) - ringAngle(ring, t);
      const delta = ((d + 540) % 360) - 180;
      if (Math.abs(delta) > 1e-6) out.add(Math.sign(delta));
    }
    return out;
  };
  assert.equal(signs(20).size, 2, 'Level 20 kehrt um');
  assert.equal(signs(5).size, 1, 'Level 5 dreht gleichmäßig');
});

test('ringAngle und tokenPosition', () => {
  const ring = { radius: 0.5, speed: -30, offset: 10, amp: 0, omega: 1, phase: 0 };
  assert.equal(ringAngle(ring, 0), 10);
  assert.equal(ringAngle(ring, 1000), 340);
  assert.equal(ringAngle({ ...ring, speed: 90 }, 4000), 10);
  assert.deepEqual(tokenPosition(1, 0), { x: 100, y: 50 });
  assert.deepEqual(tokenPosition(0.5, 90), { x: 50, y: 75 });
});

test('Tafel: jede Zahl genau einmal, deterministisch', () => {
  for (const side of [3, 4, 5, 6, 7]) {
    const a = gridLayout(side, mulberry32(side));
    assert.deepEqual(sorted(a), oneTo(side * side));
    assert.deepEqual(gridLayout(side, mulberry32(side)), a);
  }
});

/** Kleinster Abstand zweier Zahlen (Mittelpunkte) */
function minGap(s: Swarm): number {
  let min = Infinity;
  for (let i = 0; i < s.bodies.length; i += 1) {
    for (let j = i + 1; j < s.bodies.length; j += 1) {
      const a = s.bodies[i];
      const b = s.bodies[j];
      if (a && b) min = Math.min(min, Math.hypot(a.x - b.x, a.y - b.y));
    }
  }
  return min;
}

test('Flug: Zahlen überlappen nie, bleiben im Feld und mischen sich', () => {
  for (const level of [1, 8, 14, 20]) {
    const spec = focusSpec('fly', level);
    const rng = mulberry32(level * 7);
    const s = createSwarm(spec, rng);
    assert.deepEqual(sorted(s.bodies.map((b) => b.value)), oneTo(spec.total));
    assert.equal(s.h, FLY_ASPECT);
    const start = s.bodies.map((b) => ({ x: b.x, y: b.y }));
    let worst = minGap(s);
    // 40 s mit unruhigem Takt (Frames 8–40 ms, gelegentlich ein Ruckler mit 250 ms)
    for (let t = 0, i = 0; t < 40_000; i += 1) {
      const dt = i % 97 === 0 ? 250 : 8 + (i % 5) * 8;
      stepSwarm(s, dt, rng);
      t += dt;
      worst = Math.min(worst, minGap(s));
      for (const b of s.bodies) {
        assert.ok(b.x >= s.r - 1e-9 && b.x <= 1 - s.r + 1e-9 && b.y >= s.r - 1e-9 && b.y <= s.h - s.r + 1e-9, `Level ${level}: außerhalb`);
        assert.ok(Number.isFinite(b.vx) && Number.isFinite(b.vy));
      }
    }
    assert.ok(worst >= 2 * s.r - 1e-4, `Level ${level}: Überlappung (kleinster Abstand ${worst.toFixed(4)} < ${(2 * s.r).toFixed(4)})`);
    // Durchmischung: im Schnitt weit gewandert, und die Reihenfolge von links nach rechts hat sich geändert
    const moved = s.bodies.reduce((sum, b, i) => sum + Math.hypot(b.x - (start[i]?.x ?? 0), b.y - (start[i]?.y ?? 0)), 0) / s.bodies.length;
    assert.ok(moved > 0.2, `Level ${level}: zu wenig bewegt (${moved.toFixed(2)})`);
    const order = (xs: number[]): string => xs.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]).map((p) => p[1]).join(',');
    assert.notEqual(order(s.bodies.map((b) => b.x)), order(start.map((p) => p.x)), `Level ${level}: nicht gemischt`);
    // Tempo bleibt in der Nähe des Ziels
    const avg = s.bodies.reduce((sum, b) => sum + Math.hypot(b.vx, b.vy), 0) / s.bodies.length;
    assert.ok(avg > spec.speed * 0.5 && avg < spec.speed * 2, `Level ${level}: Tempo ${avg.toFixed(3)} statt ${spec.speed}`);
  }
});

test('Flug: deterministisch mit seeded RNG', () => {
  const run = (): Swarm => {
    const rng = mulberry32(5);
    const s = createSwarm(focusSpec('fly', 10), rng);
    for (let i = 0; i < 300; i += 1) stepSwarm(s, 16, rng);
    return s;
  };
  assert.deepEqual(run(), run());
});

test('Spiel: Reihenfolge, Fehlgriffe, Ende nach der letzten Zahl oder bei Zeitablauf', () => {
  const spec = focusSpec('grid', 1);
  let p = createFocusPlay(spec);
  assert.equal(p.total, 9);
  let r = tapValue(p, 2, 100);
  assert.deepEqual([r.hit, r.play.misses, r.play.next], [false, 1, 1]);
  p = r.play;
  for (let v = 1; v <= 8; v += 1) p = tapValue(p, v, v * 500).play;
  r = tapValue(p, 9, 6_000);
  assert.ok(r.hit && r.play.done && cleared(r.play));
  assert.equal(r.play.elapsedMs, 6_000);
  assert.equal(foundCount(r.play), 9);
  assert.deepEqual(tapValue(r.play, 1, 7_000).play, r.play);
  const t = tickFocus(tapValue(createFocusPlay(spec), 1, 10).play, spec.durationMs + 5);
  assert.ok(t.done && !cleared(t));
  assert.equal(t.elapsedMs, spec.durationMs);
  assert.equal(remainingMs(t, spec.durationMs - 3000), 3000);
});

test('Punkte: (5 + Level) je Treffer, −5 je Fehlgriff, Zeitbonus Level × Sekunden nur wenn alle gefunden', () => {
  const spec = focusSpec('grid', 9); // 5 × 5, 50 s
  const r = scoreFocus(playAll(spec, 1000, 2)); // 25 s, 2 Fehlgriffe
  assert.deepEqual([r.cleared, r.ms, r.misses, r.perMinute], [true, 25_000, 2, 60]);
  assert.equal(r.points, 25 * 14 - 10 + 25 * 9);
  const part = scoreFocus(playPartial(spec, 10));
  assert.deepEqual([part.found, part.cleared, part.ms, part.points], [10, false, 50_000, 140]);
  let z = createFocusPlay(spec);
  for (let i = 0; i < 9; i += 1) z = tapValue(z, 3, 100).play;
  assert.equal(scoreFocus(tickFocus(z, 50_000)).points, 0);
});

test('Auto-Level: hoch bei Erfolg, +2 für schnelle fehlerfreie Runden bis Level 8, bleibt oder sinkt sonst', () => {
  const spec = focusSpec('rings', 5); // 13 Zahlen
  const res = (p: FocusPlay): number => nextLevel(spec, scoreFocus(p));
  const slow = spec.durationMs / spec.total * 0.9; // knapp unter der Zeit
  assert.equal(res(playAll(spec, slow)), 6, 'geschafft → +1');
  assert.equal(res(playAll(spec, 100)), 7, 'schnell und fehlerfrei → +2');
  assert.equal(res(playAll(spec, 100, 1)), 6, 'schnell, aber ein Fehlgriff → +1');
  assert.equal(res(playAll(spec, slow, allowedMisses(spec.total) + 1)), 5, 'zu viele Fehlgriffe → bleibt');
  assert.equal(res(playPartial(spec, 10)), 5, '≥ 75 % → bleibt');
  assert.equal(res(playPartial(spec, 9)), 4, '< 75 % → −1');
  const high = focusSpec('grid', 12);
  assert.equal(nextLevel(high, scoreFocus(playAll(high, 100))), 13, 'ab Level 9 nur +1');
  // Grenzen
  assert.equal(nextLevel(focusSpec('fly', 1), scoreFocus(playPartial(focusSpec('fly', 1), 0))), 1);
  const top = focusSpec('fly', 20);
  assert.equal(nextLevel(top, scoreFocus(playAll(top, 100))), 20);
  assert.equal(allowedMisses(9), 2);
  assert.equal(allowedMisses(36), 4);
});

test('Fortschritt: Level, Rekord (höchstes geschafftes Level), Runden', () => {
  const s1 = focusSpec('grid', 1);
  const a = updateProgress(undefined, s1, scoreFocus(playAll(s1, 100)));
  assert.deepEqual(a, { level: 3, top: 1, rounds: 1 });
  const s3 = focusSpec('grid', 3);
  const b = updateProgress(a, s3, scoreFocus(playPartial(s3, 2)));
  assert.deepEqual(b, { level: 2, top: 1, rounds: 2 });
});

test('Fortschritt in den Einstellungen: Normalisierung verwirft Unbekanntes und Kaputtes, alte Bestwerte fallen weg', () => {
  assert.deepEqual(normalizeSettings({}).focusLevels, {});
  assert.deepEqual(normalizeFocusLevels(null), {});
  assert.deepEqual(normalizeFocusLevels([1]), {});
  assert.deepEqual(normalizeFocusLevels({
    grid: { level: 7, top: 6, rounds: 12 },
    rings: { level: 0, top: 0, rounds: 1 }, // Level 0
    fly: { level: 3, top: 2.5, rounds: 1 }, // keine ganze Zahl
    chess: { level: 1, top: 0, rounds: 0 },
  }), { grid: { level: 7, top: 6, rounds: 12 } });
  const legacy = normalizeSettings({ focusBest: { rings1: { found: 15, ms: 9000, rounds: 2 } } }) as unknown as Record<string, unknown>;
  assert.equal('focusBest' in legacy, false);
});

test('Session-Modus, Name, keine Rechen-Orden aus Fokus-Runden', () => {
  assert.equal(focusMode('fly'), 'focus:fly');
  assert.ok(['focus:grid', 'focus:rings', 'focus:fly', 'focus:vanish', 'focus:chimp'].every(isFocusMode));
  assert.ok(!isFocusMode('focus:x') && !isFocusMode('parallel'));
  assert.equal(focusGameOf('focus:rings'), 'rings');
  assert.equal(focusGameOf('chain'), null);
  setLang('de');
  assert.deepEqual(['focus:grid', 'focus:rings', 'focus:fly', 'focus:vanish', 'focus:chimp'].map((m) => modeName(m)),
    ['Fokus · Tafel', 'Fokus · Ringe', 'Fokus · Flug', 'Fokus · Verschwinden', 'Fokus · Schimpanse']);
  assert.equal(focusGameOf('focus:chimp'), 'chimp');
  setLang('en');
  assert.deepEqual(['focus:fly', 'focus:vanish', 'focus:chimp'].map((m) => modeName(m)), ['Focus · Flight', 'Focus · Vanish', 'Focus · Chimp']);
  setLang('de');
  const s = (ts: number, avgTimeMs: number): Session => ({ id: String(ts), ts, mode: 'focus:grid', n: 25, correct: 25, points: 500, avgTimeMs });
  assert.equal(countBests([s(1, 1200), s(2, 1000)]), 0);
  const input = { attempts: [], sessions: [s(1, 900), s(2, 800)], dailyResults: {}, streakBest: 0, chainBest: {}, parallelBest: 0, leaguePeak: 0, cardCount: 0, placement: false };
  for (const id of ['perfect', 'noHelp'] as const) assert.equal(BADGES.find((b) => b.id === id)?.measure(input), 0, id);
  assert.equal(BADGES.find((b) => b.id === 'rounds')?.measure(input), 2);
});

test('Verschwinden: drei Größen, Blick kürzer und Verschwinden schneller je Größe, zweite Hälfte ohne Ausgrauen', () => {
  const specs = LEVELS.map((l) => focusSpec('vanish', l));
  assert.deepEqual(specs.map((x) => x.side), [3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5]);
  assert.deepEqual(specs.map((x) => x.fade),
    [true, true, false, false, false, true, true, true, false, false, false, false, true, true, true, true, false, false, false, false]);
  assert.deepEqual(focusSpec('vanish', 1).vanish, { previewMs: 3000, stepMs: 1600 });
  assert.deepEqual(focusSpec('vanish', 5).vanish, { previewMs: 1500, stepMs: 700 });
  assert.deepEqual(focusSpec('vanish', 6).vanish, { previewMs: 4000, stepMs: 1400 });
  assert.deepEqual(focusSpec('vanish', 20).vanish, { previewMs: 2500, stepMs: 500 });
  for (const [from, to] of [[1, 5], [6, 12], [13, 20]] as const) {
    for (let l = from + 1; l <= to; l += 1) {
      const a = focusSpec('vanish', l - 1).vanish;
      const b = focusSpec('vanish', l).vanish;
      assert.ok(a && b && b.previewMs <= a.previewMs && b.stepMs < a.stepMs, `Level ${l}`);
    }
  }
  // Die Zeit reicht immer, damit alle Zahlen verschwunden sind, bevor die Uhr abläuft
  for (const x of specs) assert.ok(vanishAt(x, x.total) < x.durationMs, `Level ${x.level}`);
  // Nur Verschwinden hat einen Zeitplan
  for (const g of ['grid', 'rings', 'fly'] as const) assert.equal(focusSpec(g, 10).vanish, null);
});

test('Verschwinden: Zeitplan – erst nach dem Blick die 1, dann je Schritt die nächste', () => {
  const v = focusSpec('vanish', 1); // 3 × 3, 3 s Blick, 1,6 s je Zahl
  assert.deepEqual([1, 2, 9].map((n) => vanishAt(v, n)), [3000, 4600, 15_800]);
  assert.deepEqual([0, 2999, 3000, 4599, 4600, 15_800, 99_999].map((ms) => hiddenCount(v, ms)), [0, 0, 1, 1, 2, 9, 9]);
  const g = focusSpec('grid', 1);
  assert.equal(hiddenCount(g, 60_000), 0);
  assert.equal(vanishAt(g, 1), Infinity);
});

test('Schimpanse: Felder verschieden und im Raster, deterministisch', () => {
  for (let n = CHIMP_START; n <= CHIMP_MAX; n += 1) {
    const cells = chimpLayout(n, mulberry32(n));
    assert.equal(cells.length, n);
    assert.equal(new Set(cells).size, n);
    assert.ok(cells.every((c) => Number.isInteger(c) && c >= 0 && c < CHIMP_COLS * CHIMP_ROWS));
    assert.deepEqual(chimpLayout(n, mulberry32(n)), cells);
  }
  assert.ok(CHIMP_MAX < CHIMP_COLS * CHIMP_ROWS);
});

test('Schimpanse: ein Versuch – nach der 1 verdeckt, ein falscher Tipp beendet ihn', () => {
  let t = createChimpTrial(4);
  assert.equal(chimpMasked(t), false);
  t = chimpTap(t, 1);
  assert.equal(chimpMasked(t), true);
  for (const v of [2, 3]) t = chimpTap(t, v);
  assert.equal(t.done, false);
  t = chimpTap(t, 4);
  assert.deepEqual([t.done, t.failed], [true, false]);
  assert.deepEqual(chimpTap(t, 1), t);
  const wrongFirst = chimpTap(createChimpTrial(5), 2);
  assert.deepEqual([wrongFirst.done, wrongFirst.failed, chimpMasked(wrongFirst)], [true, true, false]);
  const wrongLater = chimpTap(chimpTap(createChimpTrial(5), 1), 3);
  assert.deepEqual([wrongLater.done, wrongLater.failed], [true, true]);
});

test('Schimpanse: Serie – jeder geschaffte Versuch eine Zahl mehr, drei Fehler beenden sie, Rekord bleibt', () => {
  let run: ChimpRun = createChimpRun();
  assert.equal(run.n, CHIMP_START);
  for (const ok of [true, true, false, true, false]) run = chimpTrialDone(run, ok);
  assert.deepEqual(run, { n: 7, strikes: 2, best: 6, trials: 5, cleared: 3, points: (4 + 5 + 6) * 10, done: false });
  run = chimpTrialDone(run, false);
  assert.equal(run.strikes, CHIMP_STRIKES);
  assert.equal(run.done, true);
  assert.deepEqual(chimpTrialDone(run, true), run);
  // Ganz oben endet die Serie nach dem letzten geschafften Versuch
  let top: ChimpRun = { ...createChimpRun(), n: CHIMP_MAX };
  top = chimpTrialDone(top, true);
  assert.deepEqual([top.done, top.best, top.n], [true, CHIMP_MAX, CHIMP_MAX]);
  assert.deepEqual(updateChimpStats(undefined, run), { best: 6, rounds: 1 });
  assert.deepEqual(updateChimpStats({ best: 9, rounds: 4 }, run), { best: 9, rounds: 5 });
  assert.deepEqual(normalizeFocusChimp({ best: 9, rounds: 4 }), { best: 9, rounds: 4 });
  assert.deepEqual(normalizeFocusChimp({ best: 26, rounds: 4 }), { best: 0, rounds: 0 });
  assert.deepEqual(normalizeSettings({}).focusChimp, { best: 0, rounds: 0 });
  assert.deepEqual(normalizeFocusLevels({ vanish: { level: 4, top: 3, rounds: 2 }, chimp: { level: 1, top: 0, rounds: 0 } }),
    { vanish: { level: 4, top: 3, rounds: 2 } });
});
