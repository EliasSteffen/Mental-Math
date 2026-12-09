// Punkt für ungelesene Neuigkeiten (v14 Abschluss P2): am Profil-Knopf, am Profil der Seitenleiste und im Profil an
// „Hilfe & Info“ und „Was ist neu?“, bis „Was ist neu?“ geöffnet wurde (features/whats-new.ts → clearNewsDots).
import { t } from '../i18n/index.ts';
import { h } from './dom.ts';

/** Punkt mit Text für Screenreader (in Zeilen ohne eigenes aria-label). */
export function newsDot(): HTMLElement {
  return h('span', { class: 'news-dot' }, h('span', { class: 'sr-only' }, t('common.newsUnread')));
}

/** Punkt an ein Element mit aria-label hängen; das Label nennt die Neuigkeit, `data-label-read` merkt das Label ohne. */
export function addNewsDot(el: HTMLElement, into: HTMLElement = el): void {
  const label = el.getAttribute('aria-label') ?? '';
  el.dataset['labelRead'] = label;
  el.setAttribute('aria-label', t('common.newsLabel', { label }));
  into.append(h('span', { class: 'news-dot', 'aria-hidden': 'true' }));
}

/** Nach dem Lesen: alle Punkte weg, Labels wieder ohne Hinweis. */
export function clearNewsDots(root: ParentNode = document): void {
  for (const dot of root.querySelectorAll('.news-dot')) dot.remove();
  for (const el of root.querySelectorAll<HTMLElement>('[data-label-read]')) {
    el.setAttribute('aria-label', el.dataset['labelRead'] ?? '');
    delete el.dataset['labelRead'];
  }
}
