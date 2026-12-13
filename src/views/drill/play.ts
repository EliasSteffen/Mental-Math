// Denkspiele · Spielablauf (v16 B2, Fokus-Modus): Kopf mit ✕, Spielname, Level, Punktzahl und Restzeit; darunter das
// Spielfeld des Spiels (boards.ts) und seine Eingabe im Dock. Vor dem Start ein kurzes 3-2-1, dann 60 Sekunden.
// Richtig → kurzer Haken, gleich die nächste Aufgabe; falsch → kurzer ockerfarbener Rand und, wo es hilft, die richtige
// Antwort („Richtig: 42“) – kein Shake, kein Ton (ruhiges Feedback wie in den Fokus-Spielen).
// Anders als im Rennen hält die Uhr an, solange die App im Hintergrund oder die Rückfrage des ✕ offen ist.
// Los/Stopp taktet sich selbst (feste Folge von Durchgängen): Es meldet jeden Durchgang und das Ende selbst.
// v17 Spannen-Spiele (Zahlen merken, Leuchtfolge, Muster merken) enden weich: Ist die Zeit um, spielt das Spielfeld den
// laufenden Versuch zu Ende (board.timeUp); oben rechts steht dann die aktuelle Länge statt der Richtigen (ctx.setScore).
import type { DrillGame, LangCode } from '../../types.ts';
import { DRILL_DOMAIN, drillDurationS, drillSpec, type DrillScore, type DrillSpec } from '../../core/drill.ts';
import { mulberry32 } from '../../core/daily.ts';
import { app, appendChildren, h } from '../../ui/dom.ts';
import { focusHead, timeLine } from '../../ui/kit.ts';
import { dock } from '../../ui/dock.ts';
import { answerFx } from '../../ui/fx.ts';
import { isModalOpen, openModal } from '../../ui/modal.ts';
import { isSheetOpen } from '../../ui/sheet.ts';
import { setTitle } from '../../ui/title.ts';
import { setSwipeBackBlocked } from '../../core/swipe-back.ts';
import { getLang, t } from '../../i18n/index.ts';
import { BOARDS, type DrillBoard, type DrillCtx, type DrillDetail } from './boards.ts';

/** Takt der Zeitlinie: seltener nachführen, die CSS-Transition glättet linear */
const LINE_TICK_MS = 250;
const COUNT_STEP_MS = 650;
/** Pause nach einer richtigen Antwort (die Aufgabe blendet kurz aus, damit die nächste als neu erkennbar ist) */
const NEXT_OK_MS = 160;
/** Pause nach einer falschen Antwort: mit richtiger Lösung länger, damit man sie lesen kann */
const NEXT_BAD_MS = 380;
const NEXT_REVEAL_MS = 1100;
/** Lange Lösungen (Zahlenziel: ganzer Rechenweg) bleiben länger stehen: je Zeichen über 12 etwas mehr, höchstens 2,6 s */
const revealMs = (reveal: string): number => Math.min(2600, NEXT_REVEAL_MS + Math.max(0, reveal.length - 12) * 40);
const END_HOLD_MS = 900;
/** Weiches Ende: so lange darf der letzte Versuch nach Ablauf der Zeit höchstens noch dauern */
const SOFT_END_MAX_MS = 60_000;
/** Selbst getaktete Spiele: Sicherheitsnetz nach Ablauf der Zeit */
const SELF_PACED_GRACE_MS = 2000;

export interface DrillOutcome {
  spec: DrillSpec;
  score: DrillScore;
  /** Gespielte Zeit (ms, ohne Pausen) */
  durationMs: number;
  detail: DrillDetail;
}

export interface DrillPlayOptions {
  game: DrillGame;
  level: number;
  onDone(out: DrillOutcome): void;
  /** ✕ nach Rückfrage: Die Runde zählt nicht */
  onExit(): void;
  /** Titel im Kopf (Standard: Spielname · Level) */
  title?: string;
  /** Sprache der Wörter (Standard: App-Sprache) */
  lang?: LangCode;
  /** Zufall (Tests, Vorschau); Standard: Uhrzeit */
  seed?: number;
}

export const drillTitle = (game: DrillGame): string => t(`drill.${game}.title`);

