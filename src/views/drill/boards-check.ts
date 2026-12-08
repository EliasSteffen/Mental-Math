// Denkspiele v17 · Stimmt das?, Was ist größer? (PLAN-v17 §4.4, §4.5).
// PLATZHALTER aus dem Fundament: wird durch das echte Spielfeld ersetzt.
import type { DrillBoard, DrillCtx } from './boards-kit.ts';
import { h } from '../../ui/dom.ts';

type Game = 'verify' | 'compare';

function placeholder(ctx: DrillCtx): DrillBoard {
  const stage = h('p', { class: 'drill-big' }, ctx.spec.game);
  return { stage, dock: h('div'), next: () => undefined };
}

export const CHECK_BOARDS: Record<Game, (ctx: DrillCtx) => DrillBoard> = {
  verify: placeholder,
  compare: placeholder,
};
