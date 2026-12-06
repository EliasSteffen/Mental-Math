// Wischen zwischen den Tabs (v14): Auf den Tab-Startseiten folgt die Seite einem waagerechten Wisch; losgelassen weit
// oder schnell genug, gleitet sie hinaus und der Nachbar-Tab gleitet von der anderen Seite herein. Am ersten bzw. letzten
// Tab federt sie gedämpft zurück. Senkrechtes Wischen scrollt wie immer; die Ränder bleiben frei für die Gesten des
// Systems (Safari, Zurück-Wisch). Kein Wisch aus Eingabefeldern, waagerecht scrollbaren Bereichen, Sheets und Dialogen.
// Entscheidungen: core/tab-swipe.ts. Gleiche Darstellung wie der Zurück-Wisch (ui/edge-swipe.ts, CSS views/nav.css).
import { app } from './dom.ts';
import { isModalOpen } from './modal.ts';
import { isSheetOpen } from './sheet.ts';
import { haptic } from '../platform/index.ts';
import { onSwipeBackChange } from '../core/swipe-back.ts';
import { dragOffset, neighborTab, tabStartOf, tabSwipeCommits } from '../core/tab-swipe.ts';
import type { TabId } from '../core/nav.ts';

/** Ränder (px), an denen der Wisch nicht startet: dort liegen die Gesten des Systems */
const EDGE_PX = 24;
/** Ab dieser Bewegung (px) entscheidet sich, ob waagerecht (Tab-Wisch) oder senkrecht (Scrollen) */
const LOCK_PX = 10;
/** Waagerecht heißt: deutlich mehr waagerecht als senkrecht */
const LOCK_RATIO = 1.2;
const SETTLE_MAX_MS = 420;

type Phase = 'idle' | 'armed' | 'drag' | 'settle' | 'leave';

function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Startet der Finger auf etwas, das selbst waagerecht reagiert oder Text annimmt? */
function blockedTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element) || !app.contains(target)) return true;
  if (target.closest('input, textarea, select, [contenteditable="true"], .sheet, .modal, [data-no-tab-swipe]')) return true;
  for (let el: Element | null = target; el && el !== app; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1) {
      const x = getComputedStyle(el).overflowX;
      if (x === 'auto' || x === 'scroll') return true;
    }
  }
  return false;
}

let started = false;

