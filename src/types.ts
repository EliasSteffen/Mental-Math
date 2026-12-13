// Zentraler Typvertrag (v5). Alle Module importieren Typen nur von hier (`import type`).
// Änderungen nur durch den Hauptagent – siehe docs/PLAN-v5.md.

// ---------- Katalog ----------
export type CategoryId =
  | 'table' | 'mult' | 'div' | 'big' | 'pct' | 'frac' | 'growth' | 'biz' | 'est' | 'units' | 'mag'
  | 'tricks' | 'exhibit' | 'custom';

export interface Category {
  id: CategoryId;
  name: string;
  description: string;
  /** Versteckt = nicht im Raster, nicht in „Alle“, nicht in Empfehlungen (z. B. 'custom'). */
  hidden?: boolean;
  /** Drill = im Raster wählbar, aber nicht Teil gemischter Runden („Alle“, Daily), z. B. das kleine 1×1. */
  drill?: boolean;
}

export type SubtypeId = string; // z. B. 'pct.of' – Prüfung zur Laufzeit über SUBTYPES

export interface Subtype {
  id: SubtypeId;
  category: CategoryId;
  name: string;
  targetMs: number;
  weight: number;
  tip: string;
}

export type Level = 1 | 2 | 3;
export type DifficultySetting = 'auto' | Level;

// ---------- Aufgaben ----------
export type ParamValue = number | string;
export type Params = Record<string, ParamValue>;

export interface Tolerance { abs: number; rel: number }

interface TaskBase {
  id: string;
  mode?: Mode;
  category: CategoryId;
  subtype: SubtypeId;
  prompt: string;
  unit: string;
  hint: string;
  tolerance: Tolerance;
  targetMs: number;
  weight: number;
  level: Level;
  params: Params;
  /** Einstieg unter „Leicht“ (adaptive Vorstufe, z. B. 1×1 mit ×2, ×5, ×10) */
  basic?: boolean;
  /** Grundlage, die für diesen Typ dazwischen geübt wird (adaptive Vorstufe) */
  foundationFor?: SubtypeId;
}
export interface NumberTask extends TaskBase { kind?: 'number'; expected: number }
export interface ChoiceTask extends TaskBase { kind: 'choice'; choices: string[]; /** Index der richtigen Option */ expected: number }
export type Task = NumberTask | ChoiceTask;

export interface CustomRange {
  kind: 'mul' | 'square';
  aMin: number; aMax: number;
  /** nur bei 'mul' */
  bMin?: number; bMax?: number;
}

export interface GenerateOptions {
  level?: Level;
  custom?: CustomRange;
  /** Einstieg unter „Leicht“ – nur Typen mit eigenem Einstieg (src/core/adaptive.ts → HAS_BASIC) */
  basic?: boolean;
}

// ---------- Modi ----------
/** Kategorie-ID | Subtyp-ID | Spezialmodi */
export type Mode = string; // 'all' | 'weak' | 'review' | 'daily' | 'retry' | 'custom' | CategoryId | SubtypeId

// ---------- Bewertung ----------
export type ErrorType = 'nullen' | 'knapp' | 'falsch' | 'skip';

export interface EvaluateOptions { assisted?: boolean; untimed?: boolean; estimate?: boolean }

export interface Evaluation {
  correct: boolean;
  errorType: ErrorType | null;
  points: number;
  timeFactor: number;
}

export interface SkillStats {
  n: number;
  accuracy: number;
  speed: number;
  score: number | null;
  avgTimeMs: number;
  avgTargetMs: number;
}

export interface Weakness extends SkillStats {
  subtype: SubtypeId;
  name: string;
  category: CategoryId;
  categoryName: string;
  targetMs: number;
  reason: 'nullen' | 'ungenau' | 'langsam';
  label: string;
  tip: string;
}

export interface ErrorPatterns { nullen: number; knapp: number; falsch: number; skip: number }

