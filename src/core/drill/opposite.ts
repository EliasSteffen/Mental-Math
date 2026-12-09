// Gegenteil (Sprache), DOM-frei: Ein Wort, vier Antworten, eine ist das Gegenteil. Drei Wortgruppen: leicht
// (Stufe 0–1), mittel (2–3) und schwer (4). Falsche Antworten sind Gegenteile anderer Wörter derselben Wortart; ab
// Stufe 3 ist eine davon ein naheliegendes Wort mit ähnlicher Bedeutung (die Falle: „warm → heiß“).
import type { LangCode } from '../../types.ts';
import { pick, shuffled, trialTier, type Rng } from './util.ts';
import { OPPOSITES_DE } from './words-de.ts';
import { OPPOSITES_EN } from './words-en.ts';

/** Wort, Gegenteil, Wortart (a Adjektiv, v Verb, n Nomen) und optional ein ähnliches Wort als Falle. */
export type OppositeEntry = readonly [word: string, opposite: string, pos: 'a' | 'v' | 'n', near?: string];

export interface OppositeTrial {
  word: string;
  options: string[];
  /** Index der richtigen Antwort in options */
  answer: number;
}

export const oppositeLists = (lang: LangCode): readonly (readonly OppositeEntry[])[] => (lang === 'en' ? OPPOSITES_EN : OPPOSITES_DE);

/** Wortgruppe einer Stufe: 0–1 leicht, 2–3 mittel, 4 schwer. */
export const oppositeGroup = (tier: number): number => (tier <= 1 ? 0 : tier <= 3 ? 1 : 2);

export function oppositeTrial(tier: number, rng: Rng, lang: LangCode, used: Set<string> = new Set()): OppositeTrial {
  const t = Math.max(0, Math.min(4, trialTier(tier, rng)));
  const group = oppositeLists(lang)[oppositeGroup(t)] ?? oppositeLists(lang)[0]!;
  const fresh = group.filter((e) => !used.has(e[0]));
  const entry = pick(rng, fresh.length ? fresh : group);
  used.add(entry[0]);
  const [word, opposite, pos, near] = entry;
  const same = group.filter((e) => e[2] === pos && e[0] !== word && e[1] !== opposite);
  const pool = shuffled((same.length >= 3 ? same : group.filter((e) => e[0] !== word)).map((e) => e[1]), rng)
    .filter((x) => x !== opposite && x !== word);
  const distractors: string[] = [];
  if (near && t >= 3) distractors.push(near);
  for (const x of pool) {
    if (distractors.length >= 3) break;
    if (!distractors.includes(x)) distractors.push(x);
  }
  const options = shuffled([opposite, ...distractors.slice(0, 3)], rng);
  return { word, options, answer: options.indexOf(opposite) };
}
