// v17 Spannen-Spiele (docs/PLAN-v17-gedaechtnis-mix-rechnen.md §2.3–2.5): Erzeuger, Zeiten, Prüfung, Zufall aus Seed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32 } from '../src/core/daily.ts';
import { digitsClean, digitsMismatch, digitsShowMs, digitsTrial, hasRun4 } from '../src/core/drill/digits.ts';
import { lightsGrid, lightsKeyCell, lightsSequence, lightsTiming, moveCursor } from '../src/core/drill/lights.ts';
import { hasFullLine, patternGrid, patternShowMs, patternTrial } from '../src/core/drill/pattern.ts';

test('digits: Länge, erste Ziffer nie 0, nie drei gleiche, keine Läufe ab vier', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const rng = mulberry32(seed);
    for (let len = 1; len <= 20; len++) {
      const d = digitsTrial(len, rng);
      assert.equal(d.length, len);
      assert.match(d, /^[1-9]\d*$/);
      assert.ok(!/(\d)\1\1/.test(d), `Dreier in ${d}`);
      assert.ok(!hasRun4(d), `Lauf in ${d}`);
    }
  }
});

test('digits: hasRun4 erkennt auf- und absteigende Läufe', () => {
  assert.ok(hasRun4('51234'));
  assert.ok(hasRun4('9876'));
  assert.ok(!hasRun4('123'));
  assert.ok(!hasRun4('1235'));
});

test('digits: Anzeigezeit langsam und schnell', () => {
  assert.equal(digitsShowMs(4, true), 3000);
  assert.equal(digitsShowMs(4, false), 1700);
  for (let n = 3; n <= 12; n++) assert.ok(digitsShowMs(n, true) > digitsShowMs(n, false));
});

test('digits: Abweichungen und Eingabe säubern', () => {
  assert.deepEqual(digitsMismatch('1234', '1294'), [false, false, true, false]);
  assert.deepEqual(digitsMismatch('1234', '12'), [false, false, true, true]);
  assert.deepEqual(digitsMismatch('12', '1234'), [false, false]);
  assert.equal(digitsClean('12 3-4a'), '1234');
});

test('lights: Raster 3 × 3 bis Level 8, 4 × 4 ab Level 9', () => {
  for (let l = 1; l <= 8; l++) assert.equal(lightsGrid(l), 3);
  for (let l = 9; l <= 20; l++) assert.equal(lightsGrid(l), 4);
});

test('lights: Folge ohne direkte Wiederholung, Felder im Raster, auch länger als das Raster', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const rng = mulberry32(seed);
    for (const size of [3, 4]) {
      const seq = lightsSequence(25, size, rng);
      assert.equal(seq.length, 25);
      seq.forEach((c, i) => {
        assert.ok(Number.isInteger(c) && c >= 0 && c < size * size);
        if (i > 0) assert.notEqual(c, seq[i - 1]);
      });
    }
  }
});

test('lights: Tempo langsam 600 + 250, schnell 400 + 150', () => {
  assert.deepEqual(lightsTiming(true), { onMs: 600, gapMs: 250 });
  assert.deepEqual(lightsTiming(false), { onMs: 400, gapMs: 150 });
});

test('lights: Zifferntasten wie Ziffernblock (7-8-9 oben), Pfeile ohne Umbruch', () => {
  assert.equal(lightsKeyCell('7'), 0);
  assert.equal(lightsKeyCell('9'), 2);
  assert.equal(lightsKeyCell('5'), 4);
  assert.equal(lightsKeyCell('1'), 6);
  assert.equal(lightsKeyCell('3'), 8);
  assert.equal(lightsKeyCell('0'), -1);
  assert.equal(lightsKeyCell('a'), -1);
  assert.equal(moveCursor(0, 'ArrowLeft', 4), 0);
  assert.equal(moveCursor(0, 'ArrowUp', 4), 0);
  assert.equal(moveCursor(0, 'ArrowRight', 4), 1);
  assert.equal(moveCursor(0, 'ArrowDown', 4), 4);
  assert.equal(moveCursor(15, 'ArrowDown', 4), 15);
});

test('pattern: Rastergröße wächst mit k', () => {
  assert.deepEqual([3, 4, 5, 7, 8, 11, 12, 20].map(patternGrid), [3, 3, 4, 4, 5, 5, 6, 6]);
});

test('pattern: nie eine ganze Zeile oder Spalte, k verschiedene Felder im Raster', () => {
  for (let seed = 1; seed <= 80; seed++) {
    const rng = mulberry32(seed);
    for (let k = 3; k <= 20; k++) {
      const { size, cells } = patternTrial(k, rng);
      assert.equal(size, patternGrid(k));
      assert.equal(cells.length, k);
      assert.equal(new Set(cells).size, k);
      assert.ok(cells.every((c) => c >= 0 && c < size * size));
      assert.ok(!hasFullLine(cells, size), `volle Linie bei k=${k}, seed=${seed}`);
    }
  }
});

test('pattern: hasFullLine und Anzeigezeit', () => {
  assert.ok(hasFullLine([0, 1, 2], 3));
  assert.ok(hasFullLine([1, 4, 7], 3));
  assert.ok(!hasFullLine([0, 1, 5], 3));
  assert.equal(patternShowMs(true), 1600);
  assert.equal(patternShowMs(false), 1000);
});

test('Erzeuger sind aus dem Seed reproduzierbar', () => {
  const run = (seed: number): unknown => {
    const r = mulberry32(seed);
    return [digitsTrial(9, r), lightsSequence(8, 4, r), patternTrial(9, r)];
  };
  assert.deepEqual(run(7), run(7));
  assert.notDeepEqual(run(7), run(8));
});
