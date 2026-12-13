// Rechenspiel „Sprint“ (v16, docs/PLAN-v16-gehirn-workout.md §5, #/sprint, Fokus-Modus): 60 Sekunden, so viele Aufgaben
// wie möglich, 20 Level mit eigener Leiter (core/sprint.ts). Bildschirm und Aufgabenstrom kommen vom Raketen-Rennen
// (views/race/play.ts, core/race.ts) – ohne Gegner und ohne Rennstrecke. Jede beantwortete Aufgabe zählt als Versuch
// (Skills, Gehirnprofil Rechnen); die Runde zählt fürs Tagesziel.
import type { Attempt, CategoryId } from '../types.ts';
import { CATEGORIES, mixCategories } from '../core/catalog.ts';
import { raceTasks } from '../core/race.ts';
import { evaluate } from '../core/scoring.ts';
import { SPRINT_MAX_LEVEL, sprintCleared, sprintConfig, sprintSpec, updateSprintProgress, type SprintScore, type SprintSpec } from '../core/sprint.ts';
import { sprintCategory } from '../core/workout.ts';
import { mulberry32 } from '../core/daily.ts';
import { addAttempt, addSession, getProfile, getSettings, setSettings } from '../data/storage.ts';
import { newId } from '../data/ids.ts';
import { currentCategoryScores } from '../features/workout.ts';
import { app, appendChildren, h } from '../ui/dom.ts';
import { button, focusHead, insight, list, row } from '../ui/kit.ts';
import { openSheet, type SheetHandle } from '../ui/sheet.ts';
import { bindResultKeys } from '../ui/modal.ts';
import { tapGuard } from '../ui/dock.ts';
import { setTitle } from '../ui/title.ts';
import { playDock } from './play-ui.ts';
import { playRace, type RaceOutcome } from './race/play.ts';
import { go, setCleanup } from '../router.ts';
import { t } from '../i18n/index.ts';
import { currentMathStartLevel } from '../features/math-start.ts';

export interface SprintRound {
  spec: SprintSpec;
  cat: CategoryId;
  score: SprintScore;
  /** Level vor und nach der Runde */
  from: number;
  to: number;
  /** Beantwortete Aufgaben (ohne Übersprungene) */
  n: number;
}

const catName = (cat: CategoryId): string => CATEGORIES.find((c) => c.id === cat)?.name ?? cat;
export const sprintTitle = (cat: CategoryId): string => t('brain.sprintOf', { cat: catName(cat) });
/** Level des Sprints; ohne eigenen Stand ab dem Rechenwert (v17 §4.7). */
export const sprintLevel = (): number => getSettings().gameLevels.sprint?.level ?? currentMathStartLevel();

/** Kategorie, wenn niemand eine wählt: die schwächste (mit Ziel Case eine Case-Kategorie). */
export function defaultSprintCategory(): CategoryId {
  const s = getSettings();
  return sprintCategory({ catScores: currentCategoryScores(), enabledCategories: s.enabledCategories, caseGoal: s.caseGoal }, mulberry32(Date.now() >>> 0));
}

/** Runde auswerten und speichern: Level, Session (mode 'sprint'), je beantworteter Aufgabe ein Versuch. */
function recordSprint(spec: SprintSpec, cat: CategoryId, out: RaceOutcome, durationMs: number): SprintRound {
  const answered = out.answers.filter((a) => a.given !== null);
  const score: SprintScore = { correct: answered.filter((a) => a.ok).length, wrong: answered.filter((a) => !a.ok).length };
  const levels = getSettings().gameLevels;
  const before = levels.sprint;
  const after = updateSprintProgress(before, spec, score);
  setSettings({ gameLevels: { ...levels, sprint: after } });
  const sessionId = newId();
  const now = Date.now();
  for (const a of answered) {
    const ev = evaluate(a.task, a.given, a.ms);
    const attempt: Attempt = {
      ts: now, sessionId, mode: cat, category: a.task.category, subtype: a.task.subtype, prompt: a.task.prompt, unit: a.task.unit,
      expected: a.task.expected, given: a.given, correct: ev.correct, errorType: ev.errorType, timeMs: a.ms, targetMs: a.task.targetMs,
      weight: a.task.weight, points: ev.points, params: a.task.params, level: a.task.level,
      ...(a.task.kind === 'choice' ? { kind: 'choice' as const, choices: a.task.choices.slice() } : {}),
    };
    addAttempt(attempt);
  }
  addSession({
    id: sessionId, ts: now, mode: 'sprint', n: answered.length, correct: score.correct, points: 0,
    avgTimeMs: answered.length > 0 ? Math.round(durationMs / answered.length) : 0,
  });
  return { spec, cat, score, from: spec.level, to: after.level, n: answered.length };
}

/**
 * Eine Sprint-Runde spielen (auch im Workout). `onExit`: ✕ nach Rückfrage – die Runde zählt dann nicht.
 * Liefert die Aufräum-Funktion.
 */
export function playSprint(o: { level: number; cat: CategoryId; onDone(r: SprintRound): void; onExit(): void }): () => void {
  const spec = sprintSpec(o.level);
  const cfg = sprintConfig(spec, o.cat);
  const tasks = raceTasks(Date.now() >>> 0, cfg);
  app.classList.add('is-sprint');
  const handle = playRace({
    root: app, cfg, tasks, name: getProfile().displayName || t('brain.sprintTitle'),
    // v19: ohne Level (stand abgeschnitten neben Punkten und Uhr); das Level zeigen Start und Ergebnis
    title: sprintTitle(o.cat),
    onDone: (out) => o.onDone(recordSprint(spec, o.cat, out, cfg.durationS * 1000)),
    onExit: o.onExit,
  });
  return () => { handle.stop(); app.classList.remove('is-sprint'); };
}

