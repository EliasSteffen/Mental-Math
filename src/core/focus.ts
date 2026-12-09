// Fokus-Spiele (docs/FOKUS-SPIELE.md): Zahlen 1 … N der Reihe nach antippen.
// Suchen (auf Zeit): „Tafel“ (feste Schulte-Tabelle), „Ringe“ (drehende Ringe), „Flug“ (Zahlen schweben frei, weichen
// einander aus und mischen sich). Merken: „Verschwinden“ (Tafel, deren Zahlen nach kurzem Blick der Reihe nach
// verschwinden – nur die Knöpfe bleiben) und der Schimpansen-Test (nach der 1 sind alle übrigen verdeckt).
// Die vier Spielarten mit Leiter haben je 20 Level; das Level passt sich nach jeder Runde selbst an. Der
// Schimpansen-Test steigert sich innerhalb einer Serie: jeder geschaffte Versuch eine Zahl mehr, drei Fehler beenden sie.
// DOM-frei: Aufbau mit injizierbarem RNG (Tests: mulberry32). Spielzustand rein; nur der Schwarm (Flug) wird aus
// Effizienzgründen an Ort und Stelle fortgeschrieben (stepSwarm).
import type { ChimpStats, FocusGame, FocusLadderGame, FocusProgress } from '../types.ts';

/** Spielarten mit Level-Leiter */
export const FOCUS_GAMES: readonly FocusLadderGame[] = ['grid', 'rings', 'fly', 'vanish'];
/** Spielstart: „Suchen“ und „Merken“ */
export const FOCUS_SEARCH_GAMES: readonly FocusGame[] = ['grid', 'rings', 'fly'];
export const FOCUS_MEMORY_GAMES: readonly FocusGame[] = ['vanish', 'chimp'];
export const FOCUS_MAX_LEVEL = 20;

/* ---------- Level-Leiter ---------- */

export interface FocusSpec {
  game: FocusLadderGame;
  level: number;
  total: number;
  durationMs: number;
  /** Gefundene Zahlen blass markieren (leichter); ohne muss man sich merken, wo man ist */
  fade: boolean;
  /** Tafel: Seitenlänge */
  side: number;
  /** Ringe: Zahlen je Ring (innen → außen) */
  ringCounts: number[];
  /** Ringe: Grundtempo in Grad/s; Flug: Feldbreiten pro Sekunde */
  speed: number;
  /** Ringe: Schwanken 0–1 (ab etwa 0,7 kehren Ringe zeitweise die Richtung um) */
  wobble: number;
  /** Ringe und Flug: Durchmesser einer Zahl als Anteil der Feldbreite */
  token: number;
  /**
   * Verschwinden: nach previewMs verschwindet die 1, danach alle stepMs die nächste Zahl (nur die Beschriftung, der
   * Knopf bleibt). Wer schneller ist als das Verschwinden, spielt einfach; wer zurückfällt, muss sich die Plätze merken.
   */
  vanish: { previewMs: number; stepMs: number } | null;
}

/** Höhe des Flug-Felds in Feldbreiten (hochkant: nutzt den Platz auf dem Telefon). */
export const FLY_ASPECT = 1.25;
/** Radius der Ringe als Anteil des halben Spielfelds, von innen nach außen. */
export const RING_RADII: readonly number[] = [0.3, 0.59, 0.88];

const clampLevel = (level: number): number => Math.max(1, Math.min(FOCUS_MAX_LEVEL, Math.round(Number.isFinite(level) ? level : 1)));
/** Zeit auf volle 5 Sekunden aufgerundet (ms). */
const roundTime = (seconds: number): number => Math.ceil(seconds / 5) * 5 * 1000;
/** Linear von a (Level 1) nach b (Level 20). */
const lerpLevel = (level: number, a: number, b: number): number => a + ((b - a) * (level - 1)) / (FOCUS_MAX_LEVEL - 1);

/** Ringe: N Zahlen auf drei Ringe, ungefähr im Verhältnis der Umfänge (innen mindestens 2). */
export function ringCountsFor(total: number): number[] {
  const inner = Math.max(2, Math.round(total * 0.17));
  const middle = Math.round(total * 0.33);
  return [inner, middle, total - inner - middle];
}

