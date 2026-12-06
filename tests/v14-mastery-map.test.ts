// v14 Papier: Meisterungs-Karte (Säulen auf Heute und im Ergebnis, Feldstreifen im Fortschritt).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SECTIONS, firstOpen, freshCells, masteryMap, sectionOf, weakestSection } from '../src/core/mastery-map.ts';
import { CATEGORIES, SUBTYPES } from '../src/core/catalog.ts';
import type { Attempt } from '../src/types.ts';

let ts = 0;
function att(subtype: string, correct = true): Attempt {
  const s = SUBTYPES[subtype];
  return {
    ts: ++ts, sessionId: 's', mode: subtype, category: s?.category ?? 'mult', subtype, prompt: '', unit: '',
    expected: 1, given: correct ? 1 : 2, correct, errorType: correct ? null : 'falsch', timeMs: 1000, targetMs: s?.targetMs ?? 10000,
    weight: 1, points: 10,
  };
}
const solid = (subtype: string, n = 5): Attempt[] => Array.from({ length: n }, () => att(subtype));

test('Abschnitte decken jede sichtbare Kategorie genau einmal ab', () => {
  const visible = CATEGORIES.filter((c) => !c.hidden).map((c) => c.id).sort();
  const inSections = SECTIONS.flatMap((s) => s.categories).sort();
  assert.deepEqual(inSections, visible);
  assert.equal(sectionOf('pct'), 'percent');
  assert.equal(sectionOf('custom'), null);
});

test('ohne Daten: alle 49 Typen offen, nichts neu', () => {
  const m = masteryMap({ attempts: [] });
  assert.equal(m.total, 49);
  assert.equal(m.solid, 0);
  assert.equal(m.fresh, 0);
  assert.deepEqual(m.sections.map((s) => s.id), ['basics', 'percent', 'business', 'exhibits']);
  assert.equal(m.sections.find((s) => s.id === 'percent')?.total, 10);
});

test('sicher ab Skill 70; sichere Felder stehen unten in der Säule', () => {
  const m = masteryMap({ attempts: [...solid('pct.reverse'), att('pct.of', false), att('pct.of', false), att('pct.of', false)] });
  assert.equal(m.solid, 1);
  const pct = m.sections.find((s) => s.id === 'percent')?.columns.find((c) => c.category === 'pct');
  assert.equal(pct?.cells[0]?.subtype, 'pct.reverse');
  assert.equal(pct?.cells[0]?.solid, true);
  assert.equal(pct?.solid, 1);
});

test('neu sicher: nur, was im Vergleichsstand noch nicht sicher war', () => {
  const before = solid('mult.2x1');
  const after = [...before, ...solid('pct.of')];
  const m = masteryMap({ attempts: after, before });
  assert.equal(m.solid, 2);
  assert.equal(m.fresh, 1);
  assert.deepEqual(freshCells(m).map((c) => c.subtype), ['pct.of']);
});

test('aktive Kategorien begrenzen die Karte', () => {
  const m = masteryMap({ attempts: [], enabled: ['pct', 'exhibit'] });
  assert.equal(m.total, 9);
  assert.deepEqual(m.sections.map((s) => s.id), ['percent', 'exhibits']);
});

test('schwächster Abschnitt und erster offener Typ', () => {
  const basics = SECTIONS[0]!.categories.flatMap((c) => Object.values(SUBTYPES).filter((s) => s.category === c).flatMap((s) => solid(s.id)));
  const m = masteryMap({ attempts: basics });
  const weak = weakestSection(m);
  assert.equal(weak?.id, 'percent');
  assert.equal(weak && firstOpen(weak)?.subtype, 'pct.of');
  const all = masteryMap({ attempts: Object.keys(SUBTYPES).filter((id) => !id.startsWith('custom.')).flatMap((id) => solid(id)) });
  assert.equal(all.solid, 49);
  assert.equal(weakestSection(all), null);
});
