// Ladebildschirm beim Öffnen der App (docs/PLAN-ladebildschirm.md): verdrahtet die Prüfung (core/launch-check.ts) mit
// Plattform, Ladebildschirm (ui/launch-screen.ts) und Einstellungen. Updates werden nur noch hier geprüft: beim Start,
// bevor die App zeichnet (der Ladebildschirm steht schon, index.html), und bei der Rückkehr nach langer Pause, dann
// unsichtbar – der Ladebildschirm erscheint nur, wenn etwas gefunden wurde. Kurze Wechsel lösen nichts aus.
import { BUILD_INFO } from '../generated/build-info.ts';
import {
  CHECK_BUDGET_MS, isRoundRunning, resumeCheckDue, routeRecord, routeToRestore, runLaunch, type LaunchDeps,
} from '../core/launch-check.ts';
import { getSettings, setDeviceSettings } from '../data/storage.ts';
import { detectLang, setLang } from '../i18n/index.ts';
import {
  applyUpdate, fetchStoreVersion, isNative, isTrialLaunch, onAppVisibility, openStorePage, probeUpdate, updateStaged,
} from '../platform/index.ts';
import { launchScreen } from '../ui/launch-screen.ts';
import { shouldCheck, shouldNotify } from './app-update.ts';

const ROUTE_KEY = 'mm-launch-route';
/** Startet die App nach dem Anwenden nicht binnen dieser Zeit neu, geht es mit der laufenden Version weiter (ms). */
const RELOAD_WAIT_MS = 5_000;

const wait = (ms: number): Promise<void> => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Screenshot-Tests (mm-fixture) und Store-Video (mm-record): kein Ladebildschirm, keine Prüfung. */
function quiet(): boolean {
  return document.querySelector('meta[name="mm-record"], meta[name="mm-fixture"]') !== null;
}

/** Vor dem Neustart: die Route merken (der Probelauf in iOS lädt die neue index.html ohne Hash). */
function rememberRoute(): void {
  try { localStorage.setItem(ROUTE_KEY, routeRecord(location.hash, Date.now())); } catch { /* Speicher gesperrt */ }
}

/** Vor dem ersten Zeichnen: die Route von vor dem Neustart in die neue Version zurückholen (höchstens 60 s alt). */
export function restoreLaunchRoute(): void {
  try {
    const hash = routeToRestore(localStorage.getItem(ROUTE_KEY), Date.now());
    localStorage.removeItem(ROUTE_KEY);
    if (hash && hash !== location.hash) history.replaceState(history.state, '', hash);
  } catch { /* Speicher oder History gesperrt */ }
}

let storageLoaded = false;

/** Texte des Ladebildschirms: Sprache aus den Einstellungen, solange die Daten noch laden die Gerätesprache. */
function syncLang(): void {
  setLang(detectLang(storageLoaded ? getSettings().lang : 'auto'));
}

/**
 * Nur iOS: Version im App Store, nach der jetzt gefragt werden soll (neuer als die laufende und noch nicht gefragt),
 * sonst null. Höchstens alle 24 h, und als gefragt gilt der Store erst mit einer Antwort innerhalb der Frist.
 */
async function storeQuestion(storage: Promise<unknown>): Promise<string | null> {
  if (!isNative()) return null;
  const started = Date.now();
  await storage;
  if (!shouldCheck(started, getSettings().lastStoreCheck)) return null;
  const store = await fetchStoreVersion(CHECK_BUDGET_MS);
  if (store === null || Date.now() - started > CHECK_BUDGET_MS) return null;
  setDeviceSettings({ lastStoreCheck: started });
  return shouldNotify({ store, current: BUILD_INFO.version, notifiedVersion: getSettings().updateNotifiedVersion }) ? store : null;
}

function deps(kind: 'start' | 'resume', storage: Promise<unknown>): LaunchDeps {
  const screen = launchScreen();
  return {
    skip: kind === 'start' && (isTrialLaunch() || quiet()),
    online: () => navigator.onLine !== false,
    staged: updateStaged,
    probe: () => probeUpdate(CHECK_BUDGET_MS),
    storeQuestion: () => storeQuestion(storage),
    apply: async () => {
      rememberRoute();
      return applyUpdate();
    },
    openStore: () => { void openStorePage(false); },
    // Rückkehr: Ergebnis verwerfen, wenn inzwischen eine Runde läuft oder die App wieder im Hintergrund ist
    valid: () => kind === 'start' || (document.visibilityState === 'visible' && !isRoundRunning(location.hash)),
    wait,
    ui: {
      show: () => { screen.show(kind === 'resume'); },
      loading: (version) => { syncLang(); screen.loading(version); },
      progress: (done, total) => { screen.progress(done, total); },
      offerSkip: (onSkip) => { screen.offerSkip(onSkip); },
      applying: () => { syncLang(); screen.applying(); },
      askStore: (version) => {
        syncLang();
        setDeviceSettings({ updateNotifiedVersion: version, updateNotifiedAt: Date.now() }); // einmal je Version
        return screen.askStore(version);
      },
    },
  };
}

/** Läuft gerade eine Prüfung (Start oder Rückkehr)? */
let running = false;

/**
 * Beim Start, nach bootPlatform() und neben dem Laden der Daten (storage), bevor die App zeichnet: prüfen und ein Update
 * gleich anwenden. Startet die App dafür neu, kehrt die Funktion erst nach RELOAD_WAIT_MS zurück (dann geht es mit
 * der laufenden Version weiter). Wirft nie.
 */
export async function launchCheck(storage: Promise<unknown>): Promise<void> {
  void storage.then(() => { storageLoaded = true; }, () => undefined);
  if (quiet()) {
    launchScreen().hide(true);
    return;
  }
  running = true;
  try {
    const outcome = await runLaunch(deps('start', storage));
    if (outcome === 'updated') await wait(RELOAD_WAIT_MS);
  } catch (e) {
    console.error('launch', e);
  } finally {
    running = false;
  }
}

/** Hat ein Textfeld den Fokus? (Dann bei Rückkehr nicht neu starten.) */
function typing(): boolean {
  const el = document.activeElement;
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) return !['button', 'checkbox', 'radio', 'range', 'submit', 'reset'].includes(el.type);
  return el instanceof HTMLElement && el.isContentEditable;
}

/** Rückkehr nach langer Pause: unsichtbar prüfen, den Ladebildschirm nur bei einem Fund zeigen. */
async function resume(): Promise<void> {
  running = true;
  try {
    const outcome = await runLaunch(deps('resume', Promise.resolve()));
    if (outcome === 'updated') await wait(RELOAD_WAIT_MS);
  } catch (e) {
    console.error('launch', e);
  } finally {
    running = false;
    launchScreen().hide();
  }
}

/** Nach dem ersten Bild: Ladebildschirm ausblenden; ab jetzt prüft die Rückkehr nach langer Pause. */
export function launchDone(): void {
  launchScreen().hide(quiet());
  if (quiet()) return;
  let hiddenAt: number | null = null;
  onAppVisibility(
    () => { hiddenAt = Date.now(); },
    () => {
      const due = resumeCheckDue({
        hiddenAt, now: Date.now(), hash: location.hash,
        dialogOpen: document.querySelector('dialog[open]') !== null, typing: typing(),
      });
      hiddenAt = null;
      if (due && !running) void resume();
    },
  );
}