/**
 * Was ein Level bedeutet:
 * - Tafel: je vier Level eine Größe (3 × 3 … 7 × 7); innerhalb: blass + viel Zeit, blass + knapp, ohne + viel, ohne + knapp.
 * - Ringe: 8 → 34 Zahlen, Grundtempo 6 → 34 °/s, ab Level 11 schwanken die Ringe, ab Level 7 kein Ausgrauen.
 * - Flug: 6 → 25 Zahlen, Tempo 0,06 → 0,29 Feldbreiten/s, ab Level 7 kein Ausgrauen.
 * - Verschwinden: Level 1–5 Tafel 3 × 3, 6–12 4 × 4, 13–20 5 × 5. Innerhalb einer Größe wird der erste Blick kürzer
 *   (Seite × 1 s → die Hälfte) und das Verschwinden schneller (3 × 3: 1,6 → 0,7 s je Zahl, 4 × 4: 1,4 → 0,6 s,
 *   5 × 5: 1,2 → 0,5 s); in der zweiten Hälfte jeder Größe werden auch gefundene Zahlen nicht mehr blass.
 */
export function focusSpec(game: FocusLadderGame, rawLevel: number): FocusSpec {
  const level = clampLevel(rawLevel);
  const base = { game, level, side: 0, ringCounts: [] as number[], speed: 0, wobble: 0, token: 0.12, vanish: null };
  if (game === 'vanish') {
    const [side, from, to] = level <= 5 ? [3, 1, 5] : level <= 12 ? [4, 6, 12] : [5, 13, 20];
    const f = (level - from) / (to - from);
    const total = side * side;
    const stepFrom = 1600 - (side - 3) * 200;
    const stepTo = 700 - (side - 3) * 100;
    return {
      ...base, side, total, fade: f < 0.5,
      vanish: {
        previewMs: Math.round((side * 1000 * (1 - f / 2)) / 100) * 100,
        stepMs: Math.round((stepFrom + (stepTo - stepFrom) * f) / 50) * 50,
      },
      durationMs: roundTime(total * lerpLevel(level, 3, 2)),
    };
  }
  if (game === 'grid') {
    const side = 3 + Math.floor((level - 1) / 4);
    const step = (level - 1) % 4;
    const total = side * side;
    return { ...base, side, total, fade: step < 2, durationMs: roundTime(total * (step % 2 === 0 ? 2 : 1.5)) };
  }
  if (game === 'rings') {
    const total = Math.round(lerpLevel(level, 8, 34));
    return {
      ...base, total, ringCounts: ringCountsFor(total), fade: level <= 6,
      speed: Math.round(lerpLevel(level, 6, 34) * 10) / 10,
      wobble: level <= 10 ? 0 : Math.round(((level - 10) / 10) * 100) / 100,
      token: total > 28 ? 0.11 : 0.12,
      durationMs: roundTime(total * lerpLevel(level, 2.6, 1.8)),
    };
  }
  const total = Math.round(lerpLevel(level, 6, 25));
  return {
    ...base, total, fade: level <= 6,
    speed: Math.round(lerpLevel(level, 0.06, 0.29) * 1000) / 1000,
    token: total > 22 ? 0.1 : total > 16 ? 0.11 : 0.12,
    durationMs: roundTime(total * lerpLevel(level, 2.8, 2)),
  };
}

/** Verschwinden: Zeitpunkt (ms nach Start), ab dem die Zahl value nicht mehr zu sehen ist; ohne Verschwinden nie. */
export function vanishAt(spec: FocusSpec, value: number): number {
  return spec.vanish ? spec.vanish.previewMs + (value - 1) * spec.vanish.stepMs : Infinity;
}

/** Verschwinden: wie viele Zahlen (1 … k) zum Zeitpunkt elapsedMs schon unbeschriftet sind. */
export function hiddenCount(spec: FocusSpec, elapsedMs: number): number {
  if (!spec.vanish || elapsedMs < spec.vanish.previewMs) return 0;
  return Math.min(spec.total, Math.floor((elapsedMs - spec.vanish.previewMs) / spec.vanish.stepMs) + 1);
}

/* ---------- Automatische Anpassung ---------- */

/** So viele Fehlgriffe verträgt ein Aufstieg (mindestens 2, bei großen Feldern etwa jede achte Zahl). */
export const allowedMisses = (total: number): number => Math.max(2, Math.floor(total / 8));

/**
 * Nächstes Level nach einer Runde: alle gefunden und höchstens allowedMisses → +1 (bis Level 8: +2, wenn fehlerfrei
 * in höchstens der halben Zeit – so sind Geübte schnell dort, wo es fordert); alle gefunden mit zu vielen Fehlgriffen
 * → bleibt; nicht fertig, aber ≥ 75 % gefunden → bleibt; sonst −1.
 */
