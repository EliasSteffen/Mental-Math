// Tages-Workout (v16, docs/PLAN-v16-gehirn-workout.md §3, #/workout, Fokus-Modus): Übergang („Runde 2 von 3“, was eben
// war, was als Nächstes kommt) → Spiel (Sprint, Fokus- oder Denkspiel) → nächster Übergang → „Workout geschafft“ mit Leveln und
// Gehirnprofil vorher → nachher. Jede gespielte Runde ist eine normale Session (Serie, Tagesziel). Der Lauf steht nach
// jeder Runde geräte-lokal im Speicher (features/workout.ts): Wer unterbricht, macht heute dort weiter.
// v17 (docs/PLAN-v17-gedaechtnis-mix-rechnen.md §3): Nach „Workout geschafft“ hängt „Weiter mischen“ beliebig viele
// Extra-Runden an; „Fertig“ oder ✕ in einer Extra-Runde führt zur Bilanz aller Runden des Tages.
import type { CategoryId } from '../types.ts';
import type { DomainId } from '../core/domains.ts';
import { workoutDomains } from '../core/emphasis.ts';
import { focusSpec } from '../core/focus.ts';
import { dropPendingMix, extraRounds, nextRound, playedRounds, recordRound, canMix, type RoundResult, type WorkoutRound, type WorkoutRun } from '../core/workout.ts';
import { scoreOf } from '../core/brain-profile.ts';
import { currentProfile, mixNext, saveRun, todayRun } from '../features/workout.ts';
import { currentHabit } from '../features/habit.ts';
import { getSettings } from '../data/storage.ts';
import { app, appendChildren, h } from '../ui/dom.ts';
import { button, focusHead, fold, icon, list, row } from '../ui/kit.ts';
import { domainMark } from '../ui/domain.ts';
import { tapGuard } from '../ui/dock.ts';
import { setTitle } from '../ui/title.ts';
import { bindResultKeys } from '../ui/modal.ts';
import { playDock } from './play-ui.ts';
import { renderPlay } from './focus/play.ts';
import { recordFocusRound } from './focus/result.ts';
import { playSprint, sprintGoalText, sprintLevel } from './sprint.ts';
import { sprintSpec } from '../core/sprint.ts';
import { drillKind, drillSpec, isDrillGame } from '../core/drill.ts';
import { drillGoalText, drillLevel, playDrillRound } from './drill/index.ts';
import { domainName, gameSub, ladderOf, roundMinutes, roundTitle } from './game-info.ts';
import { go, setCleanup } from '../router.ts';
import { t } from '../i18n/index.ts';

/** Leiste der Runden: je geplante Runde ein Abschnitt in Bereichsfarbe; gespielte gefüllt, die aktuelle umrandet.
 * Extra-Runden (v17) wachsen nicht mit: Die Leiste bleibt bei drei Abschnitten, daneben steht der Zähler „+N“. */
function roundBar(run: WorkoutRun): HTMLElement {
  const base = run.plan.base;
  const at = run.results.length;
  const extra = extraRounds(run);
  const bar = h('ol', { class: 'wo-bar', 'aria-label': t('brain.roundOf', { n: Math.min(at + 1, base), total: base }) },
    ...run.plan.rounds.slice(0, base).map((r, i) => h('li', {
      class: `wo-bar-seg dom-${r.domain}${i < at ? ' is-done' : ''}${i === at ? ' is-now' : ''}${run.results[i]?.skipped ? ' is-skipped' : ''}`,
    })));
  if (extra === 0) return bar;
  return h('div', { class: 'wo-bar-wrap' }, bar,
    h('span', { class: 'wo-chip num', role: 'img', 'aria-label': t(extra === 1 ? 'brain.extraChipAriaOne' : 'brain.extraChipAria', { n: extra }) },
      t('brain.extraChip', { n: extra })));
}

