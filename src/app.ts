import { go, rerender, startRouter } from './router.ts';
import { initTheme } from './ui/theme.ts';
import { startActivityTracker } from './features/activity.ts';
import { appReady, bootPlatform, isNative, isTrialLaunch, launchRoute, startPlatform } from './platform/index.ts';
import { getAttempts, getSessions, getSettings, initStorage, onChange } from './data/storage.ts';
import { setPlacement } from './core/adaptive.ts';
import { detectLang, setLang } from './i18n/index.ts';
import { restoreAccount, watchAccountRestore } from './features/account.ts';
import { registerAccountNudge } from './features/account-nudge.ts'; // v13 K
import { startSync } from './features/sync.ts';
import { watchPending } from './features/challenge.ts';
import { watchRacePending } from './features/race-sync.ts'; // v12 R2
import { maybeShowWhatsNew } from './features/whats-new.ts';
import { shouldShowOnboarding } from './features/onboarding.ts';
import { markNavHintSeen } from './core/nav-hint.ts';
import { deferWelcome, showWelcome } from './ui/onboarding.ts';
import { askUsageConsent } from './ui/usage-consent.ts'; // v13 M
import { askEmphasis } from './ui/emphasis-ask.ts'; // v18
import { isMathFirst } from './core/emphasis.ts'; // v18
import { appOfferReplacesWelcome, isInviteRoute } from './core/deep-link.ts'; // v13 F
import { isAppleMobile, readAppOffer } from './core/app-offer.ts'; // v13 F
import { openAccountOnProfile } from './views/settings.ts';
import { startPush } from './platform/reminders.ts';
import { registerReminderNudge } from './features/reminder-nudge.ts'; // v13 E
import { launchCheck, launchDone, restoreLaunchRoute } from './features/launch.ts'; // Ladebildschirm, Updates beim Öffnen
import { armAppOffer } from './features/app-offer.ts';
import { watchKeyboardInset } from './ui/keyboard-inset.ts';
import { watchTextScale } from './ui/text-scale.ts';
import { watchFitHeight } from './ui/fit-height.ts';
import { warmNudges } from './features/nudge.ts'; // v13
import { startEdgeSwipe } from './ui/edge-swipe.ts'; // Zurück-Wisch in der iOS-App
import { startTabSwipe } from './ui/tab-swipe.ts'; // v14: Wischen zwischen den Tabs
import { startProgressRewards } from './features/rewards.ts'; // v9 J
import { registerQuestHooks } from './features/quests.ts'; // v10 Q
import { registerComebackHooks } from './features/comeback.ts'; // v10 C
import { startLeagueSync } from './features/league-sync.ts'; // v9 K
import { registerFriendsNudge } from './features/friends-nudge.ts'; // v13 F
import { startUsage, track } from './features/nutzung.ts'; // v13 M
import { reportError, startErrorReports, startErrorReportsReady } from './features/fehlerbericht.ts'; // v13 F

// v13 F: Fehlerberichte so früh wie möglich (Berichte warten, bis die Daten geladen sind und der Abschalter feststeht)
startErrorReports();

// iOS-App: vorgemerktes Live-Update anwenden, bevor etwas gezeichnet wird (docs/PLAN-live-updates.md). Lädt die WebView
// nicht binnen 5 s neu, geht es mit dem laufenden Bundle weiter.
if (await bootPlatform() === 'reload') await new Promise((r) => setTimeout(r, 5_000));

// Ladebildschirm (docs/PLAN-ladebildschirm.md): Route von vor einem Neustart in die neue Version zurückholen; das
// laufende Bundle bestätigen, bevor die Prüfung womöglich lange lädt (im Probelauf erst nach dem ersten Bild, §5.3)
restoreLaunchRoute();
if (!isTrialLaunch()) appReady();

// v13 F: App per Einladungslink gestartet (Universal Link)? Läuft neben dem Laden der Daten, in der App höchstens 300 ms
const launchedAt = Date.now();
const launch = launchRoute();

// Daten laden und nach Updates fragen laufen parallel; gezeichnet wird erst, wenn die Prüfung entschieden hat
const storage = initStorage();
await launchCheck(storage);
await storage;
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
// v13 F: Die Route des Links steht vor dem ersten Zeichnen und vor der Entscheidung über die Begrüßung fest. Kam ein
// Neuling über eine Einladung (Duell, Gruppe, Challenge, Rennen), wartet die Begrüßung bis zur nächsten Tab-Startseite.
await launch;
const inviteStart = firstRun && isInviteRoute(location.hash);

/** Startschritt ausführen; ein Fehler darf die übrigen Schritte nicht verhindern (sonst bleibt die Seite leer). */
const safely = (label: string, fn: () => unknown): void => {
  try { fn(); } catch (e) { console.error(`start: ${label}`, e); reportError(e, 'boot'); }
};

