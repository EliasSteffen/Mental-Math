// Neue Version der iOS-App im App Store, ohne DOM (testbar): wann der App Store gefragt wird und wann der Ladebildschirm
// nach ihr fragt (einmal je Version). features/launch.ts verdrahtet das mit dem Ladebildschirm
// (docs/PLAN-ladebildschirm.md §5.4). Neue Web-Stände kommen per Live-Update bzw. Service Worker.
import { compareVersions } from '../releases.ts';

const HOUR_MS = 3_600_000;
/** Höchstens eine Store-Abfrage je Zeitraum (ms). */
export const STORE_CHECK_INTERVAL_MS = 24 * HOUR_MS;

const VERSION_RE = /^\d+(?:\.\d+){0,2}$/;

/** Store fragen: noch nie oder vor ≥ 24 h (zurückgestellte Uhr zählt auch als fällig). Als gefragt gilt nur eine Antwort. */
export function shouldCheck(now: number, lastCheck: number): boolean {
  return !(lastCheck > 0) || now < lastCheck || now - lastCheck >= STORE_CHECK_INTERVAL_MS;
}

/** Ist die Store-Version neuer als die laufende? Ungültige Angaben: nein. */
export function isNewer(store: string, current: string): boolean {
  return VERSION_RE.test(store) && VERSION_RE.test(current) && compareVersions(store, current) > 0;
}

export interface NotifyInput { store: string; current: string; notifiedVersion: string }

/** Fragen: Store-Version neuer und noch nicht gefragt – einmal je Version (v14, docs/PLAN-v14-abschluss.md §4 P3). */
export function shouldNotify(s: NotifyInput): boolean {
  return isNewer(s.store, s.current) && s.store !== s.notifiedVersion;
}

/** Version aus der Antwort von itunes.apple.com/lookup (Objekt oder JSON-Text, Content-Type text/javascript); sonst null. */
export function storeVersionOf(data: unknown): string | null {
  let d = data;
  if (typeof d === 'string') {
    try { d = JSON.parse(d) as unknown; } catch { return null; }
  }
  const results = (d as { results?: unknown } | null | undefined)?.results;
  if (!Array.isArray(results)) return null;
  const v = (results[0] as { version?: unknown } | null | undefined)?.version;
  return typeof v === 'string' && VERSION_RE.test(v.trim()) ? v.trim() : null;
}
