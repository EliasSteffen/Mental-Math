import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FOCUS_CONFIG, FOCUS_DURATIONS, GRID_SIDE, RING_COUNTS, RING_RADII, RING_SPEEDS,
  cleared, createFocusPlay, focusBestKey, focusMode, focusTotal, foundCount, gridLayout, isFocusMode, remainingMs,
  ringAngle, ringLayout, scoreFocus, tapValue, tickFocus, tokenPosition, updateFocusBest,
} from '../src/core/focus.ts';
import { mulberry32 } from '../src/core/daily.ts';
import { normalizeFocusBests, normalizeSettings } from '../src/data/schema.ts';
import { modeName } from '../src/core/modes.ts';
import { BADGES, countBests } from '../src/core/badges.ts';
import { setLang } from '../src/i18n/index.ts';
import type { FocusConfig, Level, Session } from '../src/types.ts';

const cfg = (o: Partial<FocusConfig> = {}): FocusConfig => ({ ...DEFAULT_FOCUS_CONFIG, ...o });
const LEVELS: Level[] = [1, 2, 3];
const sorted = (xs: number[]): number[] => [...xs].sort((a, b) => a - b);
const oneTo = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);

/** Spielt alle Zahlen in Reihenfolge, je Treffer stepMs später. */
function playAll(c: FocusConfig, stepMs: number): ReturnType<typeof createFocusPlay> {
  let p = createFocusPlay(c);
  for (let v = 1; v <= p.total; v += 1) p = tapValue(p, v, v * stepMs).play;
  return p;
}

test('Anzahl Zahlen je Spiel und Level', () => {
  assert.deepEqual(LEVELS.map((l) => focusTotal('grid', l)), [16, 25, 36]);
  assert.deepEqual(LEVELS.map((l) => focusTotal('rings', l)), [15, 21, 30]);
  for (const l of LEVELS) {
    assert.equal(RING_COUNTS[l].length, RING_RADII.length, 'ein Radius je Ring');
    assert.equal(RING_SPEEDS[l].length, RING_RADII.length, 'ein Tempo je Ring');
    assert.equal(GRID_SIDE[l] ** 2, focusTotal('grid', l));
  }
  assert.deepEqual(FOCUS_DURATIONS, [30_000, 45_000, 60_000]);
});

test('Tafel: jede Zahl genau einmal, deterministisch mit seeded RNG', () => {
  for (const l of LEVELS) {
    const a = gridLayout(l, mulberry32(l));
    assert.deepEqual(sorted(a), oneTo(GRID_SIDE[l] ** 2));
    assert.deepEqual(gridLayout(l, mulberry32(l)), a);
  }
  // gemischt, nicht sortiert
  assert.notDeepEqual(gridLayout(2, mulberry32(42)), oneTo(25));
});

test('Ringe: jede Zahl genau einmal, Plätze gleichmäßig verteilt, Richtung wechselt von Ring zu Ring', () => {
  for (const l of LEVELS) {
    for (let seed = 1; seed <= 20; seed += 1) {
      const { rings, tokens } = ringLayout(l, mulberry32(seed));
      assert.deepEqual(sorted(tokens.map((x) => x.value)), oneTo(focusTotal('rings', l)));
      assert.equal(rings.length, 3);
      assert.deepEqual(sorted(rings.map((r) => Math.abs(r.speed))), sorted([...RING_SPEEDS[l]]));
      for (let i = 1; i < rings.length; i += 1) {
        assert.ok(Math.sign(rings[i]?.speed ?? 0) === -Math.sign(rings[i - 1]?.speed ?? 0), 'benachbarte Ringe gegenläufig');
      }
      rings.forEach((ring, i) => {
        const angles = tokens.filter((x) => x.ring === i).map((x) => x.angle).sort((a, b) => a - b);
        assert.equal(angles.length, RING_COUNTS[l][i]);
        const gap = 360 / angles.length;
        for (let k = 1; k < angles.length; k += 1) {
          assert.ok(Math.abs((angles[k] ?? 0) - (angles[k - 1] ?? 0) - gap) < 0.2, 'gleicher Abstand auf dem Ring');
        }
        assert.ok(angles.every((a) => a >= 0 && a < 360));
      });
    }
  }
  assert.deepEqual(ringLayout(3, mulberry32(9)), ringLayout(3, mulberry32(9)));
});

