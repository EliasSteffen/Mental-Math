// Denkspiele · Spielfelder (v16 B2): je Spiel die Aufgabe auf der Bühne und die Eingabe im Dock. Die Aufgaben kommen
// DOM-frei aus core/drill/*.ts; der Ablauf (Uhr, Punkte, Rückmeldung, Pause) aus play.ts über DrillCtx.
// Zahlenfolgen, Waage: Zahl tippen (Tastenfeld wie im Training, stimmt die Zahl, zählt sie sofort). Wortsalat:
// Buchstaben-Kacheln. Gegenteil: vier Antworten (Tasten 1–4). Pfeile: links/rechts (Pfeiltasten). Los/Stopp: eine große
// Tippfläche (Leertaste), fester Takt.
import type { LangCode } from '../../types.ts';
import type { DrillSpec } from '../../core/drill.ts';
import type { Rng } from '../../core/drill/util.ts';
import { sequenceTrial } from '../../core/drill/sequence.ts';
import { balanceTrial, type PanItem, type Scale, type Shape } from '../../core/drill/balance.ts';
import { anagramAccepts, anagramTrial, type AnagramTrial } from '../../core/drill/anagram.ts';
import { oppositeTrial } from '../../core/drill/opposite.ts';
import { flankerTrial, type Dir } from '../../core/drill/flanker.ts';
import { gonogoSchedule, gonogoShapeOnly, type GonogoTally } from '../../core/drill/gonogo.ts';
import { parseAnswer } from '../../core/numbers.ts';
import { getSettings } from '../../data/storage.ts';
import { h, svg } from '../../ui/dom.ts';
import { button, icon } from '../../ui/kit.ts';
import { numpad, useKeypad } from '../../ui/keypad.ts';
import { haptic } from '../../ui/fx.ts';
import { t } from '../../i18n/index.ts';

export interface DrillCtx {
  spec: DrillSpec;
  rng: Rng;
  lang: LangCode;
  /** Eingaben annehmen? (läuft, keine Pause, keine Rückmeldung gerade) */
  active(): boolean;
  /** Antwort werten; reveal = richtige Lösung als Text (bei falsch angezeigt) */
  answer(ok: boolean, reveal?: string): void;
  /** Überspringen: zählt nicht, zeigt die Lösung, dann die nächste Aufgabe */
  skip?(reveal: string): void;
  /** Runde vorbei (nur selbst getaktete Spiele) */
  finish(): void;
  /** Text für Screenreader */
  say(text: string): void;
  later(fn: () => void, ms: number): void;
}

/** Zusatzwerte fürs Ergebnis (Los/Stopp: Fehlerarten und Reaktionszeit). */
export interface DrillDetail {
  misses?: number;
  falseAlarms?: number;
  /** Mittlere Reaktionszeit der Treffer (ms) */
  rtMs?: number;
}

export interface DrillBoard {
  stage: HTMLElement;
  dock: HTMLElement;
  /** Nächste Aufgabe zeigen (auch die erste) */
  next(): void;
  /** Taste behandeln; true = verbraucht */
  key?(e: KeyboardEvent): boolean;
  pause?(): void;
  resume?(): void;
  stop?(): void;
  /** Eigene Rundendauer (Los/Stopp) statt 60 s */
  durationMs?: number;
  /** Meldet Durchgänge und Ende selbst; keine Pause zwischen den Aufgaben */
  selfPaced?: boolean;
  detail?(): DrillDetail;
}

const fmt = (n: number): string => (n < 0 ? `−${Math.abs(n)}` : String(n));

/* ---------- Zahl eintippen (Zahlenfolgen, Waage) ---------- */

interface NumberEntry {
  field: HTMLElement;
  dock: HTMLElement;
  /** Neue Aufgabe: Feld leeren, richtige Antwort merken */
  reset(answer: number): void;
  focus(): void;
}

/**
 * Antwortfeld mit Tastenfeld (Touch bzw. Einstellung „an“) oder Prüfen-Knopf; dazu „Weiter“ zum Überspringen.
 * Stimmt die getippte Zahl, zählt sie sofort (wie im Sprint); Prüfen bzw. Enter wertet eine falsche Zahl als Fehler.
 */
