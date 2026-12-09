// Denkspiele (v16 B2, docs/PLAN-v16-gehirn-workout.md §6b, #/spiel/<spiel>, Fokus-Modus): Start (Name, Level, Ziel) →
// 60 Sekunden (play.ts) → Ergebnis mit neuem Level → gleich die nächste Runde. Logik: Zahlenfolgen, Waage; Sprache:
// Wortsalat, Gegenteil; Reaktion: Pfeile, Los/Stopp. Das Level steht in settings.gameLevels (wie der Sprint), jede
// Runde ist eine Session `drill:<spiel>` (Serie, Tagesziel, „zuletzt gespielt“); Versuche gibt es keine (kein Rechnen).
// v17 (docs/PLAN-v17-gedaechtnis-mix-rechnen.md): Gedächtnis (Zahlen merken, Leuchtfolge, Muster merken mit
// Spannen-Leiter core/span.ts, Schon gesehen?) und Rechnen (Kette, Schätzen, Stimmt das?, Was ist größer?, Zahlenziel;
// Startlevel ohne eigenen Stand aus dem Rechenwert). Spannen-Spiele zeigen im Ergebnis die geschaffte Länge und den Rekord.
import type { DrillGame } from '../../types.ts';
import { DRILL_DOMAIN, DRILL_MAX_LEVEL, NEW_DRILL, drillCleared, drillDurationS, drillKind, drillMode, drillSpec, updateDrillProgress, type DrillSpec } from '../../core/drill.ts';
import { SPAN_MAX_LEVEL, spanGain, spanSpec, updateSpanProgress } from '../../core/span.ts';
import { addSession, getSettings, setSettings } from '../../data/storage.ts';
import { newId } from '../../data/ids.ts';
import { app, appendChildren, h } from '../../ui/dom.ts';
import { button, focusHead, insight } from '../../ui/kit.ts';
import { bindResultKeys } from '../../ui/modal.ts';
import { tapGuard } from '../../ui/dock.ts';
import { setTitle } from '../../ui/title.ts';
import { playDock } from '../play-ui.ts';
import { go, setCleanup } from '../../router.ts';
import { t } from '../../i18n/index.ts';
import { currentMathStartLevel } from '../../features/math-start.ts';
import { drillTitle, playDrill, type DrillOutcome } from './play.ts';

export { drillTitle } from './play.ts';

export interface DrillRound extends DrillOutcome {
  /** Level vor und nach der Runde */
  from: number;
  to: number;
  /** Spannen-Spiele: Rekord-Länge nach der Runde und ob diese Runde ihn gesetzt hat */
  record?: number;
  newRecord?: boolean;
}

const isSpan = (game: DrillGame): boolean => drillKind(game) === 'span';

/** Level eines Denkspiels; Rechen-Spiele ohne eigenen Stand starten beim Rechenwert (v17 §4.7). */
export const drillLevel = (game: DrillGame): number =>
  getSettings().gameLevels[game]?.level ?? (DRILL_DOMAIN[game] === 'rechnen' ? currentMathStartLevel() : NEW_DRILL.level);

/** Runde speichern: Level und eine Session `drill:<spiel>`. */
export function recordDrill(out: DrillOutcome): DrillRound {
  const levels = getSettings().gameLevels;
  const prev = levels[out.spec.game];
  const best = out.detail.best ?? 0;
  const after = isSpan(out.spec.game)
    ? updateSpanProgress(prev, spanSpec(out.spec.level), best)
    : updateDrillProgress(prev, out.spec, out.score);
  setSettings({ gameLevels: { ...levels, [out.spec.game]: after } });
  const n = out.score.correct + out.score.wrong;
  addSession({
    id: newId(), ts: Date.now(), mode: drillMode(out.spec.game), n, correct: out.score.correct, points: 0,
    avgTimeMs: n > 0 ? Math.round(out.durationMs / n) : 0,
  });
  const span = isSpan(out.spec.game) ? { record: after.best ?? 0, newRecord: best > 0 && best > (prev?.best ?? 0) } : {};
  return { ...out, from: out.spec.level, to: after.level, ...span };
}

