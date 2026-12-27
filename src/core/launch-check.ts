// Ladebildschirm beim Öffnen der App (docs/PLAN-ladebildschirm.md) ohne DOM (testbar): ob eine Rückkehr prüft, was
// die Prüfung entscheidet (öffnen, ein fertiges Update anwenden, laden und anwenden, nach dem App Store fragen) und in
// welchem Zeitplan. Updates werden nur noch hier geprüft. Verdrahtung mit Plattform, Ladebildschirm und Einstellungen:
// src/features/launch.ts.

/** Logo und Name erst nach dieser Zeit: Schnelle Starts sehen aus wie der Startbildschirm von iOS (nur die Farbe). */
export const LOGO_DELAY_MS = 400;
/** Frist der Prüfung (Netz, Manifest bzw. sw.js, App Store): Danach öffnet die App, das nächste Öffnen prüft neu. */
export const CHECK_BUDGET_MS = 1_500;
/** So lange läuft ein Download, bevor „Überspringen“ erscheint. */
export const SKIP_AFTER_MS = 6_000;
/** Eine Rückkehr in die App prüft erst nach so langer Pause im Hintergrund (kurze Wechsel lösen nichts aus). */
export const RESUME_CHECK_AFTER_MS = 30 * 60_000;
/** Die vor einem Neustart gemerkte Route gilt so lange. */
export const ROUTE_MAX_AGE_MS = 60_000;

/* ---------- Laufende Runde ---------- */

/** Routen einer laufenden Runde: kein Neustart, keine Prüfung bei Rückkehr. */
export const ROUND_ROUTES: readonly string[] = [
  'train', 'parallel', 'chain', 'custom', 'fokus', 'workout', 'sprint', 'spiel', 'einstufung', 'challenge',
];

const ROUND_RE = new RegExp(`^#/(?:(?:${ROUND_ROUTES.join('|')})(?:[/?]|$)|case/[^/?]+|rennen/[^/?]+/live(?:[/?]|$))`);

/** Läuft gerade eine Runde? (Training, Spiele, Workout, Einstufung, Challenge, Mini-Case, Live-Rennen) */
export function isRoundRunning(hash: string): boolean {
  return ROUND_RE.test(hash);
}

/* ---------- Rückkehr ---------- */

export interface ResumeState {
  /** Zeitpunkt, an dem die App in den Hintergrund ging; null: nie */
  hiddenAt: number | null;
  now: number;
  hash: string;
  /** Dialog oder Sheet offen */
  dialogOpen: boolean;
  /** Ein Textfeld hat den Fokus */
  typing: boolean;
}

/** Prüft diese Rückkehr? Nur nach langer Pause und nie mitten in einer Runde, einem Dialog oder einer Eingabe. */
export function resumeCheckDue(s: ResumeState): boolean {
  if (s.hiddenAt === null || s.dialogOpen || s.typing || isRoundRunning(s.hash)) return false;
  // Zurückgestellte Uhr: Die Pause ist unbekannt, also prüfen
  return s.now < s.hiddenAt || s.now - s.hiddenAt >= RESUME_CHECK_AFTER_MS;
}

/* ---------- Route über den Neustart mitnehmen ---------- */

/** Gespeicherte Form der Route vor einem Neustart (sessionStorage). */
export function routeRecord(hash: string, now: number): string {
  return JSON.stringify({ hash, at: now });
}

