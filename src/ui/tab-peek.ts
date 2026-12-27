// v16: Vorschau des Nachbar-Tabs beim Wischen zwischen den Tabs (ui/tab-swipe.ts). Der Router merkt sich beim Verlassen
// jeder Tab-Startseite ein Abbild (Kopie des DOM samt Scrollposition); beim Ziehen gleitet dieses Abbild neben der Seite
// herein, statt dass dort nichts ist. Für einen Tab, der noch nicht offen war, steht ein ruhiges Gerüst mit seinem Titel da.
// Das Abbild ist nur Bild: aria-hidden, inert, ohne IDs und ohne Ereignisse; nach dem Wechsel zeichnet der Router echt.
import { app, h } from './dom.ts';
import { largeTitle } from './kit.ts';
import { tabLabel } from './shell.ts';
import type { TabId } from '../core/nav.ts';

interface Snapshot { node: HTMLElement; y: number }

const snapshots = new Map<TabId, Snapshot>();
/** Klassen der Geste und der Übergänge, die nicht ins Abbild gehören */
const TRANSIENT = ['is-swiping', 'is-swipe-settle', 'is-tab-swiping', 'tab-arrive-next', 'tab-arrive-prev', 'swipe-arrive', 'modal-enter'];

/** Router: Die gezeigte Tab-Startseite wird gleich ersetzt – Abbild merken (y = Scrollposition beim Verlassen). */
export function rememberTabPeek(tab: TabId, y: number): void {
  const node = app.cloneNode(true);
  if (!(node instanceof HTMLElement)) return;
  node.removeAttribute('id');
  node.classList.remove(...TRANSIENT);
  node.style.removeProperty('--swipe-x');
  for (const el of node.querySelectorAll('[id]')) el.removeAttribute('id');
  for (const el of node.querySelectorAll('dialog, .sheet, .toast')) el.remove();
  node.classList.add('tab-peek-page');
  snapshots.set(tab, { node, y });
}

/** Gerüst für einen Tab ohne Abbild: Titel und zwei leise Flächen. */
function skeleton(tab: TabId): Snapshot {
  const node = h('div', { class: 'screen tab-peek-page tab-peek-skeleton' },
    largeTitle(tabLabel(tab)),
    h('div', { class: 'tab-peek-block is-tall' }),
    h('div', { class: 'tab-peek-block' }));
  return { node, y: 0 };
}

export interface TabPeek {
  /** Verschiebung in px wie die der Seite (#app), mit oder ohne Übergang */
  move(x: number, animate: boolean): void;
  remove(): void;
}

/**
 * Vorschau neben #app anlegen: side 1 = rechts (nächster Tab), -1 = links (voriger). Sie liegt fest über dem Bereich der
 * Seite, um eine Seitenbreite versetzt, und folgt mit move() derselben Verschiebung wie die Seite.
 */
export function showTabPeek(tab: TabId, side: 1 | -1): TabPeek {
  const snap = snapshots.get(tab) ?? skeleton(tab);
  const rect = app.getBoundingClientRect();
  const appTop = rect.top + window.scrollY; // Abstand der Seite zum Dokumentanfang
  const page = snap.node.cloneNode(true);
  const inner = page instanceof HTMLElement ? page : h('div');
  inner.style.setProperty('--peek-top', `${Math.round(appTop - snap.y)}px`);
  const box = h('div', { class: 'tab-peek', 'aria-hidden': 'true' }, inner);
  box.inert = true;
  box.style.setProperty('--peek-left', `${Math.round(rect.left)}px`);
  box.style.setProperty('--peek-width', `${Math.round(rect.width)}px`);
  box.style.setProperty('--peek-base', `${side * Math.round(rect.width)}px`);
  document.body.append(box);
  return {
    move(x, animate) {
      box.classList.toggle('is-settle', animate);
      box.style.setProperty('--swipe-x', `${Math.round(x)}px`);
    },
    remove() { box.remove(); },
  };
}

/** Gibt es schon ein Abbild dieses Tabs? (Zurück-Wisch zeigt nur echte Abbilder, kein Gerüst.) */
export function hasTabPeek(tab: TabId): boolean { return snapshots.has(tab); }

/** Für Tests und den Abschied (Sprachwechsel macht Abbilder veraltet). */
export function clearTabPeeks(): void { snapshots.clear(); }