export function startTabSwipe(): void {
  if (started) return;
  started = true;
  const root = document.documentElement;
  let phase: Phase = 'idle';
  let id = -1;
  let tab: TabId | null = null;
  let x0 = 0;
  let y0 = 0;
  let dx = 0;
  let width = 1;
  let lastX = 0;
  let lastT = 0;
  let speed = 0;
  /** Richtung, aus der die neue Seite hereingleitet (1 = von rechts), bis der Router sie gezeichnet hat */
  let arriving = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let gen = 0;

  const clearTimer = (): void => { if (timer !== null) { clearTimeout(timer); timer = null; } };

  const reset = (): void => {
    clearTimer();
    gen += 1;
    phase = 'idle';
    root.classList.remove('is-tab-swiping');
    app.classList.remove('is-swiping', 'is-swipe-settle', 'is-tab-swiping');
    app.style.removeProperty('--swipe-x');
  };

  const settle = (to: number, then: () => void): void => {
    const mine = gen;
    phase = 'settle';
    app.classList.add('is-swipe-settle');
    app.style.setProperty('--swipe-x', `${Math.round(to)}px`);
    let done = false;
    const end = (): void => {
      if (done || mine !== gen) return;
      done = true;
      app.removeEventListener('transitionend', onEnd);
      then();
    };
    const onEnd = (e: TransitionEvent): void => { if (e.target === app && e.propertyName === 'transform') end(); };
    app.addEventListener('transitionend', onEnd);
    clearTimer();
    timer = setTimeout(end, SETTLE_MAX_MS);
  };

  /** Zum Nachbar-Tab wie mit einem Tipp auf die Tab-Leiste (dieselben Regeln für Verlauf und Scrollposition). */
  const go = (next: TabId, sign: number): void => {
    const link = document.querySelector<HTMLAnchorElement>(`nav.tabbar a[data-tab="${next}"]`);
    if (!link) { reset(); return; }
    phase = 'leave';
    arriving = sign;
    clearTimer();
    timer = setTimeout(() => { arriving = 0; reset(); }, SETTLE_MAX_MS * 2);
    haptic('soft');
    link.click();
  };

  const release = (): void => {
    if (phase !== 'drag' || !tab) { reset(); return; }
    const next = neighborTab(tab, dx);
    if (!tabSwipeCommits(dx, speed, width, next !== null) || !next) {
      if (reducedMotion()) { reset(); return; }
      settle(0, reset);
      return;
    }
    const sign = dx < 0 ? 1 : -1;
    if (reducedMotion()) { go(next, 0); return; }
    settle(-sign * width, () => go(next, sign));
  };

  const onStart = (e: TouchEvent): void => {
    if (e.touches.length !== 1) { if (phase === 'armed' || phase === 'drag') reset(); return; }
    if (phase !== 'idle') return;
    const t = e.touches[0];
    if (!t) return;
    width = Math.max(1, window.innerWidth);
    if (t.clientX < EDGE_PX || t.clientX > width - EDGE_PX) return;
    if (root.classList.contains('is-edge-swiping') || isModalOpen() || isSheetOpen()) return;
    tab = tabStartOf(location.hash);
    if (!tab || blockedTarget(e.target)) return;
    phase = 'armed';
    id = t.identifier;
    x0 = lastX = t.clientX;
    y0 = t.clientY;
    dx = 0;
    speed = 0;
    lastT = e.timeStamp;
  };

  const onMove = (e: TouchEvent): void => {
    if (phase !== 'armed' && phase !== 'drag') return;
    if (e.touches.length !== 1) { reset(); return; }
    const t = Array.from(e.touches).find((x) => x.identifier === id);
    if (!t || !tab) return;
    const mx = t.clientX - x0;
    const my = t.clientY - y0;
    if (phase === 'armed') {
      if (Math.abs(my) > LOCK_PX && Math.abs(my) * LOCK_RATIO >= Math.abs(mx)) { reset(); return; } // senkrecht: scrollen
      if (Math.abs(mx) <= LOCK_PX || Math.abs(mx) < Math.abs(my) * LOCK_RATIO) return;
      phase = 'drag';
      root.classList.add('is-tab-swiping');
      app.classList.add('is-swiping', 'is-tab-swiping');
    }
    if (e.cancelable) e.preventDefault();
    const dt = e.timeStamp - lastT;
    if (dt > 0) speed = (t.clientX - lastX) / dt;
    lastX = t.clientX;
    lastT = e.timeStamp;
    dx = mx;
    app.style.setProperty('--swipe-x', `${Math.round(dragOffset(dx, neighborTab(tab, dx) !== null))}px`);
  };

  const onEnd = (e: TouchEvent): void => {
    if (phase !== 'armed' && phase !== 'drag') return;
    if (e.type === 'touchcancel' && phase === 'drag') { dx = 0; speed = 0; }
    release();
  };

  document.addEventListener('touchstart', onStart, { passive: true });
  document.addEventListener('touchmove', onMove, { passive: false });
  document.addEventListener('touchend', onEnd, { passive: true });
  document.addEventListener('touchcancel', onEnd, { passive: true });

  // Neue Seite gezeichnet: Verschiebung weg, die Seite gleitet aus der Wischrichtung herein
  onSwipeBackChange(() => {
    if (phase === 'leave') {
      const from = arriving;
      arriving = 0;
      reset();
      app.classList.remove('tab-arrive-next', 'tab-arrive-prev');
      if (from !== 0 && !reducedMotion()) {
        void app.offsetWidth; // Animation neu starten
        app.classList.add(from > 0 ? 'tab-arrive-next' : 'tab-arrive-prev');
      }
    } else if (phase === 'armed' || phase === 'drag') {
      reset(); // neu gezeichnet während der Geste: abbrechen
    }
  });
  app.addEventListener('animationend', (e) => {
    if (e.target === app) app.classList.remove('tab-arrive-next', 'tab-arrive-prev');
  });
}
