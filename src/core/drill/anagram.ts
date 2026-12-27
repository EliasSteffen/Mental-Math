// Wortsalat (Sprache), DOM-frei: Die Buchstaben eines Wortes stehen gemischt da; man tippt sie in der richtigen
// Reihenfolge. Stufe 0 … 4 = Wörter mit 4 … 8 Buchstaben (Listen in words-de.ts / words-en.ts). Jedes Wort der Liste
// mit denselben Buchstaben zählt als richtig. Innerhalb einer Runde kommt kein Wort zweimal.
import type { LangCode } from '../../types.ts';
import { pick, shuffled, trialTier, type Rng } from './util.ts';
import { ANAGRAM_DE } from './words-de.ts';
import { ANAGRAM_EN } from './words-en.ts';

export interface AnagramTrial {
  /** Gemischte Buchstaben (nie in der richtigen Reihenfolge) */
  letters: string[];
  answer: string;
}

export const anagramLists = (lang: LangCode): readonly (readonly string[])[] => (lang === 'en' ? ANAGRAM_EN : ANAGRAM_DE);

const sorted = (w: string): string => [...w].sort().join('');

/** Gilt `word` als Lösung? (Die Lösung selbst oder ein Wort der Liste mit denselben Buchstaben.) */
export function anagramAccepts(trial: AnagramTrial, word: string, lang: LangCode): boolean {
  const w = word.toUpperCase();
  if (w === trial.answer) return true;
  if (sorted(w) !== sorted(trial.answer)) return false;
  return anagramLists(lang).some((list) => list.includes(w));
}

/** Buchstaben mischen, bis sie nicht mehr das Wort (oder ein anderes Listenwort) ergeben. */
function scramble(word: string, rng: Rng, lang: LangCode): string[] {
  for (let i = 0; i < 30; i++) {
    const letters = shuffled([...word], rng);
    const s = letters.join('');
    if (s !== word && !anagramLists(lang).some((l) => l.includes(s))) return letters;
  }
  return [...word].reverse();
}

/** Ein Wort der Stufe, das in dieser Runde noch nicht dran war (`used` wird ergänzt). */
export function anagramTrial(tier: number, rng: Rng, lang: LangCode, used: Set<string> = new Set()): AnagramTrial {
  const lists = anagramLists(lang);
  const t = Math.max(0, Math.min(lists.length - 1, trialTier(tier, rng)));
  const list = lists[t] ?? lists[0]!;
  const fresh = list.filter((w) => !used.has(w));
  const word = pick(rng, fresh.length ? fresh : list);
  used.add(word);
  return { letters: scramble(word, rng, lang), answer: word };
}