// ---------- Persistenz ----------
export interface Attempt {
  ts: number;
  sessionId: string;
  mode: Mode;
  category: CategoryId;
  subtype: SubtypeId;
  prompt: string;
  unit: string;
  expected: number;
  given: number | null;
  correct: boolean;
  errorType: ErrorType | null;
  timeMs: number;
  targetMs: number;
  weight: number;
  points: number;
  // ab v2/v3/v4 – bei alten Daten ggf. fehlend
  params?: Params;
  assisted?: boolean;
  level?: Level;
  untimed?: boolean;
  isReview?: boolean;
  estimate?: boolean;
  kind?: 'number' | 'choice';
  choices?: string[];
}

/** Runden außerhalb von #/train (zählen fürs Tagesziel, v9) */
export type ExtraSessionMode = 'chain' | 'parallel' | 'race' | 'sprint' | `case:${string}` | `focus:${FocusGame}` | `drill:${DrillGame}`; // v12 R1: Raketen-Rennen; Fokus-Spiele; v16: Sprint, Denkspiele

export interface Session {
  id: string;
  ts: number;
  mode: Mode | ExtraSessionMode;
  n: number;
  correct: number;
  points: number;
  avgTimeMs: number;
}

/** 'system' folgt prefers-color-scheme (→ 'paper' oder 'night'). Alte Werte: 'pastel' → 'paper' (Migration in schema.ts). */
export type ThemeSetting = 'system' | 'paper' | 'night' | 'oled' | 'aurora' | 'neon' | 'sunset' | 'sand' | 'ocean'; // v10 P: sunset, sand, ocean aus dem Shop
export type Theme = Exclude<ThemeSetting, 'system'>;
/** Zeitanzeige im Training: Linie ohne Zahlen, Sekunden/Punkte/Level oder nichts. Gemessen wird immer. */
export type TimerDisplay = 'calm' | 'precise' | 'off';

