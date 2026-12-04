// Erinnerung nach der ersten Runde anbieten (v13 E, DOM-frei): Uhrzeit-Vorschlag aus dem Beginn der Runde.
// Wer um 7:40 in der Bahn übt, soll morgen um 7:45 erinnert werden, nicht um 18 Uhr. Nachts gilt die übliche Zeit.
import { DEFAULT_REMINDER_PREFS, type ReminderPrefs } from './reminders.ts';

/** Früheste vorgeschlagene Uhrzeit (07:00) */
export const SUGGEST_FROM = 7 * 60;
/** Späteste vorgeschlagene Uhrzeit (21:30) */
export const SUGGEST_UNTIL = 21 * 60 + 30;
/** Raster des Vorschlags in Minuten */
export const SUGGEST_STEP = 15;

/** Minuten nach Mitternacht → Vorschlag: auf 15 min gerundet; vor 07:00 oder nach 21:30 → 18:00 (DEFAULT_REMINDER_PREFS.dailyAt).
 *  Die Grenzen gelten für die Uhrzeit selbst, nicht für die gerundete (6:59 → 18:00, 21:31 → 18:00). */
export function suggestReminderTime(minutesOfDay: number): number {
  if (!Number.isFinite(minutesOfDay)) return DEFAULT_REMINDER_PREFS.dailyAt;
  const m = Math.floor(minutesOfDay);
  if (m < SUGGEST_FROM || m > SUGGEST_UNTIL) return DEFAULT_REMINDER_PREFS.dailyAt;
  return Math.round(m / SUGGEST_STEP) * SUGGEST_STEP;
}

/** Zeitpunkt (ms) → Minuten nach Mitternacht in der Zeitzone des Geräts; NaN bei ungültigem Zeitpunkt. */
export function localMinutesOfDay(ms: number): number {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
}

/** Uhrzeit für den Text der Karte in der UI-Sprache: de „7:45“, en „7:45 AM“. */
export function clockLabel(minutes: number, localeTag: string): string {
  const safe = Number.isFinite(minutes) ? Math.floor(minutes) : DEFAULT_REMINDER_PREFS.dailyAt;
  const m = ((safe % 1440) + 1440) % 1440;
  return new Intl.DateTimeFormat(localeTag, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
    .format(Date.UTC(2026, 0, 1, Math.floor(m / 60), m % 60));
}

/* ---------- Ablauf nach dem Tipp auf „Erinnere mich“ ---------- */

/** Ergebnis von enablePush() (wie platform/reminders.ts, hier ohne Plattform-Import) */
export type EnableOutcome = 'ok' | 'denied' | 'unsupported' | 'unavailable' | 'error';

/** Was die Karte danach zeigt und ob das Angebot erledigt ist (sonst nur gezählt: später noch einmal). */
export function enableOutcome(r: EnableOutcome): { view: 'ok' | 'denied' | 'failed'; done: boolean } {
  if (r === 'ok') return { view: 'ok', done: true };
  if (r === 'denied') return { view: 'denied', done: true }; // abgelehnt bzw. Dialog weggeklickt: nicht noch einmal fragen
  return { view: 'failed', done: false };
}

export interface AcceptDeps {
  enablePush(): Promise<EnableOutcome>;
  getPushPrefs(): ReminderPrefs;
  setPushPrefs(prefs: ReminderPrefs): void;
  /** Angebot erledigt (markNudgeDone('reminder')) */
  markDone(): void;
}

/** Erinnerung einschalten: zuerst die Erlaubnis (Systemdialog, iOS verlangt die Geste), **danach** die Uhrzeit.
 *  Die Reihenfolge ist wichtig: Auf der Website speichert setPushPrefs nichts, solange es kein Abo gibt; nach dem Abo
 *  meldet es die Uhrzeit dem Server, in der App plant es neu. `dailyAt` wird erst nach dem Dialog gelesen. */
export async function acceptReminder(dailyAt: () => number, d: AcceptDeps): Promise<EnableOutcome> {
  let r: EnableOutcome;
  try { r = await d.enablePush(); } catch { r = 'error'; }
  if (r === 'ok') d.setPushPrefs({ ...d.getPushPrefs(), daily: true, dailyAt: dailyAt() });
  if (enableOutcome(r).done) d.markDone();
  return r;
}
