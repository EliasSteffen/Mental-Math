// Kompaktstufen der Tab-Seiten (Heute, Lernen, Fortschritt) und des Ergebnisses nach der nutzbaren Höhe: Klassen
// h-low, h-lower, h-lowest auf <html>; die Views setzen sie unter @media (max-width: 719px) ein.
// Bis 2.7 hingen die Stufen an @media (max-height: …). Das kennt keine Safe Area: In der iOS-App fehlen auf iPhones mit
// Notch oder Dynamic Island oben und unten zusammen 40–54 px, und Heute scrollte (2.6: 3 px auf dem iPhone 14, 8 px auf
// dem iPhone 15, 58 px auf dem 13 mini). Gemessen wird ein unsichtbarer Block (.inset-probe in base.css), der
// env(safe-area-inset-*) als Innenabstand trägt.
import { h } from './dom.ts';

/** Klasse ab dieser nutzbaren Höhe (px) und darunter. Lückenlos: Heute und Fortschritt passen von 620 bis 844 px
 *  (Telefone 375 und 390 px breit, je 1 px gemessen); vorher scrollten sie bei 761–779 und 801–839 px. */
export const HEIGHT_STEPS: ReadonlyArray<readonly [cls: string, max: number]> = [
  ['h-low', 840],
  ['h-lower', 780],
  ['h-lowest', 620],
];

/** Höhe, die ein Browser ohne Safe Area dafür bräuchte: Die kompakte Tab-Seite hat oben ohnehin 44 px Rand
 *  (max(44px, top + 8px)), die Tab-Leiste unten 6 px (max(6px, bottom)). Es fehlt nur, was die Insets darüber hinaus
 *  belegen. iPhone SE: 667 → 667; 13 mini: 812 → 770; 14: 844 → 805; 15: 852 → 801; 16 Pro: 874 → 820. */
export function usableHeight(viewport: number, top: number, bottom: number): number {
  const t = Number.isFinite(top) ? top : 0;
  const b = Number.isFinite(bottom) ? bottom : 0;
  return viewport - Math.max(0, t - 36) - Math.max(0, b - 6);
}

/** Alle Klassen, deren Grenze die nutzbare Höhe nicht überschreitet (h-lower bringt h-low mit). */
export function heightClasses(usable: number): string[] {
  if (!Number.isFinite(usable)) return [];
  return HEIGHT_STEPS.filter(([, max]) => usable <= max).map(([cls]) => cls);
}

/** Safe-Area-Insets oben und unten (px), 0 ohne Notch oder außerhalb der App. */
export function measureInsets(): { top: number; bottom: number } {
  const probe = h('div', { class: 'inset-probe', 'aria-hidden': 'true' });
  (document.body ?? document.documentElement).appendChild(probe);
  try {
    const cs = getComputedStyle(probe);
    return { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
  } finally {
    probe.remove();
  }
}

/** Setzt genau diese Stufen-Klassen auf <html>. */
export function applyHeightClasses(classes: readonly string[], root: HTMLElement = document.documentElement): void {
  for (const [cls] of HEIGHT_STEPS) root.classList.toggle(cls, classes.includes(cls));
}

/** Misst jetzt (vor dem ersten Rendern) und bei jeder Größenänderung (Drehen, Split View). Rückgabe: Abmelden. */
export function watchFitHeight(): () => void {
  let last: string | null = null;
  const update = (): void => {
    let insets = { top: 0, bottom: 0 };
    try { insets = measureInsets(); } catch { /* ohne Messung: wie im Browser */ }
    const classes = heightClasses(usableHeight(window.innerHeight, insets.top, insets.bottom));
    const key = classes.join(' ');
    if (key === last) return;
    last = key;
    applyHeightClasses(classes);
  };
  update();
  window.addEventListener('resize', update);
  return () => { window.removeEventListener('resize', update); };
}
