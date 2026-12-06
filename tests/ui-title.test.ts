import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatTitle } from '../src/ui/title.ts';

test('formatTitle', () => {
  assert.equal(formatTitle('Analyse'), 'Analyse | Calchead');
  assert.equal(formatTitle(), 'Calchead');
  assert.equal(formatTitle('  '), 'Calchead');
  assert.equal(formatTitle(null), 'Calchead');
});
