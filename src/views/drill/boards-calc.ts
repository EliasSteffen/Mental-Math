// Denkspiele v17 · Kettenrechnen, Schätzen (PLAN-v17 §4.2, §4.3).
// PLATZHALTER aus dem Fundament: wird durch das echte Spielfeld ersetzt.
import type { DrillBoard, DrillCtx } from './boards-kit.ts';
import { h } from '../../ui/dom.ts';

type Game = 'chain' | 'estimate';

function placeholder(ctx: DrillCtx): DrillBoard {
  const stage = h('p', { class: 'drill-big' }, ctx.spec.game);
  return { stage, dock: h('div'), next: () => undefined };
}

export const CALC_BOARDS: Record<Game, (ctx: DrillCtx) => DrillBoard> = {
  chain: placeholder,
  estimate: placeholder,
};
