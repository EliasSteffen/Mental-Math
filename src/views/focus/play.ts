// Fokus · Spielfeld (Fokus-Modus): Kopf mit Restzeit und Zeitlinie, darüber „Nächste: N“, darunter Ringe oder Tafel.
// Ringe: je Ring ein Element (ein Punkt in der Mitte, damit die Drehung nichts über den Rand schiebt), per --rot gedreht;
// die Zahlen drehen gegen und bleiben aufrecht.
// Treffer werden blass, Fehlgriffe bekommen kurz einen ockerfarbenen Rand – kein Shake, kein Ton (ruhiges Feedback).
import type { FocusConfig } from '../../types.ts';
import type { FocusPlay } from '../../core/focus.ts';
import {
  GRID_SIDE, createFocusPlay, foundCount, gridLayout, remainingMs, ringAngle, ringLayout, tapValue, tickFocus, tokenPosition,
} from '../../core/focus.ts';
import { app, h, appendChildren } from '../../ui/dom.ts';
import { focusHead, timeLine } from '../../ui/kit.ts';
import { haptic } from '../../ui/fx.ts';
import { setTitle } from '../../ui/title.ts';
import { t } from '../../i18n/index.ts';

/** Takt der Zeitlinie (wie im Training): seltener nachführen, die CSS-Transition glättet linear */
const LINE_TICK_MS = 250;
/** So lange bleibt der ockerfarbene Rand nach einem Fehlgriff */
const MISS_MS = 360;
/** Pause zwischen letztem Treffer bzw. Ablauf und Ergebnis (das Feld kommt zur Ruhe) */
const END_DELAY_MS = 600;

interface Board {
  el: HTMLElement;
  buttons: Map<number, HTMLButtonElement>;
  /** Je Frame: Ringe drehen (Tafel: nichts) */
  frame(elapsedMs: number): void;
}

function tokenButton(value: number, cls: string, onTap: (value: number, btn: HTMLButtonElement) => void): HTMLButtonElement {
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

function gridBoard(config: FocusConfig, onTap: (value: number, btn: HTMLButtonElement) => void): Board {
  const side = GRID_SIDE[config.level];
  const values = gridLayout(config.level);
  const buttons = new Map<number, HTMLButtonElement>();
  const el = h('div', { class: 'fx-grid', role: 'group', 'aria-label': t('focus.boardAria', { n: values.length }) });
  el.style.setProperty('--side', String(side));
  for (const v of values) {
    const btn = tokenButton(v, 'fx-cell num', onTap);
    buttons.set(v, btn);
    el.append(btn);
  }
  return { el, buttons, frame: () => {} };
}

function ringBoard(config: FocusConfig, onTap: (value: number, btn: HTMLButtonElement) => void): Board {
  const layout = ringLayout(config.level);
  const buttons = new Map<number, HTMLButtonElement>();
  const el = h('div', { class: 'fx-rings', role: 'group', 'aria-label': t('focus.boardAria', { n: layout.tokens.length }) });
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
    buttons.set(tok.value, btn);
    ringEl.append(btn);
  }
  return {
    el,
    buttons,
    frame(elapsedMs) {
      layout.rings.forEach((ring, i) => {
        ringEls[i]?.style.setProperty('--rot', `${Math.round(ringAngle(ring, elapsedMs) * 100) / 100}deg`);
      });
    },
  };
}

/** Zeichnet das Spielfeld und startet die Uhr; liefert die Aufräum-Funktion. onDone kommt genau einmal. */
export function renderPlay(config: FocusConfig, onDone: (play: FocusPlay) => void): () => void {
  let play = createFocusPlay(config);
  const timers = new Set<number>();
  let raf: number | null = null;
  let finished = false;
  let hiddenAt: number | null = null;
  let pausedTotal = 0;
  let startTs = performance.now();
  let lastSecond = -1;
  let lastLineTick = -1;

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
    later(() => onDone(play), END_DELAY_MS);
  };

  const onTap = (value: number, btn: HTMLButtonElement): void => {
    if (finished || hiddenAt !== null || btn.classList.contains('is-found')) return;
    const r = tapValue(play, value, elapsed());
    play = r.play;
    if (r.hit) {
      btn.classList.remove('is-miss');
      btn.classList.add('is-found');
      btn.setAttribute('aria-disabled', 'true');
      haptic('tap');
      paintNext();
      status.textContent = play.done ? '' : t('focus.nextAria', { n: play.next });
      if (play.done) finish();
      return;
    }
    btn.classList.add('is-miss');
    haptic('soft');
    status.textContent = t('focus.missAria', { n: play.next });
    later(() => btn.classList.remove('is-miss'), MISS_MS);
  };

  const board = config.game === 'rings' ? ringBoard(config, onTap) : gridBoard(config, onTap);

  const updateTime = (ms: number): void => {
    const lineTick = Math.floor(ms / LINE_TICK_MS);
    if (lineTick !== lastLineTick) {
      lastLineTick = lineTick;
      line.set(config.durationMs > 0 ? Math.min(1, ms / config.durationMs) : 1, false);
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
    board.frame(Math.min(ms, config.durationMs));
    updateTime(ms);
    if (play.done) finish();
  };

  const onVisibility = (): void => {
    if (finished) return;
    if (document.hidden) {
      if (raf !== null) { cancelAnimationFrame(raf); raf = null; }
      hiddenAt = performance.now();
      paused.hidden = false;
    } else if (hiddenAt !== null) {
      pausedTotal += performance.now() - hiddenAt;
      hiddenAt = null;
      paused.hidden = true;
      raf = requestAnimationFrame(frame);
    }
  };

  const header = focusHead({
    title: t('focus.title'),
    children: [h('p', { class: 'play-time' }, h('span', { class: 'sr-only' }, `${t('focus.timeLeft')} `), secs)],
  });
  header.append(line.el);

  app.replaceChildren();
  appendChildren(app, [
    header,
    h('div', { class: `stage fx-stage is-${config.game}` },
      h('div', { class: 'fx-status' },
        h('p', { class: 'fx-next' }, h('span', { class: 'fx-next-label' }, t('focus.next')), nextNum),
        progress),
      h('div', { class: 'fx-board' }, board.el),
      paused),
    status,
  ]);
  paintNext();
  updateTime(0);

  document.addEventListener('visibilitychange', onVisibility);
  startTs = performance.now();
  raf = requestAnimationFrame(frame);

  return (): void => {
    finished = true;
    if (raf !== null) { cancelAnimationFrame(raf); raf = null; }
    for (const id of timers) clearTimeout(id);
    timers.clear();
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