export interface Settings {
  sessionLength: number;
  dailyGoalMin: number;
  theme: ThemeSetting;
  difficulty: DifficultySetting;
  timer: boolean;
  sound: boolean;
  haptics: boolean;
  /** dayKey des letzten Tagesziel-Konfettis */
  celebrated: string;
  keypad: 'auto' | 'on' | 'off';
  enabledCategories: CategoryId[] | null;
  // v5
  autoSubmit: boolean;
  numpadLayout: 'calculator' | 'phone';
  /** iPad quer: Tastenfeld links oder rechts neben der Aufgabe, oder mittig darunter */
  keypadSide: 'left' | 'center' | 'right';
  estimateMode: boolean;
  ghost: boolean;
  // v7
  /** Timer abgelaufen → aktuelle Eingabe automatisch einreichen */
  autoFail: boolean;
  // v8
  /** 'auto' = Browsersprache (de, sonst en) */
  lang: 'auto' | 'de' | 'en';
  /** zuletzt gesehene App-Version (für „Was ist neu?“) */
  lastSeenVersion: string;
  // Ruhiger Fokus
  /** Nur die Anzeige; `timer` bleibt „Zeit in Punkte einrechnen“ (E3) */
  timerDisplay: TimerDisplay;
  /** Atempause vor der ersten Aufgabe (E4, E19) */
  breathe: boolean;
  /** „Feiern“: Konfetti beim Tagesziel (E4) */
  confetti: boolean;
  // App Store (nur iOS, geräte-lokal)
  /** letzte Abfrage der Store-Version (ms) */
  lastStoreCheck: number;
  /** zuletzt gemeldete Store-Version und wann */
  updateNotifiedVersion: string;
  updateNotifiedAt: number;
  /** App-Version und Zeitpunkt der letzten Bitte um eine Bewertung */
  reviewAskedVersion: string;
  reviewAskedAt: number;
  /** Einführung gesehen (abgeschlossen oder übersprungen); geräte-lokal */
  onboardingDone: boolean;
  /**
   * Anonyme Nutzungsstatistik und Fehlerberichte (v13 M/F): Antwort auf die Einwilligungsfrage bzw. Schalter unter
   * Profil → Hilfe. Standard aus, geräte-lokal; wirksam nur zusammen mit `usageAsked` (core/nutzung.ts usageAllowed).
   */
  usageStats: boolean;
  /** Fassung der beantworteten Einwilligungsfrage (CONSENT_VERSION); 0 = nie gefragt. Geräte-lokal */
  usageAsked: number;
  /** Zeitpunkt der letzten Antwort bzw. des letzten Umschaltens im Profil (ms), als Nachweis; 0 = nie. Geräte-lokal */
  usageAskedAt: number;
  /** Ergebnis des Einstufungstests (0 = Grundlagen … 6 = Profi) und wann; null = keiner gemacht (src/core/placement.ts) */
  placement: { theta: number; ts: number } | null;
  // v9 B
  /** Tagesziel in Runden (1–10); `dailyGoalMin` bleibt für alte Clients */
  dailyGoalRounds: number;
  // v9 A
  /** Nach einer richtigen Antwort kurz danach automatisch weiter */
  autoAdvance: boolean;
  // v9 I
  /** Name für „Freund herausfordern“ (höchstens 24 Zeichen) */
  duelName: string;
  // v9 J (synchronisiert)
  /** Liga: aktuelle Stufe 0–15 (Bronze I … Meister), höchste je erreichte und Zeitpunkt der letzten Änderung; null = noch nicht ausgewertet */
  league: { tier: number; peak: number; ts: number } | null;
  /** Orden: höchste je erreichte Stufe (1–3) je Orden-ID */
  badges: Record<string, { tier: 1 | 2 | 3; ts: number }>;
  /** Freigeschaltete Trick-Karten: Aufgabentyp → Zeitpunkt */
  cards: Record<string, number>;
  // v10 (synchronisiert) – Motivation: XP-Konto, Shop, Comeback/Reparatur, Quests (docs/PLAN-v10-motivation.md)
  /**
   * XP-Konto (src/core/xp.ts): earned = aufsummierte XP aus Aufgaben (sinkt nie, auch wenn alte Versuche wegfallen),
   * seen = Aufgaben-XP beim letzten Abgleich, bonus = geschenkte XP (Quests, Truhen, Comeback), spent = ausgegeben.
   */
  xp: XpLedger;
  /** Gekaufte oder gewonnene Dinge (Themes, Rahmen): Artikel-ID → Zeitpunkt */
  purchases: Record<string, number>;
  /** Gewählter Emblem-Rahmen (Artikel-ID, '' = keiner) */
  frame: string;
  /** Zusätzliche Freezes (gekauft oder aus Truhen): Zeitpunkte, ältester zuerst */
  freezesBought: number[];
  /** Reparierte Serientage (YYYY-MM-DD) */
  streakRepairs: string[];
  /** Tage mit gutgeschriebenem Comeback-Bonus (YYYY-MM-DD) */
  comebackDays: string[];
  /** Tagesquests: Tag (YYYY-MM-DD) → gezogene Quests (picks) und gutgeschriebene (done) */
  questLog: Record<string, { picks: string[]; done: string[] }>;
  /** Wochentruhen: Montag der Woche (YYYY-MM-DD) → höchste geöffnete Stufe 1–3 */
  chests: Record<string, number>;
  /** Liga-Wertung bei der letzten Auswertung (−1 = unbekannt) – Grundlage für „+N LP“ */
  lpSeen: number;
  /** Fokus-Spiele: Level und Rekord je Spielart (src/core/focus.ts) */
  focusLevels: FocusProgressMap;
  /** Fokus · Schimpansen-Test: Rekord und Serien (src/core/focus.ts) */
  focusChimp: ChimpStats;
  /** Zuletzt gewählte Einstellungen von Kettenrechnen und Parallel: der Spielstart startet damit mit einem Tipp */
  playSetup: PlaySetup;
  // v16 Gehirn-Workout (docs/PLAN-v16-gehirn-workout.md, synchronisiert)
  /** Level und Rekord der Rechenspiele mit Leiter (src/core/sprint.ts) */
  gameLevels: GameProgressMap;
  /** Ziel „Case Interview“: das Workout übt im Rechenspiel eine Case-Kategorie */
  caseGoal: boolean;
  // v18 Schwerpunkt (docs/PLAN-v18-schwerpunkt.md, synchronisiert: neuester Zeitpunkt gewinnt)
  /** Gewählter Schwerpunkt (src/core/emphasis.ts); null = noch nie gewählt (dann gilt der abgeleitete) */
  emphasis: EmphasisChoice | null;
}

