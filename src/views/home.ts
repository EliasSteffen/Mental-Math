// Tab „Heute“ (v16 Gehirn-Workout, docs/PLAN-v16-gehirn-workout.md §1/§3): Kopf (Begrüßung, Datum, Runden heute ·
// Serie · Profilwert), die Karte „Dein Workout heute“ mit den Runden des Tages (Bereich, Spiel, Level, Dauer), dem einen
// Knopf „Workout starten“ und „Lieber selbst wählen“ (→ Spiele). Darunter Case Interview als ruhige Zeile.
// v17 (docs/PLAN-v17-gedaechtnis-mix-rechnen.md §3.4): Ist das Workout geschafft, steht groß „Weiter mischen“ (startet
// direkt die nächste Extra-Runde); die Rundenleiste bleibt bei den geplanten Runden, Extra-Runden zählt „+N“.
// v18 (docs/PLAN-v18-schwerpunkt.md §3): Der Schwerpunkt bestimmt die Seite.
// - Training: „Dein nächster Schritt“ wie vor 2.6 (Säulen der Aufgabentypen, Empfehlung, „Jetzt üben“; Neue bekommen
//   den Einstufungstest), darunter Kategorien, Mini-Case und Mehr (Sheet mit dem Rechen-Workout an erster Stelle).
// - Rechenspiele: Workout-Karte mit Rechenspielen; statt „Lieber selbst wählen“ führt „Einfach rechnen“ zur Empfehlung
//   des Trainings (Spiele bleibt in der Tab-Leiste). Darunter Case Interview – so passt Heute auf einen Bildschirm.
// - Gehirnjogging: wie 2.6.
// Die Länge des Workouts ist das Tagesziel; ab vier Runden zeigt die Karte zwei davon und „+N weitere“.
// Der Plan kommt aus core/workout.ts (nach Profil gemischt), der Lauf aus features/workout.ts.
import type { Recommendation } from '../types.ts';
import { CATEGORIES, SUBTYPES, activeCategories } from '../core/catalog.ts';
import { categoryStats } from '../core/scoring.ts';
import { dueReviews } from '../core/review.ts';
import { recommendation } from '../core/progress.ts';
import { masteryMap } from '../core/mastery-map.ts';
import type { Emphasis } from '../core/emphasis.ts';
import { currentHabit } from '../features/habit.ts'; // v9 B, v10
import { currentEmphasis, currentProfile, mixNext, todayRun } from '../features/workout.ts';
import { canMix, extraRounds, playedRounds, workoutDone, type WorkoutRun } from '../core/workout.ts';
import { getAttempts, getReviews, getSettings } from '../data/storage.ts';
import { app, appendChildren, h } from '../ui/dom.ts';
import { button, card, icon, largeTitle, list, masteryMark, masteryOf, row } from '../ui/kit.ts';
import { masteryColumns, masteryLegend } from '../ui/mastery-chart.ts';
import { openSheet, type SheetHandle } from '../ui/sheet.ts';
import { domainMark } from '../ui/domain.ts';
import { addCleanup, go } from '../router.ts';
import { locale, t } from '../i18n/index.ts';
import { cardWindow, dateLine, daypart, goalDots, heroKind, heroPlan, modeRows, showsPlacementRow, type HeroPlan, type ModeRow } from './home-data.ts';
import { comebackCard } from './comeback-card.ts'; // v10 C
import { domainName, ladderOf, roundMinutes, roundTitle } from './game-info.ts';

const GREETING = { morning: 'home.greetMorning', day: 'home.greetDay', evening: 'home.greetEvening' } as const;

/** Text mit hervorgehobenem Wert an der Stelle {n}. */
function withStrong(template: string, value: string): HTMLSpanElement {
  const [before = '', after = ''] = template.split('{n}');
  return h('span', null, before, h('strong', null, value), after);
}

/** Geschützte Bindestriche: „2-stellig × 1-stellig“ bricht nicht mitten im Wort um. */
const keepTogether = (s: string): string => s.replace(/(\d)-/g, '$1‑');

