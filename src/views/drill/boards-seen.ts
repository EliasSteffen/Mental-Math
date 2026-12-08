// Denkspiele v17 · Schon gesehen? (PLAN-v17 §2.6): Wörter erscheinen nacheinander, der Spieler sagt „Neu“ oder „Schon
// gesehen“. Folge und Zeitfenster kommen aus core/drill/seen.ts. Nach 3 Fehlern endet die Runde (ctx.finish), ein
// verpasstes Zeitfenster zählt als Fehler. Tasten: ← / N / 1 = Neu, → / S / 2 = Schon gesehen.
import { seenStream, seenTier, type SeenTrial } from '../../core/drill/seen.ts';
import { h } from '../../ui/dom.ts';
import { t } from '../../i18n/index.ts';
import type { DrillBoard, DrillCtx } from './boards-kit.ts';

type Game = 'seen';

/** Fehler, nach denen die Runde endet */
const MAX_ERRORS = 3;
/** Kurze Pause, damit die Rückmeldung zum dritten Fehler lesbar bleibt, bevor die Runde endet */
const END_DELAY_MS = 700;

function seenBoard(ctx: DrillCtx): DrillBoard {
  const cfg = seenTier(ctx.spec.tier);
  let trials: SeenTrial[] = seenStream(ctx.lang, ctx.spec.tier, ctx.rng);
  let i = -1;
  let current: SeenTrial | null = null;
  let errors = 0;
  let ending = false;
  let stopped = false;
  let timer: number | null = null;

  const word = h('p', { class: 'seen-word', role: 'img' });
  const bar = h('span', { class: 'seen-window-bar' });
  const windowEl = h('div', { class: 'seen-window', 'aria-hidden': 'true', hidden: cfg.windowMs === null }, bar);
  const stage = h('div', { class: 'drill-board seen-board' },
    h('p', { class: 'drill-ask' }, t('drill.seen.ask')),
    h('div', { class: 'seen-card' }, word),
    windowEl);

  const clear = (): void => { if (timer !== null) { clearTimeout(timer); timer = null; } };

  /** Zeitfenster starten (neu starten nach einer Pause); die Leiste läuft per CSS-Animation */
  const startWindow = (): void => {
    clear();
    if (cfg.windowMs === null || current === null) return;
    bar.style.animation = 'none';
    void bar.offsetWidth;
    bar.style.animation = '';
    bar.style.setProperty('--seen-ms', `${cfg.windowMs}ms`);
    windowEl.classList.add('is-on');
    timer = window.setTimeout(() => { timer = null; if (!stopped) late(); }, cfg.windowMs);
  };
  const stopWindow = (): void => {
    clear();
    windowEl.classList.remove('is-on');
  };

  const reveal = (tr: SeenTrial): string => {
    if (tr.seen) return t('drill.seen.revealSeen');
    return tr.similarTo ? t('drill.seen.revealSimilar', { word: tr.similarTo }) : t('drill.seen.revealNew');
  };

  const settle = (ok: boolean, tr: SeenTrial): void => {
    stopWindow();
    current = null;
    if (!ok) {
      errors += 1;
      if (errors >= MAX_ERRORS) {
        ending = true;
        ctx.later(() => ctx.finish(), END_DELAY_MS);
      }
    }
    ctx.answer(ok, ok ? undefined : reveal(tr));
  };

  /** Zeitfenster verpasst */
  function late(): void {
    if (current === null || !ctx.active()) return;
    settle(false, current);
  }

  const choose = (saySeen: boolean): void => {
    if (current === null || !ctx.active()) return;
    settle(saySeen === current.seen, current);
  };

  const btn = (seenBtn: boolean): HTMLButtonElement => h('button', {
    type: 'button', class: `seen-btn press is-${seenBtn ? 'seen' : 'new'}`,
    onpointerdown: (e: Event) => { e.preventDefault(); choose(seenBtn); },
    onclick: (e: MouseEvent) => { if (e.detail === 0) choose(seenBtn); },
  }, h('span', { class: 'seen-btn-label' }, t(seenBtn ? 'drill.seen.seenBtn' : 'drill.seen.newBtn')),
    h('span', { class: 'seen-btn-key', 'aria-hidden': 'true' }, seenBtn ? '→' : '←'));

  return {
    stage, dock: h('div', { class: 'drill-entry seen-pad', role: 'group', 'aria-label': t('drill.seen.ask') }, btn(false), btn(true)),
    next() {
      if (ending || stopped) return;
      i += 1;
      if (i >= trials.length) { trials = seenStream(ctx.lang, ctx.spec.tier, ctx.rng); i = 0; }
      current = trials[i] as SeenTrial;
      word.replaceChildren(h('span', { class: 'rise' }, current.word));
      word.setAttribute('aria-label', current.word);
      word.classList.toggle('is-long', current.word.length > 7);
      ctx.say(current.word);
      startWindow();
    },
    key(e) {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'n' || k === '1') { choose(false); return true; }
      if (k === 'arrowright' || k === 's' || k === '2') { choose(true); return true; }
      return false;
    },
    pause() { stopWindow(); },
    resume() { startWindow(); },
    stop() { stopped = true; stopWindow(); },
  };
}

export const SEEN_BOARDS: Record<Game, (ctx: DrillCtx) => DrillBoard> = {
  seen: seenBoard,
};
