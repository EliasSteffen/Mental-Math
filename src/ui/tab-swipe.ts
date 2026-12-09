// Waagerecht wischen (v14, v16): Auf den Tab-Startseiten folgt die Seite dem Finger, daneben gleitet der Nachbar-Tab
// schon sichtbar herein (ui/tab-peek.ts); losgelassen weit oder schnell genug, wechselt der Tab. Am ersten bzw. letzten
// Tab federt sie gedämpft zurück. v16: Auf Unterseiten mit Zurück-Link führt ein Wisch nach rechts – von überall, nicht
// nur vom Rand – eine Ebene hinauf (wie der Zurück-Link); ist die Elternseite eine Tab-Startseite, liegt ihr Abbild darunter.
// Senkrechtes Wischen scrollt wie immer; die Ränder bleiben frei für die Gesten des Systems. Kein Wisch aus Eingabefeldern,
// waagerecht scrollbaren Bereichen, Sheets und Dialogen. Entscheidungen: core/tab-swipe.ts, Verlauf: core/nav-mode.ts.
import { app } from './dom.ts';
import { isModalOpen } from './modal.ts';
import { isSheetOpen } from './sheet.ts';
import { hasTabPeek, showTabPeek, type TabPeek } from './tab-peek.ts';
import { haptic } from '../platform/index.ts';
import { onSwipeBackChange, swipeBackBlocked } from '../core/swipe-back.ts';
import { dragOffset, neighborTab, tabStartOf, tabSwipeCommits } from '../core/tab-swipe.ts';
import type { TabId } from '../core/nav.ts';

/** Ränder (px), an denen der Wisch nicht startet: dort liegen die Gesten des Systems */
const EDGE_PX = 24;
/** Ab dieser Bewegung (px) entscheidet sich, ob waagerecht (Wisch) oder senkrecht (Scrollen) */
const LOCK_PX = 10;
/** Waagerecht heißt: deutlich mehr waagerecht als senkrecht */
const LOCK_RATIO = 1.2;
const SETTLE_MAX_MS = 420;

type Phase = 'idle' | 'armed' | 'drag' | 'settle' | 'leave';
/** tab: zwischen Tabs wechseln; up: von einer Unterseite eine Ebene hinauf */
type Mode = 'tab' | 'up';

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

/** Zurück-Link der Unterseite (kit.backLink, oben auf der Seite) */
function backLinkOf(): HTMLAnchorElement | null {
  return app.querySelector<HTMLAnchorElement>('.back-link[href^="#/"]');
}

let started = false;