/** Status unter dem Titel: Runden-Segmente „1 von 3 Runden“ · Flamme „12 Tage“ · „Profil 68“ (nur Gehirnjogging). */
function todayStatus(o: { todayRounds: number; goalRounds: number; streak: number; profile: number | null; extra: number }): HTMLElement {
  const dots = goalDots(o.todayRounds, o.goalRounds);
  const segs = h('span', { class: `fk-segs${dots.total > 4 ? ' is-many' : ''}`, 'aria-hidden': 'true' },
    ...Array.from({ length: dots.total }, (_, i) => h('span', { class: `fk-seg${i < dots.filled ? ' is-on' : ''}` })));
  const rounds = withStrong(t(o.goalRounds === 1 ? 'fokus.roundsTodayOne' : 'fokus.roundsToday'),
    t('fokus.roundsValue', { done: o.todayRounds, goal: o.goalRounds }));
  const chip = o.extra > 0
    ? h('span', { class: 'wo-chip num', role: 'img', 'aria-label': t(o.extra === 1 ? 'brain.extraChipAriaOne' : 'brain.extraChipAria', { n: o.extra }) },
      t('brain.extraChip', { n: o.extra }))
    : null;
  const parts: HTMLElement[] = [h('span', { class: 'fk-status-part' }, segs, chip, rounds)];
  if (o.streak > 0) {
    parts.push(h('span', { class: 'fk-status-part' },
      h('span', { class: 'fk-flame' }, icon('flame', 16)),
      withStrong(t(o.streak === 1 ? 'fokus.streakDay' : 'fokus.streakDays'), String(o.streak))));
  }
  if (o.profile !== null) {
    parts.push(h('a', { class: 'fk-status-part today-profile', href: '#/profil' },
      withStrong(t('brain.profileChip', { n: '{n}' }), String(o.profile))));
  }
  const out = h('p', { class: 'fk-status' });
  parts.forEach((p, i) => {
    if (i > 0) out.append(h('span', { class: 'fk-dot', 'aria-hidden': 'true' }, '·'));
    out.append(p);
  });
  return out;
}

/* ---------- Workout (Rechenspiele, Gehirnjogging) ---------- */

/** Warum das Workout so aussieht: mehr vom schwächsten Bereich, ausgewogen oder Kennenlernen; im Rechen-Workout die Spiele. */
function reason(run: WorkoutRun, hasProfile: boolean): string {
  if (run.plan.mode === 'math') {
    if (getSettings().caseGoal) return t('emph.mathReasonCase');
    return hasProfile ? t('emph.mathReason') : t('emph.mathReasonNew');
  }
  if (run.plan.extra) return t('brain.workoutReasonExtra', { domain: domainName(run.plan.extra) });
  return hasProfile ? t('brain.workoutReasonBalanced') : t('brain.workoutReasonNew');
}

/** Kopfzeile bei geschafftem Workout: „Workout geschafft · 2 Extra-Runden“. */
function doneHeader(run: WorkoutRun, extra: number): string {
  if (playedRounds(run) === 0) return t('brain.workoutEnded');
  if (extra === 0) return t('brain.workoutDone');
  return t(extra === 1 ? 'brain.workoutDoneExtraOne' : 'brain.workoutDoneExtra', { n: extra });
}

/** Link neben „Länge ändern“: im Rechen-Workout „Einfach rechnen“ (Empfehlung des Trainings), sonst „Lieber selbst wählen“. */
interface AltLink { label: string; href: string; n: string }

