// v17 P3 Schon gesehen? (PLAN-v17 §2.6): Wortfolge je Stufe und Wortlisten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32 } from '../src/core/daily.ts';
import { SEEN_TIERS, SEEN_WARMUP, seenStream, seenTier, seenWords } from '../src/core/drill/seen.ts';
import { SEEN_PAIRS_DE, WORDS_SEEN_DE } from '../src/core/drill/words-seen-de.ts';
import { SEEN_PAIRS_EN, WORDS_SEEN_EN } from '../src/core/drill/words-seen-en.ts';
import { dict as de } from '../src/i18n/locales/de/index.ts';
import { dict as en } from '../src/i18n/locales/en/index.ts';

const LANGS = ['de', 'en'] as const;

test('Stufen: Abstände wachsen, Zeitfenster ab Stufe 2, Ähnliche ab Stufe 3', () => {
  assert.equal(SEEN_TIERS.length, 5);
  assert.deepEqual(SEEN_TIERS.map((x) => [x.lagMin, x.lagMax]), [[1, 6], [2, 12], [4, 20], [6, 30], [8, 45]]);
  assert.deepEqual(SEEN_TIERS.map((x) => x.windowMs), [null, null, 3000, 2500, 2000]);
  assert.deepEqual(SEEN_TIERS.map((x) => x.similar), [0, 0, 0, 0.15, 0.25]);
  assert.equal(seenTier(99), SEEN_TIERS[4]);
  assert.equal(seenTier(-3), SEEN_TIERS[0]);
});

test('Folge: die ersten vier Wörter sind neu, Anteil Wiederholungen etwa 40 %', () => {
  for (const lang of LANGS) {
    for (let tier = 0; tier < 5; tier++) {
      let repeats = 0;
      let total = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const s = seenStream(lang, tier, mulberry32(seed), 200);
        assert.equal(s.length, 200);
        for (let i = 0; i < SEEN_WARMUP; i++) assert.equal(s[i]?.seen, false, `${lang} t${tier} s${seed} #${i}`);
        for (const tr of s.slice(SEEN_WARMUP)) { total += 1; if (tr.seen) repeats += 1; }
      }
      const share = repeats / total;
      assert.ok(share > 0.33 && share < 0.47, `${lang} Stufe ${tier}: ${share.toFixed(3)}`);
    }
  }
});

test('Folge: Wiederholungen zeigen ein früheres Wort im Abstand der Stufe, Neue sind wirklich neu', () => {
  for (const lang of LANGS) {
    for (let tier = 0; tier < 5; tier++) {
      const cfg = seenTier(tier);
      for (let seed = 1; seed <= 8; seed++) {
        const s = seenStream(lang, tier, mulberry32(seed * 31), 200);
        const last = new Map<string, number>();
        s.forEach((tr, i) => {
          const prev = last.get(tr.word);
          if (tr.seen) {
            assert.notEqual(prev, undefined, `${tr.word} als gesehen markiert, aber nie gezeigt`);
            const lag = i - (prev as number);
            assert.ok(lag >= cfg.lagMin && lag <= cfg.lagMax, `${lang} Stufe ${tier}: Abstand ${lag}`);
          } else {
            assert.equal(prev, undefined, `${tr.word} ist nicht neu`);
          }
          last.set(tr.word, i);
        });
      }
    }
  }
});

test('Folge: ähnliche neue Wörter nur in Stufe 3–4, sie sind neu und ein Buchstabe vom Vorbild entfernt', () => {
  const diff = (a: string, b: string): number => [...a].filter((c, i) => c !== b[i]).length;
  for (const lang of LANGS) {
    for (let tier = 0; tier < 5; tier++) {
      let similar = 0;
      let news = 0;
      for (let seed = 1; seed <= 10; seed++) {
        const s = seenStream(lang, tier, mulberry32(seed + 100), 200);
        const shown = new Set<string>();
        for (const tr of s) {
          if (tr.similarTo !== undefined) {
            similar += 1;
            assert.equal(tr.seen, false);
            assert.ok(shown.has(tr.similarTo), 'Vorbild wurde gezeigt');
            assert.equal(tr.word.length, tr.similarTo.length);
            assert.equal(diff(tr.word, tr.similarTo), 1);
          }
          if (!tr.seen) news += 1;
          shown.add(tr.word);
        }
      }
      if (tier < 3) assert.equal(similar, 0, `Stufe ${tier} ohne Ähnliche`);
      else {
        const share = similar / news;
        const want = seenTier(tier).similar;
        assert.ok(share > want * 0.4 && share < want * 1.4, `${lang} Stufe ${tier}: Anteil ${share.toFixed(3)}`);
      }
    }
  }
});

