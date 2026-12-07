// Fokus-Spiele (Fokus-Modus): Spielstart (Karten „Suchen“ und „Merken“) → Spielfeld → Ergebnis → gleich die nächste Runde.
// Spielarten mit Leiter: 3-2-1 und Spielfeld (play.ts), Ergebnis mit neuem Level (result.ts); das Level steht in den
// Einstellungen (focusLevels). Schimpanse: eigene Serie mit Ergebnis (chimp.ts), Rekord in focusChimp.
// Jede Phase liefert ihre Aufräum-Funktion; sie läuft beim Phasenwechsel und beim Verlassen der Route.
import type { FocusGame } from '../../types.ts';
import type { ChimpRun, FocusPlay } from '../../core/focus.ts';
import { focusSpec } from '../../core/focus.ts';
import { setCleanup } from '../../router.ts';
import { progressOf, renderLaunch } from './launch.ts';
import { renderPlay } from './play.ts';
import { renderResult } from './result.ts';
import { renderChimp, renderChimpResult } from './chimp.ts';

export function renderFocus(): void {
  let dispose: (() => void) | null = null;

  const clear = (): void => {
    if (dispose) { const fn = dispose; dispose = null; fn(); }
  };
  setCleanup(clear);
  const beginPhase = (): void => {
    clear();
    window.scrollTo(0, 0);
  };

  function showLaunch(): void {
    beginPhase();
    renderLaunch({ onPlay: showPlay });
  }

  function showPlay(game: FocusGame): void {
    beginPhase();
    if (game === 'chimp') {
      dispose = renderChimp((run, ms) => showChimpResult(run, ms));
      return;
    }
    dispose = renderPlay(focusSpec(game, progressOf(game).level), (play) => showResult(play));
  }

  function showResult(play: FocusPlay): void {
    beginPhase();
    dispose = renderResult(play, { onNext: () => showPlay(play.spec.game), onLaunch: showLaunch });
  }

  function showChimpResult(run: ChimpRun, ms: number): void {
    beginPhase();
    dispose = renderChimpResult(run, ms, { onAgain: () => showPlay('chimp'), onLaunch: showLaunch });
  }

  showLaunch();
}
