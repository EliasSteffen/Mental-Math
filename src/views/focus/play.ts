// Fokus · Spielfeld (Fokus-Modus): Kopf mit Spielart, Level und Restzeit, darüber „Nächste: N“, darunter Tafel, Ringe
// oder Flug. Vor dem Start ein kurzes 3-2-1 über dem (noch verdeckten) Feld, damit niemand vorab sucht.
// Ringe: je Ring ein Element (ein Punkt in der Mitte, damit die Drehung nichts über den Rand schiebt), per --rot gedreht;
// die Zahlen drehen gegen und bleiben aufrecht. Flug: die Physik in core/focus.ts (stepSwarm), hier nur --x/--y je Frame.
// Verschwinden: die Tafel, deren Beschriftungen nach dem ersten Blick der Reihe nach verschwinden (core vanishAt); am Ende
// zeigt das Feld noch einmal, wo jede Zahl lag.
// Gefundene Zahlen werden auf den ersten Leveln blass; danach bleiben sie stehen, und ein Tipp darauf ist ein Fehlgriff.
// Fehlgriffe bekommen kurz einen ockerfarbenen Rand – kein Shake, kein Ton (ruhiges Feedback).
import type { FocusPlay, FocusSpec } from '../../core/focus.ts';
import {
  createFocusPlay, createSwarm, foundCount, gridLayout, hiddenCount, remainingMs, ringAngle, ringLayout, stepSwarm, tapValue,
  tickFocus, tokenPosition,
} from '../../core/focus.ts';
import { fmtSeconds } from '../../core/numbers.ts';
import { app, h, appendChildren } from '../../ui/dom.ts';
import { focusHead, timeLine } from '../../ui/kit.ts';
import { haptic } from '../../ui/fx.ts';
import { setTitle } from '../../ui/title.ts';
import { t } from '../../i18n/index.ts';
import { gameName } from './launch.ts';
import { moveFocusSpatial } from '../../ui/keys.ts';

/** Takt der Zeitlinie (wie im Training): seltener nachführen, die CSS-Transition glättet linear */
const LINE_TICK_MS = 250;
/** So lange bleibt der ockerfarbene Rand nach einem Fehlgriff */
const MISS_MS = 360;
/** Pause zwischen letztem Treffer bzw. Ablauf und Ergebnis (das Feld kommt zur Ruhe) */
const END_DELAY_MS = 600;
/** Verschwinden: länger, damit man sieht, wo die Zahlen lagen */
const REVEAL_DELAY_MS = 1600;
/** Countdown 3-2-1: Dauer je Ziffer */
const COUNT_STEP_MS = 650;
/** Ohne Ausgrauen: ein zweiter Tipp so kurz nach dem Treffer auf dieselbe Zahl ist ein Doppeltipp, kein Fehlgriff */
const DOUBLE_TAP_MS = 400;

interface Board {
  el: HTMLElement;
  /** Je Frame: Ringe drehen, Zahlen fliegen, Beschriftungen verschwinden (Tafel: nichts) */
  frame(elapsedMs: number): void;
  /** Am Ende: alle Beschriftungen wieder zeigen (nur Verschwinden) */
  reveal?(): void;
}

type OnTap = (value: number, btn: HTMLButtonElement) => void;

const round2 = (v: number): number => Math.round(v * 100) / 100;

function tokenButton(value: number, cls: string, onTap: OnTap): HTMLButtonElement {
  const btn = h('button', { type: 'button', class: cls }, h('span', null, String(value)));
  // Zeiger: sofort beim Aufsetzen (bewegte Ziele wären beim Loslassen schon weiter), Tastatur über click (detail 0)
  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    onTap(value, btn);
  });
  btn.addEventListener('click', (e) => { if (e.detail === 0) onTap(value, btn); });
  return btn;
}

function gridBoard(spec: FocusSpec, onTap: OnTap): Board {
  const values = gridLayout(spec.side);
  const el = h('div', { class: 'fx-grid', role: 'group', 'aria-label': t('focus.boardAria', { n: values.length }) });
  el.style.setProperty('--side', String(spec.side));
  for (const v of values) el.append(tokenButton(v, 'fx-cell num', onTap));
  return { el, frame: () => {} };
}