export function nextLevel(spec: FocusSpec, r: FocusResult): number {
  let delta: number;
  if (r.cleared) {
    if (r.misses > allowedMisses(spec.total)) delta = 0;
    else delta = r.misses === 0 && r.ms <= spec.durationMs / 2 && spec.level <= 8 ? 2 : 1;
  } else {
    delta = r.found / spec.total >= 0.75 ? 0 : -1;
  }
  return clampLevel(spec.level + delta);
}

export const NEW_PROGRESS: FocusProgress = { level: 1, top: 0, rounds: 0 };

/** Fortschritt nach einer Runde: neues Level, höchstes geschafftes Level, Runden. */
export function updateProgress(prev: FocusProgress | undefined, spec: FocusSpec, r: FocusResult): FocusProgress {
  const p = prev ?? NEW_PROGRESS;
  return {
    level: nextLevel(spec, r),
    top: r.cleared ? Math.max(p.top, spec.level) : p.top,
    rounds: p.rounds + 1,
  };
}

/* ---------- Aufbau ---------- */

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
export function gridLayout(side: number, rng: () => number = Math.random): number[] {
  return shuffled(range(side * side), rng);
}

export interface FocusRing {
  /** Anteil des halben Spielfelds (0–1) */
  radius: number;
  /** Grad pro Sekunde; positiv = im Uhrzeigersinn */
  speed: number;
  /** Drehwinkel beim Start (Grad) */
  offset: number;
  /** Schwanken: Amplitude (Grad), Kreisfrequenz (rad/s), Phase (rad); amp 0 = gleichmäßig */
  amp: number;
  omega: number;
  phase: number;
}

export interface FocusToken {
  value: number;
  ring: number;
  /** Winkel auf dem Ring (Grad, 0 = rechts, im Uhrzeigersinn wie CSS rotate) */
  angle: number;
}

export interface RingLayout { rings: FocusRing[]; tokens: FocusToken[] }

/**
 * Ringe: Plätze gleichmäßig auf jedem Ring (zufälliger Startwinkel), die Zahlen zufällig auf alle Plätze. Tempo je
 * Ring = Grundtempo × (0,7 | 1 | 1,35) gemischt, benachbarte Ringe gegenläufig. Mit wobble schwankt jeder Ring
 * zusätzlich (Periode 5–8 s); die Spitze der Schwankung ist 1,4 × wobble × Tempo – ab wobble ≈ 0,72 kehrt er um.
 */
export function ringLayout(spec: FocusSpec, rng: () => number = Math.random): RingLayout {
  const factors = shuffled([0.7, 1, 1.35], rng);
  const firstSign = rng() < 0.5 ? 1 : -1;
  const rings: FocusRing[] = spec.ringCounts.map((_, i) => {
    const speed = Math.round(spec.speed * (factors[i] ?? 1) * 10) / 10 * (i % 2 === 0 ? firstSign : -firstSign);
    const omega = (2 * Math.PI) / (5 + rng() * 3);
    return {
      radius: RING_RADII[i] ?? 0.88,
      speed,
      offset: Math.round(rng() * 360),
      amp: spec.wobble > 0 ? (spec.wobble * 1.4 * Math.abs(speed)) / omega : 0,
      omega,
      phase: rng() * 2 * Math.PI,
    };
  });
  const slots: Array<{ ring: number; angle: number }> = [];
  spec.ringCounts.forEach((count, ring) => {
    const start = rng() * 360;
    for (let k = 0; k < count; k += 1) slots.push({ ring, angle: (start + (k * 360) / count) % 360 });
  });
  const values = shuffled(range(slots.length), rng);
  const tokens = slots.map((s, i) => ({ value: values[i] ?? i + 1, ring: s.ring, angle: Math.round(s.angle * 10) / 10 }));
  return { rings, tokens };
}

/** Drehwinkel eines Rings nach elapsedMs (Grad, 0–360). */
export function ringAngle(ring: FocusRing, elapsedMs: number): number {
  const t = elapsedMs / 1000;
  const a = (ring.offset + ring.speed * t + ring.amp * Math.sin(ring.omega * t + ring.phase)) % 360;
  return a < 0 ? a + 360 : a;
}

/** Position eines Platzes auf dem Spielfeld in Prozent (0–100), ohne Drehung des Rings. */
export function tokenPosition(radius: number, angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  const round = (v: number): number => Math.round(v * 100) / 100;
  return { x: round(50 + 50 * radius * Math.cos(rad)), y: round(50 + 50 * radius * Math.sin(rad)) };
}

