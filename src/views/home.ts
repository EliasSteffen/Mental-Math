// Tab „Heute“ (v14 Papier): Kopf (Begrüßung, Datum, Runden heute · Serie), eine Karte „Dein nächster Schritt“ mit den
// Säulen aller Aufgabentypen und genau einem Knopf „Jetzt üben“, darunter drei ruhige Zeilen: Kategorien (Sheet, mit
// „Gemischt“), Mini-Case und Mehr (Sheet mit Ketten, Parallel, Schätzen, Eigenes, Raketen-Rennen, Einstufungstest).
// Neue Nutzer sehen statt der Empfehlung den Einstufungstest. Die Daily steht nur noch im Tab Wettkampf (v14).
// Daten synchron (E22), Logik in home-data.ts und core/mastery-map.ts.
import { CATEGORIES, SUBTYPES, activeCategories } from '../core/catalog.ts';
import { categoryStats } from '../core/scoring.ts';
import { dueReviews } from '../core/review.ts';
import { recommendation } from '../core/progress.ts';
import { masteryMap } from '../core/mastery-map.ts'; // v14
import { currentHabit } from '../features/habit.ts'; // v9 B, v10
import { getAttempts, getReviews, getSettings } from '../data/storage.ts';
import { app, appendChildren, h } from '../ui/dom.ts';
import { button, card, icon, largeTitle, list, masteryMark, masteryOf, row } from '../ui/kit.ts';
import { masteryColumns, masteryLegend } from '../ui/mastery-chart.ts'; // v14
import { openSheet, type SheetHandle } from '../ui/sheet.ts';
import { addCleanup } from '../router.ts';
import { locale, t } from '../i18n/index.ts';
import type { Recommendation } from '../types.ts';
import { dateLine, daypart, goalDots, heroKind, heroPlan, modeRows, showsPlacementRow, type HeroPlan, type ModeRow } from './home-data.ts';
import { comebackCard } from './comeback-card.ts'; // v10 C

const GREETING = { morning: 'home.greetMorning', day: 'home.greetDay', evening: 'home.greetEvening' } as const;

/** Geschützte Bindestriche: „2-stellig × 1-stellig“ bricht nicht mitten im Wort um. */
const keepTogether = (s: string): string => s.replace(/(\d)-/g, '$1‑');

/** Text mit hervorgehobenem Wert an der Stelle {n}. */
function withStrong(template: string, value: string): HTMLSpanElement {
  const [before = '', after = ''] = template.split('{n}');
  return h('span', null, before, h('strong', null, value), after);
}

/** Status unter dem Titel: Runden-Segmente „1 von 3 Runden heute“ · Flamme „12 Tage Serie“ (ohne Serie: Startsatz). */
function todayStatus(o: { todayRounds: number; goalRounds: number; streak: number }): HTMLElement {
  const dots = goalDots(o.todayRounds, o.goalRounds);
  const segs = h('span', { class: `fk-segs${dots.total > 4 ? ' is-many' : ''}`, 'aria-hidden': 'true' },
    ...Array.from({ length: dots.total }, (_, i) => h('span', { class: `fk-seg${i < dots.filled ? ' is-on' : ''}` })));
  const rounds = withStrong(t(o.goalRounds === 1 ? 'fokus.roundsTodayOne' : 'fokus.roundsToday'),
    t('fokus.roundsValue', { done: o.todayRounds, goal: o.goalRounds }));
  const streak = o.streak > 0
    ? h('span', { class: 'fk-status-part' },
      h('span', { class: 'fk-flame' }, icon('flame', 16)),
      withStrong(t(o.streak === 1 ? 'fokus.streakDay' : 'fokus.streakDays'), String(o.streak)))
    : o.todayRounds === 0 ? h('span', { class: 'fk-status-part' }, t('common.startHint')) : null;
  return h('p', { class: 'fk-status' },
    h('span', { class: 'fk-status-part' }, segs, rounds),
    streak ? h('span', { class: 'fk-dot', 'aria-hidden': 'true' }, '·') : null,
    streak);
}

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

