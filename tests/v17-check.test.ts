// v17 P5 · Stimmt das? (core/math/verify.ts) und Was ist größer? (core/math/compare.ts), PLAN-v17 §4.4, §4.5
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VERIFY_MAX_CHARS, VERIFY_SUBTYPES, verifyTrial, wrongValue } from '../src/core/math/verify.ts';
import { COMPARE_WINDOWS, compareTrial } from '../src/core/math/compare.ts';
import { mulberry32 } from '../src/core/daily.ts';
import { drillSpec } from '../src/core/drill.ts';
import { SUBTYPES } from '../src/core/catalog.ts';
import { dict as de } from '../src/i18n/locales/de/index.ts';
import { dict as en } from '../src/i18n/locales/en/index.ts';

const TIERS = [0, 1, 2, 3, 4] as const;

/* ---------- Stimmt das? ---------- */

test('Stimmt das?: Typen je Stufe wie im Plan und im Katalog vorhanden', () => {
  assert.deepEqual(VERIFY_SUBTYPES[0], ['table.mul', 'table.div', 'tricks.subround']);
  assert.deepEqual(VERIFY_SUBTYPES[1], ['mult.2x1', 'mult.easy', 'div.exact', 'tricks.x11']);
  assert.deepEqual(VERIFY_SUBTYPES[3], ['big.mult', 'big.div', 'div.decimal', 'pct.of']);
  for (const id of ['mult.2x2', 'mult.square', 'pct.of', 'frac.of', 'tricks.x11', 'tricks.subround']) assert.ok(VERIFY_SUBTYPES[2]?.includes(id as never), id);
  for (const list of VERIFY_SUBTYPES) for (const id of list) assert.ok(SUBTYPES[id], id);
  assert.ok((VERIFY_SUBTYPES[4]?.length ?? 0) > (VERIFY_SUBTYPES[2]?.length ?? 99));
});

test('Stimmt das?: jede Stufe liefert gültige Aussagen mit höchstens 24 Zeichen', () => {
  for (const tier of TIERS) {
    const rng = mulberry32(100 + tier);
    for (let i = 0; i < 400; i++) {
      const tr = verifyTrial(tier, i % 4, rng);
      assert.ok(tr.statement.length <= VERIFY_MAX_CHARS, `${tier}: ${tr.statement}`);
      assert.ok(tr.right.length <= VERIFY_MAX_CHARS, tr.right);
      assert.match(tr.statement, / = \S/, tr.statement);
      assert.ok(VERIFY_SUBTYPES[tier]?.includes(tr.subtype) || tr.subtype === 'table.mul', tr.subtype);
      if (tr.truth) assert.equal(tr.statement, tr.right);
      else assert.notEqual(tr.statement, tr.right, `falsch muss anders sein: ${tr.statement}`);
    }
  }
});

test('Stimmt das?: Ergebnis der falschen Aussage ist nie das richtige und nie ≤ 0', () => {
  for (const tier of TIERS) {
    const rng = mulberry32(7 + tier);
    for (let i = 0; i < 400; i++) {
      const right = [3, 9, 15, 56, 212, 4725, 110.4, 1320, 87025, 2.5, 60][i % 11] as number;
      const w = wrongValue(right, tier, rng);
      assert.notEqual(w, right);
      assert.ok(w > 0 && Number.isFinite(w), String(w));
    }
  }
});

test('Stimmt das?: etwa die Hälfte stimmt (zufällig und erzwungen)', () => {
  for (const tier of TIERS) {
    let yes = 0;
    const n = 600;
    for (let seed = 1; seed <= n; seed++) if (verifyTrial(tier, seed % 4, mulberry32(seed)).truth) yes++;
    assert.ok(yes > n * 0.42 && yes < n * 0.58, `Stufe ${tier}: ${yes}/${n}`);
  }
  const rng = mulberry32(3);
  assert.equal(verifyTrial(2, 0, rng, true).truth, true);
  assert.equal(verifyTrial(2, 0, rng, false).truth, false);
});