/* ---------- Flug: Schwarm ohne Überlappung ---------- */

export interface Body { value: number; x: number; y: number; vx: number; vy: number }

export interface Swarm {
  bodies: Body[];
  /** Radius einer Zahl (Feldbreiten) */
  r: number;
  /** Feldhöhe in Feldbreiten */
  h: number;
  /** Zieltempo (Feldbreiten/s) */
  speed: number;
}

/** Abstand, ab dem sich Zahlen sanft wegdrücken (× Durchmesser): sie weichen aus, bevor sie sich berühren. */
const AVOID = 1.6;
/** Zufällige Richtungsänderung (rad/s, Höchstwert): Flugbahnen bleiben unvorhersehbar. */
const WANDER = 2.4;
/** Stärke des Ausweichens und des Rands (1/s) */
const PUSH = 6;

/** Zahlen zufällig und ohne Überlappung verteilen (Abstand ≥ 1,3 × Durchmesser), Richtung zufällig. */
export function createSwarm(spec: FocusSpec, rng: () => number = Math.random): Swarm {
  const r = spec.token / 2;
  const h = FLY_ASPECT;
  const values = shuffled(range(spec.total), rng);
  const bodies: Body[] = [];
  const minD = 2 * r * 1.3;
  for (const value of values) {
    let x = 0;
    let y = 0;
    for (let attempt = 0; attempt < 4000; attempt += 1) {
      x = r + rng() * (1 - 2 * r);
      y = r + rng() * (h - 2 * r);
      if (bodies.every((b) => Math.hypot(b.x - x, b.y - y) >= minD)) break;
    }
    const dir = rng() * 2 * Math.PI;
    bodies.push({ value, x, y, vx: Math.cos(dir) * spec.speed, vy: Math.sin(dir) * spec.speed });
  }
  const swarm = { bodies, r, h, speed: spec.speed };
  separate(swarm);
  return swarm;
}

/** Harte Bedingung: keine zwei Zahlen überlappen, alle bleiben im Feld (mehrere Durchgänge gegen Ketten). */
function separate(s: Swarm): void {
  const { bodies, r, h } = s;
  const d2 = 2 * r;
  for (let pass = 0; pass < 4; pass += 1) {
    let moved = false;
    for (let i = 0; i < bodies.length; i += 1) {
      const a = bodies[i] as Body;
      for (let j = i + 1; j < bodies.length; j += 1) {
        const b = bodies[j] as Body;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= d2) continue;
        if (d < 1e-9) { dx = 1; dy = 0; d = 1; }
        const nx = dx / d;
        const ny = dy / d;
        const push = (d2 - d) / 2 + 1e-6;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        // Aufeinander zu? Dann die Geschwindigkeit entlang der Verbindungslinie tauschen (elastisch)
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          a.vx += rel * nx; a.vy += rel * ny;
          b.vx -= rel * nx; b.vy -= rel * ny;
        }
        moved = true;
      }
    }
    for (const b of bodies) {
      if (b.x < r) { b.x = r; b.vx = Math.abs(b.vx); moved = true; }
      if (b.x > 1 - r) { b.x = 1 - r; b.vx = -Math.abs(b.vx); moved = true; }
      if (b.y < r) { b.y = r; b.vy = Math.abs(b.vy); moved = true; }
      if (b.y > h - r) { b.y = h - r; b.vy = -Math.abs(b.vy); moved = true; }
    }
    if (!moved) return;
  }
}

/**
 * Schwarm um dtMs weiterrechnen (an Ort und Stelle): zufälliges Abdriften, sanftes Ausweichen voneinander und vom
 * Rand, Tempo zieht zum Ziel zurück; danach die harte Bedingung (keine Überlappung). Große Zeitsprünge (z. B. nach
 * einem Ruckler) werden in Schritte ≤ 20 ms zerlegt und auf 100 ms begrenzt.
 */
export function stepSwarm(s: Swarm, dtMs: number, rng: () => number = Math.random): void {
  let left = Math.min(Math.max(0, dtMs), 100) / 1000;
  while (left > 1e-6) {
    const dt = Math.min(left, 0.02);
    left -= dt;
    step(s, dt, rng);
  }
}

