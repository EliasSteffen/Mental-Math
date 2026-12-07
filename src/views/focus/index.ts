// Fokus-Spiele (Fokus-Modus): Spielstart (drei Karten) → 3-2-1 und Spielfeld → Ergebnis → gleich die nächste Runde.
// Das Level je Spielart steht in den Einstellungen (focusLevels) und passt sich nach jeder Runde an.
// Jede Phase liefert ihre Aufräum-Funktion; sie läuft beim Phasenwechsel und beim Verlassen der Route.
import type { FocusGame } from '../../types.ts';
import type { FocusPlay } from '../../core/focus.ts';
import { focusSpec } from '../../core/focus.ts';
import { setCleanup } from '../../router.ts';
import { progressOf, renderLaunch } from './launch.ts';
import { renderPlay } from './play.ts';
import { renderResult } from './result.ts';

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
    dispose = renderPlay(focusSpec(game, progressOf(game).level), (play) => showResult(play));
  }

  function showResult(play: FocusPlay): void {
    beginPhase();
    dispose = renderResult(play, { onNext: () => showPlay(play.spec.game), onLaunch: showLaunch });
  }

  showLaunch();
}
