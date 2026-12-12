// Fokus · Schimpanse (Fokus-Modus): Zahlen 1 … n auf einem sonst leeren Raster (5 × 7). Ohne Uhr: Man schaut, solange
// man will; sobald die 1 getippt ist, sind alle übrigen verdeckt. Geschafft → eine Zahl mehr; ein falscher Tipp zeigt kurz,
// wo die Zahlen lagen, und zählt als Fehler; nach drei Fehlern endet die Serie (Logik: core/focus.ts chimp*).
// Danach das Ergebnis mit Rekord; „Nochmal“ startet eine neue Serie.
import type { ChimpRun, ChimpTrial } from '../../core/focus.ts';
import {
  CHIMP_COLS, CHIMP_ROWS, CHIMP_STRIKES, chimpLayout, chimpTap, chimpTrialDone, createChimpRun, createChimpTrial, focusMode,
  updateChimpStats,
} from '../../core/focus.ts';
import { fmt } from '../../core/numbers.ts';
import { addSession, getSettings, setSettings } from '../../data/storage.ts';
import { newId } from '../../data/ids.ts';
import { app, h, appendChildren } from '../../ui/dom.ts';
import { go } from '../../router.ts';
import { button, focusHead, fold, insight, list, row } from '../../ui/kit.ts';
import { haptic } from '../../ui/fx.ts';
import { setTitle } from '../../ui/title.ts';
import { bindResultKeys } from '../../ui/modal.ts';
import { tapGuard } from '../../ui/dock.ts';
import { playDock } from '../play-ui.ts';
import { t } from '../../i18n/index.ts';
import { maybeAskForReview } from '../../features/app-store.ts';
import { updateProgressRewards } from '../../features/rewards.ts';
import { rewardBlock } from '../../ui/rewards.ts';
import { resultNudge } from '../../features/nudge.ts';
import { gameName } from './launch.ts';
import { moveFocusSpatial } from '../../ui/keys.ts';

/** Nach einem geschafften Versuch kurz innehalten, dann kommt der nächste (eine Zahl mehr) */
const NEXT_MS = 700;
/** Nach einem Fehler: so lange zeigt das Feld, wo die Zahlen lagen */
const FAIL_MS = 1600;

/** Spielt eine Serie; onDone(run, ms) kommt genau einmal. Liefert die Aufräum-Funktion. */
export function renderChimp(onDone: (run: ChimpRun, ms: number) => void): () => void {
  const startedAt = Date.now();
  const timers = new Set<number>();
  let run = createChimpRun();
  let trial: ChimpTrial = createChimpTrial(run.n);
  let busy = false;
  let closed = false;
  let buttons = new Map<number, HTMLButtonElement>();

  const later = (fn: () => void, ms: number): void => {
    const id = window.setTimeout(() => { timers.delete(id); if (!closed) fn(); }, ms);
    timers.add(id);
  };

  const count = h('p', { class: 'fx-chimp-count num' });
  const strikeDots = Array.from({ length: CHIMP_STRIKES }, () => h('span', { class: 'fx-strike' }));
  const strikes = h('p', { class: 'fx-strikes' }, ...strikeDots);
  const board = h('div', { class: 'fx-chimp', role: 'group' });
  board.style.setProperty('--cols', String(CHIMP_COLS));
  board.style.setProperty('--rows', String(CHIMP_ROWS));
  const hint = h('p', { class: 'fx-chimp-hint' }, t('focus.chimpHint'));
  const status = h('p', { class: 'sr-only', 'aria-live': 'polite' });

  const paintStatus = (): void => {
    count.replaceChildren(h('span', { class: 'rise' }, t('focus.chimpCount', { n: run.n })));
    strikeDots.forEach((d, i) => d.classList.toggle('is-on', i < run.strikes));
    strikes.setAttribute('aria-label', t('focus.chimpStrikes', { n: run.strikes, max: CHIMP_STRIKES }));
  };

  const end = (): void => { onDone(run, Date.now() - startedAt); };

  const onTap = (value: number, btn: HTMLButtonElement): void => {
    if (busy || trial.done) return;
    trial = chimpTap(trial, value);
    if (trial.failed) {
      busy = true;
      btn.classList.add('is-miss');
      buttons.get(trial.next)?.classList.add('is-target');
      for (const b of buttons.values()) b.removeAttribute('aria-label');
      board.classList.add('is-revealed');
      run = chimpTrialDone(run, false);
      haptic('soft');
      paintStatus();
      status.textContent = t('focus.chimpFailAria', { n: run.strikes, max: CHIMP_STRIKES });
      later(() => (run.done ? end() : newTrial()), FAIL_MS);
      return;
    }
    btn.classList.add('is-gone');
    btn.setAttribute('aria-hidden', 'true');
    btn.tabIndex = -1;
    haptic('tap');
    if (value === 1) {
      // Ab jetzt verdeckt: nur noch Knöpfe, ohne Beschriftung (auch für Screenreader)
      board.classList.add('is-masked');
      hint.classList.add('is-spent'); // unsichtbar, behält aber seinen Platz: das Spielfeld verrutscht nicht
      for (const [v, b] of buttons) if (v > 1) b.setAttribute('aria-label', t('focus.hiddenAria'));
    }
    if (!trial.done) return;
    busy = true;
    board.classList.add('is-cleared');
    run = chimpTrialDone(run, true);
    if (!run.done) status.textContent = t('focus.chimpOkAria', { n: run.n });
    later(() => (run.done ? end() : newTrial()), NEXT_MS);
  };

  function newTrial(): void {
    trial = createChimpTrial(run.n);
    busy = false;
    const cells = chimpLayout(run.n);
    const byCell = new Map(cells.map((cell, i) => [cell, i + 1] as const));
    buttons = new Map();
    board.className = 'fx-chimp';
    board.setAttribute('aria-label', t('focus.boardAria', { n: run.n }));
    const slots: HTMLElement[] = [];
    for (let c = 0; c < CHIMP_COLS * CHIMP_ROWS; c += 1) {
      const v = byCell.get(c);
      if (v === undefined) { slots.push(h('span', { class: 'fx-slot', 'aria-hidden': 'true' })); continue; }
      const btn = h('button', { type: 'button', class: 'fx-cell num' }, h('span', null, String(v)));
      btn.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        onTap(v, btn);
      });
      btn.addEventListener('click', (e) => { if (e.detail === 0) onTap(v, btn); });
      buttons.set(v, btn);
      slots.push(btn);
    }
    board.replaceChildren(...slots);
    paintStatus();
    status.textContent = t('focus.chimpShowAria', { n: run.n });
  }

  app.replaceChildren();
  appendChildren(app, [
    focusHead({ title: gameName('chimp') }),
    h('div', { class: 'stage fx-stage is-chimp' },
      h('div', { class: 'fx-status' }, count, strikes),
      h('div', { class: 'fx-board' }, board),
      hint),
    status,
  ]);
  setTitle(gameName('chimp'));
  newTrial();
  // Tastatur (2.6.2): Pfeile springen zum nächsten Feld in der Richtung, Enter/Leertaste tippt es
  const onArrow = (e: KeyboardEvent): void => {
    if (!closed && !busy && moveFocusSpatial(board, e)) e.preventDefault();
  };
  document.addEventListener('keydown', onArrow);

  return (): void => {
    closed = true;
    document.removeEventListener('keydown', onArrow);
    for (const id of timers) clearTimeout(id);
    timers.clear();
  };
}