/** Eine Runde spielen und speichern (auch im Workout). Liefert die Aufräum-Funktion. */
export function playDrillRound(o: { game: DrillGame; onDone(r: DrillRound): void; onExit(): void }): () => void {
  return playDrill({ game: o.game, level: drillLevel(o.game), onDone: (out) => o.onDone(recordDrill(out)), onExit: o.onExit });
}

/** Ziel des Levels als Satz („Für Level 6: 12 richtig, höchstens 2 Fehler.“; Spannen-Spiele: Startlänge). */
export function drillGoalText(spec: DrillSpec): string {
  if (isSpan(spec.game)) return t('drill.spanGoal', { start: spec.target, up: spec.target + 1 });
  return spec.level >= DRILL_MAX_LEVEL
    ? t('brain.sprintGoalMax', { target: spec.target, wrong: spec.allowedWrong })
    : t('brain.sprintGoal', { next: spec.level + 1, target: spec.target, wrong: spec.allowedWrong });
}

/** Was mit dem Level passiert und warum. */
export function drillInsight(r: DrillRound): HTMLElement {
  if (isSpan(r.spec.game)) return spanInsight(r);
  if (r.to > r.from) return insight({ icon: 'upload', tone: 'good', title: t('brain.sprintLevelUp', { n: r.to }), text: t('brain.sprintLevelUpText') });
  if (r.to < r.from) return insight({ icon: 'download', tone: 'accent', title: t('brain.sprintLevelDown', { n: r.to }), text: t('brain.sprintLevelDownText') });
  if (r.from === DRILL_MAX_LEVEL && drillCleared(r.spec, r.score)) {
    return insight({ icon: 'trophy', tone: 'good', title: t('focus.levelMax'), text: t('focus.levelMaxText') });
  }
  return insight({
    icon: 'target', tone: 'accent', title: t('brain.sprintLevelStay', { n: r.to }),
    text: t('brain.sprintLevelStayText', { target: r.spec.target, wrong: r.spec.allowedWrong }),
  });
}

function spanInsight(r: DrillRound): HTMLElement {
  const best = r.detail.best ?? 0;
  if (r.to > r.from) return insight({ icon: 'upload', tone: 'good', title: t('brain.sprintLevelUp', { n: r.to }), text: t('drill.spanUpText') });
  if (r.to < r.from) return insight({ icon: 'download', tone: 'accent', title: t('brain.sprintLevelDown', { n: r.to }), text: t('drill.spanDownText') });
  if (r.from === SPAN_MAX_LEVEL && spanGain(spanSpec(r.from), best) >= 1) {
    return insight({ icon: 'trophy', tone: 'good', title: t('focus.levelMax'), text: t('focus.levelMaxText') });
  }
  return insight({ icon: 'target', tone: 'accent', title: t('brain.sprintLevelStay', { n: r.to }), text: t('drill.spanStayText', { up: r.spec.target + 1 }) });
}

/** Überschrift des Ergebnisses: „14 richtig“; Spannen-Spiele „Länge 7“. */
export function drillResultTitle(r: DrillOutcome): string {
  if (isSpan(r.spec.game)) {
    const best = r.detail.best ?? 0;
    return best > 0 ? t(`drill.${r.spec.game}.len`, { n: best }) : t('drill.spanNone');
  }
  return t('brain.sprintResult', { n: r.score.correct });
}

