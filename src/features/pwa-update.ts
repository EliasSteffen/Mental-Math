// Neue Version der Website in anderen Tabs, ohne DOM und SW-Globals (testbar): Hat ein Tab die neue Version aktiviert
// (Ladebildschirm, docs/PLAN-ladebildschirm.md), laden die übrigen neu, sonst kämen ihre nachgeladenen Module aus der
// neuen Version. Nie mitten in einer Runde, dann erst danach. platform/web.ts verdrahtet das mit controllerchange und
// dem Router. Nach neuen Versionen sucht nur noch der Ladebildschirm beim Öffnen (features/launch.ts).
import { ROUND_ROUTES, isRoundRunning } from '../core/launch-check.ts';

export { ROUND_ROUTES, isRoundRunning };

export interface ReloadFlowDeps {
  hash(): string;
  reload(): void;
}

export interface ReloadFlow {
  /** Dieser Tab aktiviert die wartende Version selbst (Ladebildschirm): beim controllerchange sofort neu laden. */
  request(): void;
  /** Hash hat sich geändert. */
  routeChanged(): void;
  /** controllerchange: Erstübernahme (clients.claim) oder neue Version aktiv. */
  controllerChanged(): void;
  /** Ersatzweise neu laden, wenn nach request() kein controllerchange kam; höchstens einmal. */
  reloadNow(): void;
}

/** controlled: Seite wurde schon von einem SW geladen (navigator.serviceWorker.controller). */
export function createReloadFlow(deps: ReloadFlowDeps, controlled: boolean): ReloadFlow {
  let isControlled = controlled;
  let requested = false;
  let reloadDue = false; // neue Version ist aktiv, die Seite muss neu laden
  let reloaded = false; // Guard: höchstens ein reload()

  const reload = (): void => {
    if (reloaded) return;
    reloaded = true;
    deps.reload();
  };

  return {
    request() { requested = true; },
    routeChanged() {
      if (reloadDue && !isRoundRunning(deps.hash())) reload();
    },
    controllerChanged() {
      if (!isControlled) { isControlled = true; return; } // Erstinstallation: kein Update, nicht neu laden
      reloadDue = true;
      if (requested || !isRoundRunning(deps.hash())) reload();
    },
    reloadNow: reload,
  };
}
