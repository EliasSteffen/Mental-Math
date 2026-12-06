// Fokus-Spiele (Fokus-Modus): Einstellungen → Spielfeld (Ringe oder Tafel) → Ergebnis.
// Jede Phase liefert ihre Aufräum-Funktion; sie läuft beim Phasenwechsel und beim Verlassen der Route.
import type { FocusConfig } from '../../types.ts';
import type { FocusPlay } from '../../core/focus.ts';
import { DEFAULT_FOCUS_CONFIG } from '../../core/focus.ts';
import { setCleanup } from '../../router.ts';
import { prefersReducedMotion, renderSetup } from './setup.ts';
import { renderPlay } from './play.ts';
import { renderResult } from './result.ts';

/** Zuletzt gewählte Einstellungen in diesem Besuch (Zurück aus dem Ergebnis, erneuter Aufruf von #/fokus). */
let lastConfig: FocusConfig | null = null;

export function renderFocus(): void {
  // Mit „Bewegung reduzieren“ ist die ruhige Tafel voreingestellt; die Ringe bleiben wählbar
  let config: FocusConfig = lastConfig ?? { ...DEFAULT_FOCUS_CONFIG, game: prefersReducedMotion() ? 'grid' : DEFAULT_FOCUS_CONFIG.game };
  let dispose: (() => void) | null = null;

  const clear = (): void => {
    if (dispose) { const fn = dispose; dispose = null; fn(); }
  };
  setCleanup(clear);
  const beginPhase = (): void => {
    clear();
    window.scrollTo(0, 0);
  };

  function showSetup(): void {
    beginPhase();
    renderSetup({
      config,
      onStart: (next) => { config = next; lastConfig = next; showPlay(); },
    });
  }

  function showPlay(): void {
    beginPhase();
    dispose = renderPlay(config, (play) => showResult(play));
  }

  function showResult(play: FocusPlay): void {
    beginPhase();
    dispose = renderResult(play, { onAgain: showPlay, onSettings: showSetup });
  }

  showSetup();
}
