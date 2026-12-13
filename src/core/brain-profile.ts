// Gehirnprofil (v16, docs/PLAN-v16-gehirn-workout.md §4), DOM-frei: ein Wert 0–100 je aktivem Bereich und ein
// Gesamtwert. Rechnen kommt aus den Skills der Kategorien (Genauigkeit und Tempo der letzten Versuche), Fokus und
// Gedächtnis aus den Leveln der Spiele, Logik, Sprache und Reaktion aus den Leveln ihrer Denkspiele (core/drill.ts). Perzentile („besser als N %“) liefert später der Server – hier gibt es keine.
// v17 (docs/PLAN-v17-gedaechtnis-mix-rechnen.md §2.7, §4.8): Gedächtnis über sechs Spiele; Rechnen =
// (2 × Kategoriewert + Mittel der Level-Werte der Rechenspiele mit Leiter) / 3, ohne Kategoriewert nur die Level.
// v19 (docs/PLAN-v19-aufgaben.md): Es zählen nur Spiele, die die App noch anbietet – Fokus = Tafel, Gedächtnis = Zahlen
// merken, Leuchtfolge, Muster merken. Level ausgemusterter Spiele bleiben gespeichert, gehen aber nicht mehr ein: Ein Wert,
// den man durch Spielen nicht mehr ändern kann, wäre kein Profil.
import type { Attempt, CategoryId, ChimpStats, DrillGame, FocusProgressMap, GameProgressMap } from '../types.ts';
import { activeCategories } from './catalog.ts';
import { categoryStats } from './scoring.ts';
import { CHIMP_MAX, CHIMP_START, FOCUS_MAX_LEVEL } from './focus.ts';
import { ACTIVE_DOMAINS, type DomainId } from './domains.ts';

/** Level 1 → 5, Level 20 → 100 (gleichmäßig dazwischen). */
export function levelScore(level: number): number {
  const l = Math.max(1, Math.min(FOCUS_MAX_LEVEL, Number.isFinite(level) ? level : 1));
  return Math.round(5 + (95 * (l - 1)) / (FOCUS_MAX_LEVEL - 1));
}

/** Umkehrung von levelScore: das Level, dessen Wert am nächsten liegt (5 → 1, 100 → 20). */
export function levelFromScore(score: number): number {
  const s = Math.max(5, Math.min(100, Number.isFinite(score) ? score : 5));
  return Math.max(1, Math.min(FOCUS_MAX_LEVEL, Math.round(1 + ((s - 5) * (FOCUS_MAX_LEVEL - 1)) / 95)));
}

/**
 * v17 §4.7: Startlevel eines Rechen-Spiels mit Leiter (Sprint, Kette, Schätzen, Stimmt das?, Was ist größer?, Zahlenziel)
 * ohne eigenen Stand: zwei Level unter dem Level, das dem Rechenwert entspricht; ohne Rechenwert Level 1.
 */
export const mathStartLevel = (catValue: number | null): number => (catValue === null ? 1 : Math.max(1, levelFromScore(catValue) - 2));

/** Schimpanse: Rekord 4 Zahlen → 5, 25 Zahlen → 100; ohne geschafften Versuch null. */
export function chimpScore(best: number): number | null {
  if (!Number.isFinite(best) || best < CHIMP_START) return null;
  const b = Math.min(CHIMP_MAX, best);
  return Math.round(5 + (95 * (b - CHIMP_START)) / (CHIMP_MAX - CHIMP_START));
}

const mean = (xs: readonly number[]): number | null => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : null);

export interface DomainScore {
  domain: DomainId;
  /** 0–100; null = noch nicht gespielt */
  score: number | null;
  /** Grundlage: Versuche (Rechnen) bzw. Runden (Spiele) */
  n: number;
}

export interface BrainProfile {
  /** Mittel der Bereiche mit Wert; null ohne Daten */
  overall: number | null;
  /** Aktive Bereiche in fester Reihenfolge */
  domains: DomainScore[];
  /** Bereich mit dem niedrigsten Wert (ab zwei Bereichen mit Wert), sonst null */
  weakest: DomainId | null;
}

export interface ProfileInput {
  attempts: readonly Attempt[];
  enabledCategories: CategoryId[] | null;
  focusLevels: FocusProgressMap;
  focusChimp: ChimpStats;
  gameLevels: GameProgressMap;
}