export interface ChimpResultActions {
  onAgain: () => void;
  onLaunch: () => void;
  /** Ziel von „Fertig“ (Standard Heute; v16: aus Spiele gestartet → Gedächtnis) */
  doneHref?: string;
}

/** Wertet die Serie aus (Rekord, Session) und zeichnet das Ergebnis; liefert die Aufräum-Funktion. */
export function renderChimpResult(run: ChimpRun, ms: number, { onAgain, onLaunch, doneHref = '#/' }: ChimpResultActions): () => void {
  const before = getSettings().focusChimp;
  const after = updateChimpStats(before, run);
  setSettings({ focusChimp: after });
  // Erst ab der zweiten Serie ein „Rekord“: beim ersten Mal steht stattdessen, wie die Serie funktioniert
  const newRecord = before.rounds > 0 && after.best > before.best;
  const mode = focusMode('chimp');
  addSession({
    id: newId(), ts: Date.now(), mode, n: run.trials, correct: run.cleared, points: run.points,
    avgTimeMs: run.trials > 0 ? Math.round(ms / run.trials) : 0,
  });
  const rewards = rewardBlock(updateProgressRewards());
  const nudge = resultNudge({ mode, n: run.trials, correct: run.cleared, startedAt: Date.now() - ms, newBest: newRecord, ranked: false });

  const title = h('h1', { class: 'play-result-title num', tabindex: '-1' },
    run.best > 0 ? t('focus.chimpResult', { n: run.best }) : t('focus.chimpResultNone'));
  const resultDock = playDock(
    button({ label: t('common.again'), kind: 'primary', icon: 'play', full: true, onClick: onAgain }),
    h('div', { class: 'play-dock-row' },
      button({ label: t('focus.pickGame'), icon: 'grid', onClick: onLaunch }),
      button({ label: t('focus.done'), href: doneHref })));
  // Ein letzter Tipp aufs Feld träfe sonst gleich „Nochmal“; Enter gilt sofort
  tapGuard(resultDock);

  app.replaceChildren();
  appendChildren(app, [
    h('div', { class: 'stage is-start' },
      h('header', { class: 'play-result-head' },
        h('p', { class: 'play-result-sub' }, `${t('focus.title')} · ${gameName('chimp')}`),
        title,
        h('p', { class: 'play-result-meta num' },
          `${fmt(run.points)} ${t('common.points')} · ${t('focus.chimpMeta', { ok: run.cleared, trials: run.trials })}`)),
      nudge,
      newRecord ? insight({ icon: 'trophy', tone: 'good', title: t('focus.chimpNewRecord', { n: after.best }), text: t('focus.chimpNewRecordText') }) : null,
      before.rounds === 0 ? insight({ icon: 'info', tone: 'accent', title: gameName('chimp'), text: t('focus.chimpStartText') }) : null,
      rewards,
      fold({
        label: t('focus.detailsTitle'),
        children: [list([
          row({ label: t('focus.rowTrials'), value: String(run.trials) }),
          row({ label: t('focus.rowCleared'), value: String(run.cleared) }),
          row({ label: t('focus.rowRecord'), value: after.best > 0 ? t('focus.recordChimp', { n: after.best }) : t('focus.noValue') }),
          row({ label: t('focus.rowRounds'), value: String(after.rounds) }),
        ])],
      })),
    resultDock,
  ]);
  setTitle(t('common.roundDone'));
  title.focus({ preventScroll: true });
  const unbind = bindResultKeys(onAgain, () => go(doneHref));
  const cancelReview = maybeAskForReview({ correct: run.cleared, n: Math.max(1, run.trials), newBest: newRecord });
  return () => { cancelReview(); unbind(); };
}
