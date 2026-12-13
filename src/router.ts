import type { CustomRange } from './types.ts';
import { SUBTYPES } from './core/catalog.ts';
import { renderChain } from './views/chain.ts';
import { renderCase } from './views/case.ts'; // v9 C
import { caseById } from './core/cases/index.ts'; // v9 C
import { renderDuel } from './views/duel.ts'; // v9 I
import { renderQuests } from './views/quests.ts'; // v10 Q
import { renderRace, renderRaceReihum } from './views/race/index.ts'; // v12 R1
import { renderRaceGroup } from './views/race/group.ts'; // v12 R2
import { isRaceId } from './core/race-api.ts'; // v12 R2
import { renderRaceLive } from './views/race/live.ts'; // v12 R3
import { renderParallel } from './views/parallel/index.ts';
import { renderFocus } from './views/focus/index.ts'; // Fokus-Spiele
import { renderGames, renderDomain } from './views/games.ts'; // v16
import { renderWorkout } from './views/workout.ts'; // v16
import { renderSprint } from './views/sprint.ts'; // v16
import { renderDrill } from './views/drill/index.ts'; // v16 B2: Denkspiele
import { isDrillGame } from './core/drill.ts'; // v16 B2
import { isActiveDomain, isDomainId, isRetiredGame, type DomainId } from './core/domains.ts'; // v16
import { isFocusGame } from './core/focus.ts'; // v16
import type { DrillGame, FocusGame } from './types.ts';
import { renderCustom } from './views/custom.ts';
import { isValidMode } from './core/modes.ts';
import { app } from './ui/dom.ts';
import { isDemoData } from './data/storage.ts';
import { renderHome } from './views/home.ts';
import { renderTrain } from './views/train/index.ts';
import { renderLernen } from './views/lernen.ts';
import { learnPickOf } from './views/lernen-games.ts';
import { renderAnalyse } from './views/progress.ts';
import { renderFortschritt } from './views/fortschritt.ts'; // v14
import { renderAchievements } from './views/achievements.ts'; // v9 J
import { renderSettings } from './views/settings.ts';
import { renderCompete } from './views/compete.ts';
import { renderChallenge } from './views/challenge.ts';
import { renderPlacement } from './views/placement.ts';
import { parseBoardQuery, renderLeaderboard, type BoardRoute } from './views/leaderboard.ts';
import { isChallengeId } from './core/challenge.ts';
import { parseChallengeFrom, type ChallengeFrom } from './core/duel-link.ts'; // v13 F4
import { onLangChange, t } from './i18n/index.ts';
import { setTitle } from './ui/title.ts';
import { modeName } from './core/modes.ts';
import { initShell, setPrimaryAction, setShell } from './ui/shell.ts';
import { LAST_TAB_KEY, lastTabHash, shellOf, switchedOffRedirect, type ShellState, type TabId } from './core/nav.ts'; // v11 N
import { sectionAlias } from './core/profile-sections.ts'; // v14 Abschluss P1
import { on } from './core/features.ts'; // v14
import { paintProfileTab } from './ui/account-button.ts'; // v16: Punkt für Neuigkeiten am Tab Profil
import { maybeShowNavHint } from './ui/nav-hint.ts'; // v11 T
import { scheduleDeferredWelcome } from './ui/onboarding.ts'; // v13 F
import { scheduleEmphasisAsk } from './ui/emphasis-ask.ts'; // v18
import { scheduleUsageConsent } from './ui/usage-consent.ts'; // v13 M
import { scheduleAppOffer } from './features/app-offer.ts';
import { onLayoutChange } from './ui/viewport.ts';
import { renderCrash } from './ui/crash.ts';
import { notePage, takeReminderSrc } from './features/nutzung.ts'; // v13 M
import { reportError } from './features/fehlerbericht.ts'; // v13 F
import { dropRoutes, recordRoute, routeEntries, setSwipeBackBlocked } from './core/swipe-back.ts'; // Zurück-Wisch: Verlauf der Seiten
import { navStep } from './core/nav-mode.ts'; // v16: Verlauf nur hinauf, nie quer
import { clearTabPeeks, rememberTabPeek } from './ui/tab-peek.ts'; // v16: Vorschau des Nachbar-Tabs beim Wischen

/* ---------- Cleanup-Hook (aktuelle View räumt Timer/Listener auf) ---------- */

