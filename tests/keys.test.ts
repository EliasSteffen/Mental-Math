// Tastatursteuerung (src/core/keys.ts): Zeichen fürs Antwortfeld, Pfeil-Navigation auf freien Spielfeldern
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAnswerKey, pickInDirection } from '../src/core/keys.ts';

test('isAnswerKey: Ziffern, Vorzeichen, Trenner und Rücktaste – sonst nichts', () => {
  for (const k of ['0', '5', '9', '-', '−', ',', '.', 'Backspace']) assert.equal(isAnswerKey(k), true, k);
  for (const k of ['a', 'Enter', 'Escape', ' ', 'ArrowLeft', '10', 'Shift', '+']) assert.equal(isAnswerKey(k), false, k);
});

test('pickInDirection: Raster 3 × 3', () => {
  const grid = [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => ({ x: c * 10, y: r * 10 })));
  const mid = { x: 10, y: 10 };
  assert.equal(pickInDirection(mid, grid, 'ArrowRight'), 5);
  assert.equal(pickInDirection(mid, grid, 'ArrowLeft'), 3);
  assert.equal(pickInDirection(mid, grid, 'ArrowUp'), 1);
  assert.equal(pickInDirection(mid, grid, 'ArrowDown'), 7);
  // am Rand: nichts
  assert.equal(pickInDirection({ x: 20, y: 0 }, grid, 'ArrowRight'), -1);
  assert.equal(pickInDirection(mid, grid, 'Enter'), -1);
});

test('pickInDirection: frei liegende Ziele – nahe in Richtung schlägt fern und quer', () => {
  const from = { x: 0, y: 0 };
  const targets = [{ x: 30, y: 0 }, { x: 12, y: 10 }, { x: 5, y: 40 }, { x: -20, y: 0 }];
  // 12 + 2·10 = 32 > 30: das gerade rechts liegende gewinnt
  assert.equal(pickInDirection(from, targets, 'ArrowRight'), 0);
  assert.equal(pickInDirection(from, targets, 'ArrowLeft'), 3);
  assert.equal(pickInDirection(from, targets, 'ArrowDown'), 1);
});