/** Spielt eine Runde; liefert die Aufräum-Funktion (idempotent). onDone kommt höchstens einmal. */
export function playDrill(o: DrillPlayOptions): () => void {
  const spec = drillSpec(o.game, o.level);
  const rng = mulberry32(o.seed ?? (Date.now() >>> 0));
  const lang: LangCode = o.lang ?? (getLang() === 'en' ? 'en' : 'de');
  const timers = new Set<number>();
  let phase: 'count' | 'run' | 'over' | 'stopped' = 'count';
  let busy = false;
  let raf: number | null = null;
  let startTs = 0;
  let pausedTotal = 0;
  let pausedAt: number | null = null;
  let correct = 0;
  let wrong = 0;
  let lastSecond = -1;
  let lastLineTick = -1;
  let abortDlg: { close(): void } | null = null;
  /** Spielfeld setzt die Anzeige oben rechts selbst (ctx.setScore) */
  let ownScore = false;
  let timeUpSent = false;

  const later = (fn: () => void, ms: number): void => {
    const id = window.setTimeout(() => { timers.delete(id); if (phase !== 'stopped') fn(); }, ms);
    timers.add(id);
  };
  const elapsed = (): number => (pausedAt ?? performance.now()) - startTs - pausedTotal;

  /* ---------- Aufbau ---------- */
  const score = h('span', { class: 'drill-score num', role: 'img', 'aria-label': t('drill.scoreAria', { n: 0 }) }, '0');
  const secs = h('span', { class: 'num' });
  const line = timeLine();
  const note = h('p', { class: 'drill-note', role: 'status' });
  const status = h('p', { class: 'sr-only', 'aria-live': 'polite' });
  const paused = h('p', { class: 'play-paused drill-paused', hidden: true }, t('focus.paused'));

  const ctx: DrillCtx = {
    spec, rng, lang,
    active: () => phase === 'run' && !busy && pausedAt === null,
    answer: (ok, reveal) => answer(ok, reveal),
    finish: () => end('board'),
    say: (text) => { status.textContent = text; },
    later,
    setScore: (text, aria) => {
      ownScore = true;
      score.classList.add('is-own');
      score.textContent = text;
      score.setAttribute('aria-label', aria);
    },
    timeIsUp: () => phase === 'run' && elapsed() >= durationMs,
  };
  const board: DrillBoard = BOARDS[o.game](ctx);
  const durationMs = board.durationMs ?? drillDurationS(o.game) * 1000;

  const head = focusHead({
    closeLabel: t('drill.abort'),
    onClose: confirmExit,
    // v19: nur der Name – mit „· Level n“ brach der Titel neben Punkten und Uhr ab („Zahlen merken · Le…“)
    title: o.title ?? drillTitle(o.game),
    children: [score, h('p', { class: 'play-time' }, h('span', { class: 'sr-only' }, `${t('drill.timeLeft')} `), secs)],
  });
  head.append(line.el);

  const countNum = h('p', { class: 'drill-count-num num', 'aria-hidden': 'true' });
  const countEl = h('div', { class: 'drill-count' }, countNum, h('p', { class: 'drill-count-meta' }, t(`drill.${o.game}.intro`)));
  const task = h('div', { class: 'drill-task', hidden: true }, board.stage);
  const stage = h('div', { class: `stage drill-stage dom-${DRILL_DOMAIN[o.game]} is-${o.game}` }, countEl, task, note, paused);
  const dockEl = dock(board.dock);
  dockEl.classList.add('drill-dock', `is-${o.game}`);
  dockEl.setAttribute('inert', '');

  app.replaceChildren();
  appendChildren(app, [head, stage, dockEl, status]);

  /* ---------- Zeit ---------- */
  const paintTime = (ms: number): void => {
    const tick = Math.floor(ms / LINE_TICK_MS);
    if (tick !== lastLineTick) {
      lastLineTick = tick;
      line.set(Math.min(1, ms / durationMs), false);
    }
    const s = Math.max(0, Math.ceil((durationMs - ms) / 1000));
    if (s !== lastSecond) {
      lastSecond = s;
      secs.textContent = t('common.sec', { n: s });
      setTitle(t('common.secCompact', { n: s }));
    }
  };

  function frame(): void {
    raf = null;
    if (phase !== 'run' || pausedAt !== null) return;
    const ms = elapsed();
    paintTime(ms);
    // Weiches Ende (Spannen-Spiele): Zeit um → laufender Versuch zu Ende, das Spielfeld beendet dann selbst
    if (board.softEnd && ms >= durationMs && !timeUpSent) {
      timeUpSent = true;
      board.timeUp?.();
      if (phase !== 'run') return;
    }
    // Los/Stopp endet selbst nach dem letzten Durchgang; die Uhr ist dort nur Sicherheitsnetz
    const grace = board.softEnd ? SOFT_END_MAX_MS : board.selfPaced ? SELF_PACED_GRACE_MS : 0;
    if (ms >= durationMs + grace) { end('time'); return; }
    raf = requestAnimationFrame(frame);
  }

  /* ---------- Antworten ---------- */
  function answer(ok: boolean, reveal?: string): void {
    if (phase !== 'run' || busy) return;
    if (ok) correct += 1;
    else wrong += 1;
    if (!ownScore) {
      score.textContent = String(correct);
      score.setAttribute('aria-label', t('drill.scoreAria', { n: correct }));
    }
    answerFx(ok);
    status.textContent = ok ? t('drill.right') : reveal ? t('drill.rightWas', { answer: reveal }) : t('drill.wrong');
    if (!ok) {
      stage.classList.add('is-miss');
      if (reveal) note.textContent = t('drill.rightWas', { answer: reveal });
    }
    if (board.selfPaced) {
      if (!ok) later(() => stage.classList.remove('is-miss'), NEXT_BAD_MS);
      return;
    }
    busy = true;
    stage.classList.toggle('is-between', ok);
    later(() => {
      busy = false;
      stage.classList.remove('is-miss', 'is-between');
      note.textContent = '';
      if (phase === 'run') board.next();
    }, ok ? NEXT_OK_MS : reveal ? revealMs(reveal) : NEXT_BAD_MS);
  }

  /** Überspringen (Zahlenfolgen, Waage, Wortsalat): zählt weder richtig noch falsch, zeigt aber die Lösung. */
  ctx.skip = (reveal) => {
    if (phase !== 'run' || busy) return;
    busy = true;
    note.textContent = t('drill.rightWas', { answer: reveal });
    status.textContent = note.textContent;
    later(() => {
      busy = false;
      note.textContent = '';
      if (phase === 'run') board.next();
    }, revealMs(reveal));
  };

  /* ---------- Ablauf ---------- */
  function begin(): void {
    if (phase !== 'count') return;
    countEl.remove();
    task.hidden = false;
    dockEl.removeAttribute('inert');
    phase = 'run';
    startTs = performance.now();
    status.textContent = t('drill.goAria');
    board.next();
    if (document.hidden) pause();
    else raf = requestAnimationFrame(frame);
  }

  /** reason: 'time' = Uhr abgelaufen, 'board' = Spielfeld fertig (Los/Stopp, Fehlergrenze, weiches Ende) */
  function end(reason: 'time' | 'board'): void {
    if (phase !== 'run') return;
    phase = 'over';
    const ms = Math.round(elapsed());
    const played = board.softEnd ? ms : Math.min(durationMs, ms);
    // Vor Ablauf der Zeit vorbei (3 Fehler) → „Runde vorbei“ statt „Zeit um“
    const early = reason === 'board' && ms < durationMs - 1000;
    if (raf !== null) { cancelAnimationFrame(raf); raf = null; }
    abortDlg?.close();
    board.stop?.();
    paintTime(durationMs);
    dockEl.setAttribute('inert', '');
    stage.classList.remove('is-miss', 'is-between');
    note.textContent = '';
    task.replaceChildren(h('p', { class: 'drill-big', 'aria-live': 'assertive' }, t(early ? 'drill.over' : 'drill.timeUp')));
    later(() => {
      const out: DrillOutcome = { spec, score: { correct, wrong }, durationMs: played, detail: board.detail?.() ?? {} };
      cleanup();
      o.onDone(out);
    }, END_HOLD_MS);
  }

  function pause(): void {
    if (pausedAt !== null || phase !== 'run') return;
    pausedAt = performance.now();
    if (raf !== null) { cancelAnimationFrame(raf); raf = null; }
    board.pause?.();
    paused.hidden = false;
  }

  function resume(): void {
    if (pausedAt === null || phase !== 'run') return;
    pausedTotal += performance.now() - pausedAt;
    pausedAt = null;
    paused.hidden = true;
    board.resume?.();
    raf = requestAnimationFrame(frame);
  }

  function confirmExit(): void {
    if (abortDlg || phase === 'over' || phase === 'stopped') return;
    let yes = false;
    const wasPaused = pausedAt !== null;
    pause();
    abortDlg = openModal({
      title: t('drill.abortTitle'),
      body: h('p', null, t('drill.abortText')),
      actions: [
        { label: t('drill.abortKeep') },
        { label: t('drill.abortConfirm'), danger: true, onClick: () => { yes = true; } },
      ],
      onClose: () => {
        abortDlg = null;
        if (yes && phase !== 'stopped') { cleanup(); o.onExit(); return; }
        if (!wasPaused && !document.hidden) resume();
      },
    });
  }

  const onVisibility = (): void => {
    if (document.hidden) pause();
    else if (!abortDlg) resume();
  };

  const onKey = (e: KeyboardEvent): void => {
    if (phase !== 'run' || pausedAt !== null || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || isModalOpen() || isSheetOpen()) return;
    if (board.key?.(e)) e.preventDefault();
  };

  function cleanup(): void {
    if (phase === 'stopped') return;
    phase = 'stopped';
    if (raf !== null) { cancelAnimationFrame(raf); raf = null; }
    for (const id of timers) clearTimeout(id);
    timers.clear();
    board.stop?.();
    abortDlg?.close();
    setSwipeBackBlocked(false);
    document.removeEventListener('visibilitychange', onVisibility);
    document.removeEventListener('keydown', onKey);
  }

  document.addEventListener('visibilitychange', onVisibility);
  document.addEventListener('keydown', onKey);
  // Ab dem Countdown kein Zurück-Wisch: er bräche die Runde ohne Rückfrage ab
  setSwipeBackBlocked(true);
  paintTime(0);
  status.textContent = t('drill.countAria', { level: spec.level });
  const count = (n: number): void => {
    if (phase !== 'count') return;
    if (n === 0) { begin(); return; }
    countNum.replaceChildren(h('span', { class: 'rise' }, String(n)));
    later(() => count(n - 1), COUNT_STEP_MS);
  };
  count(3);

  return cleanup;
}