let cleanups: Array<() => void> = [];
/** Ersetzt alle registrierten Aufräum-Funktionen durch fn (oder leert sie). */
export function setCleanup(fn: (() => void) | null): void { cleanups = fn ? [fn] : []; }
/** Registriert zusätzlich eine Aufräum-Funktion für die aktuelle View. */
export function addCleanup(fn: () => void): void { cleanups.push(fn); }
export function runCleanup(): void {
  const fns = cleanups;
  cleanups = [];
  for (const fn of fns) fn();
}

/* ---------- Navigation ---------- */

export interface RenderOptions {
  /** Scroll-Position der aktuellen Seite behalten (z. B. nach einer Änderung, Sprachwechsel); sonst oben bzw. gemerkte Position */
  keepScroll?: boolean;
  /** Seite ersetzt die vorige im Verlauf der Web-Schicht (replaceRoute) statt neu hinzuzukommen */
  replace?: boolean;
}

/** Aktuelle Route neu zeichnen. */
export function rerender({ keepScroll = false }: RenderOptions = {}): void { render({ keepScroll }); }

/** Seite wechseln ohne Verlaufseintrag (Rundgang: „Zurück“ führt danach nicht in Demo-Seiten). */
export function replaceRoute(hash: string): void {
  history.replaceState(history.state, '', hash);
  render({ replace: true });
}

export function go(hash: string): void { navigate(hash); }

/** Ziel nach history.go(-n): diesen Hash statt des erreichten Eintrags zeigen (v16, navigate) */
let pendingReplace: string | null = null;
let pendingTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * v16: Seitenwechsel nach den Regeln von core/nav-mode.ts – Tab-Startseiten ersetzen den Verlauf, Unterseiten kommen
 * obendrauf, zurück zur Seite davor geht per history.back(). So führt „Zurück“ (Wisch, Browser) immer eine Ebene hinauf.
 */
export function navigate(hash: string): void {
  if (location.hash === hash || (hash === '#/' && (location.hash === '' || location.hash === '#'))) { rerender(); return; }
  const step = navStep(routeEntries(), hash);
  if (step.kind === 'push') { location.hash = hash; return; }
  if (step.kind === 'replace') { replaceRoute(hash); return; }
  dropRoutes(step.steps);
  pendingReplace = step.thenReplace ? hash : null;
  if (pendingTimer !== null) clearTimeout(pendingTimer);
  // Bleibt das Zurück aus (kein Verlauf, z. B. nach Neuladen in einer Unterseite), ersetzt der Zeitgeber die Seite
  const before = location.hash;
  pendingTimer = setTimeout(() => {
    pendingTimer = null;
    if (location.hash === before) { pendingReplace = null; replaceRoute(hash); }
  }, 600);
  history.go(-step.steps);
}

/** hashchange: ein vorgemerktes Ziel (navigate) ersetzt den erreichten Eintrag, sonst normal zeichnen. */
function onHashChange(): void {
  if (pendingTimer !== null) { clearTimeout(pendingTimer); pendingTimer = null; }
  const target = pendingReplace;
  pendingReplace = null;
  if (target !== null && location.hash !== target) {
    try { history.replaceState(history.state, '', target); } catch { /* ohne History-API: bleibt der erreichte Eintrag */ }
    render({ replace: true });
    return;
  }
  render();
}

/** v16: Klicks auf interne Links gehen durch navigate, wenn sie nicht einfach einen Eintrag anhängen. */
function onLinkClick(e: MouseEvent): void {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const el = e.target instanceof Element ? e.target.closest('a[href]') : null;
  if (!(el instanceof HTMLAnchorElement) || el.target || el.hasAttribute('download')) return;
  const href = el.getAttribute('href') ?? '';
  if (!href.startsWith('#/') || href === location.hash) return;
  if (navStep(routeEntries(), href).kind === 'push') return; // Standard des Browsers
  e.preventDefault();
  navigate(href);
}

/* ---------- Routing ---------- */

