// Denkspiele v17 · Spannen-Spiele: Zahlen merken, Leuchtfolge, Muster merken (docs/PLAN-v17-gedaechtnis-mix-rechnen.md §2.2–2.5).
// Alle drei laufen selbst getaktet mit weichem Ende: Die Leiter (core/span.ts) gibt die Länge vor, ein Versuch wird
// gezeigt, nachgespielt und gewertet (ctx.answer). Nach 3 Fehlern oder, wenn die Zeit um ist, nach dem laufenden Versuch
// endet die Runde (ctx.finish). Pause: der laufende Versuch verfällt und beginnt mit gleicher Länge neu (zählt nicht).
// Alle Zeiten über ctx.later (der Runner räumt auf); jeder Aufruf trägt eine Generation, damit Verworfenes still bleibt.
import type { DrillBoard, DrillCtx } from './boards-kit.ts';
import { createSpanRun, spanSpec, spanTrialDone, type SpanRun, type SpanSpec } from '../../core/span.ts';
import { digitsClean, digitsMismatch, digitsShowMs, digitsTrial } from '../../core/drill/digits.ts';
import { lightsGrid, lightsKeyCell, lightsSequence, lightsTiming, moveCursor } from '../../core/drill/lights.ts';
import { PATTERN_WRONG_MAX, patternShowMs, patternTrial } from '../../core/drill/pattern.ts';
import { getSettings } from '../../data/storage.ts';
import { h } from '../../ui/dom.ts';
import { button } from '../../ui/kit.ts';
import { haptic } from '../../ui/fx.ts';
import { numpad, useKeypad } from '../../ui/keypad.ts';
import { t } from '../../i18n/index.ts';

type Game = 'digits' | 'lights' | 'pattern';

/** Zeit vor dem Zeigen, damit der neue Versuch als neu erkennbar ist */
const LEAD_MS = 450;
/** Rückmeldung nach geschafftem Versuch */
const OK_HOLD_MS = 750;
/** Lösung bei Fehler: Zahl und Leuchtfolge 1,6 s, Muster 1,2 s (§2.3–2.5) */
const REVEAL_MS = 1600;
const REVEAL_PATTERN_MS = 1200;
/** Bestätigungs-Leuchten eines Tipps */
const TAP_MS = 180;

/** Was ein Spiel dem gemeinsamen Ablauf liefert. */
interface SpanGame {
  stage: HTMLElement;
  dock: HTMLElement;
  /** Neuen Versuch mit Länge len beginnen; end(ok, holdMs) wertet ihn (holdMs = so lange bleibt die Rückmeldung) */
  begin(len: number, end: (ok: boolean, holdMs: number) => void, after: (fn: () => void, ms: number) => void): void;
  /** Laufenden Versuch still verwerfen (Pause) */
  discard(): void;
  key?(e: KeyboardEvent): boolean;
}

/** Zeile und Spalte (1-basiert) eines Feldes */
const rowCol = (i: number, size: number): { row: number; col: number } => ({ row: Math.floor(i / size) + 1, col: (i % size) + 1 });

/* ---------- Gemeinsamer Ablauf ---------- */

function spanBoard(ctx: DrillCtx, g: Game, make: (spec: SpanSpec) => SpanGame): DrillBoard {
  const spec = spanSpec(ctx.spec.level);
  const game = make(spec);
  let run: SpanRun = createSpanRun(spec);
  let gen = 0;
  let stopped = false;
  let timeUp = false;
  let finished = false;
  /** Gewerteter Versuch, dessen Rückmeldung noch läuft (Pause danach: nicht neu stellen, sondern weiter) */
  let pending: boolean | null = null;

  const after = (fn: () => void, ms: number): void => {
    const mine = gen;
    ctx.later(() => { if (mine === gen && !stopped) fn(); }, ms);
  };

  const paintScore = (): void => {
    ctx.setScore(t(`drill.${g}.len`, { n: run.len }), t('drill.spanLenAria', { n: run.len }));
    // Kein Haken hinter der Länge (der gilt für „Richtige“)
    document.querySelector('.drill-score')?.classList.add('is-len');
  };

  const proceed = (): void => {
    if (pending === null) return;
    const ok = pending;
    pending = null;
    run = spanTrialDone(run, ok);
    if (run.done || timeUp || ctx.timeIsUp()) {
      if (!finished) { finished = true; ctx.finish(); }
      return;
    }
    start();
  };

  const end = (ok: boolean, holdMs: number): void => {
    if (pending !== null) return;
    pending = ok;
    ctx.answer(ok);
    after(proceed, holdMs);
  };

  function start(): void {
    gen += 1;
    pending = null;
    paintScore();
    game.begin(run.len, end, after);
  }

  return {
    stage: game.stage, dock: game.dock, selfPaced: true, softEnd: true,
    next() { start(); },
    timeUp() { timeUp = true; },
    key(e) { return game.key?.(e) ?? false; },
    pause() { gen += 1; game.discard(); },
    resume() {
      if (pending !== null) proceed();
      else start();
    },
    stop() { stopped = true; gen += 1; },
    detail() { return { best: run.best }; },
  };
}

