// Ladebildschirm beim Öffnen (docs/PLAN-ladebildschirm.md §4). Das Markup steht statisch in index.html (#launch, sichtbar
// ab dem ersten Bild, Logo und Name blendet das CSS nach 400 ms ein: css/views/launch.css). Hier nur die Zustände:
// Laden mit Fortschritt, „Überspringen“, Neustart, Frage nach dem App Store, Ausblenden. Ablauf: features/launch.ts.
import { appendChildren, h, type Child } from './dom.ts';
import { t } from '../i18n/index.ts';
import { progressPercent } from '../core/launch-check.ts';

/** Unter dem Ladebildschirm: solange er steht, nicht bedienbar (Tastatur, Screenreader). */
const BELOW = '#app, nav.tabbar, #cta';
const FADE_MS = 150;

export interface LaunchScreen {
  /** Sichtbar machen; over: über der laufenden App einblenden (Rückkehr), Logo sofort */
  show(over: boolean): void;
  loading(version: string | null): void;
  progress(done: number, total: number): void;
  offerSkip(onSkip: () => void): void;
  applying(): void;
  /** Neue Version im App Store: true = „Aktualisieren“, false = „Später“ */
  askStore(version: string): Promise<boolean>;
  /** Ausblenden; instant: ohne Überblendung (Screenshot-Tests, Store-Video) */
  hide(instant?: boolean): void;
}

/** Statisches Markup aus index.html; fehlt es (z. B. eine ältere index.html), wird es hier gebaut. */
function elements(): { root: HTMLElement; panel: HTMLElement } {
  let root = document.getElementById('launch');
  if (!root) {
    root = h('div', { id: 'launch', class: 'launch', hidden: true },
      h('div', { class: 'launch-brand', 'aria-hidden': 'true' },
        h('img', { class: 'launch-logo', src: 'favicon.svg', alt: '', width: 72, height: 72 }),
        h('span', { class: 'launch-name' }, 'Calchead')));
    document.body.append(root);
  }
  let panel = root.querySelector<HTMLElement>('.launch-panel');
  if (!panel) {
    panel = h('div', { class: 'launch-panel', role: 'status', 'aria-live': 'polite' });
    root.append(panel);
  }
  return { root, panel };
}

function setInert(on: boolean): void {
  for (const el of document.querySelectorAll<HTMLElement>(BELOW)) el.inert = on;
}

function button(label: string, cls: string, onClick: () => void): HTMLButtonElement {
  return h('button', { type: 'button', class: `btn ${cls} press`, onclick: onClick }, h('span', { class: 'btn-label' }, label));
}

function create(): LaunchScreen {
  const { root, panel } = elements();
  const html = document.documentElement;
  let fill: HTMLElement | null = null;
  let bar: HTMLElement | null = null;
  let count: HTMLElement | null = null;
  let skipSlot: HTMLElement | null = null;
  let leaving: ReturnType<typeof setTimeout> | undefined;

  /** Lädt, startet neu oder fragt: Logo sofort, und der Start-Wächter (boot-guard.js) wartet. */
  const busy = (): void => {
    html.dataset['launch'] = 'update';
    root.classList.add('is-busy');
  };
  const fillPanel = (...children: Child[]): void => {
    panel.replaceChildren();
    appendChildren(panel, children);
  };

  return {
    show(over) {
      clearTimeout(leaving);
      root.classList.remove('is-leaving');
      root.classList.toggle('is-over', over);
      root.hidden = false;
      setInert(true);
    },
    loading(version) {
      busy();
      const title = version ? t('common.launchLoadingVersion', { version }) : t('common.launchLoading');
      fill = h('span', { class: 'launch-progress-fill' });
      bar = h('span', {
        class: 'launch-progress', role: 'progressbar', 'aria-label': title,
        'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0',
      }, fill);
      count = h('span', { class: 'launch-count num', 'aria-hidden': 'true' }, '0 %');
      skipSlot = h('div', { class: 'launch-skip' });
      fillPanel(
        h('p', { class: 'launch-title' }, title),
        h('p', { class: 'launch-sub' }, t('common.launchLoadingSub')),
        h('div', { class: 'launch-progress-row' }, bar, count),
        skipSlot,
      );
    },
    progress(done, total) {
      const p = progressPercent(done, total);
      fill?.style.setProperty('--progress', String(p / 100));
      bar?.setAttribute('aria-valuenow', String(p));
      if (count) count.textContent = `${p} %`;
    },
    offerSkip(onSkip) {
      skipSlot?.replaceChildren(
        button(t('common.launchSkip'), 'quiet launch-skip-btn', onSkip),
        h('p', { class: 'launch-sub' }, t('common.launchSkipSub')),
      );
    },
    applying() {
      busy();
      fill = bar = count = skipSlot = null;
      fillPanel(h('p', { class: 'launch-title' }, t('common.launchApplying')));
    },
    askStore(version) {
      busy();
      return new Promise<boolean>((resolve) => {
        const answer = (yes: boolean): void => {
          panel.replaceChildren();
          resolve(yes);
        };
        const update = button(t('common.launchStoreUpdate'), 'primary is-full', () => { answer(true); });
        fillPanel(
          h('p', { class: 'launch-title' }, t('common.launchStoreTitle')),
          h('p', { class: 'launch-sub' }, t('common.launchStoreText', { version })),
          h('div', { class: 'launch-actions' }, update, button(t('common.launchStoreLater'), 'outline is-full', () => { answer(false); })),
        );
        update.focus();
      });
    },
    hide(instant = false) {
      setInert(false);
      delete html.dataset['launch'];
      root.classList.remove('is-busy');
      if (root.hidden) return;
      const done = (): void => {
        root.hidden = true;
        root.classList.remove('is-leaving', 'is-over');
        panel.replaceChildren();
        fill = bar = count = skipSlot = null;
      };
      if (instant || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { done(); return; }
      root.classList.add('is-leaving');
      leaving = setTimeout(done, FADE_MS);
    },
  };
}

let screen: LaunchScreen | null = null;

/** Der eine Ladebildschirm der Seite. */
export function launchScreen(): LaunchScreen {
  screen ??= create();
  return screen;
}
