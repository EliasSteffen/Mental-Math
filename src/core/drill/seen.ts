// Schon gesehen? (PLAN-v17 §2.6), DOM-frei: baut die Wortfolge einer Runde. Ab dem fünften Wort sind etwa 40 % der Wörter
// Wiederholungen eines früheren Worts (Abstand je Stufe), ab Stufe 3 ist ein Teil der neuen Wörter einem schon gezeigten
// zum Verwechseln ähnlich (nur ein Buchstabe anders; so ein Wort ist neu). Ab Stufe 2 gilt ein Zeitfenster je Wort.
import type { LangCode } from '../../types.ts';
import { int, shuffled, type Rng } from './util.ts';
import { SEEN_PAIRS_DE, WORDS_SEEN_DE } from './words-seen-de.ts';
import { SEEN_PAIRS_EN, WORDS_SEEN_EN } from './words-seen-en.ts';

export interface SeenTrial {
  word: string;
  /** true = schon gezeigt (Antwort „Schon gesehen“) */
  seen: boolean;
  /** Bei einem ähnlichen neuen Wort: das schon gezeigte Wort, dem es ähnelt */
  similarTo?: string;
}

export interface SeenTier {
  /** Abstand einer Wiederholung zum letzten Auftreten des Worts (in Wörtern) */
  lagMin: number;
  lagMax: number;
  /** Anteil der neuen Wörter, die einem gezeigten ähneln */
  similar: number;
  /** Zeit je Wort (ms); null = frei */
  windowMs: number | null;
}

export const SEEN_TIERS: readonly SeenTier[] = [
  { lagMin: 1, lagMax: 6, similar: 0, windowMs: null },
  { lagMin: 2, lagMax: 12, similar: 0, windowMs: null },
  { lagMin: 4, lagMax: 20, similar: 0, windowMs: 3000 },
  { lagMin: 6, lagMax: 30, similar: 0.15, windowMs: 2500 },
  { lagMin: 8, lagMax: 45, similar: 0.25, windowMs: 2000 },
];

/** Wörter, die sicher neu beginnen, und Anteil der Wiederholungen danach */
export const SEEN_WARMUP = 4;
export const SEEN_REPEAT_SHARE = 0.4;

export const seenTier = (tier: number): SeenTier => SEEN_TIERS[Math.max(0, Math.min(SEEN_TIERS.length - 1, Math.floor(tier)))] as SeenTier;

export const seenWords = (lang: LangCode): readonly string[] => (lang === 'en' ? WORDS_SEEN_EN : WORDS_SEEN_DE);
const seenPairs = (lang: LangCode): readonly (readonly [string, string])[] => (lang === 'en' ? SEEN_PAIRS_EN : SEEN_PAIRS_DE);

/** Wortfolge für eine Runde (deterministisch je Zufallsquelle). count reicht für 60 s weit hinaus. */
export function seenStream(lang: LangCode, tier: number, rng: Rng, count = 240): SeenTrial[] {
  const cfg = seenTier(tier);
  const pool = shuffled(seenWords(lang), rng);
  const partners = new Map<string, string[]>();
  for (const [a, b] of seenPairs(lang)) {
    partners.set(a, [...(partners.get(a) ?? []), b]);
    partners.set(b, [...(partners.get(b) ?? []), a]);
  }
  const used = new Set<string>();
  const out: SeenTrial[] = [];
  let next = 0;

  const freshWord = (): string => {
    while (next < pool.length && used.has(pool[next] as string)) next += 1;
    const w = pool[next % pool.length] as string;
    next += 1;
    return w;
  };

  /** Wiederholung: Abstand zum letzten Auftreten liegt in [lagMin, lagMax] */
  const repeatWord = (i: number): string | null => {
    const hi = Math.min(cfg.lagMax, i);
    if (hi < cfg.lagMin) return null;
    const ok = (lag: number): boolean => {
      const w = (out[i - lag] as SeenTrial).word;
      for (let j = i - lag + 1; j < i; j++) if ((out[j] as SeenTrial).word === w) return false;
      return true;
    };
    for (let k = 0; k < 6; k++) {
      const lag = int(rng, cfg.lagMin, hi);
      if (ok(lag)) return (out[i - lag] as SeenTrial).word;
    }
    const lags: number[] = [];
    for (let lag = cfg.lagMin; lag <= hi; lag++) if (ok(lag)) lags.push(lag);
    return lags.length ? (out[i - (lags[int(rng, 0, lags.length - 1)] as number)] as SeenTrial).word : null;
  };

  /** Neues Wort, das einem der letzten gezeigten ähnelt (Partner noch nicht gezeigt) */
  const similarWord = (i: number): { word: string; from: string } | null => {
    const cands: { word: string; from: string }[] = [];
    for (let j = Math.max(0, i - cfg.lagMax); j < i; j++) {
      const from = (out[j] as SeenTrial).word;
      for (const p of partners.get(from) ?? []) if (!used.has(p)) cands.push({ word: p, from });
    }
    return cands.length ? (cands[int(rng, 0, cands.length - 1)] as { word: string; from: string }) : null;
  };

  for (let i = 0; i < count; i++) {
    if (i >= SEEN_WARMUP && rng() < SEEN_REPEAT_SHARE) {
      const w = repeatWord(i);
      if (w !== null) { out.push({ word: w, seen: true }); continue; }
    }
    if (cfg.similar > 0 && rng() < cfg.similar) {
      const s = similarWord(i);
      if (s) { used.add(s.word); out.push({ word: s.word, seen: false, similarTo: s.from }); continue; }
    }
    const w = freshWord();
    used.add(w);
    out.push({ word: w, seen: false });
  }
  return out;
}
