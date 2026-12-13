// Bildschirm-Tastenfeld „Ruhiger Fokus“ (Dock in Training, Ketten, Parallel): 4 Spalten,
// 7 8 9 ⌫ / 4 5 6 ± / 1 2 3 [Prüfen, 2 Zeilen] / , 0 000. Nur Ziffern (Zahlen merken): 7 8 9 ⌫ / 4 5 6 [Prüfen,
// 3 Zeilen] / 1 2 3 / [0, 3 Spalten]. Es schreibt in ein echtes <input inputmode="none">, damit Tastatur und
// Screenreader weiter funktionieren.
// v19 (docs/PLAN-v19-aufgaben.md): Ein Tastenfeld zeigt nur Tasten, die die Aufgabe braucht. 'whole' (ganze Zahlen ab 0:
// Zahlenfolgen, Waage, Kette) wie „Nur Ziffern“, aber mit Tausenderpunkten; 'positive' (Schätzen) ohne ±.
import { h, appendChildren } from './dom.ts';
import { icon } from './kit.ts';
import { haptic } from './fx.ts';
import { getLang, t } from '../i18n/index.ts';

export function useKeypad(setting: 'auto' | 'on' | 'off' | string): boolean {
  if (setting === 'on') return true;
  if (setting === 'off') return false;
  try {
    return !!(globalThis.matchMedia && globalThis.matchMedia('(pointer: coarse)').matches);
  } catch {
    return false;
  }
}

/* ---------- Tastenfeld „Ruhiger Fokus“ ---------- */

export interface NumpadOptions {
  input: HTMLInputElement;
  onSubmit: () => void;
  /** 'calculator' = 7-8-9 oben, 'phone' = 1-2-3 oben */
  layout?: 'calculator' | 'phone';
  /** Beschriftung der Prüfen-Taste (Standard „Prüfen“) */
  submitLabel?: string;
  /**
   * Nur Ziffern (Zahlen merken): ohne Komma, Vorzeichen und „000“, ohne Tausendertrennzeichen; jede Ziffer wird
   * angehängt, führende Nullen bleiben.
   */
  digitsOnly?: boolean;
  /**
   * v19: Welche Zahlen die Aufgabe als Antwort hat. 'full' (Standard): alle Tasten. 'whole': ganze Zahlen ≥ 0 – ohne ±,
   * Komma und „000“, die 0 breit. 'positive': positive Zahlen mit Komma und „000“, ohne ±.
   */
  keys?: NumpadKeys;
}

export type NumpadKeys = 'full' | 'whole' | 'positive';

export interface Numpad {
  el: HTMLElement;
  /** „Prüfen“ – deaktiviert, solange das Eingabefeld leer ist */
  submit: HTMLButtonElement;
}

const MINUS = /^[-−–]\s*/;

/** Dezimal- und Tausendertrennzeichen der aktuellen Sprache (parseAnswer liest beide so). */
function separators(): { dec: string; group: string } {
  return getLang() === 'de' ? { dec: ',', group: '.' } : { dec: '.', group: ',' };
}

/** Zerlegt den Feldinhalt in Vorzeichen und Ziffern (ohne Tausendertrennzeichen). */
function split(value: string): { neg: boolean; body: string } {
  const v = value.trim();
  const neg = MINUS.test(v);
  const { group } = separators();
  return { neg, body: v.replace(MINUS, '').split(group).join('') };
}

/** Ziffern mit Tausendertrennzeichen wie im Artboard („1.200“, „−4.500,5“). */
function compose(neg: boolean, body: string): string {
  const { dec, group } = separators();
  const [int = '', frac] = body.split(dec);
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  return `${neg ? '−' : ''}${grouped}${frac === undefined ? '' : dec + frac}`;
}

