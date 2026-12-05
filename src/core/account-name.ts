// Anzeigename des Kontos (DOM-frei): Grenzen und der Vorschlag beim Anlegen (v13).

export const ACCOUNT_NAME_MIN = 2;
export const ACCOUNT_NAME_MAX = 32;

/** Gültige Länge (nach trim, wie beim Absenden des Formulars). */
export function validAccountName(name: string): boolean {
  const v = name.trim();
  return v.length >= ACCOUNT_NAME_MIN && v.length <= ACCOUNT_NAME_MAX;
}

/** Vorschlag für das Namensfeld: der Name aus „Freund herausfordern“, wenn er als Kontoname taugt, sonst leer. */
export function suggestAccountName(duelName: string): string {
  return validAccountName(duelName) ? duelName.trim() : '';
}