/** v18 Schwerpunkt: einfach rechnen (Training), Rechenspiele oder Gehirnjogging (src/core/emphasis.ts) */
export type Emphasis = 'training' | 'math' | 'brain';
/** Gewählter Schwerpunkt und wann (ms) */
export interface EmphasisChoice { mode: Emphasis; ts: number }

/** Gemerkte Einstellungen der Spielmodi (Werte wie in den Segmenten von src/views/chain.ts und parallel/launch.ts) */
export interface PlaySetup {
  chain: { level: Level; stepMs: 800 | 1200 | 1800 };
  parallel: { level: Level; intervalMs: 3000 | 4000 | 5000; durationMs: 45000 | 60000 | 90000 };
}

/** XP-Konto (v10, src/core/xp.ts) */
export interface XpLedger { earned: number; seen: number; bonus: number; spent: number }

export interface ReviewItem { box: number; dueAt: number; lastTs: number }
export type Reviews = Record<SubtypeId, ReviewItem>;

/** dayKey 'YYYY-MM-DD' (lokale Zeit) → aktive Millisekunden */
export type Activity = Record<string, number>;

export interface DailyResult { n: number; correct: number; points: number; timeMs: number; ts: number }

export interface State {
  version: 2;
  attempts: Attempt[];
  sessions: Session[];
  settings: Settings;
  reviews: Reviews;
  activity: Activity;
  dailyResults: Record<string, DailyResult>;
  /** Level → beste Trefferzahl in Folge */
  chainBest: Partial<Record<Level, number>>;
  /** Paralleles Kettenrechnen: adaptive Startzahl & Bestwerte */
  parallel: ParallelStats;
}

// ---------- Fortschritt ----------
export interface StreakInfo { current: number; best: number; todayMs: number; goalMs: number; todayDone: boolean }
export interface HeatCell { date: string; ms: number; level: 0 | 1 | 2 | 3 | 4; /** v9 B: Runden an dem Tag */ rounds?: number }
export interface DailyPoint { date: string; n: number; accuracy: number | null; speed: number | null }
export interface ApmPoint { date: string; perMinute: number | null; accuracy: number | null }
export interface XpInfo { xp: number; level: number; into: number; needed: number }
export interface Recommendation {
  kind: 'review' | 'weak' | 'new' | 'mixed';
  mode: Mode;
  subtype: SubtypeId | null;
  title: string;
  reason: string;
}
export interface PersonalBest { mode: Mode; avgMs: number; points: number; ts: number }

// ---------- Lernen ----------
export interface Method { idea: string; steps: string[]; trick: string; pitfalls: string[] }

// ---------- Kettenrechnen ----------
export type ChainOp = '+' | '−' | '×' | '÷';
export interface ChainTask { start: number; steps: Array<{ op: ChainOp; value: number }>; result: number }

// ---------- Fokus-Spiele: Zahlen in Reihenfolge finden (src/core/focus.ts) ----------
/** 'grid' = feste Tafel (Schulte-Tabelle), 'rings' = drehende Ringe, 'fly' = frei schwebende Zahlen */
/** Fokus-Spielarten mit Level-Leiter (je 20 Level, passt sich nach jeder Runde an) */
export type FocusLadderGame = 'grid' | 'rings' | 'fly' | 'vanish';
/** Alle Fokus-Spielarten; der Schimpansen-Test steigert sich innerhalb einer Serie selbst */
export type FocusGame = FocusLadderGame | 'chimp';
/**
 * level = aktuelles Level (passt sich an, 1–20), top = höchstes geschafftes Level (0 = keins), rounds = Runden;
 * best = Rekord-Länge der Spannen-Spiele (v17: Zahlen merken, Leuchtfolge, Muster merken), sonst nicht gesetzt.
 */