function numberEntry(ctx: DrillCtx): NumberEntry {
  const s = getSettings();
  const kp = useKeypad(s.keypad);
  let answer = 0;
  const input = h('input', {
    type: 'text', class: 'train-input num', inputmode: kp ? 'none' : 'numeric', autocomplete: 'off', enterkeyhint: 'done',
    'aria-label': t('common.answer'), spellcheck: 'false', autocapitalize: 'off', placeholder: ' ',
  });
  const field = h('div', { class: `train-field num drill-field${kp ? ' is-kp' : ''}` }, input, h('span', { class: 'train-caret', 'aria-hidden': 'true' }));
  const submit = (): void => {
    if (!ctx.active() || input.value.trim() === '') return;
    const v = parseAnswer(input.value);
    if (v === null) return;
    ctx.answer(v === answer, fmt(answer));
  };
  input.addEventListener('input', () => {
    if (!ctx.active() || input.value.trim() === '') return;
    if (parseAnswer(input.value) === answer) ctx.answer(true);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
  });
  const skip = button({ label: t('drill.skip'), kind: 'quiet', onClick: () => ctx.skip?.(fmt(answer)) });
  const top = h('div', { class: 'play-dock-top' }, skip);
  let dockEl: HTMLElement;
  if (kp) {
    dockEl = h('div', { class: 'drill-entry' }, top, numpad({ input, onSubmit: submit, layout: s.numpadLayout }).el);
  } else {
    const check = button({ label: t('common.check'), kind: 'primary', full: true, onClick: submit });
    const sync = (): void => { check.disabled = input.value.trim() === ''; };
    input.addEventListener('input', sync);
    sync();
    dockEl = h('div', { class: 'drill-entry' }, top, check);
  }
  return {
    field, dock: dockEl,
    reset(a) {
      answer = a;
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    },
    focus() { input.focus({ preventScroll: true }); },
  };
}

/* ---------- Zahlenfolgen ---------- */

function sequenceBoard(ctx: DrillCtx): DrillBoard {
  const entry = numberEntry(ctx);
  const row = h('p', { class: 'seq-row num' });
  const stage = h('div', { class: 'drill-board' },
    h('p', { class: 'drill-ask' }, t('drill.sequence.ask')),
    row,
    entry.field);
  return {
    stage, dock: entry.dock,
    next() {
      const tr = sequenceTrial(ctx.spec.tier, ctx.rng);
      const terms = tr.shown.map(fmt);
      row.replaceChildren(
        ...terms.map((x) => h('span', { class: 'seq-term' }, x)),
        h('span', { class: 'seq-term is-ask', 'aria-hidden': 'true' }, '?'));
      row.setAttribute('aria-label', t('drill.sequence.aria', { terms: terms.join(', ') }));
      row.classList.toggle('is-long', terms.join('').length > 18);
      entry.reset(tr.answer);
      entry.focus();
    },
  };
}

/* ---------- Waage ---------- */

const SHAPE_PATH: Record<Shape, () => SVGElement> = {
  triangle: () => svg('polygon', { points: '12,3 22,20 2,20' }),
  circle: () => svg('circle', { cx: 12, cy: 12, r: 9 }),
  square: () => svg('rect', { x: 3.5, y: 3.5, width: 17, height: 17, rx: 2 }),
  diamond: () => svg('polygon', { points: '12,2 22,12 12,22 2,12' }),
};

