// v18 Start-Frage (docs/PLAN-v18-schwerpunkt.md §5): „Wofür möchtest du Calchead nutzen?“ mit drei Antworten
// (Training, Rechenspiele, Gehirnjogging). Neulinge fragt die Begrüßung (app.ts, nach der Einwilligung und vor dem
// Rundgang), Bestandsnutzer einmal auf einer ruhigen Tab-Startseite (scheduleEmphasisAsk nach jedem Zeichnen) – nie in
// einer Runde, über einer Einladung oder über einem anderen Dialog. Mit Konto wartet die Frage kurz auf den ersten
// Abgleich: Kommt die Wahl von einem anderen Gerät, wird nicht gefragt (bzw. die offene Frage still geschlossen).
// Schließen ohne Antwort (Esc, Tipp daneben) speichert die Nutzung bisher – gefragt wird nur einmal. Ändern: Profil → Training.
import { h } from './dom.ts';
import { icon } from './kit.ts';
import { isModalOpen, openModal } from './modal.ts';
import { isSheetOpen } from './sheet.ts';
import { t } from '../i18n/index.ts';
import { EMPHASES, derivedEmphasis, emphasisAskStep, type Emphasis } from '../core/emphasis.ts';
import { isTabStart } from '../core/deep-link.ts';
import { getAttempts, getSessions, getSettings, isDemoData, onChange, setSettings } from '../data/storage.ts';
import { getAccountState } from '../features/account.ts';
import { getSyncStatus, onSyncStatus } from '../features/sync.ts';
import { track } from '../features/nutzung.ts';

/** Nach dem Zeichnen prüfen (ms): nach der Einwilligungsfrage (1,2 s), damit die zuerst kommt */
const CHECK_MS = 1600;
/** Liegt etwas darüber, so oft erneut prüfen, solange die Seite steht */
const RETRIES = 8;
/** Mit Konto höchstens so lange auf den ersten Abgleich warten (ms ab Start) */
const SYNC_WAIT_MS = 2500;

const startedAt = Date.now();
let synced = false;
let watching = false;
let open = false;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Nicht fragen: Rundgang und Demo-Daten, Store-Aufnahme, Screenshot-Tests (außer `emph=none`, features/fixture.ts). */
function askQuiet(): boolean {
  const root = document.documentElement;
  if (root.dataset['mmAskEmphasis'] === '1') return false;
  return isDemoData() || root.dataset['tour'] !== undefined
    || document.querySelector('meta[name="mm-record"], meta[name="mm-fixture"]') !== null;
}

/** Erster Abgleich dieses Starts erledigt (oder gescheitert) – ab dann gilt, was auf dem Gerät steht. */
function watchSync(): void {
  if (watching) return;
  watching = true;
  const note = (s: { lastSyncAt: number | null; lastError: unknown }): void => {
    if ((s.lastSyncAt !== null && s.lastSyncAt >= startedAt) || s.lastError !== null) synced = true;
  };
  note(getSyncStatus());
  onSyncStatus(note);
}

function syncPending(now: number): boolean {
  if (synced || now - startedAt > SYNC_WAIT_MS) return false;
  const st = getAccountState().status;
  return st === 'signed-in' || st === 'loading';
}

function option(mode: Emphasis, usedSoFar: boolean, pick: (m: Emphasis) => void): HTMLButtonElement {
  return h('button', { type: 'button', class: 'emph-pick press', 'data-n': `emph.${mode}`, onclick: () => pick(mode) },
    h('span', { class: 'emph-pick-text' },
      h('span', { class: 'emph-pick-label' }, t(`emph.${mode}`),
        usedSoFar ? h('span', { class: 'emph-pick-tag' }, t('emph.usedSoFar')) : null),
      h('span', { class: 'emph-pick-sub' }, t(`emph.${mode}Sub`))),
    h('span', { class: 'emph-pick-go', 'aria-hidden': 'true' }, icon('chevron-right', 18)));
}

/**
 * Stellt die Frage. `existing`: Bestandsnutzer (Text zum Update, „Bisher genutzt“ an der passenden Antwort).
 * `done` läuft nach dem Schließen – nach einer Antwort, nach Schließen ohne Antwort und wenn die Wahl per Sync kam.
 */
function openAsk(existing: boolean, done?: (mode: Emphasis) => void): void {
  open = true;
  const sessions = getSessions();
  const derived = derivedEmphasis(sessions);
  const showUsed = existing && sessions.length > 0;
  let picked: Emphasis | null = null;
  let fromSync = false;
  const pick = (m: Emphasis): void => { picked = m; handle.close(); };
  const handle = openModal({
    title: t('emph.question'),
    body: h('div', { class: 'emph-ask' },
      h('p', { class: 'emph-ask-lead' }, t(existing ? 'emph.questionUpdate' : 'emph.questionText')),
      h('div', { class: 'emph-picks' }, ...EMPHASES.map((m) => option(m, showUsed && m === derived, pick))),
      h('p', { class: 'emph-ask-note' }, t('emph.questionLater'))),
    onClose: () => {
      open = false;
      stop();
      const now = getSettings().emphasis;
      if (fromSync && now) { done?.(now.mode); return; }
      if (picked === null) track('tap', { id: 'emph.close' });
      const mode = picked ?? derived;
      setSettings({ emphasis: { mode, ts: Date.now() } });
      done?.(mode);
    },
  });
  // Kommt die Wahl per Sync von einem anderen Gerät, still schließen
  const stop = onChange(() => {
    if (picked === null && getSettings().emphasis !== null) { fromSync = true; handle.close(); }
  });
}

/** Neulinge (app.ts, nach der Einwilligung, vor der Begrüßung): fragen, falls noch offen; `next` läuft danach. */
export function askEmphasis(next: (mode: Emphasis | null) => void): void {
  const choice = getSettings().emphasis;
  if (open || choice !== null || askQuiet()) { next(choice?.mode ?? null); return; }
  openAsk(false, next);
}

/** Nach jedem Zeichnen einer Seite (router.ts): Bestandsnutzer einmal fragen, sobald nichts darüber liegt. */
export function scheduleEmphasisAsk(onAnswer: () => void): void {
  if (timer !== null) clearTimeout(timer);
  timer = null;
  if (open || getSettings().emphasis !== null) return;
  watchSync();
  check(RETRIES, onAnswer);
}

function check(retries: number, onAnswer: () => void): void {
  timer = setTimeout(() => {
    timer = null;
    if (open) return;
    const s = getSettings();
    const step = emphasisAskStep({
      hasChoice: s.emphasis !== null,
      welcomePending: !s.onboardingDone && getAttempts().length === 0,
      quiet: askQuiet(),
      tabStart: isTabStart(location.hash) && !document.querySelector('.crash'),
      overlay: isModalOpen() || isSheetOpen()
        || document.querySelector('dialog[open], .sheet, .tour-ui, .toast:not(.is-leaving), .nav-hint') !== null,
      syncPending: syncPending(Date.now()),
    });
    if (step === 'retry' && retries > 0) check(retries - 1, onAnswer);
    else if (step === 'show') openAsk(true, () => onAnswer());
  }, CHECK_MS);
}