/* ---------- Zahlen merken ---------- */

/** Zahl als Ziffern-Kästchen; bei mehr als 12 Ziffern in zwei Zeilen. off = abweichende Stellen (unterstrichen). */
function numberEl(digits: string, off?: boolean[]): HTMLElement {
  const lines = digits.length > 12 ? [digits.slice(0, Math.ceil(digits.length / 2)), digits.slice(Math.ceil(digits.length / 2))] : [digits];
  const el = h('div', { class: 'dg-num num' });
  el.style.setProperty('--n', String(Math.max(...lines.map((l) => l.length))));
  let at = 0;
  for (const line of lines) {
    el.append(h('div', { class: 'dg-line' }, ...[...line].map((c) => h('span', { class: `dg-digit${off?.[at++] ? ' is-off' : ''}` }, c))));
  }
  return el;
}

function digitsGame(ctx: DrillCtx): SpanGame {
  const s = getSettings();
  const kp = useKeypad(s.keypad);
  let answer = '';
  let phase: 'idle' | 'show' | 'input' | 'done' = 'idle';
  let endFn: ((ok: boolean, holdMs: number) => void) | null = null;

  const input = h('input', {
    type: 'text', class: 'train-input num', inputmode: kp ? 'none' : 'numeric', autocomplete: 'off', enterkeyhint: 'done',
    'aria-label': t('common.answer'), spellcheck: 'false', autocapitalize: 'off', placeholder: ' ',
  });
  const field = h('div', { class: `train-field num dg-field${kp ? ' is-kp' : ''}` }, input, h('span', { class: 'train-caret', 'aria-hidden': 'true' }));
  const ask = h('p', { class: 'drill-ask', 'aria-hidden': 'true' });
  const body = h('div', { class: 'span-body dg-body' });
  const stage = h('div', { class: 'drill-board span-board dg-board' }, ask, body);

  const submit = (): void => {
    if (phase !== 'input' || !ctx.active()) return;
    const given = digitsClean(input.value);
    if (given === '') return;
    phase = 'done';
    input.blur();
    const ok = given === answer;
    if (ok) {
      body.replaceChildren(h('p', { class: 'dg-ok', role: 'status' }, `✓ ${t('drill.digits.ok', { n: answer.length })}`));
      ask.textContent = '';
      ctx.say(t('drill.digits.ok', { n: answer.length }));
      endFn?.(true, OK_HOLD_MS);
      return;
    }
    ask.textContent = '';
    body.replaceChildren(
      h('div', { class: 'dg-reveal', role: 'status', 'aria-label': t('drill.digits.missAria', { given, answer }) },
        h('div', { class: 'dg-row' }, h('span', { class: 'dg-label' }, t('drill.digits.you')), numberEl(given, digitsMismatch(given, answer))),
        h('div', { class: 'dg-row is-right' }, h('span', { class: 'dg-label' }, t('drill.digits.right')), numberEl(answer, digitsMismatch(answer, given)))));
    ctx.say(t('drill.digits.missAria', { given, answer }));
    endFn?.(false, REVEAL_MS);
  };

  input.addEventListener('input', () => {
    const c = digitsClean(input.value).slice(0, 40);
    if (c !== input.value) input.value = c;
    field.classList.toggle('is-long', c.length > 9);
    field.classList.toggle('is-longer', c.length > 14);
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });

  let dock: HTMLElement;
  if (kp) {
    dock = h('div', { class: 'drill-entry span-dock is-wait', inert: true }, numpad({ input, onSubmit: submit, layout: s.numpadLayout }).el);
  } else {
    const check = button({ label: t('common.check'), kind: 'primary', full: true, onClick: submit });
    input.addEventListener('input', () => { check.disabled = input.value.trim() === ''; });
    check.disabled = true;
    dock = h('div', { class: 'drill-entry span-dock is-wait', inert: true }, check);
  }
  const wait = (on: boolean): void => {
    dock.classList.toggle('is-wait', on);
    if (on) dock.setAttribute('inert', ''); else dock.removeAttribute('inert');
  };

  return {
    stage, dock,
    begin(len, end, after) {
      endFn = end;
      answer = digitsTrial(len, ctx.rng);
      phase = 'show';
      wait(true);
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      ask.textContent = t('drill.digits.show');
      body.replaceChildren();
      const ms = digitsShowMs(len, ctx.spec.level % 2 === 1);
      after(() => {
        const num = numberEl(answer);
        num.setAttribute('role', 'img');
        num.setAttribute('aria-label', t('drill.digits.showAria', { digits: [...answer].join(' ') }));
        const bar = h('div', { class: 'span-bar', 'aria-hidden': 'true' }, h('i'));
        bar.style.setProperty('--ms', `${ms}ms`);
        body.replaceChildren(num, bar);
        ctx.say(t('drill.digits.showAria', { digits: [...answer].join(' ') }));
        after(() => {
          phase = 'input';
          ask.textContent = t('drill.digits.type');
          field.style.setProperty('--n', String(answer.length));
          body.replaceChildren(field);
          wait(false);
          input.focus({ preventScroll: true });
          ctx.say(t('drill.digits.type'));
        }, ms);
      }, LEAD_MS);
    },
    discard() { phase = 'idle'; endFn = null; },
  };
}