function shapeEl(shape: Shape, size = 28): SVGElement {
  const el = svg('svg', { class: `bal-shape is-${shape}`, viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', focusable: 'false' });
  el.append(SHAPE_PATH[shape]());
  return el;
}

const itemText = (x: PanItem): string => (typeof x === 'number' ? String(x) : t(`drill.shape.${x}`));

function pan(items: readonly PanItem[]): HTMLElement {
  return h('span', { class: 'bal-pan' },
    ...items.map((x) => (typeof x === 'number' ? h('span', { class: 'bal-weight num' }, String(x)) : shapeEl(x))));
}

function scaleEl(s: Scale): HTMLElement {
  const label = t('drill.balance.scaleAria', {
    left: s.left.map(itemText).join(` ${t('drill.balance.plus')} `),
    right: s.right.map(itemText).join(` ${t('drill.balance.plus')} `),
  });
  return h('li', { class: 'bal-scale', 'aria-label': label },
    h('span', { class: 'bal-side' }, pan(s.left)),
    h('span', { class: 'bal-fulcrum', 'aria-hidden': 'true' }),
    h('span', { class: 'bal-side' }, pan(s.right)));
}

function balanceBoard(ctx: DrillCtx): DrillBoard {
  const entry = numberEntry(ctx);
  const scales = h('ul', { class: 'bal-scales' });
  // Gesuchte Form und Antwortfeld in einer Zeile („◆ = [  ]“): spart Höhe für bis zu drei Waagen über dem Tastenfeld
  const ask = h('div', { class: 'bal-ask' });
  const stage = h('div', { class: 'drill-board' }, scales, ask);
  return {
    stage, dock: entry.dock,
    next() {
      const tr = balanceTrial(ctx.spec.tier, ctx.rng);
      scales.replaceChildren(...tr.scales.map(scaleEl));
      scales.dataset['n'] = String(tr.scales.length);
      ask.replaceChildren(
        h('span', { class: 'sr-only' }, t('drill.balance.ask', { shape: t(`drill.shape.${tr.ask}`) })),
        h('span', { class: 'bal-ask-eq', 'aria-hidden': 'true' }, shapeEl(tr.ask, 30), '='),
        entry.field);
      entry.reset(tr.answer);
      entry.focus();
    },
  };
}

/* ---------- Wortsalat ---------- */

function anagramBoard(ctx: DrillCtx): DrillBoard {
  const used = new Set<string>();
  let trial: AnagramTrial | null = null;
  /** Gelegte Kacheln (Index in trial.letters) in Reihenfolge */
  let placed: number[] = [];
  let tiles: HTMLButtonElement[] = [];
  const slots = h('p', { class: 'ana-slots', 'aria-live': 'polite' });
  const tileRow = h('div', { class: 'ana-tiles', role: 'group', 'aria-label': t('drill.anagram.lettersAria') });
  const undo = h('button', {
    type: 'button', class: 'ana-undo press', 'aria-label': t('drill.anagram.undo'), onclick: () => takeBack(),
  }, icon('backspace', 24));
  const skip = button({ label: t('drill.skip'), kind: 'quiet', onClick: () => { if (trial) ctx.skip?.(trial.answer); } });
  const stage = h('div', { class: 'drill-board' }, h('p', { class: 'drill-ask' }, t('drill.anagram.ask')), slots);
  const dockEl = h('div', { class: 'drill-entry' }, h('div', { class: 'play-dock-top' }, skip), h('div', { class: 'ana-pad' }, tileRow, undo));

  const word = (): string => (trial ? placed.map((i) => trial?.letters[i] ?? '').join('') : '');

  const paint = (): void => {
    if (!trial) return;
    const w = word();
    slots.replaceChildren(...trial.letters.map((_, i) => h('span', { class: `ana-slot${i < w.length ? ' is-filled' : ''}` }, w[i] ?? '')));
    slots.setAttribute('aria-label', t('drill.anagram.wordAria', { word: w || '–' }));
    tiles.forEach((b, i) => {
      const on = placed.includes(i);
      b.disabled = on;
      b.classList.toggle('is-used', on);
    });
    undo.disabled = placed.length === 0;
  };

  const place = (i: number): void => {
    if (!trial || !ctx.active() || placed.includes(i)) return;
    placed = [...placed, i];
    haptic('tap');
    paint();
    if (placed.length === trial.letters.length) ctx.answer(anagramAccepts(trial, word(), ctx.lang), trial.answer);
  };

  function takeBack(): void {
    if (!ctx.active() || placed.length === 0) return;
    placed = placed.slice(0, -1);
    paint();
  }

  return {
    stage, dock: dockEl,
    next() {
      trial = anagramTrial(ctx.spec.tier, ctx.rng, ctx.lang, used);
      placed = [];
      tiles = trial.letters.map((l, i) => h('button', {
        type: 'button', class: 'ana-tile press', onpointerdown: (e: Event) => e.preventDefault(), onclick: () => place(i),
      }, l));
      tileRow.replaceChildren(...tiles);
      tileRow.style.setProperty('--n', String(tiles.length));
      paint();
    },
    key(e) {
      if (!trial || !ctx.active()) return false;
      if (e.key === 'Backspace') { takeBack(); return true; }
      if (e.key.length !== 1) return false;
      const l = e.key.toUpperCase();
      const i = trial.letters.findIndex((x, k) => x === l && !placed.includes(k));
      if (i < 0) return false;
      place(i);
      return true;
    },
  };
}

/* ---------- Gegenteil ---------- */

function oppositeBoard(ctx: DrillCtx): DrillBoard {
  const used = new Set<string>();
  let answerIdx = 0;
  let options: string[] = [];
  let buttons: HTMLButtonElement[] = [];
  const word = h('p', { class: 'opp-word' });
  const choices = h('div', { class: 'train-choices', role: 'group', 'aria-label': t('drill.opposite.ask') });
  const stage = h('div', { class: 'drill-board' }, h('p', { class: 'drill-ask' }, t('drill.opposite.ask')), word);

  const choose = (i: number): void => {
    if (!ctx.active()) return;
    const ok = i === answerIdx;
    buttons.forEach((b, k) => {
      b.disabled = true;
      if (k === answerIdx) b.classList.add('is-correct');
      else if (k === i) b.classList.add('is-wrong');
      else b.classList.add('is-dim');
    });
    ctx.answer(ok, ok ? undefined : options[answerIdx]);
  };

  return {
    stage, dock: h('div', { class: 'drill-entry' }, choices),
    next() {
      const tr = oppositeTrial(ctx.spec.tier, ctx.rng, ctx.lang, used);
      answerIdx = tr.answer;
      options = tr.options;
      word.textContent = tr.word;
      buttons = tr.options.map((x, i) => h('button', { type: 'button', class: 'train-choice press', onclick: () => choose(i) },
        h('span', { class: 'train-choice-key', 'aria-hidden': 'true' }, String(i + 1)), h('span', { class: 'train-choice-text' }, x)));
      choices.replaceChildren(...buttons);
    },
    key(e) {
      if (!/^[1-4]$/.test(e.key)) return false;
      choose(Number(e.key) - 1);
      return true;
    },
  };
}

/* ---------- Pfeile ---------- */

function arrowEl(dir: Dir): SVGElement {
  const el = svg('svg', { class: `fl-arrow is-${dir}`, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' });
  el.append(svg('path', { d: dir === 'left' ? 'M20 12H5M11 5l-7 7 7 7' : 'M4 12h15M13 5l7 7-7 7' }));
  return el;
}

function flankerBoard(ctx: DrillCtx): DrillBoard {
  let answerDir: Dir = 'left';
  const row = h('p', { class: 'fl-row' });
  const stage = h('div', { class: 'drill-board' }, h('p', { class: 'drill-ask' }, t('drill.flanker.ask')), row);
  const choose = (d: Dir): void => {
    if (!ctx.active()) return;
    ctx.answer(d === answerDir);
  };
  const btn = (d: Dir): HTMLButtonElement => h('button', {
    type: 'button', class: `fl-btn press is-${d}`, 'aria-label': t(d === 'left' ? 'drill.flanker.left' : 'drill.flanker.right'),
    onpointerdown: (e: Event) => { e.preventDefault(); choose(d); },
    onclick: (e: MouseEvent) => { if (e.detail === 0) choose(d); },
  }, arrowEl(d), h('span', { class: 'fl-btn-label' }, t(d === 'left' ? 'drill.flanker.left' : 'drill.flanker.right')));
  return {
    stage, dock: h('div', { class: 'drill-entry fl-pad' }, btn('left'), btn('right')),
    next() {
      const tr = flankerTrial(ctx.spec.tier, ctx.rng);
      answerDir = tr.answer;
      row.replaceChildren(...tr.arrows.map(arrowEl));
      row.dataset['n'] = String(tr.arrows.length);
      row.setAttribute('aria-label', t('drill.flanker.rowAria', { dir: t(tr.answer === 'left' ? 'drill.flanker.dirLeft' : 'drill.flanker.dirRight') }));
      row.setAttribute('role', 'img');
    },
    key(e) {
      if (e.key === 'ArrowLeft') { choose('left'); return true; }
      if (e.key === 'ArrowRight') { choose('right'); return true; }
      return false;
    },
  };
}

/* ---------- Los / Stopp ---------- */

function gonogoBoard(ctx: DrillCtx): DrillBoard {
  const schedule = gonogoSchedule(ctx.spec.level, ctx.rng);
  const shapeOnly = gonogoShapeOnly(ctx.spec.level);
  const tally: GonogoTally = { hits: 0, misses: 0, falseAlarms: 0, correctRejections: 0 };
  const rts: number[] = [];
  let i = -1;
  let showing = false;
  let responded = false;
  let shownAt = 0;
  let timer: number | null = null;
  let stopped = false;
  /** Zuletzt gewerteter Durchgang (eine Pause wiederholt nur einen noch nicht gewerteten) */
  let scored = -1;

  const sign = h('span', { class: 'gng-sign', 'aria-hidden': 'true' });
  const pad = h('button', {
    type: 'button', class: `gng-pad press${shapeOnly ? ' is-shape-only' : ''}`, 'aria-label': t('drill.gonogo.tap'),
    onpointerdown: (e: Event) => { e.preventDefault(); tap(); },
    onclick: (e: MouseEvent) => { if (e.detail === 0) tap(); },
  }, sign);
  const stage = h('div', { class: 'drill-board gng-board' }, h('p', { class: 'drill-ask' }, t('drill.gonogo.legend')), pad);
  const tapBtn = h('button', {
    type: 'button', class: 'gng-tap press',
    onpointerdown: (e: Event) => { e.preventDefault(); tap(); },
    onclick: (e: MouseEvent) => { if (e.detail === 0) tap(); },
  }, t('drill.gonogo.tap'));

  const clear = (): void => { if (timer !== null) { clearTimeout(timer); timer = null; } };
  const at = (fn: () => void, ms: number): void => {
    clear();
    timer = window.setTimeout(() => { timer = null; if (!stopped) fn(); }, ms);
  };

  const hide = (): void => {
    showing = false;
    sign.className = 'gng-sign';
    ctx.say('');
  };

  /** Ende des Zeitfensters: nicht getippt → verpasst (Los) bzw. richtig (Stopp). */
  const close = (): void => {
    const tr = schedule[i];
    if (!tr) return;
    if (!responded) {
      scored = i;
      if (tr.stop) { tally.correctRejections += 1; ctx.answer(true); } else { tally.misses += 1; ctx.answer(false); }
    }
    hide();
    step();
  };

  const show = (): void => {
    const tr = schedule[i];
    if (!tr) return;
    showing = true;
    responded = false;
    shownAt = performance.now();
    sign.className = `gng-sign is-on ${tr.stop ? 'is-stop' : 'is-go'}`;
    ctx.say(t(tr.stop ? 'drill.gonogo.stop' : 'drill.gonogo.go'));
    at(close, tr.windowMs);
  };

  function step(): void {
    i += 1;
    const tr = schedule[i];
    if (!tr) { ctx.finish(); return; }
    at(show, tr.gapMs);
  }

  function tap(): void {
    if (!ctx.active() || !showing || responded) return;
    const tr = schedule[i];
    if (!tr) return;
    responded = true;
    scored = i;
    if (tr.stop) {
      tally.falseAlarms += 1;
      ctx.answer(false);
    } else {
      tally.hits += 1;
      rts.push(performance.now() - shownAt);
      haptic('tap');
      ctx.answer(true);
      hide();
    }
  }

  return {
    stage, dock: h('div', { class: 'drill-entry' }, tapBtn),
    durationMs: schedule.reduce((s, x) => s + x.gapMs + x.windowMs, 0),
    selfPaced: true,
    next() { step(); },
    key(e) {
      if (e.key !== ' ' && e.key !== 'Enter') return false;
      if (!e.repeat) tap();
      return true;
    },
    // Pause: der laufende Durchgang zählt nicht und beginnt danach neu (mit seiner Pause davor)
    pause() { clear(); hide(); },
    resume() { if (scored !== i) i -= 1; step(); },
    stop() { stopped = true; clear(); },
    detail() {
      const rtMs = rts.length ? Math.round(rts.reduce((s, x) => s + x, 0) / rts.length) : undefined;
      return { misses: tally.misses, falseAlarms: tally.falseAlarms, ...(rtMs !== undefined ? { rtMs } : {}) };
    },
  };
}

export const BOARDS: Record<DrillSpec['game'], (ctx: DrillCtx) => DrillBoard> = {
  sequence: sequenceBoard,
  balance: balanceBoard,
  anagram: anagramBoard,
  opposite: oppositeBoard,
  flanker: flankerBoard,
  gonogo: gonogoBoard,
};
