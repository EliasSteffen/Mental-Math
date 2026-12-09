// Meisterungs-Karte (v14 Papier): jeder Aufgabentyp ist ein Feld, sortiert nach Abschnitt → Kategorie → Typ.
// Grundlage für die Säulen auf Heute und im Ergebnis und für die Feldstreifen im Tab Fortschritt. DOM-frei, getestet.
// „Sicher“ heißt Meisterung „voll“ (Skill ≥ MASTERY_FULL), dieselbe Schwelle wie im Lernen-Tab und bei den Orden.
import type { Attempt, CategoryId, SubtypeId } from '../types.ts';
import { activeCategories, SUBTYPES } from './catalog.ts';
import { masteryLevel } from './mastery.ts';
import { subtypeStats } from './scoring.ts';

export type SectionId = 'basics' | 'percent' | 'business' | 'exhibits';

/** Die vier Abschnitte des Lernwegs; jede sichtbare Kategorie gehört zu genau einem. */
export const SECTIONS: ReadonlyArray<{ id: SectionId; categories: readonly CategoryId[] }> = [
  { id: 'basics', categories: ['table', 'mult', 'div', 'big', 'est', 'tricks'] },
  { id: 'percent', categories: ['pct', 'frac', 'growth'] },
  { id: 'business', categories: ['biz', 'units', 'mag'] },
  { id: 'exhibits', categories: ['exhibit'] },
];

/** Abschnitt einer Kategorie (null für versteckte wie „Eigenes“). */
export function sectionOf(category: CategoryId): SectionId | null {
  return SECTIONS.find((s) => s.categories.includes(category))?.id ?? null;
}

export interface MasteryCell {
  subtype: SubtypeId;
  category: CategoryId;
  solid: boolean;
  /** Erst seit dem Vergleichsstand sicher (Ergebnis: vor der Runde; Fortschritt: vor 7 Tagen) */
  fresh: boolean;
}

export interface MasteryColumn { category: CategoryId; cells: MasteryCell[]; solid: number }
export interface MasterySection { id: SectionId; columns: MasteryColumn[]; solid: number; total: number }
export interface MasteryMap { sections: MasterySection[]; solid: number; total: number; fresh: number }

const solidScore = (score: number | null | undefined): boolean => masteryLevel(score) === 'full';

/**
 * Karte aller Aufgabentypen der aktiven Kategorien. `before`: Vergleichsstand für „neu sicher“ (ohne → nichts ist neu).
 * In jeder Säule stehen die sicheren Felder unten (zuerst), die offenen darüber; innerhalb gilt die Katalog-Reihenfolge.
 */
export function masteryMap(o: {
  attempts: readonly Attempt[];
  before?: readonly Attempt[] | null;
  enabled?: readonly CategoryId[] | null;
}): MasteryMap {
  const now = subtypeStats([...o.attempts]);
  const then = o.before ? subtypeStats([...o.before]) : null;
  const active = new Set(activeCategories(o.enabled ?? null).map((c) => c.id));
  const subs = Object.values(SUBTYPES);
  const sections: MasterySection[] = [];
  let solid = 0, total = 0, fresh = 0;
  for (const s of SECTIONS) {
    const columns: MasteryColumn[] = [];
    for (const category of s.categories) {
      if (!active.has(category)) continue;
      const cells = subs.filter((x) => x.category === category).map((x): MasteryCell => {
        const ok = solidScore(now[x.id]?.score);
        return { subtype: x.id, category, solid: ok, fresh: ok && then !== null && !solidScore(then[x.id]?.score) };
      });
      if (!cells.length) continue;
      cells.sort((a, b) => Number(b.solid) - Number(a.solid));
      columns.push({ category, cells, solid: cells.filter((c) => c.solid).length });
    }
    if (!columns.length) continue;
    const sSolid = columns.reduce((n, c) => n + c.solid, 0);
    const sTotal = columns.reduce((n, c) => n + c.cells.length, 0);
    sections.push({ id: s.id, columns, solid: sSolid, total: sTotal });
    solid += sSolid;
    total += sTotal;
    fresh += columns.reduce((n, c) => n + c.cells.filter((x) => x.fresh).length, 0);
  }
  return { sections, solid, total, fresh };
}

/** Abschnitt mit dem kleinsten Anteil sicherer Typen (bei Gleichstand der frühere); null, wenn alles sicher ist. */
export function weakestSection(map: MasteryMap): MasterySection | null {
  let best: MasterySection | null = null;
  for (const s of map.sections) {
    if (s.solid >= s.total) continue;
    if (!best || s.solid / s.total < best.solid / best.total) best = s;
  }
  return best;
}

/** Erster noch offener Typ eines Abschnitts in Katalog-Reihenfolge (Ziel von „Gezielt üben“). */
export function firstOpen(section: MasterySection): MasteryCell | null {
  for (const col of section.columns) {
    const open = col.cells.find((c) => !c.solid);
    if (open) return open;
  }
  return null;
}

/** Felder, die in dieser Karte neu sicher sind (für „„x % von y“ ist jetzt sicher“). */
export function freshCells(map: MasteryMap): MasteryCell[] {
  return map.sections.flatMap((s) => s.columns.flatMap((c) => c.cells.filter((x) => x.fresh)));
}