/** Skill-Score je aktiver Kategorie (null = keine Versuche). */
export function categoryScores(attempts: readonly Attempt[], enabled: CategoryId[] | null): Partial<Record<CategoryId, number | null>> {
  const stats = categoryStats([...attempts]);
  const out: Partial<Record<CategoryId, number | null>> = {};
  for (const c of activeCategories(enabled)) out[c.id] = stats[c.id]?.score ?? null;
  return out;
}

function rechnen(p: ProfileInput): DomainScore {
  const cat = categoryValue(p.attempts, p.enabledCategories);
  const played = MATH_LADDER_GAMES.map((g) => p.gameLevels[g]).filter((x) => x && x.rounds > 0);
  const lv = mean(played.map((x) => levelScore(x?.level ?? 1)));
  const rounds = played.reduce((s, x) => s + (x?.rounds ?? 0), 0);
  if (cat !== null) return { domain: 'rechnen', score: lv === null ? cat : Math.round((2 * cat + lv) / 3), n: p.attempts.length + rounds };
  return { domain: 'rechnen', score: lv, n: rounds };
}

/** v19: Fokus-Spiele mit Leiter, die ins Profil eingehen (Ringe und Flug sind ausgemustert). */
export const FOCUS_SCORED = ['grid'] as const;

function fokus(p: ProfileInput): DomainScore {
  const played = FOCUS_SCORED.map((g) => p.focusLevels[g]).filter((x) => x && x.rounds > 0);
  return {
    domain: 'fokus',
    score: mean(played.map((x) => levelScore(x?.level ?? 1))),
    n: played.reduce((s, x) => s + (x?.rounds ?? 0), 0),
  };
}

/** Rechenspiele mit Level-Leiter (v17): Sprint und die fünf Formate. */
export const MATH_LADDER_GAMES = ['sprint', 'chain', 'estimate', 'verify', 'compare', 'target'] as const;
/** Gedächtnis-Spiele mit Leiter in gameLevels. v19: ohne Schon gesehen?, Verschwinden und Schimpanse (ausgemustert). */
export const MEMORY_DRILLS: readonly DrillGame[] = ['digits', 'lights', 'pattern'];

/** Kategoriewert: Mittel der Skill-Scores der aktiven Kategorien mit Versuchen, sonst null. */
export function categoryValue(attempts: readonly Attempt[], enabled: CategoryId[] | null): number | null {
  return mean(Object.values(categoryScores(attempts, enabled)).filter((x): x is number => typeof x === 'number'));
}

function gedaechtnis(p: ProfileInput): DomainScore {
  const parts: number[] = [];
  let n = 0;
  for (const g of MEMORY_DRILLS) {
    const x = p.gameLevels[g];
    if (x && x.rounds > 0) { parts.push(levelScore(x.level)); n += x.rounds; }
  }
  return { domain: 'gedaechtnis', score: mean(parts), n };
}

/** Denkspiele: Mittel der Level-Werte der gespielten Spiele des Bereichs. */
function drills(domain: DomainId, games: readonly DrillGame[]): (p: ProfileInput) => DomainScore {
  return (p) => {
    const played = games.map((g) => p.gameLevels[g]).filter((x) => x && x.rounds > 0);
    return {
      domain,
      score: mean(played.map((x) => levelScore(x?.level ?? 1))),
      n: played.reduce((s, x) => s + (x?.rounds ?? 0), 0),
    };
  };
}

const BY_DOMAIN: Record<DomainId, (p: ProfileInput) => DomainScore> = {
  rechnen, fokus, gedaechtnis,
  logik: drills('logik', ['sequence', 'balance']),
  sprache: drills('sprache', ['anagram', 'opposite']),
  reaktion: drills('reaktion', ['flanker', 'gonogo']),
};

export function brainProfile(p: ProfileInput): BrainProfile {
  const domains = ACTIVE_DOMAINS.map((d) => BY_DOMAIN[d](p));
  const scored = domains.filter((d): d is DomainScore & { score: number } => d.score !== null);
  const weakest = scored.length >= 2 ? scored.reduce((a, b) => (b.score < a.score ? b : a)).domain : null;
  return { overall: mean(scored.map((d) => d.score)), domains, weakest };
}

export const scoreOf = (profile: BrainProfile, domain: DomainId): number | null =>
  profile.domains.find((d) => d.domain === domain)?.score ?? null;