test('Folge: gleicher Startwert gibt dieselbe Folge, andere Sprache und Stufe andere Wörter', () => {
  assert.deepEqual(seenStream('de', 3, mulberry32(5), 80), seenStream('de', 3, mulberry32(5), 80));
  assert.notDeepEqual(seenStream('de', 3, mulberry32(5), 80), seenStream('de', 3, mulberry32(6), 80));
  const de0 = seenStream('de', 0, mulberry32(5), 30).map((x) => x.word);
  const en0 = seenStream('en', 0, mulberry32(5), 30).map((x) => x.word);
  assert.ok(de0.every((w) => WORDS_SEEN_DE.includes(w)));
  assert.ok(en0.every((w) => WORDS_SEEN_EN.includes(w)));
});

for (const [name, words, pairs] of [['DE', WORDS_SEEN_DE, SEEN_PAIRS_DE], ['EN', WORDS_SEEN_EN, SEEN_PAIRS_EN]] as const) {
  test(`Wortliste ${name}: Umfang, 3–8 Buchstaben, keine Doppelten`, () => {
    assert.ok(words.length >= 800, `${words.length} Wörter`);
    assert.equal(new Set(words).size, words.length);
    assert.equal(new Set(words.map((w) => w.toLowerCase())).size, words.length);
    for (const w of words) {
      assert.ok(w.length >= 3 && w.length <= 8, `${w}: Länge`);
      assert.match(w, /^\p{L}+$/u, `${w}: nur Buchstaben`);
      assert.equal(w, name === 'DE' ? w[0]?.toUpperCase() + w.slice(1) : w.toLowerCase(), `${w}: Schreibweise`);
    }
  });

  test(`Wortliste ${name}: Paare unterscheiden sich in genau einem Buchstaben und stehen in der Liste`, () => {
    assert.ok(pairs.length >= 100, `${pairs.length} Paare`);
    const seen = new Set<string>();
    for (const [a, b] of pairs) {
      assert.ok(words.includes(a) && words.includes(b), `${a}/${b} in der Liste`);
      assert.equal(a.length, b.length, `${a}/${b}: Länge`);
      assert.equal([...a].filter((c, i) => c !== b[i]).length, 1, `${a}/${b}: ein Buchstabe`);
      const key = [a, b].sort().join('|');
      assert.ok(!seen.has(key), `${a}/${b} doppelt`);
      seen.add(key);
    }
  });
}

test('Wortlisten: seenWords wählt nach Sprache', () => {
  assert.equal(seenWords('de'), WORDS_SEEN_DE);
  assert.equal(seenWords('en'), WORDS_SEEN_EN);
});

test('Texte: Spielfeld und Lernen-Seite in beiden Sprachen, ohne Platzhalter', () => {
  for (const d of [de, en]) {
    const dr = d.drill as Record<string, string>;
    const wi = d.wissen as Record<string, string>;
    for (const k of ['ask', 'newBtn', 'seenBtn', 'revealNew', 'revealSeen', 'revealSimilar', 'title', 'sub', 'intro']) {
      assert.ok(dr[`seen.${k}`], `drill.seen.${k}`);
    }
    for (const k of ['idea', 'step1', 'step2', 'step3', 'level', 'tip']) {
      const v = wi[`seen.${k}`];
      assert.ok(v && !v.includes('TODO'), `wissen.seen.${k}`);
    }
    assert.ok(dr['seen.revealSimilar']?.includes('{word}'));
  }
});
