// Stimmt das? (PLAN-v17 §4.4), DOM-frei: baut aus einem Formel-Typ mit exaktem Ergebnis eine Aussage „a × b = c“.
// In der Hälfte der Fälle stimmt c; sonst ist es ein plausibler Fehler (eine Ziffer daneben, Zahlendreher, 1–10 % daneben,
// richtige letzte Ziffer mit anderem Wert). Die ganze Aussage hat höchstens 24 Zeichen, damit sie auf 375 px in einer Zeile steht.
import type { Level, SubtypeId, Task } from '../../types.ts';
import { generate } from '../generators/index.ts';
import { fmt, unitFactor } from '../numbers.ts';
import type { Rng } from '../numbers.ts';

export const VERIFY_MAX_CHARS = 24;

const TIER_0: SubtypeId[] = ['table.mul', 'table.div', 'tricks.subround'];
const TIER_1: SubtypeId[] = ['mult.2x1', 'mult.easy', 'div.exact', 'tricks.x11'];
const TRICKS: SubtypeId[] = ['tricks.x11', 'tricks.diffsq', 'tricks.near100', 'tricks.square5', 'tricks.pctswap', 'tricks.subround'];
const TIER_2: SubtypeId[] = ['mult.2x2', 'mult.square', 'pct.of', 'frac.of', ...TRICKS];
const TIER_3: SubtypeId[] = ['big.mult', 'big.div', 'div.decimal', 'pct.of'];
const TIER_4: SubtypeId[] = [...new Set<SubtypeId>([...TIER_0, ...TIER_1, ...TIER_2, ...TIER_3])];

/** Formel-Typen je Stufe (0–4) */
export const VERIFY_SUBTYPES: readonly (readonly SubtypeId[])[] = [TIER_0, TIER_1, TIER_2, TIER_3, TIER_4];

export interface VerifyTrial {
  /** Aussage wie angezeigt, z. B. „53 × 4 = 212“ */
  statement: string;
  /** Stimmt das Ergebnis? */
  truth: boolean;
  /** Richtige Aussage (bei wahren gleich statement) */
  right: string;
  subtype: SubtypeId;
}

const clampTier = (tier: number): number => Math.min(4, Math.max(0, Math.floor(Number.isFinite(tier) ? tier : 0)));

/** Schwierigkeit der Erzeuger je Stufe und Schritt */
function levelOf(tier: number, step: number): Level {
  if (tier === 0) return 1;
  if (tier === 1) return step < 2 ? 1 : 2;
  if (tier === 2) return 2;
  if (tier === 3) return step < 2 ? 2 : 3;
  return 3;
}

const pick = <T>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)] as T;
const int = (rng: Rng, lo: number, hi: number): number => lo + Math.floor(rng() * (hi - lo + 1));

/** Nachkommastellen (höchstens 2) einer Zahl */
function places(x: number): number {
  for (let d = 0; d <= 2; d++) if (Math.abs(x * 10 ** d - Math.round(x * 10 ** d)) < 1e-7) return d;
  return 2;
}

type Slip = (s: number, rng: Rng) => number;