/* ---------- Raster (Leuchtfolge, Muster) ---------- */

interface Grid {
  el: HTMLElement;
  size: number;
  cells: HTMLButtonElement[];
  /** Zeichen im Feld: Punkt, Haken, Kreuz, Nummern */
  mark(i: number, text: string): void;
  /** Zustandsklasse(n) eines Feldes setzen, andere Zustände entfernen */
  state(i: number, ...cls: string[]): void;
  enable(on: boolean): void;
  clear(): void;
  cursor: number;
}

const STATES = ['is-lit', 'is-tap', 'is-found', 'is-wrong', 'is-reveal', 'is-miss'];

function buildGrid(game: 'lights' | 'pattern', size: number, onTap: (i: number) => void): Grid {
  const marks = Array.from({ length: size * size }, () => h('span', { class: 'sp-mark', 'aria-hidden': 'true' }));
  const cells = marks.map((m, i) => {
    const { row, col } = rowCol(i, size);
    return h('button', {
      type: 'button', class: 'sp-cell press', disabled: true, 'aria-label': t(`drill.${game}.cell`, { row, col }),
      onpointerdown: (e: Event) => { e.preventDefault(); onTap(i); },
      onclick: (e: MouseEvent) => { if (e.detail === 0) onTap(i); },
    }, m);
  });
  const el = h('div', { class: `sp-grid is-${game}`, role: 'group', 'aria-label': t(`drill.${game}.gridAria`) }, cells);
  el.style.setProperty('--n', String(size));
  const grid: Grid = {
    el, size, cells, cursor: 0,
    mark(i, text) { marks[i]!.textContent = text; },
    state(i, ...cls) { cells[i]!.classList.remove(...STATES); cells[i]!.classList.add(...cls); },
    enable(on) { for (const c of cells) c.disabled = !on; },
    clear() {
      cells.forEach((c, i) => { c.classList.remove(...STATES); marks[i]!.textContent = ''; c.removeAttribute('aria-description'); });
    },
  };
  return grid;
}

/** Pfeile bewegen den Fokus, Zahlen 1–9 tippen im 3 × 3; Leertaste und Enter löst der fokussierte Knopf selbst aus. */
function gridKey(e: KeyboardEvent, grid: Grid | null, tap: (i: number) => void): boolean {
  if (!grid) return false;
  if (e.key.startsWith('Arrow') || e.key === ' ') {
    const onCell = grid.cells.includes(document.activeElement as HTMLButtonElement);
    if (e.key === ' ') {
      if (onCell) return false;
    } else if (onCell) {
      grid.cursor = grid.cells.indexOf(document.activeElement as HTMLButtonElement);
      grid.cursor = moveCursor(grid.cursor, e.key, grid.size);
    }
    grid.cells[grid.cursor]?.focus({ preventScroll: true });
    return true;
  }
  if (grid.size === 3) {
    const i = lightsKeyCell(e.key);
    if (i >= 0) { if (!e.repeat) tap(i); return true; }
  }
  return false;
}

