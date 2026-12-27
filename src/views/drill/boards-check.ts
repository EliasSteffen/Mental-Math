// Denkspiele v17 · Stimmt das?, Was ist größer? (PLAN-v17 §4.4, §4.5). Zwei Knöpfe bzw. zwei Karten, Tasten ← →.
// Erzeuger stehen DOM-frei in core/math/verify.ts und core/math/compare.ts; Treffer zählt sofort (pointerdown wie bei den Pfeilen).
import { verifyTrial } from '../../core/math/verify.ts';
import { compareTrial, type CompareTrial } from '../../core/math/compare.ts';
import { h } from '../../ui/dom.ts';
import { t } from '../../i18n/index.ts';
import type { DrillBoard, DrillCtx } from './boards-kit.ts';

type Game = 'verify' | 'compare';

/** Knopf, der schon beim Berühren wertet (Tastatur/Screenreader über click mit detail 0) */
function tapButton(cls: string, label: string, onPick: () => void, ...children: (Node | string)[]): HTMLButtonElement {
  return h('button', {
    type: 'button', class: `${cls} press`, 'aria-label': label,
    onpointerdown: (e: Event) => { e.preventDefault(); onPick(); },
    onclick: (e: MouseEvent) => { if (e.detail === 0) onPick(); },
  }, ...children);
}

/* ---------- Stimmt das? ---------- */

function verifyBoard(ctx: DrillCtx): DrillBoard {
  let truth = true;
  let right = '';
  const card = h('p', { class: 'chk-card num', role: 'img' });
  const stage = h('div', { class: 'drill-board chk-board' }, h('p', { class: 'drill-ask' }, t('drill.verify.ask')), card);
  /** Wahr/falsch gleichmäßig verteilen: aus jedem Viererblock genau zwei und zwei, gemischt */
  let bag: boolean[] = [];
  const draw = (): boolean => {
    if (bag.length === 0) {
      bag = [true, true, false, false];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(ctx.rng() * (i + 1));
        [bag[i], bag[j]] = [bag[j] as boolean, bag[i] as boolean];
      }
    }
    return bag.pop() as boolean;
  };
  const choose = (says: boolean): void => {
    if (!ctx.active()) return;
    ctx.answer(says === truth, says === truth ? undefined : right);
  };
  const yes = tapButton('chk-btn is-yes', t('drill.verify.yes'), () => choose(true),
    h('span', { class: 'chk-btn-label' }, t('drill.verify.yes')), h('span', { class: 'chk-key', 'aria-hidden': 'true' }, '→'));
  const no = tapButton('chk-btn is-no', t('drill.verify.no'), () => choose(false),
    h('span', { class: 'chk-key', 'aria-hidden': 'true' }, '←'), h('span', { class: 'chk-btn-label' }, t('drill.verify.no')));
  return {
    stage, dock: h('div', { class: 'drill-entry chk-pad' }, no, yes),
    next() {
      const tr = verifyTrial(ctx.spec.tier, ctx.spec.step, ctx.rng, draw());
      truth = tr.truth;
      right = tr.right;
      card.textContent = tr.statement;
      card.setAttribute('aria-label', t('drill.verify.aria', { statement: tr.statement }));
      card.classList.toggle('is-long', tr.statement.length > 17);
    },
    key(e) {
      if (e.key === 'ArrowLeft') { choose(false); return true; }
      if (e.key === 'ArrowRight') { choose(true); return true; }
      return false;
    },
  };
}

/* ---------- Was ist größer? ---------- */

function compareBoard(ctx: DrillCtx): DrillBoard {
  let trial: CompareTrial | null = null;
  const sideEls = (['left', 'right'] as const).map((side) => {
    const text = h('span', { class: 'cmp-text num' });
    const value = h('span', { class: 'cmp-value num', 'aria-hidden': 'true' });
    const btn = tapButton('cmp-card', '', () => choose(side === 'left'), text, value);
    return { btn, text, value };
  });
  const [L, R] = sideEls as [typeof sideEls[number], typeof sideEls[number]];
  const stage = h('div', { class: 'drill-board chk-board' },
    h('p', { class: 'drill-ask' }, t('drill.compare.ask')),
    h('div', { class: 'cmp-pair' }, L.btn, R.btn));

  const choose = (left: boolean): void => {
    if (!ctx.active() || !trial) return;
    const ok = left === trial.leftBigger;
    if (ok) { ctx.answer(true); return; }
    // Fehlgriff: beide Werte zeigen
    L.value.textContent = trial.left.shown;
    R.value.textContent = trial.right.shown;
    stage.classList.add('is-reveal');
    (trial.leftBigger ? L : R).btn.classList.add('is-bigger');
    ctx.answer(false, t('drill.compare.reveal', { a: trial.left.shown, b: trial.right.shown }));
  };
  return {
    // Hinweis im Dock: auf Touch-Geräten „antippen“, mit Maus und Tastatur die Pfeiltasten
    stage, dock: h('div', { class: 'chk-hint', 'aria-hidden': 'true' },
      h('span', { class: 'chk-hint-touch' }, t('drill.compare.hintTouch')),
      h('span', { class: 'chk-hint-keys' }, t('drill.compare.hint'))),
    next() {
      trial = compareTrial(ctx.spec.tier, ctx.spec.step, ctx.rng);
      stage.classList.remove('is-reveal');
      L.btn.classList.remove('is-bigger');
      R.btn.classList.remove('is-bigger');
      for (const [el, s, name] of [[L, trial.left, 'left'], [R, trial.right, 'right']] as const) {
        el.text.textContent = s.text;
        el.value.textContent = '';
        el.btn.setAttribute('aria-label', t('drill.compare.cardAria', { side: t(`drill.compare.${name}`), text: s.text }));
        el.text.classList.toggle('is-long', s.text.length > 11);
      }
    },
    key(e) {
      if (e.key === 'ArrowLeft') { choose(true); return true; }
      if (e.key === 'ArrowRight') { choose(false); return true; }
      return false;
    },
  };
}

export const CHECK_BOARDS: Record<Game, (ctx: DrillCtx) => DrillBoard> = {
  verify: verifyBoard,
  compare: compareBoard,
};
