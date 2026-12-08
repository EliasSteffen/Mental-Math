// Denkspiele v17 · Spannen-Spiele: Zahlen merken, Leuchtfolge, Muster merken (PLAN-v17 §2.1–2.3).
// PLATZHALTER aus dem Fundament: wird durch das echte Spielfeld ersetzt.
import type { DrillBoard, DrillCtx } from './boards-kit.ts';
import { h } from '../../ui/dom.ts';

type Game = 'digits' | 'lights' | 'pattern';

function placeholder(ctx: DrillCtx): DrillBoard {
  const stage = h('p', { class: 'drill-big' }, ctx.spec.game);
  return { stage, dock: h('div'), next: () => undefined };
}

export const SPAN_BOARDS: Record<Game, (ctx: DrillCtx) => DrillBoard> = {
  digits: placeholder,
  lights: placeholder,
  pattern: placeholder,
};
