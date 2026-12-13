// Inhalte der Rundgänge: Kapitel als Schrittlisten. Texte in i18n/locales/{de,en}/tour.ts, Ablauf in features/tour.ts.
// Ein neuer Update-Rundgang = ein paar Kapitel hier, ein Eintrag in TOURS und `tour` beim Release (src/releases.ts).
import type { Tour, TourChapter, TourId, TourLayout, TourStep, TourText } from '../core/tour.ts';

const go = (hash: string): TourStep => ({ kind: 'go', hash });
const say = (text: TourText, target?: string, ms?: number, only?: TourLayout): TourStep => ({ kind: 'say', text, target, ms, only });
const tap = (target: string, only?: TourLayout): TourStep => ({ kind: 'tap', target, only });
const answer = (wrong = false): TourStep => ({ kind: 'answer', wrong });
const ask = (text: TourText): TourStep => ({ kind: 'ask', text });
const wait = (ms: number): TourStep => ({ kind: 'wait', ms });

const TRAIN = '#/train/retry';
const NEXT = '.sheet .btn.primary';
const BACK = '.back-link';
const sectionRow = (id: string): string => `.prof-menu a[href="#/profil/${id}"]`; // v16: die Serien-Zeile führt auch nach Training
const SECTION_BODY = '.prof-head + .group';

const START: TourChapter = {
  id: 'start', title: 'tour.chStart',
  steps: [go('#/'), say('tour.start', undefined, 3400)],
};

const TODAY: TourChapter = {
  id: 'today', title: 'tour.chToday',
  steps: [
    go('#/'),
    say('tour.todayHero', '.today-card', 3400), // v18: Workout oder nächster Schritt, je nach Schwerpunkt
    say('tour.todayStatus', '.fk-status', 2400),
    say('tour.todayTiles', '.today-rows', 2800),
  ],
};

const TASK: TourChapter = {
  id: 'task', title: 'tour.chTask', tasks: ['mult.2x1', 'mult.2x1'],
  steps: [
    go(TRAIN),
    say('tour.taskQuestion', '.train-q', 2400),
    answer(),
    say('tour.taskRight', '.sheet', 2400),
    tap(NEXT),
    ask('tour.taskYou'),
    say('tour.taskDone', '.sheet', 2200),
  ],
};

const MISTAKE: TourChapter = {
  id: 'mistake', title: 'tour.chMistake', tasks: ['mult.square'],
  steps: [
    go(TRAIN),
    say('tour.mistakeIntro', '.train-q', 2200),
    answer(true),
    say('tour.mistakeSheet', '.sheet', 3800),
  ],
};

const LEARN: TourChapter = {
  id: 'learn', title: 'tour.chLearn',
  steps: [
    go('#/'), // Das Kapitel davor endet in einer Runde – dort gibt es keine Tab-Leiste zum Antippen
    tap('[data-tab="learn"]'),
    // Auf dem Telefon hat .learn-groups keine eigene Box (display: contents): dann die erste Gruppe
    say('tour.learnList', '.learn-sections', 2600, 'narrow'), // v14: Abschnitte
    go('#/lernen/mult.2x1'),
    say('tour.learnMethod', '.learn-head', 3000),
    say('tour.learnGuide', '.guide-entry', 3000),
  ],
};

/** v16: Tab Spiele – Bereiche mit ihren Spielen, darunter „Mit Freunden“ (Duell, Rennen, Wettbewerbe) */
const GAMES: TourChapter = {
  id: 'games', title: 'tour.chGames',
  steps: [
    tap('[data-tab="games"]'),
    wait(300),
    say('tour.gamesDomains', '.games-domain', 3200),
    say('tour.gamesFriends', '.games-friends', 3000),
    go('#/wettbewerbe'),
    wait(300),
    say('tour.competeDaily', '.compete-hero', 3000),
  ],
};

/** v16: Profil ist ein Tab (vorher Emblem oben rechts bzw. Eintrag in der Seitenleiste) */
const PROFILE_TAB = '[data-tab="profile"]';

/** v16: Gehirnprofil im Tab Profil; Fortschritt (Statistik) und Erfolge sind Unterseiten davon */
const STATS: TourChapter = {
  id: 'stats', title: 'tour.chProgress',
  steps: [
    go('#/'),
    tap(PROFILE_TAB),
    wait(300),
    say('tour.profileBrain', '.bp-card', 3400),
    go('#/fortschritt'),
    wait(300),
    say('tour.progressFocus', '.prog-types', 3400), // v14 Papier: Aufgabentypen als Felder
    say('tour.progressAchievements', '.prog-rows', 2800),
  ],
};

const ACHIEVEMENTS: TourChapter = {
  id: 'achievements', title: 'tour.chAchievements',
  steps: [
    go('#/fortschritt'),
    tap('.prog-rows a[href="#/erfolge"]'),
    wait(300),
    say('tour.achQuests', '.ach-quests', 3000), // v16: Liga, XP und Shop sind aus (core/features.ts)
    say('tour.achBadges', 'a[href="#/erfolge/orden"]', 2800),
  ],
};

