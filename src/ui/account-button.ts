// Tab „Profil“ (v16, docs/PLAN-v16-gehirn-workout.md §1): Profil ist ein normaler Tab der Leiste (index.html,
// a[data-tab="profile"]). Bis v15 stand hier der runde Profil-Knopf mit Liga-Emblem oben rechts und der Eintrag unten in
// der Seitenleiste; beides entfällt. Geblieben ist der Punkt für ungelesene Neuigkeiten (v14) am Tab.
import { newsPending } from '../features/news.ts'; // v14 Abschluss P2
import { newsDot } from './news-dot.ts';

/** Punkt am Tab „Profil“, solange „Was ist neu?“ ungelesen ist (idempotent; clearNewsDots nimmt ihn weg). */
export function paintProfileTab(): void {
  const pill = document.querySelector<HTMLElement>('nav.tabbar a[data-tab="profile"] .tab-pill');
  if (!pill || pill.querySelector('.news-dot') || !newsPending()) return;
  pill.append(newsDot()); // mit Text für Screenreader: „Profil, Neuigkeiten ungelesen“
}
