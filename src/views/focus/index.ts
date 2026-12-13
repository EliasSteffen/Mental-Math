// Fokus-Spiele (Fokus-Modus): Spielfeld → Ergebnis → gleich die nächste Runde.
// Spielarten mit Leiter: 3-2-1 und Spielfeld (play.ts), Ergebnis mit neuem Level (result.ts); das Level steht in den
// Einstellungen (focusLevels). Jede Phase liefert ihre Aufräum-Funktion; sie läuft beim Phasenwechsel und beim
// Verlassen der Route. v16: #/fokus?spiel=<spielart> startet die Spielart sofort; „Fertig“ führt zurück zum Bereich.
// v19 (docs/PLAN-v19-aufgaben.md): Von den Fokus-Spielen bleibt nur die Tafel; Ringe, Flug, Verschwinden und der
// Schimpanse sind ausgemustert. Ohne (oder mit ausgemustertem) Spiel startet die Tafel, und das Ergebnis bietet keine
// Wahl der Spielart mehr an. Spielstart-Seite (launch.ts) und Schimpanse (chimp.ts) bleiben bis zum Aufräumen liegen.
import type { FocusGame, FocusLadderGame } from '../../types.ts';
import type { FocusPlay } from '../../core/focus.ts';
import { focusSpec } from '../../core/focus.ts';
import { setCleanup } from '../../router.ts';
import { progressOf } from './launch.ts';
import { renderPlay } from './play.ts';
import { renderResult } from './result.ts';
import { domainOf, isRetiredGame } from '../../core/domains.ts';

export function renderFocus(requested: FocusGame | null = null): void {
  const start: FocusLadderGame = requested && requested !== 'chimp' && !isRetiredGame(requested) ? requested : 'grid';
  const doneHref = `#/spiele/${domainOf(start)}`;
  let dispose: (() => void) | null = null;

  const clear = (): void => {
    if (dispose) { const fn = dispose; dispose = null; fn(); }
  };
  setCleanup(clear);
  const beginPhase = (): void => {
    clear();
    window.scrollTo(0, 0);
  };

  function showPlay(game: FocusLadderGame): void {
    beginPhase();
    dispose = renderPlay(focusSpec(game, progressOf(game).level), (play) => showResult(play));
  }

  function showResult(play: FocusPlay): void {
    beginPhase();
    dispose = renderResult(play, { onNext: () => showPlay(play.spec.game), doneHref });
  }

  showPlay(start);
}
