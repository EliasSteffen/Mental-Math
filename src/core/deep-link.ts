// Einladungslinks (v13 F, DOM-frei): Welche Adressen sind Einladungen (Duell, Gruppen-Beitritt, Challenge, Gruppen-Rennen),
// auf welchen Seiten darf die aufgeschobene Begrüßung erscheinen, und welche Universal Links öffnet die iOS-App.
// Ein Link ist untrusted Eingabe: nur eigene Hosts, nur die Wurzel „/“, nur Einladungs-Routen – sonst null.
// Die Zerlegung des Hashs folgt parseRoute() in src/router.ts, damit „Einladung“ genau die Seite meint, die dann erscheint.
import { DUEL_MAX_LEN } from './duel-link.ts';
import { isChallengeId, normalizeGroupCode } from './challenge.ts';
import { isRaceId } from './race-api.ts';
import { shouldOfferApp, type AppOfferState } from './app-offer.ts';

/** Hosts, deren Links die App öffnen darf (Produktion; die Vorschau teilt Links aus Beta-Builds der App). */
export const APP_LINK_HOSTS: readonly string[] = ['mental-math.elias-steffen.de', 'preview.mental-math.elias-steffen.de'];
/** Längere Adressen sind keine Einladung (ein Duell-Payload hat höchstens DUEL_MAX_LEN Zeichen). */
export const APP_LINK_MAX_LEN = 2048;

/** Hash wie in router.ts zerlegen: „#/a/b?x=1“ → Teile ['a', 'b'] und Query „x=1“. */
function splitHash(hash: string): { parts: string[]; query: URLSearchParams; queryPart: string } {
  const raw = hash.replace(/^#?\/?/, '');
  const [pathPart = '', queryPart = ''] = raw.split('?');
  return { parts: pathPart.split('/').filter(Boolean), query: new URLSearchParams(queryPart), queryPart };
}

const DUEL_PAYLOAD_RE = new RegExp(`^[A-Za-z0-9_-]{1,${DUEL_MAX_LEN}}$`);

/** Einladungs- und Herausforderungs-Links: Duell, Gruppen-Beitritt, Challenge, Gruppen-Rennen (auch Live-Lobby). */
export function isInviteRoute(hash: string): boolean {
  if (typeof hash !== 'string' || hash.length > APP_LINK_MAX_LEN) return false;
  const { parts, query } = splitHash(hash);
  const [p0, p1, p2] = parts;
  switch (p0) {
    case 'duell': return parts.length === 1 && DUEL_PAYLOAD_RE.test(query.get('d') ?? ''); // '#/duell?d=…'
    case 'wettbewerbe': return parts.length === 1 && normalizeGroupCode(query.get('join')) !== null; // '#/wettbewerbe?join=…'
    case 'challenge': return parts.length === 2 && isChallengeId(p1); // '#/challenge/<id>' (auch mit ?from=…)
    case 'rennen': return isRaceId(p1) && (parts.length === 2 || (parts.length === 3 && p2 === 'live')); // '#/rennen/<id>[/live]'
    default: return false;
  }
}

/** Tab-Startseiten (ohne Query), auf denen eine aufgeschobene Begrüßung erscheinen darf. */
export function isTabStart(hash: string): boolean {
  if (typeof hash !== 'string') return false;
  const { parts, queryPart } = splitHash(hash);
  if (queryPart !== '') return false;
  if (parts.length === 0) return true; // '#/', ''
  return parts.length === 1 && (parts[0] === 'lernen' || parts[0] === 'erfolge' || parts[0] === 'wettbewerbe');
}

/**
 * Universal Link der iOS-App → Hash-Route der Einladung, sonst null. Nur https, eigener Host ohne Port und Zugangsdaten,
 * Pfad „/“ (wie die AASA-Datei, scripts/copy-static.ts) und ein Hash, den isInviteRoute zulässt. Die Query vor dem
 * Hash (etwa Zusätze eines Messengers) bleibt unbeachtet.
 */
export function appLinkRoute(url: unknown): string | null {
  if (typeof url !== 'string' || url.length === 0 || url.length > APP_LINK_MAX_LEN) return null;
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'https:' || u.username !== '' || u.password !== '' || u.port !== '') return null;
  if (!APP_LINK_HOSTS.includes(u.hostname) || u.pathname !== '/') return null;
  return isInviteRoute(u.hash) ? u.hash : null;
}

/* ---------- Aufgeschobene Begrüßung ---------- */

export interface DeferredWelcomeInput {
  /** Die Begrüßung wurde inzwischen gewählt (z. B. per Sync von einem anderen Gerät) */
  onboardingDone: boolean;
  /** Eine Tab-Startseite steht (isTabStart, keine Fehlerkarte) */
  tabStart: boolean;
  /** Dialog, Sheet, Toast oder Hinweis liegt darüber */
  overlay: boolean;
  /** Der Rundgang läuft (Demo-Daten) */
  tourRunning: boolean;
}

/**
 * Was mit der aufgeschobenen Begrüßung jetzt geschieht: 'show' zeigen, 'retry' kurz darauf erneut prüfen (etwas liegt
 * darüber), 'wait' beim nächsten Zeichnen einer Seite, 'drop' gar nicht mehr.
 */
export function deferredWelcomeStep(i: DeferredWelcomeInput): 'show' | 'retry' | 'wait' | 'drop' {
  if (i.onboardingDone) return 'drop';
  if (!i.tabStart) return 'wait';
  return i.overlay || i.tourRunning ? 'retry' : 'show';
}

export interface WelcomeOrOfferInput {
  /** Website auf iPhone/iPad (nicht die App) */
  appleWeb: boolean;
  /** Merker des App-Angebots (core/app-offer.ts) */
  state: AppOfferState;
  /** Beginn dieses Starts (ms) */
  launchedAt: number;
  now: number;
  /** Abgeschlossene Runden */
  rounds: number;
}

/**
 * Website auf iPhone/iPad: Statt der aufgeschobenen Begrüßung kommt das App-Angebot (die App bringt ihre eigene
 * Einführung mit) – wenn es in diesem Start schon kam oder jetzt fällig ist. Sonst doch die Begrüßung.
 */
export function appOfferReplacesWelcome(i: WelcomeOrOfferInput): boolean {
  if (!i.appleWeb) return false;
  if (i.state.lastAt >= i.launchedAt) return true;
  return shouldOfferApp({
    state: i.state, now: i.now, native: false, apple: true, firstRun: false, tabStart: true, rounds: i.rounds, dialogOpen: false, tourRunning: false,
  });
}
