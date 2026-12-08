// Denkspiele v17 · Zahlenziel (PLAN-v17 §4.6).
// PLATZHALTER aus dem Fundament: wird durch das echte Spielfeld ersetzt.
import type { DrillBoard, DrillCtx } from './boards-kit.ts';
import { h } from '../../ui/dom.ts';

type Game = 'target';

function placeholder(ctx: DrillCtx): DrillBoard {
  const stage = h('p', { class: 'drill-big' }, ctx.spec.game);
  return { stage, dock: h('div'), next: () => undefined };
}

export const TARGET_BOARDS: Record<Game, (ctx: DrillCtx) => DrillBoard> = {
  target: placeholder,
};
