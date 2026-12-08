// Denkspiele v17 · Zahlenziel (PLAN-v17 §4.6): Zielzahl, Kärtchen, Schrittverlauf; Dock mit Rechenzeichen, „Zurück“ und
// „Lösung zeigen“. Kärtchen A, Rechenzeichen, Kärtchen B → ein neues Kärtchen mit dem Zwischenergebnis. Kern: core/math/target.ts.
import { applyStep, formatSolution, formatStep, stageOf, targetPuzzle, type Op, type Step, type TargetPuzzle } from '../../core/math/target.ts';
import { h } from '../../ui/dom.ts';
import { button, icon } from '../../ui/kit.ts';
import { haptic } from '../../ui/fx.ts';
import { t } from '../../i18n/index.ts';
import type { DrillBoard, DrillCtx } from './boards-kit.ts';

type Game = 'target';

const OP_KEY: Record<Op, string> = { '+': 'opAdd', '−': 'opSub', '×': 'opMul', '÷': 'opDiv' };
/** Tasten → Rechenzeichen (ASCII und die Anzeige-Zeichen) */
const KEY_OP: Record<string, Op> = { '+': '+', '-': '−', '−': '−', '*': '×', x: '×', X: '×', '×': '×', '/': '÷', ':': '÷', '÷': '÷' };
const HINT_MS = 2400;

function targetBoard(ctx: DrillCtx): DrillBoard {
  const stage = stageOf(ctx.spec.tier);
  let puzzle: TargetPuzzle | null = null;
  let tiles: number[] = [];
  /** Verlauf: Zustand vor jedem Schritt (für „Zurück“) und die Schritte selbst */
  let undoStack: number[][] = [];
  let steps: Step[] = [];
  let selA: number | null = null;
  let selOp: Op | null = null;
  let hintTok = 0;

  const goalNum = h('span', { class: 'tg-goal-num' });
  const goal = h('p', { class: 'tg-goal' }, h('span', { class: 'tg-goal-label' }, t('drill.target.goal')), goalNum);
  const tileRow = h('div', { class: 'tg-tiles', role: 'group', 'aria-label': t('drill.target.tilesAria') });
  const history = h('ol', { class: 'tg-steps', 'aria-label': t('drill.target.stepsAria') });
  const hint = h('p', { class: 'tg-hint', role: 'status', 'aria-live': 'polite' });
  const board = h('div', { class: 'drill-board tg-board' }, goal, tileRow, history, hint);

  const opBtns = new Map<Op, HTMLButtonElement>();
  for (const op of stage.ops) {
    opBtns.set(op, h('button', {
      type: 'button', class: 'tg-op press', 'aria-label': t(`drill.target.${OP_KEY[op]}`), 'aria-pressed': 'false',
      onpointerdown: (e: Event) => e.preventDefault(), onclick: () => pickOp(op),
    }, op));
  }
  const undoBtn = h('button', {
    type: 'button', class: 'tg-undo press', onpointerdown: (e: Event) => e.preventDefault(), onclick: () => undo(),
  }, icon('backspace', 22), h('span', null, t('drill.target.undo')));
  const solveBtn = button({ label: t('drill.target.solve'), kind: 'quiet', onClick: () => solveNow() });
  const dockEl = h('div', { class: 'drill-entry tg-dock' },
    h('div', { class: 'tg-ops', role: 'group', 'aria-label': t('drill.target.opsAria') }, [...opBtns.values()]),
    h('div', { class: 'tg-actions' }, undoBtn, solveBtn));

  const showHint = (text: string): void => {
    hint.textContent = text;
    const tok = ++hintTok;
    ctx.later(() => { if (tok === hintTok) hint.textContent = ''; }, HINT_MS);
  };
  const clearHint = (): void => { hintTok++; hint.textContent = ''; };

  const paint = (): void => {
    tileRow.replaceChildren(...tiles.map((v, i) => {
      const fresh = i >= tiles.length - 1 && steps.length > 0;
      return h('button', {
        type: 'button', class: `tg-tile press${selA === i ? ' is-sel' : ''}${fresh ? ' is-result' : ''}`,
        'aria-label': t('drill.target.tileAria', { v, n: i + 1 }), 'aria-pressed': selA === i ? 'true' : 'false',
        onpointerdown: (e: Event) => e.preventDefault(), onclick: () => pickTile(i),
      }, String(v));
    }));
    tileRow.style.setProperty('--n', String(tiles.length));
    history.replaceChildren(...(steps.length === 0
      ? [h('li', { class: 'tg-empty' }, t('drill.target.empty'))]
      : steps.map((s) => h('li', null, formatStep(s)))));
    for (const [op, b] of opBtns) {
      const on = selOp === op;
      b.classList.toggle('is-sel', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    undoBtn.disabled = undoStack.length === 0;
  };

  function attempt(b: number): void {
    if (!puzzle || selA === null || selOp === null) return;
    const res = applyStep(tiles, selA, selOp, b, stage.ops);
    if (!res.ok) {
      haptic('tap');
      showHint(t(res.reason === 'neg' ? 'drill.target.hintNeg' : 'drill.target.hintDiv'));
      selOp = null;
      paint();
      return;
    }
    undoStack = [...undoStack, tiles];
    steps = [...steps, res.step];
    tiles = res.tiles;
    selA = null;
    selOp = null;
    clearHint();
    haptic('tap');
    paint();
    ctx.say(t('drill.target.stepSay', { a: res.step.a, op: res.step.op, b: res.step.b, r: res.step.r }));
    if (res.step.r === puzzle.target) ctx.answer(true);
  }

  function pickTile(i: number): void {
    if (!puzzle || !ctx.active()) return;
    if (selA === i) { selA = null; paint(); return; }
    if (selA === null || selOp === null) { selA = i; clearHint(); paint(); return; }
    attempt(i);
  }

  function pickOp(op: Op): void {
    if (!puzzle || !ctx.active()) return;
    if (selA === null) { showHint(t('drill.target.hintPick')); return; }
    selOp = selOp === op ? null : op;
    clearHint();
    paint();
  }

  function undo(): void {
    if (!ctx.active() || undoStack.length === 0) return;
    tiles = undoStack[undoStack.length - 1] as number[];
    undoStack = undoStack.slice(0, -1);
    steps = steps.slice(0, -1);
    selA = null;
    selOp = null;
    clearHint();
    paint();
  }

  function solveNow(): void {
    if (!puzzle || !ctx.active()) return;
    ctx.answer(false, formatSolution(puzzle.solution));
  }

  return {
    stage: board, dock: dockEl,
    next() {
      puzzle = targetPuzzle(ctx.spec.tier, ctx.rng);
      tiles = [...puzzle.numbers];
      undoStack = [];
      steps = [];
      selA = null;
      selOp = null;
      clearHint();
      goalNum.textContent = String(puzzle.target);
      goal.setAttribute('aria-label', t('drill.target.goalAria', { n: puzzle.target }));
      paint();
    },
    key(e) {
      if (!puzzle || !ctx.active() || e.ctrlKey || e.metaKey || e.altKey) return false;
      if (e.key === 'Backspace') { undo(); return true; }
      const n = Number(e.key);
      if (e.key.length === 1 && n >= 1 && n <= tiles.length) { pickTile(n - 1); return true; }
      const op = KEY_OP[e.key];
      if (op && opBtns.has(op)) { pickOp(op); return true; }
      return false;
    },
  };
}

export const TARGET_BOARDS: Record<Game, (ctx: DrillCtx) => DrillBoard> = {
  target: targetBoard,
};