export function startTabSwipe(): void {
  if (started) return;
  started = true;
  const root = document.documentElement;
  let phase: Phase = 'idle';
  let mode: Mode = 'tab';
  let id = -1;
  let tab: TabId | null = null;
  let back: HTMLAnchorElement | null = null;
  let x0 = 0;
  let y0 = 0;
  let dx = 0;
  let width = 1;
  let lastX = 0;
  let lastT = 0;
  let speed = 0;
  /** Richtung, aus der die neue Seite hereingleitet (1 = von rechts), bis der Router sie gezeichnet hat */
  let arriving = 0;
  let peek: TabPeek | null = null;
  /** Seite der Vorschau (1 = rechts, -1 = links), 0 = keine */
  let peekSide = 0;
  /** Lag beim Wechsel eine Vorschau an Ort und Stelle? Dann ersetzt die echte Seite sie ohne Hereingleiten. */
  let peeked = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let gen = 0;

  const clearTimer = (): void => { if (timer !== null) { clearTimeout(timer); timer = null; } };

  const dropPeek = (): void => { peek?.remove(); peek = null; peekSide = 0; };

  const reset = (): void => {
    clearTimer();
    gen += 1;
    phase = 'idle';
    dropPeek();
    root.classList.remove('is-tab-swiping', 'is-edge-swiping');
    app.classList.remove('is-swiping', 'is-swipe-settle', 'is-tab-swiping');
    app.style.removeProperty('--swipe-x');
  };

  /** Seite (und Vorschau) auf x verschieben */
  const place = (x: number, animate: boolean): void => {
    app.style.setProperty('--swipe-x', `${Math.round(x)}px`);
    peek?.move(x, animate);
  };

  /** Vorschau für die aktuelle Richtung bereitstellen (wechselt mit der Richtung). */
  const ensurePeek = (): void => {
    let want: TabId | null = null;
    let side = 0;
    if (mode === 'tab' && tab) {
      want = neighborTab(tab, dx);
      side = dx < 0 ? 1 : -1;
    } else if (mode === 'up' && back && dx > 0) {
      const parent = tabStartOf(back.getAttribute('href') ?? '');
      if (parent && hasTabPeek(parent)) { want = parent; side = -1; }
    }
    if (!want) { dropPeek(); return; }
    if (peek && peekSide === side) return;
    dropPeek();
    peek = showTabPeek(want, side === 1 ? 1 : -1);
    peekSide = side;
  };

  const settle = (to: number, then: () => void): void => {
    const mine = gen;
    phase = 'settle';
    app.classList.add('is-swipe-settle');
    place(to, true);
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

  /** Wechsel auslösen wie mit einem Tipp auf den Link (dieselben Regeln für Verlauf und Scrollposition). */
  const follow = (link: HTMLAnchorElement | null, sign: number): void => {
    if (!link) { reset(); return; }
    phase = 'leave';
    arriving = sign;
    peeked = peek !== null;
    clearTimer();
    timer = setTimeout(() => { arriving = 0; reset(); }, SETTLE_MAX_MS * 2);
    haptic('soft');
    link.click();
  };

  const tabLink = (next: TabId): HTMLAnchorElement | null =>
    document.querySelector<HTMLAnchorElement>(`nav.tabbar a[data-tab="${next}"]`);

  const release = (): void => {
    if (phase !== 'drag') { reset(); return; }
    if (mode === 'up') {
      if (!back || dx <= 0 || !tabSwipeCommits(dx, speed, width, true)) {
        if (reducedMotion()) { reset(); return; }
        settle(0, reset);
        return;
      }
      const link = back;
      if (reducedMotion()) { follow(link, 0); return; }
      settle(width, () => follow(link, -1));
      return;
    }
    if (!tab) { reset(); return; }
    const next = neighborTab(tab, dx);
    if (!tabSwipeCommits(dx, speed, width, next !== null) || !next) {
      if (reducedMotion()) { reset(); return; }
      settle(0, reset);
      return;
    }
    const sign = dx < 0 ? 1 : -1;
    if (reducedMotion()) { follow(tabLink(next), 0); return; }
    settle(-sign * width, () => follow(tabLink(next), sign));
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
    back = tab ? null : backLinkOf();
    if ((!tab && !back) || (back && swipeBackBlocked()) || blockedTarget(e.target)) return;
    mode = tab ? 'tab' : 'up';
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
    if (!t) return;
    const mx = t.clientX - x0;
    const my = t.clientY - y0;
    if (phase === 'armed') {
      if (Math.abs(my) > LOCK_PX && Math.abs(my) * LOCK_RATIO >= Math.abs(mx)) { reset(); return; } // senkrecht: scrollen
      if (Math.abs(mx) <= LOCK_PX || Math.abs(mx) < Math.abs(my) * LOCK_RATIO) return;
      if (mode === 'up' && mx < 0) { reset(); return; } // Unterseite: nur nach rechts (hinauf)
      phase = 'drag';
      root.classList.add(mode === 'tab' ? 'is-tab-swiping' : 'is-edge-swiping');
      app.classList.add('is-swiping');
      if (mode === 'tab') app.classList.add('is-tab-swiping');
    }
    if (e.cancelable) e.preventDefault();
    const dt = e.timeStamp - lastT;
    if (dt > 0) speed = (t.clientX - lastX) / dt;
    lastX = t.clientX;
    lastT = e.timeStamp;
    dx = mode === 'up' ? Math.max(0, mx) : mx;
    ensurePeek();
    const offset = mode === 'up' ? dx : dragOffset(dx, tab !== null && neighborTab(tab, dx) !== null);
    place(offset, false);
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

  // Neue Seite gezeichnet: Verschiebung und Vorschau weg. Lag die Vorschau schon an Ort und Stelle, steht die echte Seite
  // einfach da; sonst gleitet sie aus der Wischrichtung herein.
  onSwipeBackChange(() => {
    if (phase === 'leave') {
      const from = arriving;
      const still = peeked;
      arriving = 0;
      peeked = false;
      reset();
      app.classList.remove('tab-arrive-next', 'tab-arrive-prev', 'swipe-arrive');
      if (from !== 0 && !still && !reducedMotion()) {
        void app.offsetWidth; // Animation neu starten
        app.classList.add(from > 0 ? 'tab-arrive-next' : 'swipe-arrive');
      }
    } else if (phase === 'armed' || phase === 'drag') {
      reset(); // neu gezeichnet während der Geste: abbrechen
    }
  });
  app.addEventListener('animationend', (e) => {
    if (e.target === app) app.classList.remove('tab-arrive-next', 'tab-arrive-prev', 'swipe-arrive');
  });
}
