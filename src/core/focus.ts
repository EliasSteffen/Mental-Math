// Fokus-Spiele (docs/FOKUS-SPIELE.md): Zahlen 1 … N in der richtigen Reihenfolge antippen, auf Zeit.
// Zwei Spiele: „Tafel“ (feste Schulte-Tabelle) und „Ringe“ (Zahlen auf Ringen, die sich unterschiedlich schnell drehen).
// DOM-frei und rein: Aufbau mit injizierbarem RNG (Tests: mulberry32), Spielzustand als neues Objekt je Schritt.
import type { FocusBest, FocusBestKey, FocusConfig, FocusGame, Level } from '../types.ts';

export const FOCUS_GAMES: readonly FocusGame[] = ['rings', 'grid'];
export const FOCUS_LEVELS: readonly Level[] = [1, 2, 3];
export const FOCUS_DURATIONS: readonly number[] = [30_000, 45_000, 60_000];
export const DEFAULT_FOCUS_CONFIG: FocusConfig = { game: 'rings', level: 1, durationMs: 30_000 };

/** Tafel: Seitenlänge je Stufe (4 × 4, 5 × 5 wie die klassische Schulte-Tabelle, 6 × 6). */
export const GRID_SIDE: Readonly<Record<Level, number>> = { 1: 4, 2: 5, 3: 6 };
/** Ringe: Zahlen je Ring, von innen nach außen (so verteilt, dass auf jedem Ring gleich viel Platz zwischen den Zahlen bleibt). */
export const RING_COUNTS: Readonly<Record<Level, readonly number[]>> = { 1: [3, 5, 7], 2: [4, 7, 10], 3: [5, 10, 15] };
/** Ringe: Tempo je Ring in Grad pro Sekunde (Betrag). Je Runde gemischt; benachbarte Ringe drehen gegenläufig. */
export const RING_SPEEDS: Readonly<Record<Level, readonly number[]>> = { 1: [8, 12, 16], 2: [12, 18, 24], 3: [16, 24, 32] };
/** Radius der Ringe als Anteil des halben Spielfelds, von innen nach außen. */
export const RING_RADII: readonly number[] = [0.3, 0.59, 0.88];

/** Punkte je gefundener Zahl (× Stufe), Abzug je Fehlgriff, Bonus je übriger Sekunde (× Stufe) wenn alle gefunden. */
export const POINTS_PER_HIT = 10;
export const POINTS_PER_MISS = 5;
export const POINTS_PER_SECOND_LEFT = 5;

/** Anzahl Zahlen eines Spiels auf einer Stufe. */
export function focusTotal(game: FocusGame, level: Level): number {
  if (game === 'grid') return GRID_SIDE[level] ** 2;
  return RING_COUNTS[level].reduce((a, b) => a + b, 0);
}

/** Fisher-Yates mit injizierbarem RNG; Eingabe bleibt unverändert. */
function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const a = out[i] as T;
    out[i] = out[j] as T;
    out[j] = a;
  }
  return out;
}

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);

/** Tafel: die Zahlen 1 … side² zufällig auf die Felder verteilt (zeilenweise). */
export function gridLayout(level: Level, rng: () => number = Math.random): number[] {
  return shuffled(range(GRID_SIDE[level] ** 2), rng);
}

export interface FocusRing {
  /** Anteil des halben Spielfelds (0–1) */
  radius: number;
  /** Grad pro Sekunde; positiv = im Uhrzeigersinn */
  speed: number;
  /** Drehwinkel beim Start (Grad) */
  offset: number;
}

export interface FocusToken {
  value: number;
  ring: number;
  /** Winkel auf dem Ring (Grad, 0 = rechts, im Uhrzeigersinn wie CSS rotate) */
  angle: number;
}

export interface RingLayout { rings: FocusRing[]; tokens: FocusToken[] }

/**
 * Ringe: Plätze gleichmäßig auf jedem Ring (mit zufälligem Startwinkel), die Zahlen 1 … N zufällig auf alle Plätze.
 * Tempo je Ring aus RING_SPEEDS gemischt, die Richtung wechselt von Ring zu Ring (welcher Ring anfängt, ist Zufall).
 */
export function ringLayout(level: Level, rng: () => number = Math.random): RingLayout {
  const counts = RING_COUNTS[level];
  const speeds = shuffled(RING_SPEEDS[level], rng);
  const firstSign = rng() < 0.5 ? 1 : -1;
  const rings: FocusRing[] = counts.map((_, i) => ({
    radius: RING_RADII[i] ?? 0.88,
    speed: (speeds[i] ?? 0) * (i % 2 === 0 ? firstSign : -firstSign),
    offset: Math.round(rng() * 360),
  }));
  const slots: Array<{ ring: number; angle: number }> = [];
  counts.forEach((count, ring) => {
    const start = rng() * 360;
    for (let k = 0; k < count; k += 1) slots.push({ ring, angle: (start + (k * 360) / count) % 360 });
  });
  const values = shuffled(range(slots.length), rng);
  const tokens = slots.map((s, i) => ({ value: values[i] ?? i + 1, ring: s.ring, angle: Math.round(s.angle * 10) / 10 }));
  return { rings, tokens };
}

