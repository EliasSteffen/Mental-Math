// Hinweis-Karte unter einem Ergebnis (v13): Erinnerung, Konto, Herausfordern. Aufbau wie die Comeback-Karte:
// Kopf mit Icon und Titel, ein Satz, Aktionen. Ruhig: kein Glanz, kein Schließen-Kreuz – „Später“ ist die zweite Aktion.
import { h } from './dom.ts';
import { button, icon, type IconName } from './kit.ts';

export interface NudgeCardOptions {
  icon: IconName;
  title: string;
  text: string;
  /** Aktion der Karte; bekommt den Button, um ihn während der Arbeit zu sperren */
  primary: { label: string; icon?: IconName; onClick: (btn: HTMLButtonElement) => void };
  /** Leise zweite Aktion („Später“, „Nein danke“) */
  secondary?: { label: string; onClick: () => void };
  /** Zusatz unter dem Text (z. B. Zeitfeld der Erinnerung) */
  extra?: HTMLElement | null;
}

export interface NudgeCard {
  el: HTMLElement;
  /** Inhalt ersetzen (Erfolg, Fehler); Screenreader hören den neuen Titel und Text */
  settle(icon: IconName, title: string, text: string, action?: HTMLElement): void;
  /** Kurz ausblenden und entfernen */
  close(): void;
}

/** Ausblenden dauert --dur-exit (200 ms); danach weg, auch ohne animationend (Reduced Motion, versteckter Tab) */
const CLOSE_FALLBACK_MS = 400;

function head(name: IconName, title: string, titleId?: string): HTMLElement {
  return h('div', { class: 'nudge-head' },
    h('span', { class: 'nudge-icon' }, icon(name, 22)),
    h('h2', { class: 'nudge-title', id: titleId }, title));
}

let seq = 0;

export function nudgeCard(o: NudgeCardOptions): NudgeCard {
  const titleId = `nudge-${++seq}`;
  // 'soft': die Haupt-Aktion des Ergebnisses (Nochmal) steht im Dock und bleibt die einzige primäre
  const primary = button({ label: o.primary.label, icon: o.primary.icon, kind: 'soft' });
  primary.addEventListener('click', () => o.primary.onClick(primary));
  const el = h('section', { class: 'card nudge-card', 'aria-labelledby': titleId },
    head(o.icon, o.title, titleId),
    h('p', { class: 'nudge-text' }, o.text),
    o.extra ?? null,
    h('div', { class: 'nudge-actions' },
      primary,
      o.secondary ? button({ label: o.secondary.label, kind: 'quiet', onClick: o.secondary.onClick }) : null));

  let closing = false;
  return {
    el,
    settle(name, title, text, action) {
      if (closing) return;
      // Lag der Fokus in der Karte (der eben getippte Button verschwindet), bleibt er in ihr: auf der neuen Aktion bzw. dem Titel
      const hadFocus = el.contains(document.activeElement);
      el.classList.add('is-settled');
      el.setAttribute('role', 'status');
      const top = head(name, title, titleId);
      el.replaceChildren(top, h('p', { class: 'nudge-text' }, text));
      if (action) el.append(h('div', { class: 'nudge-actions' }, action));
      if (!hadFocus) return;
      const target = action ?? top.querySelector<HTMLElement>('.nudge-title');
      if (target && !action) target.tabIndex = -1;
      target?.focus({ preventScroll: true });
    },
    close() {
      if (closing) return;
      closing = true;
      // Lag der Fokus in der Karte („Später“), nicht ins Leere fallen lassen: im Sheet der Kette auf „Nochmal“,
      // sonst auf die Überschrift des Ergebnisses (tabindex -1 in Training, Mini-Case und Parallel)
      if (el.contains(document.activeElement)) {
        const target = el.closest('.sheet')?.querySelector<HTMLElement>('.btn.primary')
          ?? document.querySelector<HTMLElement>('h1[tabindex="-1"]');
        target?.focus({ preventScroll: true });
      }
      el.classList.add('is-closing');
      const done = (): void => el.remove();
      el.addEventListener('animationend', done, { once: true });
      setTimeout(done, CLOSE_FALLBACK_MS);
    },
  };
}
