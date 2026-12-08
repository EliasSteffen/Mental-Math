// Denkspiele v17 · Schon gesehen? (PLAN-v17 §2.4).
// PLATZHALTER aus dem Fundament: wird durch das echte Spielfeld ersetzt.
import type { DrillBoard, DrillCtx } from './boards-kit.ts';
import { h } from '../../ui/dom.ts';

type Game = 'seen';

function placeholder(ctx: DrillCtx): DrillBoard {
  const stage = h('p', { class: 'drill-big' }, ctx.spec.game);
  return { stage, dock: h('div'), next: () => undefined };
}

export const SEEN_BOARDS: Record<Game, (ctx: DrillCtx) => DrillBoard> = {
  seen: placeholder,
};