/** Verschwinden: Tafel; je Frame verlieren die fälligen Zahlen ihre Beschriftung (der Knopf bleibt, „Verdeckt“). */
function vanishBoard(spec: FocusSpec, onTap: OnTap): Board {
  const values = gridLayout(spec.side);
  const el = h('div', { class: 'fx-grid is-vanish', role: 'group', 'aria-label': t('focus.boardAria', { n: values.length }) });
  el.style.setProperty('--side', String(spec.side));
  const buttons = new Map<number, HTMLButtonElement>();
  for (const v of values) {
    const btn = tokenButton(v, 'fx-cell num', onTap);
    buttons.set(v, btn);
    el.append(btn);
  }
  let hidden = 0;
  return {
    el,
    frame(elapsedMs) {
      const due = hiddenCount(spec, elapsedMs);
      for (; hidden < due; hidden += 1) {
        const btn = buttons.get(hidden + 1);
        btn?.classList.add('is-blank');
        btn?.setAttribute('aria-label', t('focus.hiddenAria'));
      }
    },
    reveal() {
      for (const btn of buttons.values()) {
        btn.classList.remove('is-blank');
        btn.removeAttribute('aria-label');
      }
      el.classList.add('is-revealed');
    },
  };
}

function ringBoard(spec: FocusSpec, onTap: OnTap): Board {
  const layout = ringLayout(spec);
  const el = h('div', { class: 'fx-rings', role: 'group', 'aria-label': t('focus.boardAria', { n: layout.tokens.length }) });
  el.style.setProperty('--t', String(spec.token * 100));
  const ringEls = layout.rings.map((ring) => {
    const track = h('span', { class: 'fx-track', 'aria-hidden': 'true' });
    track.style.setProperty('--r', String(ring.radius));
    const ringEl = h('div', { class: 'fx-ring' });
    ringEl.style.setProperty('--rot', `${ringAngle(ring, 0)}deg`);
    el.append(track, ringEl);
    return ringEl;
  });
  // Lesereihenfolge für Tastatur und Screenreader: ringweise; die Position kommt aus dem Layout
  for (const tok of layout.tokens) {
    const ring = layout.rings[tok.ring];
    const ringEl = ringEls[tok.ring];
    if (!ring || !ringEl) continue;
    const pos = tokenPosition(ring.radius, tok.angle);
    const btn = tokenButton(tok.value, 'fx-token num', onTap);
    // Prozent des Spielfelds als Zahl; CSS rechnet sie in cqi um (der Ring selbst ist ein Punkt in der Mitte)
    btn.style.setProperty('--x', String(pos.x));
    btn.style.setProperty('--y', String(pos.y));
    ringEl.append(btn);
  }
  return {
    el,
    frame(elapsedMs) {
      layout.rings.forEach((ring, i) => {
        ringEls[i]?.style.setProperty('--rot', `${round2(ringAngle(ring, elapsedMs))}deg`);
      });
    },
  };
}

function flyBoard(spec: FocusSpec, onTap: OnTap): Board {
  const swarm = createSwarm(spec);
  const el = h('div', { class: 'fx-fly', role: 'group', 'aria-label': t('focus.boardAria', { n: swarm.bodies.length }) });
  el.style.setProperty('--t', String(swarm.r * 200));
  // Knöpfe in Zahlenfolge (Tastatur, Screenreader); die Körper bleiben in ihrer (gemischten) Reihenfolge
  const buttons = new Map<number, HTMLButtonElement>();
  for (let v = 1; v <= swarm.bodies.length; v += 1) {
    const btn = tokenButton(v, 'fx-token fx-bird num', onTap);
    buttons.set(v, btn);
    el.append(btn);
  }
  const place = (): void => {
    for (const b of swarm.bodies) {
      const btn = buttons.get(b.value);
      // Mittelpunkt in Prozent der Feldbreite; CSS rechnet in cqi um
      btn?.style.setProperty('--x', String(round2(b.x * 100)));
      btn?.style.setProperty('--y', String(round2(b.y * 100)));
    }
  };
  place();
  let last = 0;
  return {
    el,
    frame(elapsedMs) {
      const dt = elapsedMs - last;
      last = elapsedMs;
      if (dt <= 0) return;
      stepSwarm(swarm, dt);
      place();
    },
  };
}

