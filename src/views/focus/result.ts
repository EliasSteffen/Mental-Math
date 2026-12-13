// Fokus · Ergebnis (Fokus-Modus): Kopf („Alle 25 in 27,4 s“ bzw. „18 von 25 gefunden“), Punkte und Fehlgriffe, dann das
// neue Level (rauf, bleibt, runter – mit Grund) und ein neuer Rekord. Dock: „Weiter · Level N“ startet sofort die nächste
// Runde; „Spielart“ führt zurück zu den drei Karten, „Fertig“ nach Heute. Details aufklappbar.
import type { FocusPlay, FocusResult } from '../../core/focus.ts';
import type { FocusProgress } from '../../types.ts';
import { FOCUS_MAX_LEVEL, allowedMisses, focusMode, scoreFocus, updateProgress } from '../../core/focus.ts';
import { fmt, fmtSeconds } from '../../core/numbers.ts';
import { addSession, getSettings, setSettings } from '../../data/storage.ts';
import { newId } from '../../data/ids.ts';
import { app, h, appendChildren } from '../../ui/dom.ts';
import { go } from '../../router.ts';
import { button, fold, insight, list, row } from '../../ui/kit.ts';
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

function missText(n: number): string {
  if (n === 0) return t('focus.missNone');
  return n === 1 ? t('focus.missOne') : t('focus.missMany', { n });
}

/** Was mit dem Level passiert und warum – als ruhiger Hinweis. */
function levelInsight(o: { from: number; to: number; cleared: boolean; misses: number; allowed: number }): HTMLElement {
  const { from, to } = o;
  if (to > from) {
    return insight({
      icon: 'upload', tone: 'good', title: t('focus.levelUp', { n: to }),
      text: to - from > 1 ? t('focus.levelUpJump') : t('focus.levelUpText'),
    });
  }
  if (to < from) return insight({ icon: 'download', tone: 'accent', title: t('focus.levelDown', { n: to }), text: t('focus.levelDownText') });
  if (from === FOCUS_MAX_LEVEL && o.cleared && o.misses <= o.allowed) {
    return insight({ icon: 'trophy', tone: 'good', title: t('focus.levelMax'), text: t('focus.levelMaxText') });
  }
  return insight({
    icon: 'target', tone: 'accent', title: t('focus.levelStay', { n: to }),
    text: o.cleared ? t('focus.levelStayMisses', { n: o.misses, max: o.allowed }) : t('focus.levelStayClose'),
  });
}

export interface ResultActions {
  /** Nächste Runde derselben Spielart (mit dem neuen Level) */
  onNext: () => void;
  /** Zurück zur Wahl der Spielart (v19: ohne, seit nur die Tafel bleibt – dann kein Knopf) */
  onLaunch?: () => void;
  /** Ziel von „Fertig“ (Standard Heute; v16: aus Spiele gestartet → der Bereich) */
  doneHref?: string;
}

export interface FocusRound {
  r: FocusResult;
  before: FocusProgress | undefined;
  after: FocusProgress;
  /** Neuer Rekord (erst ab dem zweiten geschafften Level: beim ersten feiert schon der Aufstieg) */
  newTop: boolean;
}

/** Wertet die Runde aus und speichert Level und Runde (v16: auch fürs Workout, ohne Ergebnis-Bildschirm). */
export function recordFocusRound(play: FocusPlay): FocusRound {
  const r = scoreFocus(play);
  const { spec } = play;
  const levels = getSettings().focusLevels;
  const before = levels[spec.game];
  const after = updateProgress(before, spec, r);
  setSettings({ focusLevels: { ...levels, [spec.game]: after } });
  const newTop = (before?.top ?? 0) > 0 && after.top > (before?.top ?? 0);
  // Zählt wie Ketten und Parallel fürs Tagesziel (keine Attempts: Skills und XP bleiben unberührt)
  addSession({
    id: newId(), ts: Date.now(), mode: focusMode(spec.game), n: r.total, correct: r.found, points: r.points,
    avgTimeMs: r.found > 0 ? Math.round(r.ms / r.found) : 0,
  });
  return { r, before, after, newTop };
}

/** Wertet die Runde aus, speichert Level und Runde und zeichnet das Ergebnis; liefert die Aufräum-Funktion. */
export function renderResult(play: FocusPlay, { onNext, onLaunch, doneHref = '#/' }: ResultActions): () => void {
  const { spec } = play;
  const { r, after, newTop } = recordFocusRound(play);
  const mode = focusMode(spec.game);
  const rewards = rewardBlock(updateProgressRewards());
  const nudge = resultNudge({ mode, n: r.total, correct: r.found, startedAt: Date.now() - r.ms, newBest: newTop, ranked: false });
  const allowed = allowedMisses(r.total);

  const title = h('h1', { class: 'play-result-title num', tabindex: '-1' },
    r.cleared ? t('focus.resultCleared', { n: r.total, time: fmtSeconds(r.ms) }) : t('focus.resultPartial', { found: r.found, total: r.total }));

  const resultDock = playDock(
    button({ label: t('focus.nextRound'), meta: t('common.levelN', { n: after.level }), kind: 'primary', icon: 'play', full: true, onClick: onNext }),
    onLaunch
      ? h('div', { class: 'play-dock-row' },
        button({ label: t('focus.pickGame'), icon: 'grid', onClick: onLaunch }),
        button({ label: t('focus.done'), href: doneHref }))
      : button({ label: t('focus.done'), href: doneHref, full: true }));
  // Ein letzter Tipp aufs Spielfeld träfe sonst gleich „Weiter“; Enter gilt sofort
  tapGuard(resultDock);

  app.replaceChildren();
  appendChildren(app, [
    h('div', { class: 'stage is-start' },
      h('header', { class: 'play-result-head' },
        h('p', { class: 'play-result-sub' }, `${t('focus.title')} · ${gameName(spec.game)} · ${t('common.levelN', { n: spec.level })}`),
        title,
        h('p', { class: 'play-result-meta num' }, `${fmt(r.points)} ${t('common.points')} · ${missText(r.misses)}`)),
      nudge,
      levelInsight({ from: spec.level, to: after.level, cleared: r.cleared, misses: r.misses, allowed }),
      newTop ? insight({ icon: 'trophy', tone: 'good', title: t('focus.newRecord', { n: after.top }), text: t('focus.newRecordText', { game: gameName(spec.game) }) }) : null,
      rewards,
      fold({
        label: t('focus.detailsTitle'),
        children: [list([
          row({ label: t('focus.rowTime'), value: fmtSeconds(r.ms) }),
          row({ label: t('focus.rowFound'), value: t('focus.progress', { found: r.found, total: r.total }) }),
          row({ label: t('focus.rowMisses'), value: t('focus.missesOf', { n: r.misses, max: allowed }) }),
          row({ label: t('focus.rowPace'), value: t('focus.paceValue', { n: r.perMinute }) }),
          row({ label: t('focus.rowRecord'), value: after.top > 0 ? t('common.levelN', { n: after.top }) : t('focus.noValue') }),
          row({ label: t('focus.rowRounds'), value: String(after.rounds) }),
        ])],
      })),
    resultDock,
  ]);
  setTitle(t('common.roundDone'));
  title.focus({ preventScroll: true });
  const unbind = bindResultKeys(onNext, () => go(doneHref));
  const cancelReview = maybeAskForReview({ correct: r.found, n: r.total, newBest: newTop });
  return () => { cancelReview(); unbind(); };
}