type Route =
  | { name: 'today' }
  | { name: 'progress'; stats: boolean } // v14: stats = „Alle Statistiken“ (#/fortschritt/statistik)
  | { name: 'profile'; section: string | null }
  | { name: 'achievements'; tab: string | null } // v9 J
  | { name: 'learn'; id: string | null; guide: boolean }
  | { name: 'chain' }
  | { name: 'case'; id: string | null } // v9 C: null = Auswahl, 'random' = Zufall
  | { name: 'parallel' }
  | { name: 'focus'; game: FocusGame | null } // Fokus-Spiele (#/fokus, v16: ?spiel= startet direkt)
  | { name: 'games' } // v16: Spiele (#/spiele)
  | { name: 'domain'; domain: DomainId } // v16: ein Bereich (#/spiele/<bereich>)
  | { name: 'workout' } // v16: Tages-Workout (Fokus-Modus)
  | { name: 'sprint' } // v16: Rechenspiel Sprint (Fokus-Modus)
  | { name: 'drill'; game: DrillGame } // v16 B2: Denkspiel (#/spiel/<spiel>, Fokus-Modus)
  | { name: 'custom' }
  | { name: 'compete'; query: URLSearchParams; groups: boolean } // v14: groups = „Ranglisten & Gruppen“ (#/wettbewerbe/gruppen)
  | { name: 'board'; board: BoardRoute }
  | { name: 'challenge'; id: string; from: ChallengeFrom | null } // v13 F4: Ergebnis aus einem geteilten Link
  | { name: 'placement' }
  | { name: 'duel'; d: string | null } // v9 I
  | { name: 'quests' } // v10 Q
  | { name: 'race' } // v12 R1: Übersicht
  | { name: 'race-reihum' } // v12 R1: ein Gerät reihum (Fokus-Modus)
  | { name: 'race-group'; id: string } // v12 R2: Geister-Rennen einer Gruppe (Fokus-Modus)
  | { name: 'race-live'; id: string } // v12 R3: Live-Rennen (Lobby und Rennen, Fokus-Modus)
  | { name: 'train'; mode: string; n: number | null; intro: boolean; estimate: boolean; custom: CustomRange | null };

/** Alte Pfade (Lesezeichen, PWA-Start) → neue; die Query (z. B. ?tab=) bleibt erhalten (E6). */
const ALIASES: Readonly<Record<string, string>> = { analyse: 'fortschritt', settings: 'profil' };

function parseRange(raw: string | null): [number, number] | null {
  const m = /^(\d{1,3})-(\d{1,3})$/.exec(raw ?? '');
  if (!m) return null;
  const lo = Number(m[1]);
  const hi = Number(m[2]);
  return lo >= 1 && hi <= 999 && lo <= hi ? [lo, hi] : null;
}

function parseCustom(query: URLSearchParams): CustomRange | null {
  const k = query.get('k');
  if (k === 'mul') {
    const a = parseRange(query.get('a'));
    const b = parseRange(query.get('b'));
    return a && b ? { kind: 'mul', aMin: a[0], aMax: a[1], bMin: b[0], bMax: b[1] } : null;
  }
  if (k === 'square') {
    const r = parseRange(query.get('r'));
    return r ? { kind: 'square', aMin: r[0], aMax: r[1] } : null;
  }
  return null;
}

