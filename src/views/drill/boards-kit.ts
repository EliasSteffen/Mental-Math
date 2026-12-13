// Denkspiele · gemeinsame Bausteine der Spielfelder (v16 B2, seit v17 eigene Datei): Schnittstelle zwischen Runner
// (play.ts) und Spielfeld (DrillCtx, DrillBoard), Zusatzwerte fürs Ergebnis und die Zahl-Eingabe mit Tastenfeld.
// Die Spielfelder stehen je Gruppe in boards-*.ts und werden in boards.ts registriert.
import type { LangCode } from '../../types.ts';
import type { DrillSpec } from '../../core/drill.ts';
import type { Rng } from '../../core/drill/util.ts';
import { parseAnswer } from '../../core/numbers.ts';
import { getSettings } from '../../data/storage.ts';
import { h } from '../../ui/dom.ts';
import { button } from '../../ui/kit.ts';
import { numpad, useKeypad, type NumpadKeys } from '../../ui/keypad.ts';
import { t } from '../../i18n/index.ts';

export interface DrillCtx {
  spec: DrillSpec;
  rng: Rng;
  lang: LangCode;
  /** Eingaben annehmen? (läuft, keine Pause, keine Rückmeldung gerade) */
  active(): boolean;
  /** Antwort werten; reveal = richtige Lösung als Text (bei falsch angezeigt) */
  answer(ok: boolean, reveal?: string): void;
  /** Überspringen: zählt nicht, zeigt die Lösung, dann die nächste Aufgabe */
  skip?(reveal: string): void;
  /** Runde vorbei (nur selbst getaktete Spiele) */
  finish(): void;
  /** Text für Screenreader */
  say(text: string): void;
  later(fn: () => void, ms: number): void;
  /** v17: Anzeige oben rechts selbst setzen (Spannen-Spiele: aktuelle Länge statt Richtige) */
  setScore(text: string, aria: string): void;
  /** v17: Rundenzeit abgelaufen? (Spannen-Spiele beenden dann nach dem laufenden Versuch) */
  timeIsUp(): boolean;
}

/** Zusatzwerte fürs Ergebnis (Los/Stopp: Fehlerarten und Reaktionszeit). */
export interface DrillDetail {
  misses?: number;
  falseAlarms?: number;
  /** Mittlere Reaktionszeit der Treffer (ms) */
  rtMs?: number;
  /** v17 Spannen-Spiele: längste geschaffte Länge dieser Runde (0 = keine) */
  best?: number;
}

export interface DrillBoard {
  stage: HTMLElement;
  dock: HTMLElement;
  /** Nächste Aufgabe zeigen (auch die erste) */
  next(): void;
  /** Taste behandeln; true = verbraucht */
  key?(e: KeyboardEvent): boolean;
  pause?(): void;
  resume?(): void;
  stop?(): void;
  /** Eigene Rundendauer (Los/Stopp) statt 60 s */
  durationMs?: number;
  /** Meldet Durchgänge und Ende selbst; keine Pause zwischen den Aufgaben */
  selfPaced?: boolean;
  /**
   * v17 Spannen-Spiele: Die Uhr beendet die Runde nicht selbst. Ist die Zeit um, ruft der Runner timeUp() auf; das
   * Spielfeld spielt den laufenden Versuch zu Ende und ruft dann ctx.finish(). Setzt selfPaced voraus.
   */
  softEnd?: boolean;
  timeUp?(): void;
  detail?(): DrillDetail;
}

export const fmt = (n: number): string => (n < 0 ? `−${Math.abs(n)}` : String(n));

/* ---------- Zahl eintippen (Zahlenfolgen, Waage, v17 Kette, Schätzen) ---------- */

export interface NumberEntryOptions {
  /** Gilt die Eingabe als richtig? Standard: genau gleich (Schätzen: innerhalb der Toleranz) */
  accepts?: (given: number, answer: number) => boolean;
  /** Richtige Zahl schon beim Tippen werten (Standard: ja) */
  live?: boolean;
  /** „Weiter“ zum Überspringen anbieten (Standard: ja) */
  skip?: boolean;
  /** Lösung als Text für „Richtig: …“ (Standard: die Zahl) */
  reveal?: (answer: number) => string;
  /** v19: Tasten des Tastenfelds nach der Art der Antwort (Standard: ganze Zahlen ≥ 0, ui/keypad.ts) */
  keys?: NumpadKeys;
}

export interface NumberEntry {
  field: HTMLElement;
  dock: HTMLElement;
  /** Neue Aufgabe: Feld leeren, richtige Antwort merken */
  reset(answer: number): void;
  focus(): void;
}

/**
 * Antwortfeld mit Tastenfeld (Touch bzw. Einstellung „an“) oder Prüfen-Knopf; dazu „Weiter“ zum Überspringen.
 * Stimmt die getippte Zahl, zählt sie sofort (wie im Sprint); Prüfen bzw. Enter wertet eine falsche Zahl als Fehler.
 */
export function numberEntry(ctx: DrillCtx, opts: NumberEntryOptions = {}): NumberEntry {
  const s = getSettings();
  const kp = useKeypad(s.keypad);
  let answer = 0;
  const input = h('input', {
    type: 'text', class: 'train-input num', inputmode: kp ? 'none' : (opts.keys ?? 'whole') === 'whole' ? 'numeric' : 'decimal', autocomplete: 'off', enterkeyhint: 'done',
    'aria-label': t('common.answer'), spellcheck: 'false', autocapitalize: 'off', placeholder: ' ',
  });
  const field = h('div', { class: `train-field num drill-field${kp ? ' is-kp' : ''}` }, input, h('span', { class: 'train-caret', 'aria-hidden': 'true' }));
  const accepts = opts.accepts ?? ((given: number, a: number): boolean => given === a);
  const reveal = opts.reveal ?? fmt;
  const submit = (): void => {
    if (!ctx.active() || input.value.trim() === '') return;
    const v = parseAnswer(input.value);
    if (v === null) return;
    ctx.answer(accepts(v, answer), reveal(answer));
  };
  input.addEventListener('input', () => {
    if (opts.live === false || !ctx.active() || input.value.trim() === '') return;
    const v = parseAnswer(input.value);
    if (v !== null && accepts(v, answer)) ctx.answer(true);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
  });
  const skip = opts.skip === false ? null : button({ label: t('drill.skip'), kind: 'quiet', onClick: () => ctx.skip?.(reveal(answer)) });
  const top = h('div', { class: 'play-dock-top' }, skip);
  let dockEl: HTMLElement;
  if (kp) {
    dockEl = h('div', { class: 'drill-entry' }, top, numpad({ input, onSubmit: submit, layout: s.numpadLayout, keys: opts.keys ?? 'whole' }).el);
  } else {
    const check = button({ label: t('common.check'), kind: 'primary', full: true, onClick: submit });
    const sync = (): void => { check.disabled = input.value.trim() === ''; };
    input.addEventListener('input', sync);
    sync();
    dockEl = h('div', { class: 'drill-entry' }, top, check);
  }
  return {
    field, dock: dockEl,
    reset(a) {
      answer = a;
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    },
    focus() { input.focus({ preventScroll: true }); },
  };
}