test('Ringe: Zahlen auf benachbarten Ringen überlappen nie (Abstand der Radien > Zahlgröße 12 %)', () => {
  for (let i = 1; i < RING_RADII.length; i += 1) {
    const gap = ((RING_RADII[i] ?? 0) - (RING_RADII[i - 1] ?? 0)) * 50; // Prozent der Feldbreite
    assert.ok(gap > 12, `Ring ${i}: ${gap}`);
  }
  // Auf einem Ring: Sehne zwischen Nachbarn > Zahlgröße (Level 3, dichteste Belegung)
  RING_COUNTS[3].forEach((count, i) => {
    const r = (RING_RADII[i] ?? 0) * 50;
    const chord = 2 * r * Math.sin(Math.PI / count);
    assert.ok(chord > 12, `Ring ${i}: Sehne ${chord.toFixed(1)} %`);
  });
  // Äußerer Ring bleibt im Feld (Mitte + Radius + halbe Zahl ≤ 100 %)
  assert.ok(50 + (RING_RADII[RING_RADII.length - 1] ?? 0) * 50 + 6 <= 100);
});

test('ringAngle und tokenPosition', () => {
  const ring = { radius: 0.5, speed: -30, offset: 10 };
  assert.equal(ringAngle(ring, 0), 10);
  assert.equal(ringAngle(ring, 1000), 340);
  assert.equal(ringAngle({ ...ring, speed: 90 }, 4000), 10);
  assert.deepEqual(tokenPosition(1, 0), { x: 100, y: 50 });
  assert.deepEqual(tokenPosition(0.5, 90), { x: 50, y: 75 });
  assert.deepEqual(tokenPosition(0, 123), { x: 50, y: 50 });
});

test('Spiel: richtige Reihenfolge, Fehlgriffe, Ende nach der letzten Zahl', () => {
  let p = createFocusPlay(cfg({ game: 'grid', level: 1 }));
  assert.equal(p.total, 16);
  let r = tapValue(p, 2, 100);
  assert.equal(r.hit, false);
  assert.equal(r.play.misses, 1);
  assert.equal(r.play.next, 1);
  p = r.play;
  for (let v = 1; v <= 15; v += 1) {
    r = tapValue(p, v, v * 500);
    assert.equal(r.hit, true);
    p = r.play;
  }
  assert.equal(p.done, false);
  assert.equal(foundCount(p), 15);
  r = tapValue(p, 16, 9_123);
  assert.ok(r.hit && r.play.done && cleared(r.play));
  assert.equal(r.play.elapsedMs, 9_123);
  // nach dem Ende ohne Wirkung
  assert.deepEqual(tapValue(r.play, 1, 10_000).play, r.play);
});

test('Spiel: Zeit läuft ab', () => {
  let p = createFocusPlay(cfg({ durationMs: 30_000 }));
  p = tapValue(p, 1, 1000).play;
  assert.equal(tickFocus(p, 29_999), p);
  const end = tickFocus(p, 30_050);
  assert.ok(end.done && !cleared(end));
  assert.equal(end.elapsedMs, 30_000);
  assert.equal(remainingMs(p, 31_000), 0);
  assert.equal(remainingMs(p, 12_000), 18_000);
});

test('Punkte: 10 × Level je Treffer, −5 je Fehlgriff, Zeitbonus nur wenn alle gefunden', () => {
  // Tafel Level 2, alle 25 nach 25 s von 45 s, 2 Fehlgriffe: 25·20 − 10 + 20 s · 5 · 2
  let p = createFocusPlay(cfg({ game: 'grid', level: 2, durationMs: 45_000 }));
  p = tapValue(p, 7, 10).play;
  p = tapValue(p, 9, 20).play;
  for (let v = 1; v <= 25; v += 1) p = tapValue(p, v, v * 1000).play;
  const r = scoreFocus(p);
  assert.equal(r.cleared, true);
  assert.equal(r.ms, 25_000);
  assert.equal(r.misses, 2);
  assert.equal(r.points, 25 * 20 - 10 + 20 * 5 * 2);
  assert.equal(r.perMinute, 60);
  // Nicht fertig: kein Bonus, volle Dauer
  let q = createFocusPlay(cfg({ game: 'rings', level: 1, durationMs: 30_000 }));
  for (let v = 1; v <= 9; v += 1) q = tapValue(q, v, v * 3000).play;
  const s = scoreFocus(tickFocus(q, 30_000));
  assert.deepEqual([s.found, s.cleared, s.ms, s.points], [9, false, 30_000, 90]);
  // nie negativ
  let z = createFocusPlay(cfg());
  for (let i = 0; i < 5; i += 1) z = tapValue(z, 3, 100).play;
  assert.equal(scoreFocus(tickFocus(z, 30_000)).points, 0);
});