const SETTINGS: TourChapter = {
  id: 'settings', title: 'tour.chSettings',
  steps: [
    go('#/'),
    say('tour.settingsTab', PROFILE_TAB, 2800),
    tap(PROFILE_TAB),
    wait(400),
    say('tour.settingsMenu', 'nav .list', 2800),
    tap(sectionRow('training')),
    say('tour.settingsTraining', SECTION_BODY, 2800),
    tap(BACK, 'narrow'),
    tap(sectionRow('erweitert')), // v14: Während der Runde und Eingabe sind Gruppen von „Erweitert“
    say('tour.settingsAdvanced', SECTION_BODY, 3000),
    tap(BACK, 'narrow'),
    tap(sectionRow('darstellung')),
    say('tour.settingsLook', '[data-prof="theme"]', 2200),
    tap('[data-prof="theme"] button[aria-pressed="false"]:is(:nth-child(2), :nth-child(3))'),
    say('tour.settingsThemeDone', '[data-prof="theme"]', 2400),
  ],
};

/* ---------- Update 2.0.0 ---------- */

const V2_TABS: TourChapter = {
  id: 'v2-tabs', title: 'tour.chTabs',
  steps: [
    go('#/'),
    say('tour.v2Tabs', '.tabbar', 3000),
    go('#/erfolge'), // v16: Erfolge ist Unterseite von Profil
    wait(300),
    say('tour.achQuests', '.ach-quests', 2800),
  ],
};

const V2_SETTINGS: TourChapter = {
  id: 'v2-settings', title: 'tour.chSettings',
  steps: [
    go('#/'),
    say('tour.settingsTab', PROFILE_TAB, 2800),
    tap(PROFILE_TAB),
    wait(400),
    say('tour.v2Menus', 'nav .list', 3000),
  ],
};

const V2_IPAD: TourChapter = {
  id: 'v2-ipad', title: 'tour.chIpad',
  steps: [
    say('tour.v2Sidebar', '.tabbar', 2800, 'tablet'),
    go('#/profil/erweitert'), // v14: Eingabe ist eine Gruppe von „Erweitert“
    say('tour.v2Keypad', '[data-prof="keypad-side"]', 3200, 'tablet'),
  ],
};

/* ---------- App-Store-Video: Vorgabe 15–30 Sekunden. Szenen, Texte und Aufnahme: docs/PROMO-VIDEO.md ---------- */

// v18: Erst Gehirnjogging (Workout, Spiele, Profil), dann die Wahl des Schwerpunkts und Rechnen wie früher. Die
// Start-Frage selbst ist ein modaler Dialog (Top-Layer über der Textkarte); dieselbe Wahl steht in Profil → Training.
// Die Namen store1–store6 nutzen auch die Store-Screenshots (scripts/store-screenshots.ts, SLIDES).
const STORE: TourChapter = {
  id: 'store', title: 'tour.chStart', tasks: ['mult.square'],
  steps: [
    go('#/'),
    say('tour.store1', '.today-card', 2400), // 1 Heute: das tägliche Workout
    go('#/spiele'),
    wait(300),
    say('tour.store5', '.games-domain', 2200), // 2 Spiele nach Bereichen
    go('#/profil'),
    wait(300),
    say('tour.store6', '.bp-card', 2000), // 3 Gehirnprofil
    go('#/profil/training'),
    say('tour.storeFocus', '[data-prof="emphasis"]', 2400), // 4 Schwerpunkt wählen …
    tap('.emph-option[data-emph="training"]'), // … „Einfach rechnen“
    go('#/'),
    say('tour.storeTraining', '.today-card', 2200), // 5 Heute als Training: nächster Schritt
    go(TRAIN),
    say('tour.store2', '.train-q', 1800), // 6 Aufgabe
    answer(true),
    say('tour.store3', '.sheet', 2400), // 7 eine Null zu viel – und warum
    go('#/lernen/mult.square'),
    say('tour.store4', '.learn-head', 2200), // 8 der Trick dazu
    go('#/'),
    say('tour.store7', undefined, 1600), // 9 Name
  ],
};

export const TOURS: Readonly<Record<TourId, Tour>> = {
  intro: { id: 'intro', chapters: [START, TODAY, TASK, MISTAKE, GAMES, LEARN, STATS, ACHIEVEMENTS, SETTINGS] }, // v16: Reihenfolge der Tabs
  v2: { id: 'v2', chapters: [V2_TABS, V2_SETTINGS, V2_IPAD] },
  store: { id: 'store', chapters: [STORE] },
};

/** Einzeln abspielbar (Profil → Hilfe & Info) */
export const REPLAY_CHAPTERS: readonly TourChapter[] = [TODAY, TASK, MISTAKE, GAMES, LEARN, STATS, ACHIEVEMENTS, SETTINGS];
