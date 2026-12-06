// Fokus · Ergebnis (Fokus-Modus) wie bei Parallel: Kopf („Alle 25 in 27,4 s“ bzw. „18 von 25 gefunden“), Punkte und
// Fehlgriffe, ruhige Hinweise (Bestzeit, nächstes Level), Details als Liste; Dock „Einstellungen“ / „Fertig“ + „Nochmal“.
import type { FocusPlay } from '../../core/focus.ts';
import { focusBestKey, focusMode, scoreFocus, updateFocusBest } from '../../core/focus.ts';
import { fmt, fmtSeconds } from '../../core/numbers.ts';
import { addSession, getSettings, setSettings } from '../../data/storage.ts';
import { newId } from '../../data/ids.ts';
import { app, h, appendChildren } from '../../ui/dom.ts';
import { go } from '../../router.ts';
import { button, group, insight, list, row } from '../../ui/kit.ts';
import { setTitle } from '../../ui/title.ts';
import { bindResultKeys } from '../../ui/modal.ts';
import { tapGuard } from '../../ui/dock.ts';
import { playDock } from '../play-ui.ts';
import { t } from '../../i18n/index.ts';
import { maybeAskForReview } from '../../features/app-store.ts';
import { updateProgressRewards } from '../../features/rewards.ts';
import { rewardBlock } from '../../ui/rewards.ts';
import { resultNudge } from '../../features/nudge.ts';
import { gameName } from './setup.ts';

/** Vorschlag „nächstes Level“: alle gefunden, höchstens 2 Fehlgriffe und mindestens ein Viertel der Zeit übrig. */
export function suggestsLevelUp(o: { cleared: boolean; misses: number; ms: number; durationMs: number; level: number }): boolean {
  return o.cleared && o.level < 3 && o.misses <= 2 && o.ms <= o.durationMs * 0.75;
}

function missText(n: number): string {
  if (n === 0) return t('focus.missNone');
  return n === 1 ? t('focus.missOne') : t('focus.missMany', { n });
}

export interface ResultActions {
  onAgain: () => void;
  onSettings: () => void;
}

/** Wertet die Runde aus, speichert Bestwert und Runde und zeichnet das Ergebnis; liefert die Aufräum-Funktion. */
export function renderResult(play: FocusPlay, { onAgain, onSettings }: ResultActions): () => void {
  const r = scoreFocus(play);
  const { game, level, durationMs } = play.config;
  const key = focusBestKey(game, level);
  const bests = getSettings().focusBest;
  const before = bests[key];
  const { best, newBest } = updateFocusBest(before, r);
  setSettings({ focusBest: { ...bests, [key]: best } });
  // Zählt wie Ketten und Parallel fürs Tagesziel (keine Attempts: Skills und XP bleiben unberührt)
  const mode = focusMode(game);
  addSession({
    id: newId(), ts: Date.now(), mode, n: r.total, correct: r.found, points: r.points,
    avgTimeMs: r.found > 0 ? Math.round(r.ms / r.found) : 0,
  });
  const rewards = rewardBlock(updateProgressRewards());
  const nudge = resultNudge({ mode, n: r.total, correct: r.found, startedAt: Date.now() - r.ms, newBest, ranked: false });

  const title = h('h1', { class: 'play-result-title num', tabindex: '-1' },
    r.cleared ? t('focus.resultCleared', { n: r.total, time: fmtSeconds(r.ms) }) : t('focus.resultPartial', { found: r.found, total: r.total }));
  const firstClear = newBest && (before?.ms ?? 0) === 0;

  const resultDock = playDock(
    h('div', { class: 'play-dock-row' },
      button({ label: t('focus.settings'), icon: 'gear', onClick: onSettings }),
      button({ label: t('focus.done'), href: '#/' })),
    button({ label: t('common.again'), kind: 'primary', full: true, onClick: onAgain }));
  // Ein letzter Tipp aufs Spielfeld träfe sonst gleich „Nochmal“; Enter gilt sofort
  tapGuard(resultDock);

  app.replaceChildren();
  appendChildren(app, [
    h('div', { class: 'stage is-start' },
      h('header', { class: 'play-result-head' },
        h('p', { class: 'play-result-sub' }, `${t('focus.title')} · ${gameName(game)} · ${t('common.levelN', { n: level })}`),
        title,
        h('p', { class: 'play-result-meta num' }, `${fmt(r.points)} ${t('common.points')} · ${missText(r.misses)}`)),
      nudge,
      newBest ? insight({
        icon: 'trophy', tone: 'good', title: t('focus.newBest'),
        text: firstClear ? t('focus.newBestFirst', { n: r.total }) : t('focus.newBestText', { time: fmtSeconds(r.ms), n: r.total }),
      }) : null,
      suggestsLevelUp({ cleared: r.cleared, misses: r.misses, ms: r.ms, durationMs, level })
        ? insight({ icon: 'upload', tone: 'accent', title: t('focus.levelUp', { n: level + 1 }), text: t('focus.levelUpText') })
        : null,
      rewards,
      group(t('focus.detailsTitle'), list([
        row({ label: t('focus.rowTime'), value: fmtSeconds(r.ms) }),
        row({ label: t('focus.rowFound'), value: t('focus.progress', { found: r.found, total: r.total }) }),
        row({ label: t('focus.rowMisses'), value: String(r.misses) }),
        row({ label: t('focus.rowPace'), value: t('focus.paceValue', { n: r.perMinute }) }),
        row({ label: t('focus.rowBest'), value: best.ms > 0 ? fmtSeconds(best.ms) : t('focus.noValue') }),
      ]))),
    resultDock,
  ]);
  setTitle(t('common.roundDone'));
  title.focus({ preventScroll: true });
  const unbind = bindResultKeys(onAgain, () => go('#/'));
  const cancelReview = maybeAskForReview({ correct: r.found, n: r.total, newBest });
  return () => { cancelReview(); unbind(); };
}
