import { go, startRouter } from './router.ts';
import { initTheme } from './ui/theme.ts';
import { startActivityTracker } from './features/activity.ts';
import { appReady, bootPlatform, startPlatform } from './platform/index.ts';
import { getAttempts, getSettings, initStorage, onChange } from './data/storage.ts';
import { setPlacement } from './core/adaptive.ts';
import { detectLang, setLang } from './i18n/index.ts';
import { restoreAccount, watchAccountRestore } from './features/account.ts';
import { startSync } from './features/sync.ts';
import { watchPending } from './features/challenge.ts';
import { watchRacePending } from './features/race-sync.ts'; // v12 R2
import { maybeShowWhatsNew } from './features/whats-new.ts';
import { shouldShowOnboarding } from './features/onboarding.ts';
import { markNavHintSeen } from './core/nav-hint.ts';
import { showWelcome } from './ui/onboarding.ts';
import { openAccountOnProfile } from './views/settings.ts';
import { startPush } from './platform/reminders.ts';
import { startAppUpdateCheck } from './features/app-store.ts';
import { armAppOffer } from './features/app-offer.ts';
import { watchKeyboardInset } from './ui/keyboard-inset.ts';
import { watchTextScale } from './ui/text-scale.ts';
import { startEdgeSwipe } from './ui/edge-swipe.ts'; // Zurück-Wisch in der iOS-App
import { startProgressRewards } from './features/rewards.ts'; // v9 J
import { registerQuestHooks } from './features/quests.ts'; // v10 Q
import { registerComebackHooks } from './features/comeback.ts'; // v10 C
import { startLeagueSync } from './features/league-sync.ts'; // v9 K
import { startUsage, track } from './features/nutzung.ts'; // v13 M
import { reportError, startErrorReports, startErrorReportsReady } from './features/fehlerbericht.ts'; // v13 F

// v13 F: Fehlerberichte so früh wie möglich (Berichte warten, bis die Daten geladen sind und der Abschalter feststeht)
startErrorReports();

// iOS-App: vorgemerktes Live-Update anwenden, bevor etwas gezeichnet wird (docs/PLAN-live-updates.md). Lädt die WebView
// nicht binnen 5 s neu, geht es mit dem laufenden Bundle weiter.
if (await bootPlatform() === 'reload') await new Promise((r) => setTimeout(r, 5_000));

await initStorage();
startErrorReportsReady(); // v13 F: wartende Berichte und Startfehler des Wächters (public/js/boot-guard.js)

// Screenshot-Tests (tests/visual): benannter Datenstand nur im Speicher, ohne Onboarding und Hinweise. Ohne Meta-Tag unverändert.
const fixture = document.querySelector<HTMLMetaElement>('meta[name="mm-fixture"]')?.content;
if (fixture) (await import('./features/fixture.ts')).applyFixture(fixture);

// Einstufungstest: Startstufen je Aufgabentyp (auch nach Sync von einem anderen Gerät)
setPlacement(getSettings().placement?.theta ?? null);
onChange(() => setPlacement(getSettings().placement?.theta ?? null));

// Einführung, bis der Nutzer im Dialog gewählt hat (onboardingDone) – unabhängig von „Was ist neu?“. Bei Neuinstallationen
// bleibt maybeShowWhatsNew() stumm (merkt sich nur die Version).
const { onboardingDone } = getSettings();
const firstRun = shouldShowOnboarding({ onboardingDone, attempts: getAttempts().length });

/** Startschritt ausführen; ein Fehler darf die übrigen Schritte nicht verhindern (sonst bleibt die Seite leer). */
const safely = (label: string, fn: () => unknown): void => {
  try { fn(); } catch (e) { console.error(`start: ${label}`, e); reportError(e, 'boot'); }
};

safely('theme', () => initTheme(getSettings().theme));
safely('text-scale', () => { watchTextScale(); }); // v9 G: Systemschrift → --type-scale, vor dem ersten Rendern
safely('keyboard', () => { watchKeyboardInset(); }); // Sheets und Dialoge über der Bildschirmtastatur (iOS)
safely('activity', startActivityTracker);
safely('platform', startPlatform);
safely('lang', () => setLang(detectLang(getSettings().lang)));
safely('usage', startUsage); // v13 M: anonyme Nutzungsstatistik (Abschalter unter Profil → Hilfe)
safely('edge-swipe', startEdgeSwipe); // vor dem Router: meldet jede gezeichnete Seite dem Plugin bzw. führt die Web-Geste
safely('router', startRouter); // zeichnet selbst fehlertolerant (Fehlerkarte statt leerer Seite)
safely('account', () => { void restoreAccount(); });
safely('account-watch', () => watchAccountRestore()); // Offline-Kaltstart: Anmeldung wiederherstellen, sobald das Netz zurück ist
safely('race', () => watchRacePending()); // v12 R2: wartende Rennen-Abgabe senden
safely('challenge', () => watchPending()); // Gewertete Challenge: offene Abgabe senden, sobald angemeldet bzw. wieder online
safely('sync', startSync);
safely('push', startPush);
if (firstRun) markNavHintSeen(); // Neulinge bekommen die Einführung, nie den Hinweis „Neu sortiert“ (v11 T)
safely('whats-new', maybeShowWhatsNew);
safely('quest-hooks', registerQuestHooks); // v10 Q: Tagesquests und Wochentruhe (vor startProgressRewards)
safely('comeback-hooks', registerComebackHooks); // v10 C: Comeback und Serie reparieren (vor startProgressRewards)
safely('rewards', startProgressRewards); // v9 J: Liga, Orden, Karten still nachholen (Bestandsnutzer: einmal Hinweis)
safely('league', () => startLeagueSync()); // v9 K: Liga-Wertung melden, Champion-Status holen (nur mit Konto, im Hintergrund)
safely('app-store', startAppUpdateCheck); // nur iOS: neue Version im App Store
safely('app-offer', () => { armAppOffer({ firstRun }); }); // nur Website auf iPhone/iPad: Hinweis auf die iOS-App
appReady(); // nur iOS: Oberfläche läuft – bestätigt ein Live-Update, sucht nach neuen

// Erst jetzt: Die Schritte oben müssen noch auf den echten Daten laufen (der Rundgang stellt auf Demo-Daten um)
const recording = document.querySelector<HTMLMetaElement>('meta[name="mm-record"]')?.content;
if (recording) {
  // Store-Video (scripts/record-preview.ts): Sprache aus der Aufnahme, Rundgang startet von selbst
  const [recordLang, recordMode] = recording.split(' ');
  setLang(detectLang(recordLang === 'en' ? 'en' : 'de'));
  void import('./features/tour.ts').then((m) => { m.startTour('store', { record: true, shots: recordMode === 'shots' }); });
} else if (firstRun) {
  // Neuinstallation: Begrüßung mit Rundgang, am Ende das Angebot des Einstufungstests
  safely('onboarding', () => { track('onb', { s: 'welcome' }); showWelcome(openAccountOnProfile, () => go('#/einstufung')); });
}