test('Stimmt das?: gleiche Saat gibt gleiche Aussagen', () => {
  for (const tier of TIERS) {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 20; i++) assert.deepEqual(verifyTrial(tier, i % 4, a), verifyTrial(tier, i % 4, b));
  }
});

test('Stimmt das?: Stufe 0 bleibt beim kleinen Einmaleins und Subtrahieren (Typen kommen vor)', () => {
  const seen = new Set<string>();
  const rng = mulberry32(5);
  for (let i = 0; i < 300; i++) seen.add(verifyTrial(0, 0, rng).subtype);
  assert.deepEqual([...seen].sort(), ['table.div', 'table.mul', 'tricks.subround']);
});

/* ---------- Was ist größer? ---------- */

test('Was ist größer?: Verhältnis liegt je Stufe im Fenster, nie gleich', () => {
  for (const tier of TIERS) {
    const [lo, hi] = COMPARE_WINDOWS[tier] as readonly [number, number];
    const rng = mulberry32(900 + tier);
    for (let i = 0; i < 150; i++) {
      const c = compareTrial(tier, i % 4, rng);
      assert.notEqual(c.left.value, c.right.value, `${c.left.text} | ${c.right.text}`);
      const big = Math.max(c.left.value, c.right.value);
      const small = Math.min(c.left.value, c.right.value);
      assert.ok(small > 0);
      const r = big / small;
      assert.ok(r >= lo - 1e-9 && r <= hi + 1e-9, `Stufe ${tier}: ${c.left.text} | ${c.right.text} → ${r}`);
      assert.ok(Math.abs(r - c.ratio) < 1e-9);
      assert.equal(c.leftBigger, c.left.value > c.right.value);
      assert.ok(c.left.text.length > 0 && c.right.text.length > 0);
    }
  }
});

test('Was ist größer?: Fenster wie im Plan, enger je Stufe', () => {
  assert.deepEqual(COMPARE_WINDOWS, [[1.25, 2], [1.12, 1.4], [1.06, 1.2], [1.03, 1.1], [1.01, 1.05]]);
});

test('Was ist größer?: gleiche Saat gibt gleiche Karten, größere steht auf beiden Seiten', () => {
  for (const tier of TIERS) {
    const a = mulberry32(77);
    const b = mulberry32(77);
    for (let i = 0; i < 10; i++) assert.deepEqual(compareTrial(tier, i % 4, a), compareTrial(tier, i % 4, b));
  }
  let leftBig = 0;
  const rng = mulberry32(1);
  for (let i = 0; i < 400; i++) if (compareTrial(1, 0, rng).leftBigger) leftBig++;
  assert.ok(leftBig > 150 && leftBig < 250, String(leftBig));
});

/* ---------- Anschluss ---------- */

test('Stimmt das?/Was ist größer?: Leiter und Texte vorhanden (de und en gleich, ohne Platzhalter)', () => {
  assert.equal(drillSpec('verify', 1).target, 14);
  assert.equal(drillSpec('verify', 4).target, 20);
  assert.equal(drillSpec('compare', 1).target, 12);
  assert.equal(drillSpec('compare', 4).target, 18);
  const keys = ['verify.ask', 'verify.yes', 'verify.no', 'verify.aria', 'compare.ask', 'compare.left', 'compare.right', 'compare.cardAria', 'compare.reveal', 'compare.hint'];
  const dd = de.drill as Record<string, string>;
  const ed = en.drill as Record<string, string>;
  for (const k of keys) {
    assert.ok(dd[k], `de drill.${k}`);
    assert.ok(ed[k], `en drill.${k}`);
    assert.deepEqual(String(dd[k]).match(/\{\w+\}/g) ?? [], String(ed[k]).match(/\{\w+\}/g) ?? [], k);
  }
  for (const g of ['verify', 'compare']) {
    for (const k of ['idea', 'step1', 'step2', 'step3', 'level', 'tip']) {
      for (const d of [de.wissen, en.wissen] as Record<string, string>[]) {
        const v = String(d[`${g}.${k}`] ?? '');
        assert.ok(v.length > 20 && !v.includes('TODO'), `${g}.${k}`);
      }
    }
  }
});