export interface FocusProgress { level: number; top: number; rounds: number; best?: number }
export type FocusProgressMap = Partial<Record<FocusLadderGame, FocusProgress>>;
/** v16: Rechenspiele mit Level-Leiter (Ketten, Schätzen, Parallel folgen, docs/PLAN-v16-gehirn-workout.md §6 G2) */
export type MathLadderGame = 'sprint';
/**
 * v16 B2: Denkspiele der Bereiche Logik (Zahlenfolgen, Waage), Sprache (Wortsalat, Gegenteil) und Reaktion
 * (Pfeile, Los/Stopp) – je 60 s mit Level-Leiter wie der Sprint (src/core/drill.ts).
 */
export type DrillGame = 'sequence' | 'balance' | 'anagram' | 'opposite' | 'flanker' | 'gonogo'
  // v17 (docs/PLAN-v17-gedaechtnis-mix-rechnen.md): Gedächtnis – Zahlen merken, Leuchtfolge, Muster merken (Spannen), Schon gesehen?
  | 'digits' | 'lights' | 'pattern' | 'seen'
  // v17: Rechnen – Kette und Schätzen mit Leiter, Stimmt das?, Was ist größer?, Zahlenziel
  | 'chain' | 'estimate' | 'verify' | 'compare' | 'target';
export type GameProgressMap = Partial<Record<MathLadderGame | DrillGame, FocusProgress>>;
/** Schimpansen-Test: meiste Zahlen in einem geschafften Versuch, gespielte Serien */
export interface ChimpStats { best: number; rounds: number }

// ---------- Paralleles Kettenrechnen (Multi-Chain Working Memory) ----------
export interface ParallelChain {
  id: string;            // 'A' | 'B' | 'C' | 'D'
  currentTotal: number;  // wird während des Streams NICHT angezeigt
  history: string[];     // Labels der Schritte in Reihenfolge, z. B. ['Start 12', '+ 7', '× 2']
}
export type ParallelPhase = 'setup' | 'stream' | 'input' | 'result';
export interface ParallelConfig {
  level: Level;              // L1: + −  · L2: + − ×  · L3: + − × ÷
  intervalMs: number;        // Abstand zwischen Rechen-Events (z. B. 4000)
  durationMs: number;        // Gesamtzeit des Streams (z. B. 45000)
  startChains: 2 | 3 | 4;
  maxChains: 2 | 3 | 4;      // Obergrenze (Standard 4)
  stepsPerChain: number;     // Stream endet, wenn jede Kette so viele Schritte hat (Standard 10)
  addChainEvery: number;     // nach so vielen Events kommt eine Kette dazu (Dynamic Scaling, Standard 5)
}
export interface ParallelEvent {
  chainId: string;
  op: ChainOp;
  value: number;
  label: string;             // '+ 7', '× 2'
  at: number;                // ms seit Stream-Start
}
export interface ParallelState {
  phase: ParallelPhase;
  config: ParallelConfig;
  chains: ParallelChain[];
  elapsedMs: number;
  remainingMs: number;
  nextEventAt: number;       // ms seit Stream-Start
  eventCount: number;
  lastEvent: ParallelEvent | null;
  inputIndex: number;        // welche Kette gerade eingegeben wird
  answers: Array<number | null>;
}
export interface ParallelChainResult { id: string; expected: number; given: number | null; correct: boolean; history: string[]; totals: number[] }
export interface ParallelResult { chains: ParallelChainResult[]; correct: number; total: number; allCorrect: boolean; points: number }
export interface ParallelStats { nextStart: 2 | 3 | 4; bestChains: number; bestCorrectStreak: number; rounds: number }

// ---------- KI ----------
export type AiResult = { ok: true; text: string } | { ok: false; error: string; message: string };
export type AiInline = { text: string; bold: boolean; italic: boolean };
export type AiBlock = { type: 'p'; parts: AiInline[] } | { type: 'ol' | 'ul'; items: AiInline[][] };