/** Ergebniszeile einer Runde: „14 richtig · 2 falsch“ (Sprint, Denkspiele) bzw. „24 von 24“. */
function resultLine(r: RoundResult): string {
  if (r.skipped) return t('brain.skipped');
  if (r.best !== undefined) return r.best > 0 ? t('brain.resultSpan', { n: r.best }) : t('drill.spanNone');
  return r.game === 'sprint' || isDrillGame(r.game)
    ? t('brain.resultSprint', { correct: r.correct, wrong: Math.max(0, r.n - r.correct) })
    : t('brain.resultFound', { correct: r.correct, n: r.n });
}

const levelLine = (r: RoundResult): string =>
  (r.to !== r.from ? t('brain.levelFromTo', { from: r.from, to: r.to }) : t('common.levelN', { n: r.to }));

/** Rückblick auf die eben gespielte Runde (über dem Nächsten). */
function lastBlock(round: WorkoutRound, r: RoundResult): HTMLElement {
  const title = r.skipped ? t('brain.lastRoundSkipped', { game: roundTitle(round) }) : t('brain.lastRound', { game: roundTitle(round) });
  return h('div', { class: `wo-last dom-${round.domain}` },
    h('span', { class: 'wo-last-icon', 'aria-hidden': 'true' }, icon(r.skipped ? 'chevron-right' : 'check', 18)),
    h('div', { class: 'wo-last-text' },
      h('p', { class: 'wo-last-title' }, title),
      r.skipped ? null : h('p', { class: 'wo-last-meta num' }, `${resultLine(r)} · ${levelLine(r)}`)));
}

/** Erklärung im Übergang: wie das Spiel geht. */
function nextText(round: WorkoutRound): string {
  if (round.game === 'sprint') return t('brain.sprintIntro');
  if (isDrillGame(round.game)) return t(`drill.${round.game}.intro`);
  return gameSub(round.game);
}

/** Ziel fürs nächste Level (Sprint, Denkspiele). */
function goalLine(round: WorkoutRound): HTMLElement | null {
  if (round.game === 'sprint') return h('p', { class: 'wo-next-goal' }, sprintGoalText(sprintSpec(sprintLevel())));
  if (isDrillGame(round.game)) return h('p', { class: 'wo-next-goal' }, drillGoalText(drillSpec(round.game, drillLevel(round.game))));
  return null;
}

/** Level, mit dem eine Runde startet. */
function levelFor(round: WorkoutRound): number {
  return ladderOf(round.game, getSettings())?.level ?? 1;
}