/** Karte „Dein Workout heute“: Runden mit Zeichen, Bereich und Level; gespielte mit Haken. */
function workoutCard(run: WorkoutRun, hasProfile: boolean, alt: AltLink): HTMLElement {
  const s = getSettings();
  const done = workoutDone(run);
  const extra = extraRounds(run);
  const base = run.plan.base;
  const at = run.results.length;
  const planned = run.plan.rounds.slice(0, base);
  const minutes = planned.reduce((sum, r) => sum + roundMinutes(r, s), 0);
  const win = cardWindow(base, at);
  const rounds = planned.slice(win.from, win.to).map((r, j) => {
    const i = win.from + j;
    const result = run.results[i];
    const level = ladderOf(r.game, s)?.level ?? 1;
    const playedMark = result && !result.skipped
      ? h('span', { class: 'wo-row-done' }, icon('check', 18), h('span', { class: 'sr-only' }, t('brain.roundPlayed')))
      : undefined;
    return row({
      leading: domainMark(r.domain, { size: 36 }), label: roundTitle(r),
      sub: t('brain.roundSub', { domain: domainName(r.domain), n: result ? result.to : level }),
      value: result ? undefined : t('brain.roundMin', { n: roundMinutes(r, s) }),
      trailing: playedMark,
      class: `wo-row${result ? ' is-played' : ''}${i === at ? ' is-next' : ''}`,
    });
  });
  const hidden = base - (win.to - win.from);
  const more = hidden > 0
    ? h('p', { class: 'wo-more num' }, t(hidden === 1 ? 'emph.moreRoundsOne' : 'emph.moreRounds', { n: hidden }))
    : null;
  const mix = done && canMix(run);
  const cta = mix
    ? button({ label: t('brain.mixMore'), kind: 'primary', full: true, class: 'fk-go', icon: 'play', n: 'today.more', onClick: () => { mixNext(run); go('#/workout'); } })
    : done
    ? button({ label: t('brain.doneMore'), href: '#/spiele', full: true, class: 'fk-go', icon: 'grid' })
    : at > 0
      ? button({ label: t('brain.workoutResume'), meta: t('brain.workoutResumeMeta', { n: at + 1, total: base }), href: '#/workout', kind: 'primary', full: true, icon: 'play', n: 'today.workout', class: 'fk-go' })
      : button({ label: t('brain.workoutStart'), href: '#/workout', kind: 'primary', full: true, icon: 'play', n: 'today.workout', class: 'fk-go' });
  // Fertig ohne Mischen führt der große Knopf schon zu Spiele
  const showAlt = !(done && !mix && alt.href === '#/spiele');
  const links = h('p', { class: 'wo-links' },
    showAlt ? h('a', { class: 'wo-pick press', href: alt.href, 'data-n': alt.n }, alt.label) : null,
    h('a', { class: 'wo-pick press', href: '#/profil/training', 'data-n': 'today.length' }, t('emph.lengthChange')));
  return card([
    h('p', { class: `fk-eyebrow ${done ? 'is-good' : 'is-accent'}` }, done ? doneHeader(run, extra) : t('brain.workoutMeta', { min: minutes, n: base })),
    h('div', { class: 'fk-heading' }, h('h2', { class: 'fk-title' }, t('brain.workoutCard'))),
    h('p', { class: 'fk-body today-reason' }, done && playedRounds(run) > 0 ? t('brain.workoutDoneText') : reason(run, hasProfile)),
    list(rounds),
    more,
    cta,
    links,
  ], { label: t('brain.workoutCard'), class: 'fk-card today-card wo-card' });
}

/* ---------- Training (wie vor 2.6) ---------- */

/** „Jetzt üben · Runde 2 von 3“ (Tagesziel offen) bzw. „· ca. 4 min“. */
function practiceMeta(plan: HeroPlan, todayRounds: number, goalRounds: number): string {
  return todayRounds < goalRounds
    ? t('fokus.roundOf', { n: todayRounds + 1, goal: goalRounds })
    : t('home.ctaMinutes', { n: plan.minutes });
}

/**
 * Karte „Dein nächster Schritt“: Kategorie groß, Aufgabentyp daneben, die Säulen mit dem nächsten Feld in Akzentfarbe,
 * der Grund und der eine Knopf. Ohne Typ (Gemischt, Wiederholung) steht der Titel der Empfehlung allein.
 */
function nextStepCard(rec: Recommendation, plan: HeroPlan, chart: HTMLElement, meta: string): HTMLElement {
  const sub = rec.subtype ? SUBTYPES[rec.subtype] : undefined;
  const catName = sub ? CATEGORIES.find((c) => c.id === sub.category)?.name : undefined;
  return card([
    h('p', { class: 'fk-eyebrow is-accent' }, t('fokus.nextStep')),
    h('div', { class: 'fk-heading' },
      h('h2', { class: 'fk-title' }, keepTogether(catName ?? rec.title)),
      sub && catName ? h('p', { class: 'fk-lead' }, keepTogether(rec.title)) : null),
    chart,
    h('p', { class: 'fk-body today-reason' }, rec.reason),
    button({
      label: t('home.ctaPractice'), meta, href: plan.href, kind: 'primary', full: true, n: 'home.hero', class: 'fk-go',
    }),
  ], { label: t('fokus.nextStep'), class: 'fk-card today-card' });
}