/** Was mit dem Level passiert und warum. */
export function sprintInsight(r: SprintRound): HTMLElement {
  if (r.to > r.from) return insight({ icon: 'upload', tone: 'good', title: t('brain.sprintLevelUp', { n: r.to }), text: t('brain.sprintLevelUpText') });
  if (r.to < r.from) return insight({ icon: 'download', tone: 'accent', title: t('brain.sprintLevelDown', { n: r.to }), text: t('brain.sprintLevelDownText') });
  if (r.from === SPRINT_MAX_LEVEL && sprintCleared(r.spec, r.score)) {
    return insight({ icon: 'trophy', tone: 'good', title: t('focus.levelMax'), text: t('focus.levelMaxText') });
  }
  return insight({
    icon: 'target', tone: 'accent', title: t('brain.sprintLevelStay', { n: r.to }),
    text: t('brain.sprintLevelStayText', { target: r.spec.target, wrong: r.spec.allowedWrong }),
  });
}

/** Ziel des Levels als Satz („Für Level 6: 16 richtig, höchstens 3 Fehler.“). */
export function sprintGoalText(spec: SprintSpec): string {
  return spec.level >= SPRINT_MAX_LEVEL
    ? t('brain.sprintGoalMax', { target: spec.target, wrong: spec.allowedWrong })
    : t('brain.sprintGoal', { next: spec.level + 1, target: spec.target, wrong: spec.allowedWrong });
}

/* ---------- Einzeln (#/sprint) ---------- */

export function renderSprint(): void {
  let dispose: (() => void) | null = null;
  let cat = defaultSprintCategory();
  let sheet: SheetHandle | null = null;
  const clear = (): void => {
    sheet?.close();
    if (dispose) { const fn = dispose; dispose = null; fn(); }
  };
  setCleanup(clear);
  const doneHref = '#/spiele/rechnen';

  function pickCategory(): void {
    if (sheet) return;
    const close = (): void => sheet?.close();
    const choose = (c: CategoryId): void => { cat = c; close(); showIntro(); };
    sheet = openSheet({
      title: t('brain.sprintCategory'),
      children: [list(mixCategories(getSettings().enabledCategories).map((c) => row({
        label: c.name, onClick: () => choose(c.id), attrs: c.id === cat ? { 'aria-current': 'true' } : undefined,
      })))],
      onClose: () => { sheet = null; },
    });
  }

  function showIntro(): void {
    clear();
    setCleanup(clear);
    window.scrollTo(0, 0);
    const spec = sprintSpec(sprintLevel());
    const title = h('h1', { class: 'play-result-title', tabindex: '-1' }, sprintTitle(cat));
    const start = button({ label: t('brain.sprintStart'), meta: t('common.levelN', { n: spec.level }), kind: 'primary', icon: 'play', full: true, onClick: showPlay });
    app.replaceChildren();
    appendChildren(app, [
      focusHead({ href: doneHref }),
      h('div', { class: 'stage is-start sprint-intro dom-rechnen' },
        h('header', { class: 'play-result-head' },
          h('p', { class: 'play-result-sub' }, `${t('brain.domain.rechnen')} · ${t('common.levelN', { n: spec.level })} · 60 s`),
          title,
          h('p', { class: 'play-result-meta' }, t('brain.sprintIntro')),
          h('p', { class: 'play-goal' }, sprintGoalText(spec))),
        list([row({ label: t('brain.sprintCategory'), value: catName(cat), onClick: pickCategory, chevron: true, attrs: { 'aria-haspopup': 'dialog' } })])),
      playDock(start),
    ]);
    setTitle(sprintTitle(cat));
    title.focus({ preventScroll: true });
  }

  function showPlay(): void {
    clear();
    setCleanup(clear);
    dispose = playSprint({ level: sprintLevel(), cat, onDone: showResult, onExit: () => go(doneHref) });
  }

  function showResult(r: SprintRound): void {
    clear();
    setCleanup(clear);
    window.scrollTo(0, 0);
    const title = h('h1', { class: 'play-result-title num', tabindex: '-1' }, t('brain.sprintResult', { n: r.score.correct }));
    const resultDock = playDock(
      button({ label: t('brain.sprintAgain'), meta: t('common.levelN', { n: r.to }), kind: 'primary', icon: 'play', full: true, onClick: showPlay }),
      button({ label: t('focus.done'), href: doneHref, full: true }));
    tapGuard(resultDock);
    app.replaceChildren();
    appendChildren(app, [
      h('div', { class: 'stage is-start' },
        h('header', { class: 'play-result-head' },
          h('p', { class: 'play-result-sub' }, `${sprintTitle(r.cat)} · ${t('common.levelN', { n: r.from })}`),
          title,
          h('p', { class: 'play-result-meta num' }, t('brain.sprintResultMeta', { wrong: r.score.wrong, target: r.spec.target }))),
        sprintInsight(r)),
      resultDock,
    ]);
    setTitle(t('common.roundDone'));
    title.focus({ preventScroll: true });
    const unbind = bindResultKeys(showPlay, () => go(doneHref));
    dispose = unbind;
  }

  showIntro();
}