function step(s: Swarm, dt: number, rng: () => number): void {
  const { bodies, r, h, speed } = s;
  const avoid = 2 * r * AVOID;
  for (const b of bodies) {
    const turn = (rng() - 0.5) * 2 * WANDER * dt;
    const c = Math.cos(turn);
    const sn = Math.sin(turn);
    const vx = b.vx * c - b.vy * sn;
    b.vy = b.vx * sn + b.vy * c;
    b.vx = vx;
  }
  for (let i = 0; i < bodies.length; i += 1) {
    const a = bodies[i] as Body;
    for (let j = i + 1; j < bodies.length; j += 1) {
      const b = bodies[j] as Body;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d >= avoid || d < 1e-9) continue;
      const k = ((avoid - d) / avoid) * PUSH * speed * dt;
      a.vx -= (dx / d) * k; a.vy -= (dy / d) * k;
      b.vx += (dx / d) * k; b.vy += (dy / d) * k;
    }
  }
  const margin = r * 1.5;
  for (const b of bodies) {
    const k = PUSH * speed * dt;
    if (b.x < margin) b.vx += k * (1 - b.x / margin);
    if (b.x > 1 - margin) b.vx -= k * (1 - (1 - b.x) / margin);
    if (b.y < margin) b.vy += k * (1 - b.y / margin);
    if (b.y > h - margin) b.vy -= k * (1 - (h - b.y) / margin);
    const v = Math.hypot(b.vx, b.vy);
    if (v > 1e-9) {
      const target = v + (speed - v) * Math.min(1, dt * 2.5);
      b.vx *= target / v; b.vy *= target / v;
    } else {
      b.vx = speed;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }
  separate(s);
}

/* ---------- Spielzustand ---------- */

export interface FocusPlay {
  spec: FocusSpec;
  total: number;
  /** Nächste gesuchte Zahl (1 … total; total + 1 = alle gefunden) */
  next: number;
  misses: number;
  /** Zeit, bis die letzte Zahl gefunden wurde bzw. die Zeit ablief (ms) */
  elapsedMs: number;
  done: boolean;
}

export function createFocusPlay(spec: FocusSpec): FocusPlay {
  return { spec, total: spec.total, next: 1, misses: 0, elapsedMs: 0, done: false };
}

export const foundCount = (p: FocusPlay): number => p.next - 1;
export const cleared = (p: FocusPlay): boolean => p.next > p.total;

/** Antippen einer Zahl: richtig → nächste Zahl (nach der letzten: Ende), falsch → Fehlgriff. Nach dem Ende ohne Wirkung. */
export function tapValue(p: FocusPlay, value: number, elapsedMs: number): { play: FocusPlay; hit: boolean } {
  if (p.done) return { play: p, hit: false };
  if (value !== p.next) return { play: { ...p, misses: p.misses + 1 }, hit: false };
  const next = p.next + 1;
  const done = next > p.total;
  return { play: { ...p, next, done, elapsedMs: done ? Math.min(elapsedMs, p.spec.durationMs) : p.elapsedMs }, hit: true };
}

/** Zeit abgelaufen? Dann endet die Runde mit der vollen Dauer. */
export function tickFocus(p: FocusPlay, elapsedMs: number): FocusPlay {
  if (p.done || elapsedMs < p.spec.durationMs) return p;
  return { ...p, done: true, elapsedMs: p.spec.durationMs };
}

export const remainingMs = (p: FocusPlay, elapsedMs: number): number => Math.max(0, p.spec.durationMs - elapsedMs);

export interface FocusResult {
  game: FocusLadderGame;
  level: number;
  total: number;
  found: number;
  misses: number;
  cleared: boolean;
  /** Benötigte Zeit (alle gefunden) bzw. die volle Dauer (ms) */
  ms: number;
  /** Gefundene je Minute (0 ohne Zeit) */
  perMinute: number;
  points: number;
}

/**
 * Punkte: (5 + Level) je gefundener Zahl, −5 je Fehlgriff (nie unter 0); wer alle findet, bekommt Level × übrige
 * angefangene Sekunden dazu – so zählt Tempo, auch wenn zwei Runden beide alle Zahlen schaffen.
 */
export function scoreFocus(p: FocusPlay): FocusResult {
  const { game, level, durationMs } = p.spec;
  const found = foundCount(p);
  const done = cleared(p);
  const ms = done ? p.elapsedMs : durationMs;
  const base = Math.max(0, found * (5 + level) - p.misses * 5);
  const bonus = done ? Math.ceil(Math.max(0, durationMs - ms) / 1000) * level : 0;
  return {
    game, level, total: p.total, found, misses: p.misses, cleared: done, ms,
    perMinute: ms > 0 ? Math.round((found * 60_000) / ms) : 0,
    points: base + bonus,
  };
}

