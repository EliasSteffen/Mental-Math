// Spielstart der Spielmodi (Kettenrechnen, Parallel): ein Blick, ein Tipp. Eine Karte zeigt die aktuelle Einstellung
// und den Bestwert; im Dock „Anpassen“ (Sheet mit den Segmenten, die Wahl wird gemerkt) und groß „Start“.
// Wer nichts ändern will, ist mit einem Tipp im Spiel.
import type { IconName } from '../ui/kit.ts';
import { app, h, appendChildren, type Child } from '../ui/dom.ts';
import { button, focusHead, icon } from '../ui/kit.ts';
import { openSheet } from '../ui/sheet.ts';
import { playDock } from './play-ui.ts';
import { t } from '../i18n/index.ts';

export interface PlayLaunchOptions {
  title: string;
  /** Kurztitel im Kopf unter 360 px */
  shortTitle?: string;
  icon: IconName;
  /** Aktuelle Einstellung in einer Zeile, z. B. „Level 2 · 1,2 s pro Schritt“ */
  summary: () => string;
  /** Zweite Zeile (z. B. „Start mit 3 Ketten – passt sich an“) */
  detail?: () => string | null;
  /** Bestwert oder „noch keiner“ */
  record: () => string;
  intro: string;
  /** Inhalt des Anpassen-Sheets (Segmente); wird bei jedem Öffnen neu gebaut */
  customize: () => Child[];
  onStart: () => void;
}

/** Zeichnet den Spielstart in #app. */
export function renderPlayLaunch(o: PlayLaunchOptions): void {
  const summary = h('p', { class: 'pl-summary num' });
  const detail = h('p', { class: 'pl-detail' });
  const record = h('span', null);
  const paint = (): void => {
    summary.textContent = o.summary();
    const d = o.detail?.() ?? null;
    detail.textContent = d ?? '';
    detail.hidden = d === null;
    record.textContent = o.record();
  };
  paint();

  const start = button({ label: t('common.start'), kind: 'primary', icon: 'play', full: true, onClick: o.onStart });
  const customize = button({
    label: t('common.customize'), icon: 'gear',
    onClick: () => {
      openSheet({ title: t('common.customize'), children: o.customize(), onClose: paint });
    },
  });

  app.replaceChildren();
  appendChildren(app, [
    focusHead({ title: o.title, shortTitle: o.shortTitle }),
    h('div', { class: 'stage is-start pl-stage' },
      h('section', { class: 'card hero pl-hero', 'aria-label': o.title },
        h('span', { class: 'pl-icon' }, icon(o.icon, 28)),
        h('div', { class: 'pl-body' }, summary, detail),
        h('p', { class: 'pl-record' }, icon('trophy', 18), record)),
      h('p', { class: 'play-intro' }, o.intro)),
    playDock(h('div', { class: 'play-dock-row is-launch' }, customize, start)),
  ]);
}
