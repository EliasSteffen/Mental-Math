// App Store in der iOS-App: die Bitte um eine Bewertung (review-prompt.ts). Nach einer neuen Version im App Store fragt
// der Ladebildschirm beim Öffnen (features/launch.ts, app-update.ts). Auf der Website ohne Wirkung.
import { BUILD_INFO } from '../generated/build-info.ts';
import { getSessions, getSettings, isDemoData, setDeviceSettings } from '../data/storage.ts';
import { track } from './nutzung.ts'; // v13 M
import { isNative, requestStoreReview } from '../platform/index.ts';
import { REVIEW_DELAY_MS, shouldAskForReview, type ReviewRound } from './review-prompt.ts';

/**
 * Nach dem Ergebnis einer Runde um eine Bewertung bitten (nur iOS), wenn review-prompt.ts es erlaubt. Wartet kurz, damit
 * zuerst das Ergebnis zu sehen ist; ein Routenwechsel oder die gelieferte Funktion (Aufräumen der View) bricht ab.
 */
export function maybeAskForReview(round: ReviewRound): () => void {
  if (!isNative() || isDemoData()) return () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = (): void => {
    clearTimeout(timer);
    window.removeEventListener('hashchange', cancel);
  };
  window.addEventListener('hashchange', cancel);
  timer = setTimeout(() => {
    cancel();
    // Nicht über einen offenen Dialog bzw. im Hintergrund
    if (document.visibilityState !== 'visible' || document.querySelector('dialog[open]')) return;
    const s = getSettings();
    const now = Date.now();
    const version = BUILD_INFO.version;
    if (!shouldAskForReview({ sessions: getSessions(), now, round, askedVersion: s.reviewAskedVersion, askedAt: s.reviewAskedAt, version })) return;
    setDeviceSettings({ reviewAskedVersion: version, reviewAskedAt: now });
    track('review_ask'); // v13 M
    void requestStoreReview();
  }, REVIEW_DELAY_MS);
  return cancel;
}