/* ---------- Schimpansen-Test ---------- */

/** Feld des Schimpansen-Tests: 5 Spalten × 7 Zeilen (hochkant), die meisten Felder bleiben leer. */
export const CHIMP_COLS = 5;
export const CHIMP_ROWS = 7;
/** Erster Versuch mit 4 Zahlen; jeder geschaffte Versuch eine mehr, höchstens 25. */
export const CHIMP_START = 4;
export const CHIMP_MAX = 25;
/** Drei Fehler beenden die Serie. */
export const CHIMP_STRIKES = 3;

/** n Zahlen auf verschiedene, zufällige Felder: Index = Zahl − 1, Wert = Feld (0 … Spalten × Zeilen − 1, zeilenweise). */
export function chimpLayout(n: number, rng: () => number = Math.random): number[] {
  const cells = Array.from({ length: CHIMP_COLS * CHIMP_ROWS }, (_, i) => i);
  return shuffled(cells, rng).slice(0, Math.max(1, Math.min(n, cells.length)));
}

/** Ein Versuch: nächste gesuchte Zahl; nach der 1 sind die übrigen verdeckt; ein falscher Tipp beendet ihn. */
export interface ChimpTrial { n: number; next: number; failed: boolean; done: boolean }

export const createChimpTrial = (n: number): ChimpTrial => ({ n, next: 1, failed: false, done: false });
/** Verdeckt, sobald die 1 getippt ist. */
export const chimpMasked = (t: ChimpTrial): boolean => t.next > 1;

export function chimpTap(t: ChimpTrial, value: number): ChimpTrial {
  if (t.done) return t;
  if (value !== t.next) return { ...t, failed: true, done: true };
  const next = t.next + 1;
  return { ...t, next, done: next > t.n };
}

/** Eine Serie: aktuelle Zahl der Felder, Fehler, beste geschaffte Zahl, Versuche, Punkte (10 × n je geschafftem Versuch). */
export interface ChimpRun { n: number; strikes: number; best: number; trials: number; cleared: number; points: number; done: boolean }

export const createChimpRun = (): ChimpRun => ({ n: CHIMP_START, strikes: 0, best: 0, trials: 0, cleared: 0, points: 0, done: false });

/** Versuch ausgewertet: geschafft → eine Zahl mehr (bei CHIMP_MAX endet die Serie); sonst ein Fehler, gleiche Zahl. */
export function chimpTrialDone(run: ChimpRun, ok: boolean): ChimpRun {
  if (run.done) return run;
  const trials = run.trials + 1;
  if (ok) {
    const top = run.n >= CHIMP_MAX;
    return {
      ...run, trials, cleared: run.cleared + 1, best: Math.max(run.best, run.n), points: run.points + run.n * 10,
      n: top ? run.n : run.n + 1, done: top,
    };
  }
  const strikes = run.strikes + 1;
  return { ...run, trials, strikes, done: strikes >= CHIMP_STRIKES };
}

export const NEW_CHIMP_STATS: ChimpStats = { best: 0, rounds: 0 };

export function updateChimpStats(prev: ChimpStats | undefined, run: ChimpRun): ChimpStats {
  const p = prev ?? NEW_CHIMP_STATS;
  return { best: Math.max(p.best, run.best), rounds: p.rounds + 1 };
}

/* ---------- Session ---------- */

const FOCUS_MODES: readonly string[] = ['focus:grid', 'focus:rings', 'focus:fly', 'focus:vanish', 'focus:chimp'];

/** Session-Modus einer Fokus-Runde (zählt wie Ketten und Parallel fürs Tagesziel). */
export const focusMode = (game: FocusGame): `focus:${FocusGame}` => `focus:${game}`;
export const isFocusMode = (mode: string): mode is `focus:${FocusGame}` => FOCUS_MODES.includes(mode);
/** Spielart einer Session (für „Weiterspielen“) oder null. */
export const focusGameOf = (mode: string): FocusGame | null => (isFocusMode(mode) ? (mode.slice(6) as FocusGame) : null);

/** v16: Spielart aus der Adresse (#/fokus?spiel=…), sonst false. */
export const isFocusGame = (x: unknown): x is FocusGame => typeof x === 'string' && FOCUS_MODES.includes(`focus:${x}`);