/** Eine Ziffer (nicht die vorderste) um 1–3 verändert */
const digitOff: Slip = (s, rng) => {
  const d = String(s).split('');
  const i = d.length === 1 ? 0 : int(rng, 1, d.length - 1);
  const v = Number(d[i]);
  const step = int(rng, 1, 3);
  d[i] = String(rng() < 0.5 ? (v + step) % 10 : (v - step + 10) % 10);
  return Number(d.join(''));
};
/** 1–10 % daneben, mindestens 1 */
const nearPct: Slip = (s, rng) => {
  const p = (int(rng, 10, 100) / 1000) * (rng() < 0.5 ? 1 : -1);
  const delta = Math.round(s * p);
  return s + (delta === 0 ? (p < 0 ? -1 : 1) : delta);
};
/** Richtige letzte Ziffer, aber eine Zehner- oder Hunderterstelle daneben */
const sameLast: Slip = (s, rng) => {
  const mag = s >= 1000 && rng() < 0.4 ? 100 : 10;
  return s + mag * (rng() < 0.5 ? 1 : -1) * int(rng, 1, 2);
};
/** Zahlendreher zweier benachbarter, verschiedener Ziffern */
const swap: Slip = (s) => {
  const d = String(s).split('');
  const cand: number[] = [];
  for (let i = 0; i < d.length - 1; i++) if (d[i] !== d[i + 1] && !(i === 0 && d[i + 1] === '0')) cand.push(i);
  if (cand.length === 0) return s;
  const i = cand[cand.length - 1] as number;
  [d[i], d[i + 1]] = [d[i + 1] as string, d[i] as string];
  return Number(d.join(''));
};
/** Nur eine mittlere Stelle um ±1 */
const midOff: Slip = (s, rng) => {
  const len = String(s).length;
  const p = len >= 3 ? int(rng, 1, len - 2) : len - 1; // Ziffer von links, nicht die vorderste
  return s + 10 ** (len - 1 - p) * (rng() < 0.5 ? 1 : -1);
};
/** Kommafehler: selten, weil zu leicht zu sehen */
const shift: Slip = (s, rng) => (rng() < 0.5 ? s * 10 : Math.round(s / 10));

function slipsFor(tier: number): Slip[] {
  if (tier <= 1) return [nearPct, digitOff, digitOff, nearPct];
  if (tier <= 3) return [sameLast, swap, sameLast, swap, digitOff];
  return [midOff, midOff, midOff, midOff, swap];
}

/** Falscher Wert zum richtigen: auf der Skala der letzten Nachkommastelle, nie gleich, nie ≤ 0 */
export function wrongValue(right: number, tier: number, rng: Rng): number {
  const f = 10 ** places(right);
  const s = Math.round(Math.abs(right) * f);
  const neg = right < 0;
  const slips = slipsFor(clampTier(tier));
  for (let i = 0; i < 24; i++) {
    const slip = i < 16 ? pick(rng, slips) : i < 20 ? nearPct : digitOff;
    const c = i === 0 && rng() < 0.03 ? shift(s, rng) : slip(s, rng);
    if (c === s || c <= 0 || !Number.isFinite(c)) continue;
    if (String(c).length > String(s).length + 1) continue;
    return (neg ? -c : c) / f;
  }
  return (neg ? -(s + 1) : s + 1) / f;
}

const show = (value: number, unit: string): string => (unit ? `${fmt(value)} ${unit}` : fmt(value));

/** Aussage zu einer Aufgabe: richtig oder mit falschem Ergebnis (null: ungeeignet oder zu lang) */
function build(task: Task, truth: boolean, tier: number, rng: Rng): { statement: string; right: string } | null {
  if (task.kind === 'choice') return null;
  const e = task.expected;
  if (!Number.isFinite(e) || e <= 0) return null;
  const unit = unitFactor(task.unit) > 1 ? task.unit : '';
  const right = `${task.prompt} = ${show(e, unit)}`;
  const statement = truth ? right : `${task.prompt} = ${show(wrongValue(e, tier, rng), unit)}`;
  if (statement.length > VERIFY_MAX_CHARS || right.length > VERIFY_MAX_CHARS) return null;
  return { statement, right };
}

/** Eine Aussage für Stufe tier (0–4) und Schritt step (0–3) der Leiter; truth = Hälfte der Fälle (zufällig) */
export function verifyTrial(tier: number, step: number, rng: Rng, truth: boolean = rng() < 0.5): VerifyTrial {
  const tr = clampTier(tier);
  const pool = VERIFY_SUBTYPES[tr] as readonly SubtypeId[];
  for (let i = 0; i < 60; i++) {
    const subtype = pick(rng, pool);
    const task = generate(subtype, rng, { level: levelOf(tr, step) });
    const b = build(task, truth, tr, rng);
    if (b) return { statement: b.statement, truth, right: b.right, subtype };
  }
  // Ausweg, falls lauter zu lange Aufgaben fielen: kleines Einmaleins
  const task = generate('table.mul', rng, { level: 1 });
  const b = build(task, truth, tr, rng) as { statement: string; right: string };
  return { statement: b.statement, truth, right: b.right, subtype: 'table.mul' };
}
