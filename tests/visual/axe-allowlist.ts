// Bekannte axe-Befunde (serious/critical) der aktuellen App. Sie lassen die Suite nicht scheitern, werden aber nicht vergessen:
// Jeder Eintrag nennt Regel, Umfang und Grund. Neue Befunde außerhalb dieser Liste scheitern. Nach einer Behebung den Eintrag löschen.
export interface AxeAllowance {
  /** axe-Regel-ID, z. B. 'color-contrast' */
  rule: string;
  /** Teil des CSS-Selektors des betroffenen Elements, z. B. '.is-zeros' */
  target: string;
  /** nur diese Bildschirme (ohne Angabe: alle) */
  screens?: readonly string[];
  /** nur diese Themes (ohne Angabe: alle) */
  themes?: readonly string[];
  /** Warum der Befund (noch) hingenommen wird */
  reason: string;
}

export const AXE_ALLOWLIST: readonly AxeAllowance[] = [
  {
    rule: 'label-content-name-mismatch', target: '.is-zeros', screens: ['training', 'rennen'],
    reason: 'Tastenfeld-Taste „000“ hat aria-label „Drei Nullen“ (common.keyZeros); der sichtbare Text „000“ steckt nicht im zugänglichen Namen (WCAG 2.5.3). Beheben in src/ui/keypad.ts.',
  },
];
