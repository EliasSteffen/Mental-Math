// Dialog (Bestätigung, „Was ist neu?“) als <dialog> mit showModal(): liegt im Top-Layer und ist damit auch über
// einem offenen Sheet bedienbar. Fokusfalle und Esc liefert der Browser; Tipp auf den Scrim schließt. Sperrt wie
// ein Sheet den Seiten-Scroll (gemeinsamer Zähler). Der Startfokus liegt auf der Überschrift statt auf dem ersten
// Link oder Knopf: Screenreader lesen zuerst die Frage, und nichts ist beim Öffnen hervorgehoben (z. B. der Link
// „Datenschutzerklärung“ in der Einwilligung); Tab führt zum ersten Bedienelement.
import { h, appendChildren } from './dom.ts';
import { button } from './kit.ts';
import { isSheetOpen } from './sheet.ts';
import { lockScroll } from './scroll-lock.ts';
import { t } from '../i18n/index.ts';

export interface ModalAction {
  label: string; onClick?: () => void; primary?: boolean; danger?: boolean; closes?: boolean;
  /** Gleichwertige Wahl (z. B. Einwilligung: Ja und Nein gleich deutlich) statt eines leisen Nebenknopfs */
  soft?: boolean;
  /** Externer Link statt Knopf: neuer Tab, in der iOS-App der In-App-Browser */
  href?: string;
}
export interface ModalOptions { title: string; body: Node | string; actions?: ModalAction[]; onClose?: () => void }

/** Ausblenden (--dur-exit) plus Puffer, danach wird der Dialog geschlossen und entfernt. */
const EXIT_MS = 220;

let openCount = 0;
let uid = 0;

/** True, solange mindestens ein Dialog offen ist (für Shortcuts). */
export function isModalOpen(): boolean { return openCount > 0; }

/** Eigener Dialog (z. B. Einführung) zählt bei isModalOpen() mit; die Rückgabe gibt genau diese Zählung frei (idempotent). */
export function trackModal(): () => void {
  openCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    openCount = Math.max(0, openCount - 1);
  };
}

export function openModal(o: ModalOptions): { close(): void } {
  const id = `modal-${++uid}`;
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  let state: 'open' | 'closing' | 'closed' = 'open';
  let exitTimer: ReturnType<typeof setTimeout> | null = null;
  let unlockScroll: (() => void) | null = null;

  const body = h('div', { class: 'modal-body' });
  appendChildren(body, [o.body]);
  // autofocus: showModal() fokussiert die Überschrift statt des ersten Links oder Knopfs (Kopfkommentar)
  const title = h('h2', { class: 'modal-title', id: `${id}-t`, tabindex: '-1', autofocus: true }, o.title);
  const el = h('dialog', { class: 'modal', 'aria-labelledby': `${id}-t` }, title, body);

  /** Endgültig aufräumen (einmalig): Scroll freigeben, entfernen, Fokus zurück, onClose. */
  function finish(): void {
    if (state === 'closed') return;
    state = 'closed';
    if (exitTimer !== null) clearTimeout(exitTimer);
    openCount = Math.max(0, openCount - 1);
    unlockScroll?.();
    if (el.open) el.close();
    el.remove();
    if (previous && previous.isConnected) previous.focus({ preventScroll: true });
    o.onClose?.();
  }

  function close(): void {
    if (state !== 'open') return;
    state = 'closing';
    // Während des Ausblendens nichts mehr auslösbar (Klick, Enter, Tab)
    el.inert = true;
    el.classList.add('is-closing');
    exitTimer = setTimeout(finish, EXIT_MS);
  }

  const actions = o.actions ?? [];
  if (actions.length > 0) {
    el.append(h('div', { class: 'modal-actions' }, actions.map((a) => button({
      label: a.label,
      kind: a.danger || a.soft ? 'soft' : a.primary ? 'primary' : 'quiet',
      tone: a.danger ? 'danger' : undefined,
      cta: false,
      ...(a.href ? { href: a.href, target: '_blank' } : {}),
      onClick: () => {
        if (state !== 'open') return; // Ausblendphase: z. B. zweiter Tipp auf „Löschen“
        a.onClick?.();
        if (a.closes !== false) close();
      },
    }))));
  }

  // Enter (2.6.2): bestätigt mit der Hauptaktion (sonst der gefährlichen, z. B. „Abbrechen“ einer Runde), solange der
  // Fokus auf keinem Knopf, Link oder Feld liegt – dort löst Enter das Element selbst aus
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || state !== 'open') return;
    if (e.target instanceof Element && e.target.closest('a, button, summary, input, textarea, select, [contenteditable]')) return;
    const main = el.querySelector<HTMLButtonElement>('.modal-actions button.primary, .modal-actions button.danger');
    if (!main || main.disabled) return;
    e.preventDefault();
    e.stopPropagation(); // nicht noch einmal von den Seiten-Kürzeln darunter
    main.click();
  });
  // Esc: animiert schließen statt sofort; schließt der Browser trotzdem, räumt 'close' auf
  el.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  el.addEventListener('close', finish);
  // Tipp auf den Scrim: Klick auf den Dialog selbst außerhalb seines Rechtecks
  el.addEventListener('click', (e) => {
    if (e.target !== el) return;
    const r = el.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
  });

  openCount += 1;
  unlockScroll = lockScroll();
  document.body.append(el);
  if (typeof el.showModal === 'function') el.showModal();
  else el.setAttribute('open', '');
  // Auch dort, wo showModal() autofocus nicht beachtet
  if (document.activeElement !== title) title.focus({ preventScroll: true });
  return { close };
}

export function confirmDialog(
  text: string,
  o: { title?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean } = {},
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let result = false;
    openModal({
      title: o.title ?? t('settings.areYouSure'),
      body: h('p', null, text),
      actions: [
        { label: o.cancelLabel ?? t('settings.cancel') },
        { label: o.confirmLabel ?? t('settings.ok'), primary: !o.danger, danger: o.danger === true, onClick: () => { result = true; } },
      ],
      onClose: () => resolve(result),
    });
  });
}

/**
 * Ergebnis-Shortcuts der Spielmodi: Enter = Nochmal, Esc = Übersicht (nicht bei offenem Dialog/Sheet, nicht in
 * Eingabefeldern und nicht auf Buttons oder Links – dort löst Enter das Element selbst aus). Gibt die Aufräumfunktion zurück.
 */
export function bindResultKeys(onAgain: () => void, onOverview: () => void): () => void {
  const handler = (e: KeyboardEvent): void => {
    if (isModalOpen() || isSheetOpen() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target;
    if (target instanceof Element && target.closest('input, textarea, select, [contenteditable]')) return;
    if (e.key === 'Enter') {
      if (target instanceof Element && target.closest('a, summary, button')) return;
      e.preventDefault(); onAgain();
    } else if (e.key === 'Escape') { e.preventDefault(); onOverview(); }
  };
  document.addEventListener('keydown', handler);
  return () => document.removeEventListener('keydown', handler);
}
