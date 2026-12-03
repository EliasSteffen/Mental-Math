// Konto im richtigen Moment (v13 K, DOM-frei): welcher Text auf der Konto-Karte unter dem Ergebnis steht.
// Wann die Karte kommt (Runden, Tage, Pausen, Obergrenze), entscheidet core/nudge.ts; hier nur die Wahl des Textes.

/** K1 nach der ungewerteten Daily (die gewertete von heute ist noch frei), K2 nach ≥ 3 Runden an ≥ 2 Tagen. */
export type AccountOffer = 'daily' | 'progress';

/** Textschlüssel der Karte (Namensraum 'nudge', Teil 'account.…') */
export type AccountOfferKey =
  | 'nudge.account.dailyTitle' | 'nudge.account.dailyText'
  | 'nudge.account.progressTitle' | 'nudge.account.progressTextApp' | 'nudge.account.progressTextWeb'
  | 'nudge.account.dailyDoneText' | 'nudge.account.progressDoneText';

export interface AccountOfferTexts {
  title: AccountOfferKey;
  text: AccountOfferKey;
  /** Text der Karte nach der Anmeldung */
  doneText: AccountOfferKey;
}

/** K1 nur nach der ungewerteten Daily (gewertete Runden bekommen ohnehin keinen Hinweis), sonst K2. */
export function accountOffer(mode: string): AccountOffer {
  return mode === 'daily' ? 'daily' : 'progress';
}

/** Texte je Moment; K2 nennt in der App Face ID, auf der Website den Passkey. */
export function accountOfferTexts(offer: AccountOffer, native: boolean): AccountOfferTexts {
  if (offer === 'daily') {
    return { title: 'nudge.account.dailyTitle', text: 'nudge.account.dailyText', doneText: 'nudge.account.dailyDoneText' };
  }
  return {
    title: 'nudge.account.progressTitle',
    text: native ? 'nudge.account.progressTextApp' : 'nudge.account.progressTextWeb',
    doneText: 'nudge.account.progressDoneText',
  };
}