function splitHash(): { parts: string[]; queryPart: string } {
  const raw = location.hash.replace(/^#\/?/, '');
  const [pathPart = '', queryPart = ''] = raw.split('?');
  return { parts: pathPart.split('/').filter(Boolean), queryPart };
}

/** Alte Profil-Tabs (`?tab=`) → Bereich des Profils (Lesezeichen, Links aus älteren Versionen). */
const TAB_SECTIONS: Readonly<Record<string, string>> = { gameplay: 'training', general: 'darstellung', data: 'daten', about: 'hilfe' };

/** Alias in der Adresszeile durch den kanonischen Pfad ersetzen (ohne hashchange, ohne neuen Verlaufseintrag). */
function canonicalize(): void {
  const { parts, queryPart } = splitHash();
  // v14: ausgeschaltete Features (Quests, Trick-Karten) → Erfolge
  const off = switchedOffRedirect(parts, on);
  if (off) {
    try { history.replaceState(history.state, '', off); } catch { /* ohne History-API: parseRoute leitet trotzdem um */ }
    return;
  }
  const target = parts[0] && Object.hasOwn(ALIASES, parts[0]) ? ALIASES[parts[0]] : undefined;
  const path = target ?? parts[0];
  const tab = path === 'profil' && !parts[1] ? new URLSearchParams(queryPart).get('tab') : null;
  // v14: frühere Bereiche („runde“, „eingabe“) → „erweitert“
  const section = (tab !== null && Object.hasOwn(TAB_SECTIONS, tab) ? TAB_SECTIONS[tab] : undefined)
    ?? (path === 'profil' ? sectionAlias(parts[1]) ?? undefined : undefined);
  if (!target && !section) return;
  const hash = section ? `#/profil/${section}` : `#/${[target, ...parts.slice(1)].join('/')}${queryPart ? `?${queryPart}` : ''}`;
  try {
    history.replaceState(history.state, '', hash);
  } catch { /* z. B. in Sandboxes ohne History-API: Alias bleibt sichtbar, Route stimmt trotzdem */ }
}

function parseRoute(): Route {
  const { parts, queryPart } = splitHash();
  const query = new URLSearchParams(queryPart);
  // Object.hasOwn: „#/constructor“ o. ä. trifft sonst Object.prototype
  const p0 = parts[0] && Object.hasOwn(ALIASES, parts[0]) ? ALIASES[parts[0]] : parts[0];
  const p1 = parts[1];
  if (p0 === 'fortschritt') return { name: 'progress', stats: p1 === 'statistik' };
  if (p0 === 'profil') return { name: 'profile', section: p1 ? sectionAlias(p1) ?? p1 : null }; // v14: „runde“, „eingabe“ → „erweitert“
  if (switchedOffRedirect(parts, on)) return { name: 'achievements', tab: null }; // v14
  if (p0 === 'erfolge') return { name: 'achievements', tab: p1 ?? null }; // v9 J
  if (p0 === 'lernen') {
    const pick = learnPickOf(parts.slice(1)); // v16: Spiel oder Artikel erklärt
    if (pick) return { name: 'learn', id: pick, guide: false };
    const id = p1 && Object.hasOwn(SUBTYPES, p1) ? p1 : null;
    return { name: 'learn', id, guide: id !== null && parts[2] === 'schritte' };
  }
  if (p0 === 'chain') return { name: 'chain' };
  if (p0 === 'case') return { name: 'case', id: p1 !== undefined && (p1 === 'random' || caseById(p1) !== null) ? p1 : null }; // v9 C
  if (p0 === 'parallel') return { name: 'parallel' };
  // v19: Von den Fokus-Spielen bleibt nur die Tafel; alte Adressen (#/fokus, ?spiel=rings …) starten sie
  if (p0 === 'fokus') { const g = query.get('spiel'); return { name: 'focus', game: isFocusGame(g) && !isRetiredGame(g) ? g : 'grid' }; }
  if (p0 === 'spiele') return p1 && isDomainId(p1) && isActiveDomain(p1) ? { name: 'domain', domain: p1 } : { name: 'games' }; // v16
  if (p0 === 'workout') return { name: 'workout' }; // v16
  if (p0 === 'sprint') return { name: 'sprint' }; // v16
  if (p0 === 'spiel') return isDrillGame(p1) && !isRetiredGame(p1) ? { name: 'drill', game: p1 } : { name: 'games' }; // v16 B2, v19 ohne ausgemusterte
  if (p0 === 'custom') return { name: 'custom' };
  if (p0 === 'wettbewerbe') return { name: 'compete', query, groups: p1 === 'gruppen' };
  if (p0 === 'einstufung') return { name: 'placement' };
  if (p0 === 'quests') return { name: 'quests' }; // v10 Q
  if (p0 === 'rennen') {
    if (p1 === 'reihum') return { name: 'race-reihum' }; // v12 R1
    if (isRaceId(p1) && parts[2] === undefined) return { name: 'race-group', id: p1 }; // v12 R2
    if (isRaceId(p1) && parts[2] === 'live') return { name: 'race-live', id: p1 }; // v12 R3
    return { name: 'race' }; // v12 R1
  }
  if (p0 === 'duell') return { name: 'duel', d: query.get('d') }; // v9 I
  if (p0 === 'rangliste') return { name: 'board', board: parseBoardQuery(query) };
  if (p0 === 'challenge' && isChallengeId(p1)) return { name: 'challenge', id: p1, from: parseChallengeFrom(query) }; // v13 F4
  if (p0 === 'train' && p1 && isValidMode(p1)) {
    const n = parseInt(query.get('n') ?? '', 10);
    const custom = p1 === 'custom' ? parseCustom(query) : null;
    if (p1 === 'custom' && !custom) return { name: 'custom' };
    return {
      name: 'train', mode: p1, n: n > 0 && n <= 100 ? n : null, intro: query.get('intro') === '1',
      estimate: query.get('est') === '1', custom,
    };
  }
  return { name: 'today' };
}

/**
 * Tab und Shell-Zustand einer Route (Zuordnung in core/nav.ts): vier Tabs Heute · Spiele · Lernen · Profil (v16);
 * Training, Ketten, Parallel, Fokus-Spiele, Workout, Sprint = Fokus-Modus. Fortschritt und Erfolge gehören zu Profil.
 */
function shellFor(route: Route): ShellState {
  return shellOf(route.name, { caseId: route.name === 'case' ? route.id : null });
}
const tabOf = (route: Route): TabId | null => shellFor(route).tab;

/** Startseite eines Tabs (v16): Heute, Spiele, Lernen-Liste, Profil ohne Bereich. */
function isTabStart(route: Route): boolean {
  return route.name === 'today' || route.name === 'games' || (route.name === 'learn' && !route.id)
    || (route.name === 'profile' && !route.section);
}

function readLastTab(): string | null {
  try { return sessionStorage.getItem(LAST_TAB_KEY); } catch { return null; }
}

/** Hash des zuletzt gezeigten Tabs (v11: Ziel von „Schließen“ im Profil). */
export function lastTabTarget(): string { return lastTabHash(readLastTab()); }

function rememberTab(route: Route): void {
  if (!tabOf(route)) return;
  try { sessionStorage.setItem(LAST_TAB_KEY, location.hash || '#/'); } catch { /* Speicher gesperrt: Schließen führt zu Heute */ }
}

/**
 * Seiten, deren Aufbau (nicht nur das CSS) von der Layout-Stufe abhängt und die beim Drehen neu gezeichnet werden.
 * Training und geführtes Lernen bleiben bewusst außen vor: Neu zeichnen würde die laufende Runde abbrechen.
 */
function redrawsOnLayout(route: Route): boolean {
  return route.name === 'progress' || route.name === 'achievements' || route.name === 'profile' || (route.name === 'learn' && !route.guide);
}

/** Schlüssel für die gemerkte Scroll-Position (nur Tab-Seiten; Lernen-Liste, -Detail und -Schritte getrennt). */
function scrollKey(route: Route): string | null {
  if (route.name === 'learn') return route.id ? `learn/${route.id}${route.guide ? '/guide' : ''}` : 'learn';
  if (route.name === 'profile') return route.section ? `profile/${route.section}` : 'profile';
  if (route.name === 'progress' && route.stats) return 'progress/stats'; // v14
  if (route.name === 'compete' && route.groups) return 'compete/groups'; // v14
  if (route.name === 'domain') return `games/${route.domain}`; // v16
  return tabOf(route) ? route.name : null;
}

function routeTitle(route: Route): string | null {
  switch (route.name) {
    case 'progress': return route.stats ? t('fokus.stats') : t('analyse.title'); // v14: Tab Fortschritt
    case 'achievements': return t('rewards.title'); // v9 J
    case 'profile': return t('settings.title');
    case 'learn': return t('lernen.title');
    case 'chain': return t('settings.routeChain');
    case 'case': return t('cases.title'); // v9 C
    case 'parallel': return t('settings.routeParallel');
    case 'focus': return t('focus.title');
    case 'games': return t('brain.gamesTitle'); // v16
    case 'domain': return t(`brain.domain.${route.domain}`); // v16
    case 'workout': return t('brain.workoutTitle'); // v16
    case 'sprint': return t('brain.sprintTitle'); // v16
    case 'drill': return t(`drill.${route.game}.title`); // v16 B2
    case 'custom': return t('settings.routeCustom');
    case 'compete': return t('compete.title');
    case 'board': return t('compete.boardTitle');
    case 'challenge': return t('compete.title');
    case 'duel': return t('duel.title'); // v9 I
    case 'quests': return t('quests.title'); // v10 Q
    case 'race': case 'race-reihum': case 'race-group': return t('race.title'); // v12 R1, R2
    case 'race-live': return t('race.liveTitle'); // v12 R3
    case 'placement': return t('placement.title');
    case 'train': return modeName(route.mode);
    default: return t('settings.routeTraining');
  }
}

function draw(route: Route): void {
  if (route.name === 'progress') { if (route.stats) renderAnalyse(); else renderFortschritt(); } // v14
  else if (route.name === 'achievements') renderAchievements(route.tab); // v9 J
  else if (route.name === 'learn') renderLernen(route.id, route.guide);
  else if (route.name === 'profile') renderSettings(route.section);
  else if (route.name === 'chain') renderChain();
  else if (route.name === 'case') renderCase(route.id); // v9 C
  else if (route.name === 'parallel') renderParallel();
  else if (route.name === 'focus') renderFocus(route.game);
  else if (route.name === 'games') renderGames(); // v16
  else if (route.name === 'domain') renderDomain(route.domain); // v16
  else if (route.name === 'workout') renderWorkout(); // v16
  else if (route.name === 'sprint') renderSprint(); // v16
  else if (route.name === 'drill') renderDrill(route.game); // v16 B2
  else if (route.name === 'custom') renderCustom();
  else if (route.name === 'compete') renderCompete(route.query, route.groups);
  else if (route.name === 'board') renderLeaderboard(route.board);
  else if (route.name === 'challenge') renderChallenge(route.id, route.from); // v13 F4
  else if (route.name === 'placement') renderPlacement();
  else if (route.name === 'duel') renderDuel(route.d); // v9 I
  else if (route.name === 'quests') renderQuests(); // v10 Q
  else if (route.name === 'race') renderRace(); // v12 R1
  else if (route.name === 'race-reihum') renderRaceReihum(); // v12 R1
  else if (route.name === 'race-group') renderRaceGroup(route.id); // v12 R2
  else if (route.name === 'race-live') renderRaceLive(route.id); // v12 R3
  else if (route.name === 'train') renderTrain(route.mode, { n: route.n, intro: route.intro, estimate: route.estimate, custom: route.custom });
  else renderHome();
}

/** Gemerkte Scroll-Positionen je Tab-Seite (Zurückwechseln stellt sie wieder her). */
const scrollByKey = new Map<string, number>();
let shownKey: string | null = null;
let shownTab: TabId | null | undefined;
/** v16: gezeigte Tab-Startseite (für das Abbild beim Wischen, ui/tab-peek.ts), sonst null */
let shownStart: TabId | null = null;

function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface ViewTransitionLike { ready?: Promise<unknown>; finished?: Promise<unknown>; updateCallbackDone?: Promise<unknown> }
type StartViewTransition = (update: () => void) => ViewTransitionLike | undefined;

/** Abgebrochene oder übersprungene View Transition (kein Fehler der App). */
function isTransitionAbort(e: unknown): boolean {
  return e instanceof DOMException && (e.name === 'AbortError' || e.name === 'InvalidStateError');
}

/** View Transition (Cross-Fade) nur beim Wechsel zwischen zwei Tabs, nie im Fokus-Modus oder bei Reduced Motion. */
function withTransition(from: TabId | null | undefined, to: TabId | null, update: () => void): void {
  const start = (document as Document & { startViewTransition?: StartViewTransition }).startViewTransition;
  // Rundgang: Der Schnappschuss des Übergangs läge über dem Touch-Punkt, und Ziele müssen sofort da sein.
  // Wisch zwischen den Tabs (ui/tab-swipe.ts): Die Seite gleitet selbst herein, keine Überblendung dazu.
  const swiping = document.documentElement.classList.contains('is-tab-swiping');
  if (typeof start !== 'function' || !from || !to || from === to || reducedMotion() || isDemoData() || swiping) {
    update();
    return;
  }
  try {
    const vt = start.call(document, update);
    // Abgebrochene bzw. übersprungene Übergänge (AbortError, InvalidStateError – z. B. schneller Tab-Wechsel, verstecktes
    // Dokument) sind kein Fehler: der Inhalt steht trotzdem. Alles andere – vor allem Fehler beim Zeichnen selbst – bleibt
    // sichtbar, und zwar einmal (ein Fehler im Update lehnt alle drei Promises mit demselben Grund ab).
    const seen = new Set<unknown>();
    const report = (e: unknown): void => {
      if (isTransitionAbort(e) || seen.has(e)) return;
      seen.add(e);
      console.error(e);
    };
    vt?.ready?.catch(report);
    vt?.finished?.catch(report);
    vt?.updateCallbackDone?.catch(report);
  } catch {
    update();
  }
}

let navHintTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleNavHint(focus: boolean): void {
  if (navHintTimer !== null) clearTimeout(navHintTimer);
  navHintTimer = setTimeout(() => { navHintTimer = null; try { maybeShowNavHint(focus); } catch { /* Hinweis ist nebensächlich */ } }, 900);
}

/** v13 M: `?src=reminder` (Erinnerungen) zählen und aus der Adresse entfernen, ohne neuen Verlaufseintrag. */
function takeReminderParam(): void {
  const clean = takeReminderSrc(location.hash);
  if (clean === null) return;
  try {
    history.replaceState(history.state, '', clean);
  } catch { /* ohne History-API bleibt der Parameter stehen; die Route stimmt trotzdem */ }
}

export function render({ keepScroll = false, replace = false }: RenderOptions = {}): void {
  takeReminderParam();
  canonicalize();
  const route = parseRoute();
  const shell = shellFor(route);
  const tab = shell.tab;
  const key = scrollKey(route);
  const wasModal = document.body.classList.contains('is-modal');
  const prevKey = shownKey;
  // Position der verlassenen Tab-Seite merken
  if (prevKey !== null && prevKey !== key) scrollByKey.set(prevKey, window.scrollY);
  const keepY = keepScroll ? window.scrollY : null;

  const leftY = window.scrollY;
  withTransition(shownTab, tab, () => {
    if (shownStart !== null && !app.querySelector('.crash')) rememberTabPeek(shownStart, leftY); // v16
    runCleanup();
    setTitle(routeTitle(route));
    setShell(tab, { modal: shell.modal });
    app.classList.toggle('modal-enter', shell.modal && !wasModal);
    paintProfileTab();
    rememberTab(route);
    setPrimaryAction(null);
    app.replaceChildren();
    // Für seitenspezifische Layouts ab Tablet-Breite (public/css/layout.css)
    app.dataset['view'] = route.name;
    setSwipeBackBlocked(false); // ein Rennen setzt die Sperre beim Zeichnen neu
    shownKey = key;
    shownTab = tab;
    shownStart = isTabStart(route) ? tab : null;
    try {
      draw(route);
    } catch (e) {
      // Nie eine leere Seite: Fehlerkarte mit Bericht; Tab-Leiste und andere Seiten bleiben nutzbar
      console.error(e);
      reportError(e, 'route'); // v13 F
      runCleanup();
      setPrimaryAction(null);
      renderCrash(app, e, location.hash || '#/', () => rerender());
    }
    notePage(location.hash); // v13 M: Seitenaufruf (nur der Name, ohne IDs und Query)
    recordRoute(location.hash, replace); // meldet auch dem Zurück-Wisch (ui/edge-swipe.ts), dass die Seite steht
    // v11 T: einmaliger Hinweis nach dem Update – erst kurz nach dem Zeichnen (Dialoge/Rundgang-Ende haben dann ihren Stand)
    scheduleNavHint(tab === null && !shell.modal);
    // v13 F: Neuling kam über eine Einladung – die aufgeschobene Begrüßung auf der nächsten Tab-Startseite
    scheduleDeferredWelcome();
    scheduleUsageConsent(); // v13 M: Bestandsnutzer einmal nach der Einwilligung fragen
    scheduleEmphasisAsk(() => rerender({ keepScroll: true })); // v18: Bestandsnutzer einmal nach dem Schwerpunkt fragen
    // Website auf iPhone/iPad: Hinweis auf die iOS-App – nur auf Tab-Startseiten, ein paar Sekunden nach dem Zeichnen
    scheduleAppOffer(isTabStart(route) && !app.querySelector('.crash'));
    // Für den Start-Wächter (public/js/boot-guard.js): Die App hat gezeichnet
    document.documentElement.dataset['booted'] = '1';
    const y = keepY ?? (key !== null && key !== prevKey ? (scrollByKey.get(key) ?? 0) : 0);
    window.scrollTo(0, y);
    // Inhalte, die erst im nächsten Frame erscheinen, verkürzen sonst die Seite
    if (y > 0) requestAnimationFrame(() => { if (shownKey === key && window.scrollY < y) window.scrollTo(0, y); });
  });
}

let started = false;

export function startRouter(): void {
  if (started) {
    render();
    return;
  }
  started = true;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  initShell();
  window.addEventListener('hashchange', onHashChange);
  document.addEventListener('click', onLinkClick);
  onLangChange(() => { clearTabPeeks(); rerender({ keepScroll: true }); });
  // Ein offenes Sheet (Eingaben!) bleibt stehen; die Seite passt sich beim nächsten Aufruf an
  onLayoutChange(() => {
    if (redrawsOnLayout(parseRoute()) && !document.querySelector('dialog[open]')) rerender({ keepScroll: true });
  });
  render();
}
