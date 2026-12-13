// Denkspiele v17 · Kettenrechnen, Schätzen (PLAN-v17 §4.2, §4.3). Kette: Startzahl, dann ein Schritt nach dem anderen
// (Zeit je Schritt nach Stufe), danach das Ergebnis tippen; bei einem Fehler zeigt das Feld kurz die Zwischenergebnisse.
// Schätzen: Aufgabe mit Toleranz-Hinweis, Eingabe zählt innerhalb der Toleranz; jede Antwort wird wie im Schätz-Training
// als Versuch mit estimate: true gespeichert (fließt in den Rechenwert).
import type { Attempt, ChainTask, Task } from '../../types.ts';
import { chainDrillTask, chainSpecFor, chainTrace } from '../../core/math/chain-drill.ts';
import { chainStepLabel } from '../../core/chain.ts';
import { estimateAccepts, estimateTask, estimateTolerance } from '../../core/math/estimate.ts';
import { evaluate } from '../../core/scoring.ts';
import { fmt as fmtBig } from '../../core/numbers.ts';
import { lw } from '../../core/l10n.ts';
import { addAttempt } from '../../data/storage.ts';
import { newId } from '../../data/ids.ts';
import { h } from '../../ui/dom.ts';
import { t } from '../../i18n/index.ts';
import { fmt, numberEntry, type DrillBoard, type DrillCtx } from './boards-kit.ts';

type Game = 'chain' | 'estimate';

/** Kurze Lücke zwischen zwei Schritten, damit zwei gleiche Schritte hintereinander als zwei erkennbar sind */
const GAP_MS = 140;
/** Plan §4.2: Zwischenergebnisse bei einem Fehler 1,6 s; der Runner wartet davon 1,1 s */
const TRACE_MS = 1600;
const RUNNER_REVEAL_MS = 1100;

/* ---------- Kette ---------- */

function chainBoard(ctx: DrillCtx): DrillBoard {
  const spec = chainSpecFor(ctx.spec.tier);
  /** Gültigkeit des laufenden Ablaufs; pause/stop/neue Aufgabe entwerten alte Timer */
  let run = 0;
  let task: ChainTask | null = null;
  let missed = false;
  let inputOpen = false;
  const entry = numberEntry({
    ...ctx,
    answer(ok, reveal) {
      if (!ok) { missed = true; showTrace(); }
      ctx.answer(ok, reveal);
    },
    // skip erst nach dem Aufbau des Runners gesetzt: immer am echten Kontext nachschlagen
    skip: (reveal: string) => ctx.skip?.(reveal),
    active: () => ctx.active() && inputOpen,
  });

  const display = h('p', { class: 'calc-step num', role: 'status', 'aria-live': 'assertive', 'aria-atomic': 'true' });
  const count = h('p', { class: 'calc-count num', 'aria-hidden': 'true' });
  const trace = h('ol', { class: 'calc-trace num', hidden: true, 'aria-label': t('drill.chain.traceAria') });
  const ask = h('p', { class: 'drill-ask' }, t('drill.chain.watch'));
  const showArea = h('div', { class: 'calc-show' }, count, display, trace);
  const inputArea = h('div', { class: 'calc-input' }, entry.field);
  const stage = h('div', { class: 'drill-board calc-board is-chain' }, ask, showArea, inputArea);
  entry.dock.setAttribute('inert', '');

  const setInput = (open: boolean): void => {
    inputOpen = open;
    inputArea.classList.toggle('is-hidden', !open);
    if (open) entry.dock.removeAttribute('inert');
    else entry.dock.setAttribute('inert', '');
  };

  /** Zwischenergebnisse zeigen (nach einem Fehler) */
  function showTrace(): void {
    if (!task) return;
    const marks = chainTrace(task);
    trace.replaceChildren(
      h('li', { class: 'calc-trace-item is-start' }, fmt(task.start)),
      ...task.steps.map((s, i) => h('li', { class: `calc-trace-item${i === marks.length - 1 ? ' is-last' : ''}` },
        h('span', { class: 'calc-trace-op' }, chainStepLabel(s)), h('span', { class: 'calc-trace-eq' }, `= ${fmt(marks[i] ?? 0)}`))));
    trace.hidden = false;
    stage.classList.add('is-trace');
    display.textContent = '';
    count.textContent = '';
    ask.textContent = t('drill.chain.traceTitle');
  }

  const clearTrace = (): void => { trace.hidden = true; trace.replaceChildren(); stage.classList.remove('is-trace'); };

  function present(): void {
    if (!task) return;
    const my = ++run;
    const tk = task;
    clearTrace();
    setInput(false);
    ask.textContent = t('drill.chain.watch');
    const total = tk.steps.length;
    const hold = (text: string, idx: number, ms: number, next: () => void): void => {
      display.textContent = text;
      count.textContent = idx === 0 ? '' : `${idx} / ${total}`;
      ctx.later(() => {
        if (my !== run) return;
        display.textContent = '';
        ctx.later(() => { if (my === run) next(); }, GAP_MS);
      }, Math.max(200, ms - GAP_MS));
    };
    const stepAt = (i: number): void => {
      const s = tk.steps[i];
      if (!s) { askResult(); return; }
      hold(chainStepLabel(s), i + 1, spec.stepMs, () => stepAt(i + 1));
    };
    const askResult = (): void => {
      count.textContent = '';
      display.textContent = '?';
      ask.textContent = t('drill.chain.type');
      ctx.say(t('drill.chain.type'));
      setInput(true);
      entry.focus();
    };
    // Startzahl etwas länger: man braucht sie als Ausgangswert
    hold(fmt(tk.start), 0, spec.stepMs + 500, () => stepAt(0));
    ctx.say(t('drill.chain.startAria', { n: tk.start }));
  }

  return {
    stage, dock: entry.dock,
    next() {
      const wasMiss = missed;
      missed = false;
      task = chainDrillTask(ctx.spec.tier, ctx.rng);
      entry.reset(task.result);
      if (!wasMiss) { present(); return; }
      // Nach einem Fehler bleiben die Zwischenergebnisse noch kurz stehen (insgesamt 1,6 s), dann die nächste Kette
      const my = ++run;
      ctx.later(() => { if (my === run) present(); }, Math.max(0, TRACE_MS - RUNNER_REVEAL_MS));
    },
    pause() { ++run; },
    // Pause: dieselbe Aufgabe von vorn zeigen
    resume() { if (task) present(); },
    stop() { ++run; },
  };
}

