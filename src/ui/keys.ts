// Tastatur für die ganze App (Hotfix 2.6.2): gemeinsame Regeln, die nach den Tasten der Seiten greifen.
// Die Seiten behalten ihre eigenen Kürzel (Training, Spiele, Ergebnisse); dieser Hörer sitzt auf window und läuft
// damit nach allen document-Hörern. Was eine Seite schon behandelt hat (preventDefault), fasst er nicht mehr an.
//
// - Ziffern, Minus, Komma, Punkt, Rücktaste gehen im Fokus-Modus ins sichtbare Antwortfeld, auch wenn es keinen
//   Fokus hat. In der iOS-App (auch als iPad-App auf dem Mac) ignoriert WebKit focus() ohne Tipp: Das Feld bekam
//   die Tasten bisher gar nicht. Enter löst dann das Enter des Feldes aus.
// - Enter ohne fokussiertes Bedienelement: die Primäraktion der Seite (Hauptknopf im Dock).
// - Esc auf Unterseiten: zurück (der Zurück-Link der Seite).
// - Alt+1…4 (Mac: Wahl+1…4): die vier Tabs, nicht im Fokus-Modus.
// - Nach jedem Seitenwechsel steht der Fokus auf der Überschrift (sonst bliebe er auf <body>).
import { isModalOpen } from './modal.ts';
import { isSheetOpen } from './sheet.ts';
import { isAnswerKey, isDir, pickInDirection, type Pt } from '../core/keys.ts';

/** Feld, in das man schreibt (Tasten gehören dann dem Feld). */
export function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof Element)) return false;
  if (t instanceof HTMLInputElement) return !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'hidden'].includes(t.type);
  return t.closest('textarea, select, [contenteditable=""], [contenteditable="true"]') !== null;
}

/** Element, das Enter oder Leertaste selbst auslöst. */
export function isActivatable(t: EventTarget | null): boolean {
  return t instanceof Element && t.closest('a, button, summary, select, textarea, input, [role="button"], [contenteditable]') !== null;
}

/** Sichtbar und bedienbar: verbunden, nicht inert, nicht deaktiviert, mit Ausmaß. */
export function isLive(el: Element): boolean {
  if (!el.isConnected || el.closest('[inert]')) return false;
  if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return false;
  return el.getClientRects().length > 0;
}

const ANSWER_SELECTOR = 'input.train-input, input.play-answer, input[data-answer]';

/** Sichtbares, beschreibbares Antwortfeld der laufenden Runde (nur im Fokus-Modus). */
function answerField(): HTMLInputElement | null {
  if (!document.body.classList.contains('is-focus')) return null;
  const app = document.getElementById('app');
  if (!app) return null;
  for (const el of app.querySelectorAll<HTMLInputElement>(ANSWER_SELECTOR)) {
    if (el.type !== 'hidden' && !el.readOnly && isLive(el)) return el;
  }
  return null;
}

/** Taste ins Feld schreiben, als hätte man darin getippt (input-Ereignis für Anzeige und Prüfung). */
export function typeInto(input: HTMLInputElement, key: string): void {
  if (key === 'Backspace') input.value = input.value.slice(0, -1);
  else if (input.maxLength < 0 || input.value.length < input.maxLength) input.value += key;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Hauptknopf der Seite (Dock), wenn genau einer bedienbar ist. */
function primaryAction(): HTMLElement | null {
  const app = document.getElementById('app');
  if (!app) return null;
  const live = [...app.querySelectorAll<HTMLElement>('.dock .btn.primary')].filter(isLive);
  return live.length === 1 ? live[0] ?? null : null;
}

function onKey(e: KeyboardEvent): void {
  if (e.defaultPrevented || e.isComposing || isModalOpen() || isSheetOpen()) return;
  const target = e.target;

  // Tabs: Alt+1…4 (e.code, weil Wahl+Ziffer auf dem Mac ein Sonderzeichen liefert)
  if (e.altKey && !e.ctrlKey && !e.metaKey && /^Digit[1-4]$/.test(e.code)) {
    if (document.body.classList.contains('is-focus')) return;
    const tab = document.querySelectorAll<HTMLAnchorElement>('.tabbar a.tab')[Number(e.code.slice(5)) - 1];
    if (tab) { e.preventDefault(); tab.click(); }
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  const field = isTypingTarget(target) ? null : answerField();
  if (field) {
    if (isAnswerKey(e.key)) {
      e.preventDefault();
      field.focus({ preventScroll: true });
      typeInto(field, e.key);
      return;
    }
    if (e.key === 'Enter' && !isActivatable(target)) {
      e.preventDefault();
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      return;
    }
  }

  if (e.key === 'Enter' && !e.repeat && !isActivatable(target)) {
    const btn = primaryAction();
    if (btn) { e.preventDefault(); btn.click(); }
    return;
  }
  if (e.key === 'Escape' && !isTypingTarget(target) && !document.body.classList.contains('is-focus')) {
    const back = document.querySelector<HTMLAnchorElement>('#app a.back-link');
    if (back && isLive(back)) { e.preventDefault(); back.click(); }
  }
}

let installed = false;

/** Einmal beim Start (app.ts). */
export function startKeys(): void {
  if (installed) return;
  installed = true;
  window.addEventListener('keydown', onKey);
}

/**
 * Nach dem Zeichnen einer Seite: Hat die Seite selbst nichts fokussiert, kommt der Fokus auf ihre Überschrift.
 * So beginnt Tab oben auf der neuen Seite, und Screenreader lesen sie vor.
 */
export function focusPageStart(app: HTMLElement): void {
  const active = document.activeElement;
  if (active && active !== document.body && active.isConnected) return;
  const heading = app.querySelector<HTMLElement>('h1');
  if (!heading) return;
  if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
  heading.dataset['routeFocus'] = '';
  heading.focus({ preventScroll: true });
}

const centerOf = (el: Element): Pt => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

/**
 * Pfeiltasten auf einem Spielfeld mit frei liegenden (auch bewegten) Knöpfen: Fokus zum nächsten Knopf in
 * Pfeilrichtung; der erste Druck nimmt den Knopf nächst der Mitte. Enter und Leertaste löst der Knopf selbst aus.
 * Gibt true zurück, wenn die Taste verbraucht ist.
 */
export function moveFocusSpatial(board: HTMLElement, e: KeyboardEvent): boolean {
  if (!isDir(e.key) || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || isModalOpen() || isSheetOpen()) return false;
  const buttons = [...board.querySelectorAll<HTMLButtonElement>('button')].filter(isLive);
  if (buttons.length === 0) return false;
  const active = document.activeElement;
  let next: HTMLButtonElement | undefined;
  if (active instanceof HTMLButtonElement && board.contains(active)) {
    const i = pickInDirection(centerOf(active), buttons.map(centerOf), e.key);
    next = i >= 0 ? buttons[i] : undefined;
    if (!next) return true; // am Rand: bleibt stehen
  } else {
    const c = centerOf(board);
    let bestD = Infinity;
    for (const b of buttons) {
      const p = centerOf(b);
      const d = (p.x - c.x) ** 2 + (p.y - c.y) ** 2;
      if (d < bestD) { bestD = d; next = b; }
    }
  }
  next?.focus({ preventScroll: true });
  return true;
}