export function renderWorkout(): void {
  let dispose: (() => void) | null = null;
  const clear = (): void => {
    if (dispose) { const fn = dispose; dispose = null; fn(); }
  };
  setCleanup(clear);
  let run = todayRun();
  saveRun(run); // ab hier gilt der Plan bis zum Ende des Tages

  const phase = (): void => { clear(); setCleanup(clear); window.scrollTo(0, 0); };

  /** Läuft gerade eine Extra-Runde (oder steht sie an)? */
  const inExtra = (): boolean => run.results.length >= run.plan.base;

  function finishRound(r: RoundResult): void {
    const wasExtra = inExtra();
    run = recordRound(run, r);
    // Nach jeder Extra-Runde steht schon die nächste im Übergang (wird gleich mit gespeichert)
    if (wasExtra && canMix(run)) run = mixNext(run);
    saveRun(run);
    step();
  }

  /** „Fertig“ oder ✕ in einer Extra-Runde: offene Extra-Runde streichen, Bilanz zeigen. */
  function finishMix(): void {
    run = dropPendingMix(run);
    saveRun(run);
    showDone();
  }

  /** ✕ im Spiel: geplante Runden unterbrechen (Heute), Extra-Runden enden mit der Bilanz. */
  const exitRound = (): void => (inExtra() ? finishMix() : go('#/'));

  /** „Weiter mischen“ vom Abschluss: eine Extra-Runde anhängen, Übergang zeigen. */
  function mixMore(): void {
    run = mixNext(run);
    step();
  }

  function step(): void {
    const round = nextRound(run);
    if (!round) { showDone(); return; }
    showNext(round);
  }

  /** Übergang: Rückblick auf die letzte Runde, dann die nächste mit Level, Dauer und Erklärung. */
  function showNext(round: WorkoutRound): void {
    phase();
    const i = run.results.length;
    const prev = i > 0 ? run.plan.rounds[i - 1] : undefined;
    const prevResult = run.results[i - 1];
    const level = levelFor(round);
    const s = getSettings();
    const title = h('h1', { class: 'wo-next-title', tabindex: '-1' }, roundTitle(round));
    const goBtn = button({ label: t('brain.go'), kind: 'primary', icon: 'play', full: true, onClick: () => play(round) });
    const extra = i >= run.plan.base;
    const dock = playDock(goBtn,
      button({ label: t('brain.skip'), kind: 'quiet', full: true, onClick: () => finishRound({ game: round.game, from: level, to: level, correct: 0, n: 0, skipped: true }) }),
      extra ? button({ label: t('brain.mixFinish'), kind: 'quiet', full: true, n: 'workout.finish', onClick: finishMix }) : null);
    tapGuard(dock);
    app.replaceChildren();
    appendChildren(app, [
      extra
        ? focusHead({ closeLabel: t('brain.mixFinish'), onClose: finishMix, title: t('brain.extraRoundN', { n: i - run.plan.base + 1 }) })
        : focusHead({ closeLabel: t('brain.exit'), href: '#/', title: t('brain.roundOf', { n: i + 1, total: run.plan.base }) }),
      h('div', { class: 'stage is-start wo-stage' },
        roundBar(run),
        prev && prevResult ? lastBlock(prev, prevResult) : null,
        h('section', { class: `wo-next dom-${round.domain}`, 'aria-labelledby': 'wo-next-title' },
          h('div', { class: 'wo-next-head' },
            domainMark(round.domain, { size: 40 }),
            h('p', { class: 'wo-next-eyebrow' }, t('brain.nextUp', { domain: domainName(round.domain) }))),
          title,
          h('p', { class: 'wo-next-meta num' }, t('brain.nextMeta', { n: level, min: roundMinutes(round, s) })),
          h('p', { class: 'wo-next-text' }, nextText(round)),
          goalLine(round))),
      dock,
    ]);
    title.id = 'wo-next-title';
    setTitle(roundTitle(round));
    title.focus({ preventScroll: true });
    const unbind = bindResultKeys(() => play(round), () => (extra ? finishMix() : go('#/')));
    dispose = unbind;
  }

  function play(round: WorkoutRound): void {
    phase();
    if (round.game === 'sprint') {
      const cat: CategoryId = round.cat ?? 'mult';
      dispose = playSprint({
        level: sprintLevel(), cat,
        onDone: (r) => finishRound({ game: 'sprint', from: r.from, to: r.to, correct: r.score.correct, n: r.n }),
        onExit: exitRound,
      });
      return;
    }
    if (isDrillGame(round.game)) {
      const game = round.game;
      dispose = playDrillRound({
        game,
        onDone: (r) => finishRound({
          game, from: r.from, to: r.to, correct: r.score.correct, n: r.score.correct + r.score.wrong,
          ...(drillKind(game) === 'span' ? { best: r.detail.best ?? 0 } : {}),
        }),
        onExit: exitRound,
      });
      return;
    }
    if (round.game === 'grid' || round.game === 'rings' || round.game === 'fly' || round.game === 'vanish') {
      const spec = focusSpec(round.game, levelFor(round));
      dispose = renderPlay(spec, (p) => {
        const fr = recordFocusRound(p);
        finishRound({ game: round.game, from: spec.level, to: fr.after.level, correct: fr.r.found, n: fr.r.total });
      });
      return;
    }
    // Spiele ohne Workout-Leiter kommen im Plan nicht vor; falls doch: überspringen statt hängen bleiben
    finishRound({ game: round.game, from: 1, to: 1, correct: 0, n: 0, skipped: true });
  }

  /** „Workout geschafft“: Serie, Runden mit Level, Gehirnprofil vorher → nachher. */
  function showDone(): void {
    phase();
    const habit = currentHabit();
    const profile = currentProfile();
    const start = run.start;
    const delta = (before: number | null | undefined, after: number | null): string => {
      if (after === null) return '–';
      if (before === null || before === undefined) return String(after);
      const d = after - before;
      return d === 0 ? `${after} · ${t('brain.doneProfileSame')}` : `${before} → ${after}`;
    };
    const extra = extraRounds(run);
    const doneTitle = playedRounds(run) > 0 ? t('brain.workoutDone') : t('brain.workoutEnded');
    const title = h('h1', { class: 'play-result-title', tabindex: '-1' }, doneTitle);
    const streak = habit.streak > 0 ? t(habit.streak === 1 ? 'brain.streakTitleOne' : 'brain.streakTitle', { n: habit.streak }) : null;
    const extraText = extra > 0 ? t(extra === 1 ? 'brain.extraRoundsOne' : 'brain.extraRounds', { n: extra }) : null;
    const meta = [extraText, habit.todayDone ? t('common.goalReached') : null, streak].filter(Boolean).join(' · ');
    const rounds = run.plan.rounds.map((round, i) => {
      const r = run.results[i];
      if (!r && i >= run.plan.base) return null;
      return row({
        leading: domainMark(round.domain, { size: 28 }), label: roundTitle(round),
        sub: r ? resultLine(r) : undefined,
        value: r && !r.skipped ? levelLine(r) : undefined,
      });
    }).filter((x): x is HTMLElement => x !== null);
    const domains = workoutDomains(run.plan.mode).map((d: DomainId) => row({
      leading: domainMark(d, { size: 28 }), label: domainName(d), value: delta(start?.domains[d], scoreOf(profile, d)),
    }));
    // Direkt nach dem Workout: groß „Weiter mischen“, klein „Fertig“; in der Bilanz nach Extra-Runden nur „Fertig“
    const offerMix = run.results.length === run.plan.base && canMix(run);
    const dock = offerMix
      ? playDock(
        button({ label: t('brain.mixMore'), kind: 'primary', full: true, icon: 'play', n: 'workout.more', onClick: mixMore }),
        button({ label: t('brain.mixFinish'), kind: 'quiet', full: true, href: '#/' }))
      : playDock(
        button({ label: t('brain.doneFinish'), kind: 'primary', full: true, href: '#/' }),
        button({ label: t('brain.doneMore'), kind: 'quiet', full: true, href: '#/spiele' }));
    tapGuard(dock);
    app.replaceChildren();
    appendChildren(app, [
      h('div', { class: 'stage is-start wo-done' },
        h('header', { class: 'play-result-head' },
          h('p', { class: 'play-result-sub' }, t('brain.workoutTitle')),
          title,
          meta ? h('p', { class: 'play-result-meta' }, meta) : null),
        roundBar(run),
        h('h2', { class: 'group-title' }, t('brain.doneRounds')),
        rounds.length >= 6
          ? fold({ label: t('brain.allRounds', { n: rounds.length }), children: [list(rounds)] })
          : list(rounds),
        playedRounds(run) > 0 ? h('h2', { class: 'group-title' }, `${t('brain.doneProfile')} · ${delta(start?.overall, profile.overall)}`) : null,
        playedRounds(run) > 0 ? list(domains) : null),
      dock,
    ]);
    setTitle(doneTitle);
    title.focus({ preventScroll: true });
    dispose = bindResultKeys(() => (offerMix ? mixMore() : go('#/')), () => go('#/'));
  }

  step();
}