// ---------- Persistenz v3 (lokal, vorbereitet für Cloud-Sync) ----------
// Sync-Verträge liegen im Paket offline-sync (docs/PLAN-data.md §6); hier nur re-exportiert.
export type {
  SyncMeta, ChangeRecord, SyncState, StorageAdapter, PersistentAdapter, SyncRecord, RemoteDoc, PullPage,
  SyncErrorKind, RemoteSyncProvider, SyncPhase, SyncStatus,
} from 'offline-sync';
import type { SyncMeta, SyncState } from 'offline-sync';

export interface UserProfile extends SyncMeta {
  displayName: string | null;
  /** gesetzt, sobald ein Cloud-Account verknüpft ist */
  cloudUserId: string | null;
  schemaVersion: 3;
}

export interface AppSettings extends Settings { updatedAt: number }

/** Ein Versuch (Aufgabe) – synchronisierbar */
export interface GameResult extends Attempt, SyncMeta {}

/** Eine Runde – synchronisierbar */
export interface SessionStats extends Session, SyncMeta {}

export type SyncCollection = 'results' | 'sessions';
export type SyncDocument = 'profile' | 'settings' | 'reviews' | 'activity' | 'dailyResults' | 'chainBest' | 'parallel';

// ---------- Data-Layer & Cloud-Sync (v10, docs/PLAN-data.md) ----------
export type SyncTarget = SyncCollection | SyncDocument;

/** Fassade, über die die App ausschließlich mit Daten spricht. Implementierung: src/data/storage.ts. */
export interface IGameRepository {
  getProfile(): UserProfile;
  updateProfile(patch: Partial<Pick<UserProfile, 'displayName' | 'cloudUserId'>>): UserProfile;
  getSyncState(): SyncState;
  load(): State;
  save(state: State): void;
  getAttempts(): GameResult[];
  getSessions(): SessionStats[];
  addAttempt(attempt: Attempt): void;
  addSession(session: Session): void;
  getSettings(): Settings;
  setSettings(partial: Partial<Settings>): Settings;
  getReviews(): Reviews;
  setReviews(reviews: Reviews): Reviews;
  getActivity(): Activity;
  addActivityMs(ms: number, ts?: number): number;
  getDailyResults(): Record<string, DailyResult>;
  setDailyResult(dateKey: string, result: DailyResult): Record<string, DailyResult>;
  getChainBest(): Partial<Record<Level, number>>;
  setChainBest(level: Level, value: number): Partial<Record<Level, number>>;
  getParallelStats(): ParallelStats;
  setParallelStats(stats: ParallelStats): ParallelStats;
  resetAll(): void;
  exportJSON(): string;
  /** local = eigene Schreibzugriffe, remote = per Sync angewendet, external = anderer Tab */
  onChange(cb: (source: 'local' | 'remote' | 'external') => void): () => void;
}

// ---------- Versionen & Release Notes (v8) ----------
export type LangCode = 'de' | 'en';
export interface ReleaseNote { de: string; en: string }
export interface Release {
  version: string;          // SemVer MAJOR.MINOR.PATCH
  date: string;             // YYYY-MM-DD
  title: ReleaseNote;
  highlights: ReleaseNote[];
  /** Kurzer Rundgang zu den neuen Funktionen („Zeig’s mir“ im Neuigkeiten-Fenster) */
  tour?: import('./core/tour.ts').TourId;
  /** Große Version: „Was ist neu?“ öffnet sich nach dem Update von selbst. Ohne: nur ein Punkt am Profil (v14, core/whats-new.ts) */
  highlight?: true;
  /** Letzte Version, die im App Store erschienen ist, falls dazwischen Versionen nie dort ankamen: „Neu in dieser
   *  Version“ (scripts/store-metadata.ts) fasst dann alle Versionen danach zusammen */
  storeSince?: string;
  /** false: fehlt in dieser Zusammenfassung (nur Store- oder Technikänderungen); „Was ist neu?“ zeigt die Version weiter */
  storeNotes?: false;
}
/** Produktion (mental-math.elias-steffen.de, App Store) oder Vorschau (Pull Requests, develop) */
export type BuildChannel = 'production' | 'preview';
export interface BuildInfo { version: string; build: string; date: string; channel: BuildChannel }