/** Neue Nutzer: der Einstufungstest als nächster Schritt; die Säulen zeigen, was es zu meistern gibt. */
function placementCard(chart: HTMLElement): HTMLElement {
  return card([
    h('p', { class: 'fk-eyebrow is-accent' }, t('fokus.nextStep')),
    h('div', { class: 'fk-heading' }, h('h2', { class: 'fk-title' }, t('home.placementTitle'))),
    chart,
    h('p', { class: 'fk-body today-reason' }, t('home.placementReason')),
    button({
      label: t('home.placementCta'), meta: t('home.placementValue'), href: '#/einstufung', kind: 'primary', full: true,
      n: 'home.placement', class: 'fk-go',
    }),
  ], { label: t('fokus.nextStep'), class: 'fk-card today-card' });
}

/** Empfehlung und Umfang von „Jetzt üben“ aus dem Speicher. */
function practice(now: number): { rec: Recommendation; plan: HeroPlan } {
  const settings = getSettings();
  const reviews = getReviews();
  const rec = recommendation(getAttempts(), reviews, now, { enabledCategories: settings.enabledCategories });
  const plan = heroPlan(rec, {
    sessionLength: settings.sessionLength || 10,
    reviewSubtypes: dueReviews(reviews, now).map((r) => r.subtype),
    enabledCategories: settings.enabledCategories,
  });
  return { rec, plan };
}

/** Training: Karte „Dein nächster Schritt“ (bzw. Einstufungstest) und die Zeilen Kategorien, Mini-Case, Mehr. */
function trainingParts(now: number, run: WorkoutRun, habit: { todayRounds: number; goalRounds: number }): { main: HTMLElement; rows: HTMLElement; href: string } {
  const attempts = getAttempts();
  const settings = getSettings();
  const { rec, plan } = practice(now);
  const stats = categoryStats(attempts);
  const map = masteryMap({ attempts, enabled: settings.enabledCategories });

  // Sheets „Kategorien“ und „Mehr“; Tippen auf eine Zeile schließt das Sheet, der Link navigiert danach
  let sheet: SheetHandle | null = null;
  const close = (): void => sheet?.close();
  const open = (title: string, rows: HTMLElement[]): void => {
    if (sheet) return;
    sheet = openSheet({ title, children: [list(rows)], onClose: () => { sheet = null; } });
  };
  addCleanup(close);

  // Einstufungstest – neue Nutzer als Karte, sonst als Zeile oben im Sheet „Mehr“ (solange kein Test)
  const placementState = { placement: !!settings.placement, difficulty: settings.difficulty, attempts: attempts.length };
  const placementShown = heroKind(placementState) === 'placement';
  const placementRow = showsPlacementRow(placementState);

  const planned = run.plan.rounds.slice(0, run.plan.base);
  const workoutMin = planned.reduce((sum, r) => sum + roundMinutes(r, settings), 0);
  const modeRow = (id: string, label: string, sub: string, href: string): HTMLElement => row({ label, sub, href, onClick: close, attrs: { 'data-n': `sheet.${id}` } });
  const modeEntries: Record<ModeRow, () => HTMLElement> = {
    placement: () => modeRow('placement', t('home.placementTitle'), t('home.placementSub'), '#/einstufung'),
    // v18: Das Rechen-Workout steht dort, wo bis 2.5 die Fokus-Spiele standen (die übrigen Spiele: Tab Spiele)
    workout: () => modeRow('workout', t('emph.workoutRow'),
      t(planned.length === 1 ? 'emph.workoutRowSubOne' : 'emph.workoutRowSub', { n: planned.length, min: workoutMin }), '#/workout'),
    chain: () => modeRow('chain', t('home.chainTitle'), t('home.chainSub'), '#/chain'),
    parallel: () => modeRow('parallel', t('home.parallelTitle'), t('home.parallelSub'), '#/parallel'),
    estimate: () => modeRow('estimate', t('home.estimateTitle'), t('home.estimateSub'), '#/train/all?est=1'),
    custom: () => modeRow('custom', t('home.customTitle'), t('home.customSub'), '#/custom'),
    race: () => modeRow('race', t('race.title'), t('race.homeSub'), '#/rennen'),
  };
  const cats = activeCategories(settings.enabledCategories);
  const openCategories = (): void => open(t('home.categories'), [
    row({ icon: 'grid', label: t('home.mixedShort'), sub: t('fokus.mixedSub'), href: '#/train/all', onClick: close, attrs: { 'data-n': 'home.mixed' } }),
    ...cats.map((c) => row({
      leading: masteryMark(masteryOf(stats[c.id]?.score)), label: c.name, href: `#/train/${c.id}`, onClick: close, attrs: { 'data-n': 'sheet.category' },
    })),
  ]);
  const openMore = (): void => open(t('fokus.more'), modeRows({ placementRow }).map((id) => modeEntries[id]()));
  const visible = CATEGORIES.filter((c) => !c.hidden).length;

  const rows = list([
    row({
      icon: 'grid', label: t('home.categories'), sub: t('fokus.catsSub'),
      value: cats.length >= visible ? t('fokus.catsAll', { n: cats.length }) : t('fokus.catsSome', { n: cats.length }),
      onClick: openCategories, chevron: true, attrs: { 'aria-haspopup': 'dialog', 'data-n': 'home.categories' },
    }),
    row({ icon: 'case', label: t('home.caseTitle'), sub: t('fokus.caseSub'), value: t('fokus.caseValue'), href: '#/case', attrs: { 'data-n': 'home.case' } }),
    row({
      icon: 'more', label: t('fokus.more'), sub: t('fokus.moreSub'), onClick: openMore, chevron: true,
      attrs: { 'aria-haspopup': 'dialog', 'data-n': 'home.modes' },
    }),
  ]);

  const chart = h('div', { class: 'fk-chart' },
    masteryColumns(map, { next: placementShown ? null : rec.subtype }),
    masteryLegend(placementShown || !rec.subtype ? 'none' : 'next'));
  const main = placementShown
    ? placementCard(chart)
    : nextStepCard(rec, plan, chart, practiceMeta(plan, habit.todayRounds, habit.goalRounds));
  return { main, rows, href: plan.href };
}