/* ---------- Leuchtfolge ---------- */

function lightsGame(ctx: DrillCtx): SpanGame {
  const size = lightsGrid(ctx.spec.level);
  const timing = lightsTiming(ctx.spec.level % 2 === 1);
  let grid: Grid | null = null;
  let seq: number[] = [];
  let pos = 0;
  let phase: 'idle' | 'show' | 'input' | 'done' = 'idle';
  let endFn: ((ok: boolean, holdMs: number) => void) | null = null;
  let flash = 0;

  const ask = h('p', { class: 'drill-ask', 'aria-hidden': 'true' });
  const hint = h('p', { class: 'span-hint', 'aria-hidden': 'true' });
  const stage = h('div', { class: 'drill-board span-board' }, ask);
  const dock = h('div', { class: 'drill-entry span-dock' }, hint);

  const tap = (i: number): void => {
    if (phase !== 'input' || !grid || !ctx.active()) return;
    haptic('tap');
    const g = grid;
    g.state(i, 'is-tap');
    const mine = ++flash;
    ctx.later(() => { if (mine === flash && phase !== 'idle') g.cells[i]?.classList.remove('is-tap'); }, TAP_MS);
    if (i === seq[pos]) {
      pos += 1;
      hint.textContent = t('drill.lights.progress', { done: pos, n: seq.length });
      if (pos === seq.length) {
        phase = 'done';
        g.enable(false);
        ask.textContent = `✓ ${t('drill.lights.ok', { n: seq.length })}`;
        ctx.say(t('drill.lights.ok', { n: seq.length }));
        endFn?.(true, OK_HOLD_MS);
      }
      return;
    }
    // Erster falscher Tipp beendet den Versuch: Folge mit Nummern 1…n, falsches Feld mit Kreuz
    phase = 'done';
    g.enable(false);
    g.clear();
    const nums = new Map<number, number[]>();
    seq.forEach((c, k) => nums.set(c, [...(nums.get(c) ?? []), k + 1]));
    for (const [c, ks] of nums) { g.state(c, 'is-reveal'); g.mark(c, ks.join(' ')); }
    g.state(i, ...(nums.has(i) ? ['is-reveal', 'is-miss'] : ['is-miss']));
    if (!nums.has(i)) g.mark(i, '✕');
    else g.cells[i]!.dataset['x'] = '1';
    ask.textContent = t('drill.lights.missed');
    const spoken = seq.map((c) => { const p = rowCol(c, size); return t('drill.lights.cellShort', p); }).join('; ');
    ctx.say(t('drill.lights.missAria', { seq: spoken }));
    endFn?.(false, REVEAL_MS);
  };

  return {
    stage, dock,
    begin(len, end, after) {
      endFn = end;
      phase = 'show';
      pos = 0;
      seq = lightsSequence(len, size, ctx.rng);
      grid = buildGrid('lights', size, tap);
      stage.replaceChildren(ask, grid.el);
      ask.textContent = t('drill.lights.watch');
      hint.textContent = '';
      const g = grid;
      const step = (k: number): void => {
        if (k >= seq.length) {
          phase = 'input';
          g.enable(true);
          ask.textContent = t('drill.lights.repeat');
          hint.textContent = t('drill.lights.progress', { done: 0, n: seq.length });
          ctx.say(t('drill.lights.repeat'));
          return;
        }
        const c = seq[k]!;
        g.state(c, 'is-lit');
        g.mark(c, '●');
        const p = rowCol(c, size);
        ctx.say(t('drill.lights.step', { n: k + 1, ...p }));
        after(() => {
          g.state(c);
          g.mark(c, '');
          after(() => step(k + 1), timing.gapMs);
        }, timing.onMs);
      };
      after(() => step(0), LEAD_MS);
    },
    discard() { phase = 'idle'; endFn = null; flash += 1; },
    key(e) { return gridKey(e, grid, tap); },
  };
}

