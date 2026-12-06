// Wischen zwischen den Tabs (v14, DOM-frei): Auf den vier Tab-Startseiten führt ein waagerechter Wisch zum Nachbar-Tab
// – nach links zum nächsten (Heute → Lernen → Fortschritt → Wettkampf), nach rechts zum vorigen. Unterseiten behalten
// den Zurück-Wisch vom linken Rand (core/swipe-back.ts). Die Geste selbst steht in src/ui/tab-swipe.ts.
import type { TabId } from './nav.ts';
import { normalizePath, swipeCommits } from './swipe-back.ts';

/** Reihenfolge der Tab-Leiste */
export const TAB_ORDER: readonly TabId[] = ['today', 'learn', 'progress', 'compete'];

/** Pfad der Tab-Startseiten (wie TAB_HREF in ui/shell.ts, ohne „#/“) */
const START: Readonly<Record<string, TabId>> = { '': 'today', lernen: 'learn', fortschritt: 'progress', wettbewerbe: 'compete' };

/** Tab, dessen Startseite dieser Hash zeigt (Query egal), sonst null – auf Unterseiten wischt man nicht zwischen Tabs. */
export function tabStartOf(hash: string): TabId | null {
  return START[normalizePath(hash)] ?? null;
}

/** Nachbar in Wischrichtung: dx < 0 (nach links) → nächster Tab, dx > 0 → voriger; am Rand null. */
export function neighborTab(tab: TabId, dx: number): TabId | null {
  if (dx === 0) return null;
  const i = TAB_ORDER.indexOf(tab);
  if (i < 0) return null;
  return TAB_ORDER[dx < 0 ? i + 1 : i - 1] ?? null;
}

/** Am Rand (kein Nachbar) folgt die Seite dem Finger nur gedämpft und federt zurück. */
export const RUBBER = 0.2;

/** Verschiebung der Seite beim Ziehen: mit Nachbar 1:1, am Rand gedämpft. */
export function dragOffset(dx: number, hasNeighbor: boolean): number {
  return hasNeighbor ? dx : dx * RUBBER;
}

/** Loslassen: wechseln (Weite oder Schwung in Wischrichtung, wie beim Zurück-Wisch) – nur, wenn es einen Nachbarn gibt. */
export function tabSwipeCommits(dx: number, speed: number, width: number, hasNeighbor: boolean): boolean {
  if (!hasNeighbor || dx === 0) return false;
  const sign = Math.sign(dx);
  return swipeCommits(Math.abs(dx), speed * sign, width);
}