const BOARDS: Record<FocusSpec['game'], (spec: FocusSpec, onTap: OnTap) => Board> = {
  grid: gridBoard, rings: ringBoard, fly: flyBoard, vanish: vanishBoard,
};

/** Zeichnet das Spielfeld, zählt 3-2-1 und startet die Uhr; liefert die Aufräum-Funktion. onDone kommt genau einmal. */
export function renderPlay(spec: FocusSpec, onDone: (play: FocusPlay) => void): () => void {
  let play = createFocusPlay(spec);
  const timers = new Set<number>();
  let raf: number | null = null;
  let running = false;
  let finished = false;
  let hiddenAt: number | null = null;
  let pausedTotal = 0;
  let startTs = performance.now();
  let lastSecond = -1;
  let lastLineTick = -1;
  let lastHit = { value: 0, at: -Infinity };

  const later = (fn: () => void, ms: number): number => {
    const id = window.setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
    return id;
  };
  const elapsed = (): number => performance.now() - startTs - pausedTotal;

  const nextNum = h('span', { class: 'fx-next-num num' }, '1');
  const progress = h('p', { class: 'fx-progress num' });
  const status = h('p', { class: 'sr-only', 'aria-live': 'polite' });
  const paused = h('p', { class: 'play-paused', hidden: true }, t('focus.paused'));
  const line = timeLine();
  const secs = h('span', { class: 'num' });

  const paintNext = (): void => {
    const done = play.next > play.total;
    // Neues Element je Zahl: blendet ruhig ein (rise)
    nextNum.replaceChildren(h('span', { class: 'rise' }, done ? '✓' : String(play.next)));
    progress.textContent = t('focus.progress', { found: foundCount(play), total: play.total });
  };

  const finish = (): void => {
    if (finished) return;
    finished = true;
    if (raf !== null) { cancelAnimationFrame(raf); raf = null; }
    board.el.classList.add('is-done');
    board.reveal?.();
    later(() => onDone(play), board.reveal ? REVEAL_DELAY_MS : END_DELAY_MS);
  };

  const miss = (btn: HTMLButtonElement): void => {
    btn.classList.add('is-miss');
    haptic('soft');
    status.textContent = t('focus.missAria', { n: play.next });
    later(() => btn.classList.remove('is-miss'), MISS_MS);
  };

  const onTap = (value: number, btn: HTMLButtonElement): void => {
    if (!running || finished || hiddenAt !== null) return;
    const now = performance.now();
    // Schon gefunden: ausgegraut zählt der Tipp nicht; sonst ist er ein Fehlgriff (außer dem Doppeltipp direkt danach)
    if (value < play.next && (spec.fade || (value === lastHit.value && now - lastHit.at < DOUBLE_TAP_MS))) return;
    const r = tapValue(play, value, elapsed());
    play = r.play;
    if (!r.hit) { miss(btn); return; }
    lastHit = { value, at: now };
    btn.classList.remove('is-miss');
    if (spec.fade) btn.classList.add('is-found');
    btn.setAttribute('aria-disabled', 'true');
    haptic('tap');
    paintNext();
    status.textContent = play.done ? '' : t('focus.nextAria', { n: play.next });
    if (play.done) finish();
  };

  const board = BOARDS[spec.game](spec, onTap);

  const updateTime = (ms: number): void => {
    const lineTick = Math.floor(ms / LINE_TICK_MS);
    if (lineTick !== lastLineTick) {
      lastLineTick = lineTick;
      line.set(spec.durationMs > 0 ? Math.min(1, ms / spec.durationMs) : 1, false);
    }
    const s = Math.ceil(remainingMs(play, ms) / 1000);
    if (s !== lastSecond) {
      lastSecond = s;
      secs.textContent = t('common.sec', { n: s });
      setTitle(t('common.secCompact', { n: s }));
    }
  };

  const frame = (): void => {
    raf = requestAnimationFrame(frame);
    const ms = elapsed();
    play = tickFocus(play, ms);
    board.frame(Math.min(ms, spec.durationMs));
    updateTime(ms);
    if (play.done) finish();
  };

  const pause = (): void => {
    if (raf !== null) { cancelAnimationFrame(raf); raf = null; }
    hiddenAt = performance.now();
    paused.hidden = false;
  };

  const onVisibility = (): void => {
    if (!running || finished) return;
    if (document.hidden) {
      pause();
    } else if (hiddenAt !== null) {
      pausedTotal += performance.now() - hiddenAt;
      hiddenAt = null;
      paused.hidden = true;
      raf = requestAnimationFrame(frame);
    }
  };

  // Countdown über dem verdeckten Feld (das Feld hat schon seine Größe: nichts springt beim Start)
  const countNum = h('p', { class: 'fx-count-num num', 'aria-hidden': 'true' });
  const countEl = h('div', { class: 'fx-count' },
    countNum,
    h('p', { class: 'fx-count-meta num' }, t('focus.countMeta', { n: spec.total, s: spec.durationMs / 1000 })),
    spec.vanish
      ? h('p', { class: 'fx-count-note' }, t('focus.vanishNote', { preview: fmtSeconds(spec.vanish.previewMs), step: fmtSeconds(spec.vanish.stepMs) }))
      : null,
    spec.fade ? null : h('p', { class: 'fx-count-note' }, t('focus.noFadeNote')));
  const boardWrap = h('div', { class: 'fx-board is-waiting' }, board.el, countEl);

  const header = focusHead({
    title: `${gameName(spec.game)} · ${t('common.levelN', { n: spec.level })}`,
    children: [h('p', { class: 'play-time' }, h('span', { class: 'sr-only' }, `${t('focus.timeLeft')} `), secs)],
  });
  header.append(line.el);

  app.replaceChildren();
  appendChildren(app, [
    header,
    h('div', { class: `stage fx-stage is-${spec.game}` },
      h('div', { class: 'fx-status' },
        h('p', { class: 'fx-next' }, h('span', { class: 'fx-next-label' }, t('focus.next')), nextNum),
        progress),
      boardWrap,
      paused),
    status,
  ]);
  paintNext();
  updateTime(0);
  document.addEventListener('visibilitychange', onVisibility);
  // Tastatur (2.6.2): Pfeile springen zur nächsten Zahl in der Richtung, Enter/Leertaste tippt sie (click mit detail 0)
  const onArrow = (e: KeyboardEvent): void => {
    if (running && !finished && moveFocusSpatial(board.el, e)) e.preventDefault();
  };
  document.addEventListener('keydown', onArrow);

  const begin = (): void => {
    boardWrap.classList.remove('is-waiting');
    countEl.remove();
    running = true;
    startTs = performance.now();
    status.textContent = t('focus.goAria');
    // Im Hintergrund gestartet (App gewechselt): gleich pausiert, weiter beim Zurückkommen
    if (document.hidden) pause();
    else raf = requestAnimationFrame(frame);
  };
  const count = (n: number): void => {
    if (n === 0) { begin(); return; }
    countNum.replaceChildren(h('span', { class: 'rise' }, String(n)));
    later(() => count(n - 1), COUNT_STEP_MS);
  };
  status.textContent = t('focus.countAria', { level: spec.level, n: spec.total, s: spec.durationMs / 1000 });
  count(3);

  return (): void => {
    finished = true;
    if (raf !== null) { cancelAnimationFrame(raf); raf = null; }
    for (const id of timers) clearTimeout(id);
    timers.clear();
    document.removeEventListener('visibilitychange', onVisibility);
    document.removeEventListener('keydown', onArrow);
  };
}