test('Bestwerte: meiste gefunden, Bestzeit nur bei allen Zahlen, newBest nur bei schnellerer Zeit', () => {
  const partial = scoreFocus(tickFocus(tapValue(createFocusPlay(cfg()), 1, 10).play, 30_000));
  const a = updateFocusBest(undefined, partial);
  assert.deepEqual(a, { best: { found: 1, ms: 0, rounds: 1 }, newBest: false });
  const clear20 = scoreFocus(playAll(cfg(), 1000)); // 15 Zahlen in 15 s
  const b = updateFocusBest(a.best, clear20);
  assert.deepEqual(b, { best: { found: 15, ms: 15_000, rounds: 2 }, newBest: true });
  const slower = scoreFocus(playAll(cfg(), 1500));
  assert.deepEqual(updateFocusBest(b.best, slower), { best: { found: 15, ms: 15_000, rounds: 3 }, newBest: false });
  const faster = scoreFocus(playAll(cfg(), 800));
  assert.deepEqual(updateFocusBest(b.best, faster), { best: { found: 15, ms: 12_000, rounds: 3 }, newBest: true });
  assert.equal(focusBestKey('rings', 2), 'rings2');
});

test('Bestwerte in den Einstellungen: Normalisierung verwirft Unbekanntes und Kaputtes', () => {
  assert.deepEqual(normalizeSettings({}).focusBest, {});
  assert.deepEqual(normalizeFocusBests(null), {});
  assert.deepEqual(normalizeFocusBests([1, 2]), {});
  assert.deepEqual(normalizeFocusBests({
    rings1: { found: 15, ms: 14_000, rounds: 3 },
    grid2: { found: 25, ms: -1, rounds: 1 }, // negativ
    grid3: { found: 3.5, ms: 0, rounds: 1 }, // keine ganze Zahl
    grid9: { found: 1, ms: 0, rounds: 1 }, // unbekanntes Level
    constructor: { found: 1, ms: 0, rounds: 1 },
  }), { rings1: { found: 15, ms: 14_000, rounds: 3 } });
  assert.deepEqual(normalizeSettings({ focusBest: { grid1: { found: 16, ms: 9000, rounds: 2 } } }).focusBest,
    { grid1: { found: 16, ms: 9000, rounds: 2 } });
});

test('Session-Modus, Name und keine Bestzeit-Orden aus Fokus-Runden', () => {
  assert.equal(focusMode('rings'), 'focus:rings');
  assert.ok(isFocusMode('focus:grid') && isFocusMode('focus:rings') && !isFocusMode('focus:x') && !isFocusMode('parallel'));
  setLang('de');
  assert.equal(modeName('focus:rings'), 'Fokus · Ringe');
  assert.equal(modeName('focus:grid'), 'Fokus · Tafel');
  setLang('en');
  assert.equal(modeName('focus:grid'), 'Focus · Grid');
  setLang('de');
  const s = (ts: number, avgTimeMs: number): Session => ({ id: String(ts), ts, mode: 'focus:grid', n: 25, correct: 25, points: 500, avgTimeMs });
  assert.equal(countBests([s(1, 1200), s(2, 1000), s(3, 900)]), 0);
  // „Fehlerfrei“ und „Ohne Netz“ zählen nur Rechenrunden
  const input = { attempts: [], sessions: [s(1, 900), s(2, 800)], dailyResults: {}, streakBest: 0, chainBest: {}, parallelBest: 0, leaguePeak: 0, cardCount: 0, placement: false };
  for (const id of ['perfect', 'noHelp'] as const) assert.equal(BADGES.find((b) => b.id === id)?.measure(input), 0, id);
  assert.equal(BADGES.find((b) => b.id === 'rounds')?.measure(input), 2, 'Runden zählen alle');
});