/* ---------- Schätzen ---------- */

function estimateBoard(ctx: DrillCtx): DrillBoard {
  const tier = ctx.spec.tier;
  let task: Task | null = null;
  let lastGiven: number | null = null;
  let t0 = performance.now();
  const reveal = (n: number): string => {
    const unit = task?.unit ?? '';
    return `${fmtBig(n)}${unit ? ` ${lw(unit)}` : ''}`;
  };
  const pct = Math.round(estimateTolerance(tier) * 100);

  const sessionId = newId();
  const save = (given: number | null, ok: boolean): void => {
    if (!task) return;
    const timeMs = Math.round(performance.now() - t0);
    const ev = evaluate(task, given, timeMs, { untimed: false });
    const attempt: Attempt = {
      ts: Date.now(), sessionId: sessionId, mode: task.category, category: task.category, subtype: task.subtype,
      prompt: task.prompt, unit: task.unit, expected: task.expected as number, given,
      correct: ok, errorType: ok ? null : ev.errorType ?? 'falsch', timeMs, targetMs: task.targetMs,
      weight: task.weight, points: ok ? ev.points : 0, params: task.params, level: task.level, estimate: true,
    };
    addAttempt(attempt);
  };

  const entry = numberEntry({
    ...ctx,
    answer(ok, rev) { save(lastGiven, ok); ctx.answer(ok, rev); },
    skip: (rev: string) => ctx.skip?.(rev),
  }, {
    live: false,
    keys: 'positive',
    reveal: (n) => reveal(n),
    accepts(given) {
      lastGiven = given;
      return task ? estimateAccepts(task, given, tier) : false;
    },
  });
  const promptEl = h('h1', { class: 'train-q num calc-prompt' });
  const unitEl = h('p', { class: 'calc-unit' });
  const stage = h('div', { class: 'drill-board calc-board is-estimate' },
    h('p', { class: 'drill-ask' }, t('drill.estimate.hint', { p: pct })),
    promptEl, entry.field, unitEl);
  return {
    stage, dock: entry.dock,
    next() {
      task = estimateTask(tier, ctx.rng);
      lastGiven = null;
      // Anzeige in der App-Sprache (Mio. → M); gewertet wird mit den internen Einheiten der Aufgabe
      promptEl.textContent = lw(task.prompt);
      promptEl.classList.toggle('is-long', task.prompt.length > 22);
      unitEl.textContent = task.unit ? t('drill.estimate.unit', { unit: lw(task.unit) }) : '';
      unitEl.hidden = !task.unit;
      entry.reset(task.expected as number);
      entry.focus();
      t0 = performance.now();
    },
  };
}

export const CALC_BOARDS: Record<Game, (ctx: DrillCtx) => DrillBoard> = {
  chain: chainBoard,
  estimate: estimateBoard,
};
