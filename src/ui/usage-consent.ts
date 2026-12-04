// Einwilligung in die anonyme Nutzungsstatistik und die Fehlerberichte (§ 25 TDDDG, docs/PLAN-v13-fundament.md §5 D1):
// einmal fragen, Ja und Nein gleich deutlich; ohne Ja wird dafür nichts auf dem Gerät gespeichert oder gesendet.
// Neulinge fragt die Begrüßung (app.ts: askUsageConsent vor showWelcome), Bestandsnutzer der Router auf der nächsten
// ruhigen Tab-Startseite (scheduleUsageConsent). Ändern jederzeit unter Profil → Hilfe (views/settings.ts).
// Esc oder Tipp daneben gilt als Nein: kein Ja, kein Zählen – und kein erneutes Nachfragen.
import { h } from './dom.ts';
import { button } from './kit.ts';
import { isModalOpen, openModal } from './modal.ts';
import { isSheetOpen } from './sheet.ts';
import { t } from '../i18n/index.ts';
import { CONSENT_VERSION, consentAskStep } from '../core/nutzung.ts';
import { isTabStart } from '../core/deep-link.ts';
import { getSettings, isDemoData, setDeviceSettings } from '../data/storage.ts';
import { usageSettingChanged } from '../features/nutzung.ts';
import { publicUrl } from '../platform/index.ts';

/** Nach dem Zeichnen prüfen (ms): nach dem Navigationshinweis und der aufgeschobenen Begrüßung (je 900 ms) */
const CHECK_MS = 1200;
/** Liegt etwas darüber, so oft erneut prüfen, solange die Seite steht */
const RETRIES = 8;

let open = false;
let timer: ReturnType<typeof setTimeout> | null = null;

/**
 * Nicht fragen: Rundgang und Demo-Daten, Store-Aufnahme (`mm-record`), Screenshot-Tests (`mm-fixture`). Der Screenshot
 * der Frage selbst setzt `data-mm-ask-consent` (features/fixture.ts, „frage“) – gesendet wird dort trotzdem nie.
 */
function askQuiet(): boolean {
  const root = document.documentElement;
  if (root.dataset['mmAskConsent'] === '1') return false;
  return isDemoData() || root.dataset['tour'] !== undefined
    || document.querySelector('meta[name="mm-record"], meta[name="mm-fixture"]') !== null;
}

const answered = (): boolean => getSettings().usageAsked >= CONSENT_VERSION;

/** Antwort festhalten (Frage oder Schalter im Profil): Ja = einwilligen, Nein = ablehnen bzw. widerrufen. */
export function setUsageConsent(yes: boolean): void {
  setDeviceSettings({ usageStats: yes, usageAsked: CONSENT_VERSION, usageAskedAt: Date.now() });
  usageSettingChanged(yes);
}

function openConsent(next?: () => void): void {
  open = true;
  let yes = false;
  const privacy = button({ label: t('settings.consentPrivacy'), kind: 'link', href: `${publicUrl()}datenschutz`, target: '_blank' });
  openModal({
    title: t('settings.consentTitle'),
    body: h('div', { class: 'consent' },
      h('p', {}, t('settings.consentText')),
      h('p', {}, t('settings.consentChange'), ' ', privacy)),
    actions: [
      { label: t('settings.consentNo'), soft: true },
      { label: t('settings.consentYes'), soft: true, onClick: () => { yes = true; } },
    ],
    onClose: () => {
      open = false;
      setUsageConsent(yes);
      next?.();
    },
  });
}

/** Neulinge (app.ts, vor der Begrüßung): fragen, falls noch offen; `next` läuft danach – oder sofort, wenn nichts zu fragen ist. */
export function askUsageConsent(next: () => void): void {
  if (open || answered() || askQuiet()) { next(); return; }
  openConsent(next);
}

/** Nach jedem Zeichnen einer Seite (router.ts): Bestandsnutzer einmal fragen, sobald nichts darüber liegt. */
export function scheduleUsageConsent(): void {
  if (timer !== null) clearTimeout(timer);
  timer = null;
  if (open || answered()) return;
  check(RETRIES);
}

function check(retries: number): void {
  timer = setTimeout(() => {
    timer = null;
    if (open) return;
    const s = getSettings();
    const step = consentAskStep({
      usageAsked: s.usageAsked,
      onboardingDone: s.onboardingDone,
      quiet: askQuiet(),
      tabStart: isTabStart(location.hash) && !document.querySelector('.crash'),
      overlay: isModalOpen() || isSheetOpen()
        || document.querySelector('dialog[open], .sheet, .tour-ui, .toast:not(.is-leaving), .nav-hint') !== null,
    });
    if (step === 'retry' && retries > 0) check(retries - 1);
    else if (step === 'show') openConsent();
  }, CHECK_MS);
}
