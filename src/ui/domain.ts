// Zeichen eines Bereichs (v16, docs/PLAN-v16-gehirn-workout.md §2): abgerundetes Quadrat in der Bereichsfarbe
// (--dom-fill über .dom-<bereich>) mit weißem Symbol. Farbe zeigt nur, wohin etwas gehört; den Namen trägt der Text daneben.
import type { DomainId } from '../core/domains.ts';
import { h, svg } from './dom.ts';

type Shape = [tag: 'path' | 'circle' | 'rect', attrs: Record<string, string | number>];

/** Symbole im 24er-Raster, weiß gezeichnet (Strich bzw. Fläche). */
const SYMBOLS: Readonly<Record<DomainId, readonly Shape[]>> = {
  // Rechenzeichen: + × − =
  rechnen: [
    ['path', { d: 'M7.5 4.5v6M4.5 7.5h6M14.5 5.5l4 4M18.5 5.5l-4 4M4.5 16.5h6M14 15h5M14 18h5' }],
  ],
  // 2 × 2 Felder, eines gefüllt
  gedaechtnis: [
    ['rect', { x: 4.5, y: 4.5, width: 6.5, height: 6.5, rx: 1.5 }],
    ['rect', { x: 13, y: 4.5, width: 6.5, height: 6.5, rx: 1.5, class: 'is-solid' }],
    ['rect', { x: 4.5, y: 13, width: 6.5, height: 6.5, rx: 1.5 }],
    ['rect', { x: 13, y: 13, width: 6.5, height: 6.5, rx: 1.5 }],
  ],
  // Zielscheibe
  fokus: [
    ['circle', { cx: 12, cy: 12, r: 7.5 }],
    ['circle', { cx: 12, cy: 12, r: 3.5 }],
    ['circle', { cx: 12, cy: 12, r: 1, class: 'is-solid' }],
  ],
  // Würfel
  logik: [
    ['rect', { x: 4.5, y: 4.5, width: 15, height: 15, rx: 3 }],
    ['circle', { cx: 9, cy: 9, r: 1.2, class: 'is-solid' }],
    ['circle', { cx: 15, cy: 15, r: 1.2, class: 'is-solid' }],
    ['circle', { cx: 12, cy: 12, r: 1.2, class: 'is-solid' }],
  ],
  // Sprechblase
  sprache: [
    ['path', { d: 'M5 6.5A2 2 0 0 1 7 4.5h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-6l-4 3.5v-3.5A2 2 0 0 1 5 13.5Z' }],
  ],
  // Blitz
  reaktion: [
    ['path', { d: 'M13.5 3.5 6.5 13h5l-1 7.5 7-9.5h-5Z' }],
  ],
};

/** Symbol des Bereichs (dekorativ, aria-hidden). */
export function domainSymbol(d: DomainId, size = 20): SVGSVGElement {
  const root = svg('svg', {
    class: 'dom-symbol', width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false',
  });
  for (const [tag, attrs] of SYMBOLS[d]) root.append(svg(tag, attrs));
  return root;
}

/** Zeichen: Quadrat in Bereichsfarbe mit Symbol; `muted` für Bereiche, die bald kommen. */
export function domainMark(d: DomainId, o: { size?: number; muted?: boolean } = {}): HTMLElement {
  const size = o.size ?? 36;
  const el = h('span', { class: `dom-mark dom-${d}${o.muted ? ' is-muted' : ''}`, 'aria-hidden': 'true' },
    domainSymbol(d, Math.round(size * 0.6)));
  el.style.setProperty('--mark-size', `${size}px`);
  return el;
}