safely('theme', () => initTheme(getSettings().theme));
safely('text-scale', () => { watchTextScale(); }); // v9 G: Systemschrift → --type-scale, vor dem ersten Rendern
safely('fit-height', () => { watchFitHeight(); }); // v18: Kompaktstufen nach nutzbarer Höhe (Safe Area), vor dem ersten Rendern
safely('keyboard', () => { watchKeyboardInset(); }); // Sheets und Dialoge über der Bildschirmtastatur (iOS)
safely('activity', startActivityTracker);
safely('platform', startPlatform);
safely('lang', () => setLang(detectLang(getSettings().lang)));
safely('usage', startUsage); // v13 M: anonyme Nutzungsstatistik (Abschalter unter Profil → Hilfe)
safely('tab-swipe', startTabSwipe); // v14: waagerecht wischen wechselt auf den Tab-Startseiten den Tab
safely('edge-swipe', startEdgeSwipe); // vor dem Router: meldet jede gezeichnete Seite dem Plugin bzw. führt die Web-Geste
safely('router', startRouter); // zeichnet selbst fehlertolerant (Fehlerkarte statt leerer Seite)
safely('account', () => { void restoreAccount(); });
safely('account-watch', () => watchAccountRestore()); // Offline-Kaltstart: Anmeldung wiederherstellen, sobald das Netz zurück ist
safely('race', () => watchRacePending()); // v12 R2: wartende Rennen-Abgabe senden
safely('challenge', () => watchPending()); // Gewertete Challenge: offene Abgabe senden, sobald angemeldet bzw. wieder online
safely('sync', startSync);
safely('push', startPush);
// v13: Hinweise unter dem Ergebnis – die Pakete melden ihre Karte an, danach die Erinnerungs-Konfiguration vorladen
safely('nudge-reminder', registerReminderNudge); // v13 E
safely('nudge-account', registerAccountNudge); // v13 K
safely('nudge-friends', registerFriendsNudge); // v13 F
safely('nudges', warmNudges);
if (firstRun) markNavHintSeen(); // Neulinge bekommen die Einführung, nie den Hinweis „Neu sortiert“ (v11 T)
safely('whats-new', maybeShowWhatsNew);
safely('quest-hooks', registerQuestHooks); // v10 Q: Tagesquests und Wochentruhe (vor startProgressRewards)
safely('comeback-hooks', registerComebackHooks); // v10 C: Comeback und Serie reparieren (vor startProgressRewards)
safely('rewards', startProgressRewards); // v9 J: Liga, Orden, Karten still nachholen (Bestandsnutzer: einmal Hinweis)
safely('league', () => startLeagueSync()); // v9 K: Liga-Wertung melden, Champion-Status holen (nur mit Konto, im Hintergrund)
// nur Website auf iPhone/iPad: Hinweis auf die iOS-App (v13 F: nach einer Einladung darf er statt der Begrüßung kommen)
safely('app-offer', () => { armAppOffer({ firstRun: firstRun && !inviteStart }); });
appReady(); // nur iOS, im Probelauf: Oberfläche läuft – bestätigt das neue Bundle (sonst schon vor der Prüfung)
safely('launch', launchDone); // Ladebildschirm ausblenden; ab jetzt prüft nur die Rückkehr nach langer Pause

// Erst jetzt: Die Schritte oben müssen noch auf den echten Daten laufen (der Rundgang stellt auf Demo-Daten um)
const recording = document.querySelector<HTMLMetaElement>('meta[name="mm-record"]')?.content;
if (recording) {
  // Store-Video (scripts/record-preview.ts): Sprache aus der Aufnahme, Rundgang startet von selbst
  const [recordLang, recordMode] = recording.split(' ');
  setLang(detectLang(recordLang === 'en' ? 'en' : 'de'));
  void import('./features/tour.ts').then((m) => { m.startTour('store', { record: true, shots: recordMode === 'shots' }); });
} else if (firstRun) {
  // Neuinstallation: Begrüßung mit Rundgang, am Ende das Angebot des Einstufungstests
  // v13 M: Neulinge zuerst nach der Einwilligung fragen (vor allem anderen, sonst fehlen die ersten Schritte), dann begrüßen
  // v18: dazwischen die Frage nach dem Schwerpunkt; den Einstufungstest bietet das Ende nur Training und Rechenspielen an
  const welcome = (): void => askUsageConsent(() => askEmphasis((mode) => {
    if (mode !== null) rerender({ keepScroll: true });
    track('onb', { s: 'welcome' });
    showWelcome(openAccountOnProfile, mode === null || isMathFirst(mode) ? () => go('#/einstufung') : undefined);
  }));
  // v13 F: Nach einer Einladung erst auf der nächsten Tab-Startseite (ui/onboarding.ts). Website auf iPhone/iPad: dort
  // stattdessen das App-Angebot, wenn es in diesem Start schon kam oder jetzt fällig ist (die App bringt ihre eigene
  // Einführung mit); sonst doch die Begrüßung und, wie beim Erststart, in diesem Start kein App-Angebot mehr.
  const deferred = (): void => {
    const appleWeb = !isNative() && isAppleMobile(navigator);
    const rounds = getSessions().filter((s) => s.n > 0).length;
    if (appOfferReplacesWelcome({ appleWeb, state: readAppOffer(), launchedAt, now: Date.now(), rounds })) return;
    armAppOffer({ firstRun: true });
    welcome();
  };
  safely('onboarding', () => { if (inviteStart) deferWelcome(deferred); else welcome(); });
}
