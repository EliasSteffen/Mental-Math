// „Was ist neu?“ nach einem Update (v14 Abschluss P2, docs/PLAN-v14-abschluss.md §4), DOM-frei: Das Fenster öffnet sich
// nur bei großen Versionen von selbst. Bei kleinen zeigt ein Punkt am Profil die Neuigkeit, bis „Was ist neu?“ gelesen ist.
import type { Release } from '../types.ts';

/** Groß: ausdrücklich markiert (`highlight`) oder mit eigenem Rundgang zu den neuen Funktionen (`tour`). */
export const isHighlight = (r: Pick<Release, 'highlight' | 'tour'>): boolean => r.highlight === true || r.tour !== undefined;

/**
 * - `none`: Diese Version ist schon gesehen.
 * - `remember`: neues Gerät ohne Versuche oder nichts Neues seit `seen` → Version still merken.
 * - `modal`: Unter den neuen Versionen ist eine große → Fenster, danach gemerkt.
 * - `dot`: nur kleine Versionen → nichts merken, Punkt am Profil bis zum Lesen.
 */
export type WhatsNewAction = 'none' | 'remember' | 'modal' | 'dot';

export interface WhatsNewInput {
  /** Zuletzt gesehene Version (Einstellungen `lastSeenVersion`; '' = nie) */
  seen: string;
  /** Laufende Version */
  current: string;
  /** Anzahl gespeicherter Versuche: ohne sie gibt es nichts „Neues“ zu erzählen */
  attempts: number;
  /** Versionen nach `seen` (releasesSince) */
  since: ReadonlyArray<Pick<Release, 'highlight' | 'tour'>>;
}

export function whatsNewAction(i: WhatsNewInput): WhatsNewAction {
  if (i.seen === i.current) return 'none';
  if ((i.seen === '' && i.attempts === 0) || i.since.length === 0) return 'remember';
  return i.since.some(isHighlight) ? 'modal' : 'dot';
}