/** Zeile unter dem Ergebnis: Fehler und Ziel; bei Los/Stopp die Fehlerarten und die Reaktionszeit; Spannen-Spiele Rekord. */
export function drillResultMeta(r: DrillOutcome | DrillRound): string {
  if (isSpan(r.spec.game)) {
    const parts = [t('drill.spanMeta', { wrong: r.score.wrong, start: r.spec.target })];
    const rr = r as Partial<DrillRound>;
    if (rr.newRecord) parts.push(t('drill.spanNewRecord'));
    else if (rr.record) parts.push(t('drill.spanRecord', { n: rr.record }));
    return parts.join(' · ');
  }
  if (r.spec.game === 'gonogo') {
    const parts = [t('drill.gonogo.resultMeta', { misses: r.detail.misses ?? 0, falseAlarms: r.detail.falseAlarms ?? 0 })];
    if (r.detail.rtMs !== undefined) parts.push(t('drill.gonogo.rt', { ms: r.detail.rtMs }));
    return parts.join(' · ');
  }
  return t('drill.resultMeta', { wrong: r.score.wrong, target: r.spec.target });
}

/* ---------- Einzeln (#/spiel/<spiel>) ---------- */

/** v17: Kette und Schätzen gibt es weiter frei (ohne Leiter, eigenes Tempo) – Link auf der Einführung. */
const FREE_PRACTICE: Partial<Record<DrillGame, string>> = { chain: '#/chain', estimate: '#/train/all?est=1' };

export function renderDrill(game: DrillGame): void {
  let dispose: (() => void) | null = null;
  const clear = (): void => {
    if (dispose) { const fn = dispose; dispose = null; fn(); }
  };
  setCleanup(clear);
  const domain = DRILL_DOMAIN[game];
  const doneHref = `#/spiele/${domain}`;
  const phase = (): void => { clear(); setCleanup(clear); window.scrollTo(0, 0); };

  function showIntro(): void {
    phase();
    const spec = drillSpec(game, drillLevel(game));
    const title = h('h1', { class: 'play-result-title', tabindex: '-1' }, drillTitle(game));
    const start = button({ label: t('drill.start'), meta: t('common.levelN', { n: spec.level }), kind: 'primary', icon: 'play', full: true, onClick: showPlay });
    app.replaceChildren();
    appendChildren(app, [
      focusHead({ href: doneHref }),
      h('div', { class: `stage is-start drill-intro dom-${domain}` },
        h('header', { class: 'play-result-head' },
          h('p', { class: 'play-result-sub' }, t('drill.meta', { domain: t(`brain.domain.${domain}`), n: spec.level, s: drillDurationS(game) })),
          title,
          h('p', { class: 'play-result-meta' }, t(`drill.${game}.intro`))),
        insight({ icon: 'target', tone: 'accent', title: t('drill.goalTitle'), text: drillGoalText(spec) }),
        FREE_PRACTICE[game] ? h('p', { class: 'drill-free' }, h('a', { href: FREE_PRACTICE[game] }, t('drill.freePractice'))) : null),
      playDock(start),
    ]);
    setTitle(drillTitle(game));
    title.focus({ preventScroll: true });
    dispose = bindResultKeys(showPlay, () => go(doneHref));
  }

  function showPlay(): void {
    phase();
    dispose = playDrillRound({ game, onDone: showResult, onExit: () => go(doneHref) });
  }

  function showResult(r: DrillRound): void {
    phase();
    const title = h('h1', { class: 'play-result-title num', tabindex: '-1' }, drillResultTitle(r));
    const resultDock = playDock(
      button({ label: t('drill.again'), meta: t('common.levelN', { n: r.to }), kind: 'primary', icon: 'play', full: true, onClick: showPlay }),
      button({ label: t('focus.done'), href: doneHref, full: true }));
    tapGuard(resultDock);
    app.replaceChildren();
    appendChildren(app, [
      h('div', { class: 'stage is-start drill-result' },
        h('header', { class: 'play-result-head' },
          h('p', { class: 'play-result-sub' }, `${drillTitle(game)} · ${t('common.levelN', { n: r.from })}`),
          title,
          h('p', { class: 'play-result-meta num' }, drillResultMeta(r))),
        drillInsight(r)),
      resultDock,
    ]);
    setTitle(t('common.roundDone'));
    title.focus({ preventScroll: true });
    dispose = bindResultKeys(showPlay, () => go(doneHref));
  }

  showIntro();
}