/** Drehwinkel eines Rings nach elapsedMs (Grad, 0–360). */
export function ringAngle(ring: FocusRing, elapsedMs: number): number {
  const a = (ring.offset + (ring.speed * elapsedMs) / 1000) % 360;
  return a < 0 ? a + 360 : a;
}

/** Position eines Platzes auf dem Spielfeld in Prozent (0–100), ohne Drehung des Rings. */
export function tokenPosition(radius: number, angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  const round = (v: number): number => Math.round(v * 100) / 100;
  return { x: round(50 + 50 * radius * Math.cos(rad)), y: round(50 + 50 * radius * Math.sin(rad)) };
}

/* ---------- Spielzustand ---------- */

export interface FocusPlay {
  config: FocusConfig;
  total: number;
  /** Nächste gesuchte Zahl (1 … total; total + 1 = alle gefunden) */
  next: number;
  misses: number;
  /** Zeit, bis die letzte Zahl gefunden wurde bzw. die Zeit ablief (ms) */
  elapsedMs: number;
  done: boolean;
}

export function createFocusPlay(config: FocusConfig): FocusPlay {
  return { config, total: focusTotal(config.game, config.level), next: 1, misses: 0, elapsedMs: 0, done: false };
}

export const foundCount = (p: FocusPlay): number => p.next - 1;
export const cleared = (p: FocusPlay): boolean => p.next > p.total;

/** Antippen einer Zahl: richtig → nächste Zahl (nach der letzten: Ende), falsch → Fehlgriff. Nach dem Ende ohne Wirkung. */
export function tapValue(p: FocusPlay, value: number, elapsedMs: number): { play: FocusPlay; hit: boolean } {
  if (p.done) return { play: p, hit: false };
  if (value !== p.next) return { play: { ...p, misses: p.misses + 1 }, hit: false };
  const next = p.next + 1;
  const done = next > p.total;
  return { play: { ...p, next, done, elapsedMs: done ? Math.min(elapsedMs, p.config.durationMs) : p.elapsedMs }, hit: true };
}

/** Zeit abgelaufen? Dann endet die Runde mit der vollen Dauer. */
export function tickFocus(p: FocusPlay, elapsedMs: number): FocusPlay {
  if (p.done || elapsedMs < p.config.durationMs) return p;
  return { ...p, done: true, elapsedMs: p.config.durationMs };
}

export const remainingMs = (p: FocusPlay, elapsedMs: number): number => Math.max(0, p.config.durationMs - elapsedMs);

export interface FocusResult {
  game: FocusGame;
  level: Level;
  total: number;
  found: number;
  misses: number;
  cleared: boolean;
  /** Benötigte Zeit (alle gefunden) bzw. die volle Dauer (ms) */
  ms: number;
  /** Gefundene je Minute (nur fürs Ergebnis, 0 ohne Zeit) */
  perMinute: number;
  points: number;
}

/**
 * Punkte: 10 × Stufe je gefundener Zahl, −5 je Fehlgriff (nie unter 0); wer alle findet, bekommt 5 × Stufe je übriger
 * angefangener Sekunde dazu – so zählt Tempo, auch wenn zwei Runden beide alle Zahlen schaffen.
 */
export function scoreFocus(p: FocusPlay): FocusResult {
  const { game, level, durationMs } = p.config;
  const found = foundCount(p);
  const done = cleared(p);
  const ms = done ? p.elapsedMs : durationMs;
  const base = Math.max(0, found * POINTS_PER_HIT * level - p.misses * POINTS_PER_MISS);
  const bonus = done ? Math.ceil(Math.max(0, durationMs - ms) / 1000) * POINTS_PER_SECOND_LEFT * level : 0;
  return {
    game, level, total: p.total, found, misses: p.misses, cleared: done, ms,
    perMinute: ms > 0 ? Math.round((found * 60_000) / ms) : 0,
    points: base + bonus,
  };
}

/* ---------- Bestwerte (in den Einstellungen, damit sie mitsynchronisiert werden) ---------- */

export const focusBestKey = (game: FocusGame, level: Level): FocusBestKey => `${game}${level}`;
/** Bestwert nach einer Runde: meiste gefundene Zahlen; Bestzeit nur, wenn alle gefunden. newBest = Bestzeit verbessert. */
export function updateFocusBest(prev: FocusBest | undefined, r: FocusResult): { best: FocusBest; newBest: boolean } {
  const before: FocusBest = prev ?? { found: 0, ms: 0, rounds: 0 };
  const fasterClear = r.cleared && r.ms > 0 && (before.ms === 0 || r.ms < before.ms);
  return {
    best: {
      found: Math.max(before.found, r.found),
      ms: fasterClear ? r.ms : before.ms,
      rounds: before.rounds + 1,
    },
    newBest: fasterClear,
  };
}

/** Session-Modus einer Fokus-Runde (zählt wie Ketten und Parallel fürs Tagesziel). */
export const focusMode = (game: FocusGame): `focus:${FocusGame}` => `focus:${game}`;
export const isFocusMode = (mode: string): mode is `focus:${FocusGame}` => mode === 'focus:rings' || mode === 'focus:grid';
