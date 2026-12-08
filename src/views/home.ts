// Tab „Heute“ (v16 Gehirn-Workout, docs/PLAN-v16-gehirn-workout.md §1/§3): Kopf (Begrüßung, Datum, Runden heute ·
// Serie · Profilwert), die Karte „Dein Workout heute“ mit den Runden des Tages (Bereich, Spiel, Level, Dauer), dem einen
// Knopf „Workout starten“ und „Lieber selbst wählen“ (→ Spiele). Darunter Case Interview als ruhige Zeile.
// v17 (docs/PLAN-v17-gedaechtnis-mix-rechnen.md §3.4): Ist das Workout geschafft, steht groß „Weiter mischen“ (startet
// direkt die nächste Extra-Runde); die Rundenleiste bleibt bei den geplanten Runden, Extra-Runden zählt „+N“.
// Der Plan kommt aus core/workout.ts (nach Profil gemischt), der Lauf aus features/workout.ts.
import { currentHabit } from '../features/habit.ts'; // v9 B, v10
import { currentProfile, mixNext, todayRun } from '../features/workout.ts';
import { canMix, extraRounds, playedRounds, workoutDone, type WorkoutRun } from '../core/workout.ts';
import { getSettings } from '../data/storage.ts';
import { app, appendChildren, h } from '../ui/dom.ts';
import { button, card, icon, largeTitle, list, row } from '../ui/kit.ts';
import { domainMark } from '../ui/domain.ts';
import { addCleanup, go } from '../router.ts';
import { locale, t } from '../i18n/index.ts';
import { dateLine, daypart, goalDots } from './home-data.ts';
import { comebackCard } from './comeback-card.ts'; // v10 C
import { domainName, ladderOf, roundMinutes, roundTitle } from './game-info.ts';

const GREETING = { morning: 'home.greetMorning', day: 'home.greetDay', evening: 'home.greetEvening' } as const;

/** Text mit hervorgehobenem Wert an der Stelle {n}. */
function withStrong(template: string, value: string): HTMLSpanElement {
  const [before = '', after = ''] = template.split('{n}');
  return h('span', null, before, h('strong', null, value), after);
}

/** Status unter dem Titel: Runden-Segmente „1 von 3 Runden“ · Flamme „12 Tage“ · „Profil 68“. */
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

/** Warum das Workout so aussieht: mehr vom schwächsten Bereich, ausgewogen oder Kennenlernen. */
function reason(run: WorkoutRun, hasProfile: boolean): string {
  if (run.plan.extra) return t('brain.workoutReasonExtra', { domain: domainName(run.plan.extra) });
  return hasProfile ? t('brain.workoutReasonBalanced') : t('brain.workoutReasonNew');
}

/** Kopfzeile bei geschafftem Workout: „Workout geschafft · 2 Extra-Runden“. */
function doneHeader(run: WorkoutRun, extra: number): string {
  if (playedRounds(run) === 0) return t('brain.workoutEnded');
  if (extra === 0) return t('brain.workoutDone');
  return t(extra === 1 ? 'brain.workoutDoneExtraOne' : 'brain.workoutDoneExtra', { n: extra });
}

/** Karte „Dein Workout heute“: Runden mit Zeichen, Bereich und Level; gespielte mit Haken. */
function workoutCard(run: WorkoutRun, hasProfile: boolean): HTMLElement {
  const s = getSettings();
  const done = workoutDone(run);
  const extra = extraRounds(run);
  const base = run.plan.base;
  const at = run.results.length;
  const planned = run.plan.rounds.slice(0, base);
  const minutes = planned.reduce((sum, r) => sum + roundMinutes(r, s), 0);
  const rounds = planned.map((r, i) => {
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
  const mix = done && canMix(run);
  const cta = mix
    ? button({ label: t('brain.mixMore'), kind: 'primary', full: true, class: 'fk-go', icon: 'play', n: 'today.more', onClick: () => { mixNext(run); go('#/workout'); } })
    : done
    ? button({ label: t('brain.doneMore'), href: '#/spiele', full: true, class: 'fk-go', icon: 'grid' })
    : at > 0
      ? button({ label: t('brain.workoutResume'), meta: t('brain.workoutResumeMeta', { n: at + 1, total: base }), href: '#/workout', kind: 'primary', full: true, icon: 'play', n: 'today.workout', class: 'fk-go' })
      : button({ label: t('brain.workoutStart'), href: '#/workout', kind: 'primary', full: true, icon: 'play', n: 'today.workout', class: 'fk-go' });
  return card([
    h('p', { class: `fk-eyebrow ${done ? 'is-good' : 'is-accent'}` }, done ? doneHeader(run, extra) : t('brain.workoutMeta', { min: minutes, n: base })),
    h('div', { class: 'fk-heading' }, h('h2', { class: 'fk-title' }, t('brain.workoutCard'))),
    h('p', { class: 'fk-body today-reason' }, done && playedRounds(run) > 0 ? t('brain.workoutDoneText') : reason(run, hasProfile)),
    list(rounds),
    cta,
    done && !mix ? null : h('a', { class: 'wo-pick press', href: '#/spiele', 'data-n': 'today.pick' }, t('brain.pickYourself')),
  ], { label: t('brain.workoutCard'), class: 'fk-card today-card wo-card' });
}

export function renderHome(): void {
  const now = Date.now();
  const habit = currentHabit(now); // v9 B, v10: mit gekauften Freezes und Reparaturen
  const profile = currentProfile();
  const run = todayRun(now);

  const rows = list([
    row({ icon: 'case', label: t('brain.caseTitle'), sub: t('brain.caseRowSub'), href: '#/case', attrs: { 'data-n': 'today.case' } }),
  ]);
  rows.classList.add('is-plain', 'today-rows');

  app.classList.add('is-today');
  document.body.classList.add('is-today');
  const comeback = comebackCard(now, '#/workout', habit.todayRounds);
  if (comeback) { app.classList.add('has-comeback'); document.body.classList.add('has-comeback'); }
  addCleanup(() => {
    app.classList.remove('is-today', 'has-comeback'); document.body.classList.remove('is-today', 'has-comeback');
  });

  appendChildren(app, [
    h('div', { class: 'today-head' },
      largeTitle(t(GREETING[daypart(new Date(now).getHours())]), dateLine(now, locale())),
      todayStatus({ todayRounds: habit.todayRounds, goalRounds: habit.goalRounds, streak: habit.streak, profile: profile.overall, extra: extraRounds(run) })),
    comeback,
    workoutCard(run, profile.overall !== null),
    rows,
  ]);
}