/* ---------- Muster merken ---------- */

function patternGame(ctx: DrillCtx): SpanGame {
  const slow = ctx.spec.level % 2 === 1;
  let grid: Grid | null = null;
  let target = new Set<number>();
  let tapped = new Set<number>();
  let found = 0;
  let wrong = 0;
  let phase: 'idle' | 'show' | 'input' | 'done' = 'idle';
  let endFn: ((ok: boolean, holdMs: number) => void) | null = null;
  let k = 0;

  const ask = h('p', { class: 'drill-ask', 'aria-hidden': 'true' });
  const hint = h('p', { class: 'span-hint', 'aria-hidden': 'true' });
  const stage = h('div', { class: 'drill-board span-board' }, ask);
  const dock = h('div', { class: 'drill-entry span-dock' }, hint);

  const paintHint = (): void => {
    hint.textContent = t('drill.pattern.progress', { found, k, wrong, max: PATTERN_WRONG_MAX });
  };

  const tap = (i: number): void => {
    if (phase !== 'input' || !grid || !ctx.active() || tapped.has(i)) return;
    const g = grid;
    tapped.add(i);
    haptic('tap');
    const cell = g.cells[i]!;
    const p = rowCol(i, g.size);
    if (target.has(i)) {
      found += 1;
      g.state(i, 'is-found');
      g.mark(i, '✓');
      cell.setAttribute('aria-label', `${t('drill.pattern.cell', p)}, ${t('drill.pattern.cellFound')}`);
      paintHint();
      if (found === k) {
        phase = 'done';
        g.enable(false);
        ask.textContent = `✓ ${t('drill.pattern.ok', { n: k })}`;
        ctx.say(t('drill.pattern.ok', { n: k }));
        endFn?.(true, OK_HOLD_MS);
      }
      return;
    }
    wrong += 1;
    g.state(i, 'is-wrong');
    g.mark(i, '✕');
    cell.setAttribute('aria-label', `${t('drill.pattern.cell', p)}, ${t('drill.pattern.cellWrong')}`);
    paintHint();
    if (wrong < PATTERN_WRONG_MAX) { ctx.say(t('drill.pattern.cellWrong')); return; }
    // Drei daneben: Lösung 1,2 s zeigen (nicht gefundene Felder)
    phase = 'done';
    g.enable(false);
    for (const c of target) if (!tapped.has(c)) { g.state(c, 'is-reveal'); g.mark(c, '●'); }
    ask.textContent = t('drill.pattern.missed');
    ctx.say(t('drill.pattern.missAria', { cells: [...target].map((c) => t('drill.lights.cellShort', rowCol(c, g.size))).join('; ') }));
    endFn?.(false, REVEAL_PATTERN_MS);
  };

  return {
    stage, dock,
    begin(len, end, after) {
      endFn = end;
      k = len;
      const tr = patternTrial(len, ctx.rng);
      target = new Set(tr.cells);
      k = target.size;
      tapped = new Set();
      found = 0;
      wrong = 0;
      phase = 'show';
      grid = buildGrid('pattern', tr.size, tap);
      stage.replaceChildren(ask, grid.el);
      ask.textContent = t('drill.pattern.watch');
      hint.textContent = '';
      const g = grid;
      after(() => {
        for (const c of target) { g.state(c, 'is-lit'); g.mark(c, '●'); }
        ctx.say(t('drill.pattern.showAria', { cells: [...target].map((c) => t('drill.lights.cellShort', rowCol(c, g.size))).join('; ') }));
        after(() => {
          g.clear();
          phase = 'input';
          g.enable(true);
          ask.textContent = t('drill.pattern.find', { n: k });
          paintHint();
          ctx.say(t('drill.pattern.find', { n: k }));
        }, patternShowMs(slow));
      }, LEAD_MS);
    },
    discard() { phase = 'idle'; endFn = null; },
    key(e) { return gridKey(e, grid, tap); },
  };
}

export const SPAN_BOARDS: Record<Game, (ctx: DrillCtx) => DrillBoard> = {
  digits: (ctx) => spanBoard(ctx, 'digits', () => digitsGame(ctx)),
  lights: (ctx) => spanBoard(ctx, 'lights', () => lightsGame(ctx)),
  pattern: (ctx) => spanBoard(ctx, 'pattern', () => patternGame(ctx)),
};