export function renderHome(): void {
  const now = Date.now();
  const attempts = getAttempts();
  const reviews = getReviews();
  const settings = getSettings();
  const habit = currentHabit(now); // v9 B, v10: mit gekauften Freezes und Reparaturen
  const rec = recommendation(attempts, reviews, now, { enabledCategories: settings.enabledCategories });
  const plan = heroPlan(rec, {
    sessionLength: settings.sessionLength || 10,
    reviewSubtypes: dueReviews(reviews, now).map((r) => r.subtype),
    enabledCategories: settings.enabledCategories,
  });
  const stats = categoryStats(attempts);
  const map = masteryMap({ attempts, enabled: settings.enabledCategories }); // v14: Säulen

  // Sheets „Kategorien“ und „Mehr“; Tippen auf eine Zeile schließt das Sheet, der Link navigiert danach
  let sheet: SheetHandle | null = null;
  const close = (): void => sheet?.close();
  const open = (title: string, rows: HTMLElement[]): void => {
    if (sheet) return;
    sheet = openSheet({ title, children: [list(rows)], onClose: () => { sheet = null; } });
  };
  addCleanup(close);

  // v11 H: Einstufungstest – neue Nutzer als Karte, sonst als Zeile oben im Sheet „Mehr“ (solange kein Test)
  const placementState = { placement: !!settings.placement, difficulty: settings.difficulty, attempts: attempts.length };
  const placementShown = heroKind(placementState) === 'placement';
  const placementRow = showsPlacementRow(placementState);

  const modeRow = (id: string, label: string, sub: string, href: string): HTMLElement => row({ label, sub, href, onClick: close, attrs: { 'data-n': `sheet.${id}` } });
  const modeEntries: Record<ModeRow, () => HTMLElement> = {
    placement: () => modeRow('placement', t('home.placementTitle'), t('home.placementSub'), '#/einstufung'),
    chain: () => modeRow('chain', t('home.chainTitle'), t('home.chainSub'), '#/chain'),
    parallel: () => modeRow('parallel', t('home.parallelTitle'), t('home.parallelSub'), '#/parallel'),
    focus: () => modeRow('focus', t('focus.title'), t('focus.homeSub'), '#/fokus'), // Fokus-Spiele
    estimate: () => modeRow('estimate', t('home.estimateTitle'), t('home.estimateSub'), '#/train/all?est=1'),
    custom: () => modeRow('custom', t('home.customTitle'), t('home.customSub'), '#/custom'),
    race: () => modeRow('race', t('race.title'), t('race.homeSub'), '#/rennen'), // v12 R1
  };
  const cats = activeCategories(settings.enabledCategories);
  const openCategories = (): void => open(t('home.categories'), [
    // v14: „Gemischt“ steht oben im Sheet statt als eigene Kachel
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
  rows.classList.add('is-plain', 'today-rows');

  const chart = h('div', { class: 'fk-chart' },
    masteryColumns(map, { next: placementShown ? null : rec.subtype }),
    masteryLegend(placementShown || !rec.subtype ? 'none' : 'next'));

  // Seite passt auf einen Bildschirm (CSS: .screen.is-today); mit Comeback-Karte darf sie scrollen (v10 C)
  app.classList.add('is-today');
  document.body.classList.add('is-today');
  const comeback = comebackCard(now, plan.href, habit.todayRounds);
  if (comeback) { app.classList.add('has-comeback'); document.body.classList.add('has-comeback'); }
  addCleanup(() => {
    app.classList.remove('is-today', 'has-comeback'); document.body.classList.remove('is-today', 'has-comeback');
  });

  appendChildren(app, [
    h('div', { class: 'today-head' },
      largeTitle(t(GREETING[daypart(new Date(now).getHours())]), dateLine(now, locale())),
      todayStatus({ todayRounds: habit.todayRounds, goalRounds: habit.goalRounds, streak: habit.streak })),
    comeback,
    placementShown
      ? placementCard(chart)
      : nextStepCard(rec, plan, chart, practiceMeta(plan, habit.todayRounds, habit.goalRounds)),
    rows,
  ]);
}
