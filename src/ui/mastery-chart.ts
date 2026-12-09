// Meisterung als Bild (v14 Papier): Säulen (Heute, Ergebnis), Feldstreifen je Abschnitt (Fortschritt) und Legende.
// Jede Kategorie ist eine Säule, jedes Feld ein Aufgabentyp. Farben nur über Theme-Tokens (CSS: .mc-*), daher in allen
// Themes lesbar. Die Säulen sind ein Bild mit Beschriftung; die Streifen sind dekorativ, ihre Zahlen stehen als Text daneben.
import type { MasteryMap, MasterySection } from '../core/mastery-map.ts';
import type { SubtypeId } from '../types.ts';
import { t } from '../i18n/index.ts';
import { h, svg } from './dom.ts';

const COL_W = 16;
const COL_GAP = 6;
const SECTION_GAP = 8;
const CELL_H = 9;
const CELL_GAP = 3;
/** Rand für Ring und Halo des hervorgehobenen Felds */
const PAD = 6;

export interface ColumnsOptions {
  /** Als Nächstes dran (Heute): Feld in Akzentfarbe mit Ring */
  next?: SubtypeId | null;
  /** Neu sichere Felder hervorheben (Ergebnis): Ring und Halo in --good */
  showFresh?: boolean;
}

type CellState = 'solid' | 'open' | 'next' | 'fresh';

function stateOf(cell: { subtype: SubtypeId; solid: boolean; fresh: boolean }, o: ColumnsOptions): CellState {
  if (o.showFresh && cell.fresh) return 'fresh';
  if (cell.solid) return 'solid';
  return o.next && cell.subtype === o.next ? 'next' : 'open';
}

/** Säulen aller Kategorien, nach Abschnitt gruppiert; sichere Felder unten. Ein Bild mit „N von M Aufgabentypen sicher“. */
export function masteryColumns(map: MasteryMap, o: ColumnsOptions = {}): SVGSVGElement {
  const rows = Math.max(1, ...map.sections.flatMap((s) => s.columns.map((c) => c.cells.length)));
  const height = PAD * 2 + rows * (CELL_H + CELL_GAP) - CELL_GAP;
  const parts: SVGElement[] = [];
  let x = PAD;
  map.sections.forEach((s, si) => {
    if (si > 0) x += SECTION_GAP;
    s.columns.forEach((col, ci) => {
      if (ci > 0) x += COL_GAP;
      // Das Feld „als Nächstes“ rückt direkt über die sicheren, damit der nächste Schritt sichtbar oben auf der Säule liegt
      const cells = [...col.cells].sort((a, b) => rank(stateOf(a, o)) - rank(stateOf(b, o)));
      cells.forEach((cell, k) => {
        const y = height - PAD - (k + 1) * (CELL_H + CELL_GAP) + CELL_GAP;
        const state = stateOf(cell, o);
        if (state === 'fresh') {
          parts.push(svg('rect', { class: 'mc-halo', x: x - 6, y: y - 6, width: COL_W + 12, height: CELL_H + 12, rx: 6 }));
        }
        if (state === 'fresh' || state === 'next') {
          parts.push(svg('rect', { class: `mc-ring is-${state}`, x: x - 3, y: y - 3, width: COL_W + 6, height: CELL_H + 6, rx: 4 }));
        }
        parts.push(svg('rect', { class: `mc-cell is-${state}`, x, y, width: COL_W, height: CELL_H, rx: 2 }));
      });
      x += COL_W;
    });
  });
  const width = x + PAD;
  const el = svg('svg', {
    class: 'mc-columns', viewBox: `0 0 ${width} ${height}`, width, height, role: 'img',
    'aria-label': t('fokus.mapAria', { solid: map.solid, total: map.total }),
  });
  el.append(...parts);
  return el;
}

const RANK: Readonly<Record<CellState, number>> = { solid: 0, fresh: 0, next: 1, open: 2 };
const rank = (s: CellState): number => RANK[s];

/** Feldstreifen eines Abschnitts (Fortschritt): ein Kästchen je Typ, Kategorien mit kleinem Abstand; neu sichere umrandet. */
export function masteryStrip(section: MasterySection, o: { next?: SubtypeId | null } = {}): HTMLElement {
  const el = h('span', { class: 'mc-strip', 'aria-hidden': 'true' });
  section.columns.forEach((col, ci) => {
    if (ci > 0) el.append(h('span', { class: 'mc-strip-gap' }));
    for (const cell of col.cells) {
      const state = cell.solid ? 'solid' : o.next && cell.subtype === o.next ? 'next' : 'open';
      el.append(h('span', { class: `mc-box is-${state}${cell.fresh ? ' is-fresh' : ''}` }));
    }
  });
  return el;
}

/** Legende unter den Säulen: sicher · offen · als Nächstes (Heute) bzw. neu sicher (Ergebnis). */
export function masteryLegend(kind: 'next' | 'fresh' | 'none'): HTMLElement {
  const item = (cls: string, label: string): HTMLElement => h('span', { class: 'mc-legend-item' }, h('span', { class: `mc-key ${cls}`, 'aria-hidden': 'true' }), label);
  return h('p', { class: 'mc-legend', 'aria-hidden': 'true' },
    item('is-solid', t('fokus.legendSolid')),
    item('is-open', t('fokus.legendOpen')),
    kind === 'next' ? item('is-next', t('fokus.legendNext')) : kind === 'fresh' ? item('is-fresh', t('fokus.legendFresh')) : null);
}

const SECTION_KEY = {
  basics: 'fokus.secBasics', percent: 'fokus.secPercent', business: 'fokus.secBusiness', exhibits: 'fokus.secExhibits',
} as const;

/** Name eines Abschnitts („Grundlagen“, „Prozente & Co“ …). */
export const sectionName = (id: keyof typeof SECTION_KEY): string => t(SECTION_KEY[id]);