/** Rechen-Workout: „Einfach rechnen“ startet die Empfehlung des Trainings; Gehirnjogging: „Lieber selbst wählen“ → Spiele. */
function altLink(emphasis: Emphasis, now: number): AltLink {
  if (emphasis === 'math') return { label: t('emph.trainingLink'), href: practice(now).plan.href, n: 'today.training' };
  return { label: t('brain.pickYourself'), href: '#/spiele', n: 'today.pick' };
}

export function renderHome(): void {
  const now = Date.now();
  const habit = currentHabit(now); // v9 B, v10: mit gekauften Freezes und Reparaturen
  const emphasis = currentEmphasis();
  const run = todayRun(now);
  const brain = emphasis === 'brain';
  const profile = brain ? currentProfile() : null;

  let main: HTMLElement;
  let rows: HTMLElement;
  let comebackHref = '#/workout';
  if (emphasis === 'training') {
    const parts = trainingParts(now, run, habit);
    ({ main, rows } = parts);
    comebackHref = parts.href;
  } else {
    main = workoutCard(run, brain ? profile?.overall !== null : getAttempts().length > 0 || playedRounds(run) > 0, altLink(emphasis, now));
    rows = list([row({ icon: 'case', label: t('brain.caseTitle'), sub: t('brain.caseRowSub'), href: '#/case', attrs: { 'data-n': 'today.case' } })]);
  }
  rows.classList.add('is-plain', 'today-rows');

  app.classList.add('is-today');
  document.body.classList.add('is-today');
  const comeback = comebackCard(now, comebackHref, habit.todayRounds);
  if (comeback) { app.classList.add('has-comeback'); document.body.classList.add('has-comeback'); }
  addCleanup(() => {
    app.classList.remove('is-today', 'has-comeback'); document.body.classList.remove('is-today', 'has-comeback');
  });

  appendChildren(app, [
    h('div', { class: 'today-head' },
      largeTitle(t(GREETING[daypart(new Date(now).getHours())]), dateLine(now, locale())),
      todayStatus({
        todayRounds: habit.todayRounds, goalRounds: habit.goalRounds, streak: habit.streak,
        profile: profile?.overall ?? null, extra: emphasis === 'training' ? 0 : extraRounds(run),
      })),
    comeback,
    main,
    rows,
  ]);
}
