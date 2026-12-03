// Platz für einen Hinweis unter dem Ergebnis (v13): Erinnerung (E), Konto (K), Herausfordern (F).
// Die Regeln stehen DOM-frei in core/nudge.ts; hier kommen Speicher und Plattform dazu, die Pakete melden ihre Karte an.
import { eligibleNudges, readOffer, recordShown, writeOffer, type NudgeInput, type NudgeKind, type NudgeRound } from '../core/nudge.ts';
import { getSessions, isDemoData } from '../data/storage.ts';
import { passkeysAvailable } from '../platform/index.ts';
import { isPushEnabled, notificationPermission, pushConfig, pushSupport } from '../platform/reminders.ts';
import type { NudgeCard } from '../ui/nudge.ts';
import { accountEnabled, getAccountState } from './account.ts';

export type { NudgeKind, NudgeRound } from '../core/nudge.ts';
export type NudgeBuilder = (round: NudgeRound) => NudgeCard | null;

const builders = new Map<NudgeKind, NudgeBuilder>();
/** Push auf dem Server eingerichtet? null = noch nicht geladen (dann gilt „nicht verfügbar“, eben beim nächsten Mal) */
let pushReady: boolean | null = null;

/** Pakete melden ihre Karte an (einmal beim Start, vor warmNudges). */
export function registerNudge(kind: NudgeKind, build: NudgeBuilder): void {
  builders.set(kind, build);
}

/** Beim Start: Erinnerungs-Konfiguration vorladen, damit resultNudge synchron entscheiden kann.
 *  Nur wenn die Erinnerungs-Karte überhaupt in Frage kommt (sonst keine Anfrage an den Server). */
export function warmNudges(): void {
  if (!builders.has('reminder') || pushSupport() !== 'ok' || isPushEnabled()) return;
  if (notificationPermission() === 'denied' || readOffer('reminder').done) return;
  void pushConfig().then((c) => { pushReady = c.enabled; }, () => undefined);
}

/** `unsaved`: die Runde steht nicht in den Sessions (Einstufungstest) – sie zählt hier trotzdem als gespielte Runde */
function nudgeInput(round: NudgeRound, now: number, unsaved: boolean): NudgeInput {
  const sessions = getSessions();
  return {
    now,
    round,
    sessions: unsaved ? [...sessions, { ts: round.startedAt, n: round.n }] : sessions,
    demo: isDemoData(),
    reminder: {
      available: pushSupport() === 'ok' && pushReady === true,
      enabled: isPushEnabled(),
      denied: notificationPermission() === 'denied',
      state: readOffer('reminder'),
    },
    account: {
      available: accountEnabled() && getAccountState().status === 'signed-out' && passkeysAvailable(),
      state: readOffer('account'),
    },
    duel: { state: readOffer('duel') },
  };
}

/** Karte für dieses Ergebnis oder null; merkt die Anzeige (shown + 1, lastAt = jetzt).
 *  Einer pro Ergebnis: liefert die gewählte Karte null, kommt keine andere Art zum Zug.
 *  `o.unsaved`: Runde ohne Session (Einstufungstest – für Neulinge die erste Runde überhaupt). */
export function resultNudge(round: NudgeRound, now = Date.now(), o: { unsaved?: boolean } = {}): HTMLElement | null {
  if (builders.size === 0) return null;
  try {
    // Arten ohne angemeldete Karte (Paket noch nicht da) zählen nicht
    const kind = eligibleNudges(nudgeInput(round, now, o.unsaved === true)).find((k) => builders.has(k));
    const card = kind ? builders.get(kind)?.(round) : null;
    if (!kind || !card) return null;
    writeOffer(kind, recordShown(readOffer(kind), now));
    return card.el;
  } catch {
    return null; // ein Fehler im Hinweis darf das Ergebnis nicht kosten
  }
}

/** Angenommen, abgelehnt oder anderswo erledigt: diese Art nie wieder anbieten. */
export function markNudgeDone(kind: NudgeKind): void {
  writeOffer(kind, { ...readOffer(kind), done: true });
}

/** Nur für Tests: angemeldete Karten vergessen, Push-Konfiguration setzen. */
export function _resetNudgesForTests(o: { pushReady?: boolean | null } = {}): void {
  builders.clear();
  pushReady = o.pushReady ?? null;
}