export function numpad({ input, onSubmit, layout = 'calculator', submitLabel = t('common.check'), digitsOnly = false, keys = 'full' }: NumpadOptions): Numpad {
  const { dec } = separators();

  /** Feldinhalt ersetzen (null = nichts zu tun) */
  const write = (fn: (value: string) => string | null): void => {
    if (input.disabled) return;
    const next = fn(input.value);
    if (next === null) return;
    haptic('tap');
    input.value = next;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    try { input.scrollLeft = input.scrollWidth; } catch { /* ignorieren */ }
  };
  const edit = (fn: (s: { neg: boolean; body: string }) => { neg: boolean; body: string } | null): void => write((value) => {
    const next = fn(split(value));
    return next ? compose(next.neg, next.body) : null;
  });

  const digit = digitsOnly
    ? (d: string) => write((value) => value + d)
    : (d: string) => edit(({ neg, body }) => ({ neg, body: body === '0' ? d : body + d }));
  const actions = {
    comma: () => edit(({ neg, body }) => (body.includes(dec) ? null : { neg, body: `${body || '0'}${dec}` })),
    zeros: () => edit(({ neg, body }) => (body === '' || body === '0' || body.includes(dec) ? null : { neg, body: body + '000' })),
    back: digitsOnly
      ? () => write((value) => (value === '' ? null : value.slice(0, -1)))
      : () => edit(({ neg, body }) => (body === '' && !neg ? null : body === '' ? { neg: false, body } : { neg, body: body.slice(0, -1) })),
    sign: () => edit(({ neg, body }) => ({ neg: !neg, body })),
  };

  /** Taste behält den Fokus im Eingabefeld (Klick soll ihn nicht stehlen). */
  const key = (label: string | Node, cls: string, run: () => void, aria?: string): HTMLButtonElement => h('button', {
    type: 'button', class: `numpad-key press ${cls}`.trim(), 'aria-label': aria ?? null,
    onpointerdown: (e: Event) => e.preventDefault(),
    onmousedown: (e: Event) => e.preventDefault(),
    onclick: run,
  }, label);
  const d = (n: string): HTMLButtonElement => {
    const el = key(n, 'num', () => digit(n));
    el.dataset['key'] = n; // Ziel für den Rundgang
    return el;
  };

  const submit = key(submitLabel, 'numpad-check cta', () => onSubmit());
  const sync = (): void => { submit.disabled = input.disabled || input.value.trim() === ''; };
  input.addEventListener('input', sync);
  sync();

  const rows = layout === 'phone'
    ? [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']]
    : [['7', '8', '9'], ['4', '5', '6'], ['1', '2', '3']];
  const wideZero = digitsOnly || keys === 'whole';
  const noSign = wideZero || keys === 'positive';
  const grid = h('div', { class: `numpad${wideZero ? ' is-digits' : ''}${noSign ? ' is-nosign' : ''}`, role: 'group', 'aria-label': t('common.keypad') });
  const back = key(icon('backspace', 24), 'is-aux', actions.back, t('common.keyDelete'));
  if (noSign) {
    // Ohne ±: Prüfen über drei Zeilen; unten die breite 0 (ganze Zahlen) bzw. Komma, 0 und „000“
    const zero = d('0');
    if (wideZero) zero.classList.add('is-wide');
    const bottom = wideZero ? [zero] : [key(dec, 'num', actions.comma, t('common.keyComma')), zero, key('000', 'num is-zeros', actions.zeros, t('common.keyZeros'))];
    appendChildren(grid, [...rows[0]!.map(d), back, ...rows[1]!.map(d), submit, ...rows[2]!.map(d), ...bottom]);
    return { el: grid, submit };
  }
  appendChildren(grid, [
    ...rows[0]!.map(d), back,
    ...rows[1]!.map(d), key(icon('plus-minus', 24), 'is-aux', actions.sign, t('common.keySign')),
    ...rows[2]!.map(d), submit,
    key(dec, 'num', actions.comma, t('common.keyComma')), d('0'),
    key('000', 'num is-zeros', actions.zeros, t('common.keyZeros')),
  ]);
  return { el: grid, submit };
}