/** Route nach dem Neustart: nur eine App-Route (#/…), höchstens ROUTE_MAX_AGE_MS alt; sonst null. */
export function routeToRestore(raw: string | null, now: number): string | null {
  if (!raw) return null;
  let o: unknown;
  try { o = JSON.parse(raw); } catch { return null; }
  if (typeof o !== 'object' || o === null) return null;
  const { hash, at } = o as { hash?: unknown; at?: unknown };
  if (typeof hash !== 'string' || !/^#\/[^\s]*$/.test(hash) || hash.length > 500) return null;
  if (typeof at !== 'number' || !Number.isFinite(at) || at > now || now - at > ROUTE_MAX_AGE_MS) return null;
  return hash;
}

/* ---------- Fortschritt ---------- */

/** Fortschritt in ganzen Prozent (0–100); ohne Dateien 0. */
export function progressPercent(done: number, total: number): number {
  if (!(total > 0) || !(done > 0)) return 0;
  return Math.min(100, Math.floor((done / total) * 100));
}

/* ---------- Prüfung ---------- */

/** Ein gefundenes Update, das sich laden lässt. */
export interface UpdateOffer {
  /** Version des Updates; null, wenn die Plattform sie vorab nicht kennt (Website) */
  version: string | null;
  /**
   * Lädt das Update und merkt es als bereit vor; wirft bei einem Fehler. Läuft nach „Überspringen“ weiter, das Update
   * gilt dann beim nächsten Öffnen.
   */
  download(onProgress: (done: number, total: number) => void): Promise<void>;
}

/** Ergebnis der Netzprüfung: nichts, ein Update zum Laden oder etwas, das ohne Download anzuwenden ist (Not-Aus reset). */
export type Probe = { kind: 'none' } | { kind: 'offer'; offer: UpdateOffer } | { kind: 'staged' };

export interface LaunchUi {
  /** Ladebildschirm sichtbar machen (beim Start ist er schon da, bei einer Rückkehr blendet er ein). */
  show(): void;
  loading(version: string | null): void;
  progress(done: number, total: number): void;
  /** „Überspringen“ anbieten */
  offerSkip(onSkip: () => void): void;
  /** Neustart in die neue Version läuft */
  applying(): void;
  /** Neue Version im App Store: true = „Aktualisieren“, false = „Später“ */
  askStore(version: string): Promise<boolean>;
}

export interface LaunchDeps {
  /** Ohne Prüfung öffnen: erster Start nach einem Live-Update, Screenshot-Tests, Store-Video */
  skip: boolean;
  /** false nur, wenn das Gerät sicher offline ist (navigator.onLine) */
  online(): boolean;
  /** Liegt ein Update fertig bereit (ohne Netz)? */
  staged(): Promise<boolean>;
  /** Netzprüfung; wirft nie absichtlich (ein Fehler gilt als „nichts“). */
  probe(): Promise<Probe>;
  /** App-Store-Version, nach der jetzt gefragt werden soll (neuer, noch nicht gefragt), sonst null. Nur iOS. */
  storeQuestion(): Promise<string | null>;
  /** Fertiges Update anwenden; true = die App startet gleich neu (dann nichts mehr zeichnen). */
  apply(): Promise<boolean>;
  openStore(): void;
  /** Gilt das Ergebnis noch? (Rückkehr: keine Runde begonnen, App noch im Vordergrund) */
  valid(): boolean;
  ui: LaunchUi;
  wait(ms: number): Promise<void>;
}

/**
 * Wie das Öffnen ausging (für die Nutzungsstatistik): skip (ohne Prüfung), offline, none (nichts Neues), timeout
 * (Frist abgelaufen), updated (Neustart in die neue Version), skipped (Download übersprungen), failed (Download
 * fehlgeschlagen), store (nach dem App Store gefragt).
 */
export type LaunchOutcome = 'skip' | 'offline' | 'none' | 'timeout' | 'updated' | 'skipped' | 'failed' | 'store';

const TIMEOUT: unique symbol = Symbol('timeout');
type Timeout = typeof TIMEOUT;

/** Ergebnis von p oder TIMEOUT nach ms; ein Fehler in p wird zu fallback. */
function within<T>(p: Promise<T>, ms: number, wait: (ms: number) => Promise<void>, fallback: T): Promise<T | Timeout> {
  const timeout = wait(ms).then((): Timeout => TIMEOUT);
  return Promise.race<T | Timeout>([p.catch(() => fallback), timeout]);
}

/** Anwenden und neu starten; liefert 'updated', wenn die App neu startet, sonst null (weiter öffnen). */
async function applyNow(deps: LaunchDeps): Promise<'updated' | null> {
  deps.ui.applying();
  return (await deps.apply().catch(() => false)) ? 'updated' : null;
}

/**
 * Prüfung beim Öffnen. Reihenfolge (docs/PLAN-ladebildschirm.md §3): ohne Prüfung → fertiges Update anwenden → offline
 * → Update laden und anwenden → App-Store-Frage → öffnen. Kein Schritt wartet länger als die Frist, außer einem
 * Download (mit „Überspringen“) und der Frage.
 */
export async function runLaunch(deps: LaunchDeps): Promise<LaunchOutcome> {
  if (deps.skip) return 'skip';
  if (await deps.staged().catch(() => false)) {
    deps.ui.show();
    const applied = await applyNow(deps);
    if (applied) return applied;
  }
  if (!deps.online()) return 'offline';

  const none: Probe = { kind: 'none' };
  const [probe, store] = await Promise.all([
    within(deps.probe(), CHECK_BUDGET_MS, deps.wait, none),
    within(deps.storeQuestion(), CHECK_BUDGET_MS, deps.wait, null),
  ]);
  if (!deps.valid()) return 'none';

  if (probe !== TIMEOUT && probe.kind === 'staged') {
    deps.ui.show();
    const applied = await applyNow(deps);
    if (applied) return applied;
  }
  if (probe !== TIMEOUT && probe.kind === 'offer') {
    const { offer } = probe;
    deps.ui.show();
    deps.ui.loading(offer.version);
    let skip: (() => void) | null = null;
    const skipped = new Promise<'skipped'>((resolve) => { skip = () => resolve('skipped'); });
    let finished = false;
    const download = offer.download((done, total) => { if (!finished) deps.ui.progress(done, total); })
      .then(() => 'done' as const, () => 'failed' as const);
    void deps.wait(SKIP_AFTER_MS).then(() => { if (!finished) deps.ui.offerSkip(() => skip?.()); });
    const result = await Promise.race([download, skipped]);
    finished = true;
    if (result !== 'done') return result;
    const applied = await applyNow(deps);
    return applied ?? 'none';
  }

  if (store !== TIMEOUT && store !== null) {
    deps.ui.show();
    if (await deps.ui.askStore(store)) deps.openStore();
    return 'store';
  }
  return probe === TIMEOUT ? 'timeout' : 'none';
}
