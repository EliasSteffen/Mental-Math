// Konto im richtigen Moment (v13 K): Konto-Karte unter dem Ergebnis. K1 nach der ungewerteten Daily (die gewertete von
// heute ist noch frei), sonst K2 (Fortschritt mitnehmen). Wann die Karte kommt, entscheidet core/nudge.ts; hier stehen
// Text, Sheet und was nach der Anmeldung passiert. Das Sheet geht über dem Ergebnis auf – kein Routenwechsel.
import { accountOffer, accountOfferTexts } from '../core/account-offer.ts';
import { DAILY_RANKED_COUNT, challengeDay, dailyId } from '../core/challenge.ts';
import { readOffer } from '../core/nudge.ts';
import { t } from '../i18n/index.ts';
import { isNative } from '../platform/index.ts';
import { go } from '../router.ts';
import { nudgeCard, type NudgeCard } from '../ui/nudge.ts';
import { toast } from '../ui/toast.ts';
import { openAccountSheet } from '../views/account-sheet.ts';
import { getAccountState, onAccountChange } from './account.ts';
import { cachedResult } from './challenge.ts';
import { markNudgeDone, registerNudge, type NudgeRound } from './nudge.ts';

/** Toast mit Aktion bleibt etwas länger als üblich (wie der Hinweis auf „Erfolge“) */
const RANKED_TOAST_MS = 9000;

/** Angemeldet (hier oder anderswo): den Konto-Hinweis nie wieder anbieten. */
function accountDone(): void {
  if (!readOffer('account').done) markNudgeDone('account');
}

/** Fokus ging mit Sheet und Dialog verloren (deren Auslöser gibt es nicht mehr): auf den Titel der Karte. */
function keepFocus(card: NudgeCard): void {
  const active = document.activeElement;
  if ((active && active !== document.body) || !card.el.isConnected) return;
  const title = card.el.querySelector<HTMLElement>('.nudge-title');
  if (!title) return;
  title.tabIndex = -1;
  title.focus({ preventScroll: true });
}

function accountCard(round: NudgeRound): NudgeCard | null {
  // Anderswo schon angemeldet: nichts mehr anzubieten
  if (getAccountState().status === 'signed-in') { accountDone(); return null; }
  const offer = accountOffer(round.mode);
  const texts = accountOfferTexts(offer, isNative());
  let settled = false;

  /** Nach Anmeldung bzw. Registrierung (bei Registrierung erst, wenn der Dialog mit dem Wiederherstellungscode zu ist). */
  const onSignedIn = (): void => {
    if (settled) return;
    settled = true;
    accountDone();
    // Die Karte bleibt als ruhige Bestätigung stehen; „Konto erstellt“ und der Code kamen schon aus dem Sheet
    card.settle('check', t('nudge.account.doneTitle'), t(texts.doneText));
    keepFocus(card);
    // K1: weiter zur gewerteten Daily von heute – eigene Aufgaben vom Server, die ungewertete zählte nicht als Versuch.
    // Hat dieses Gerät sie schon gespielt (Anmeldung mit bestehendem Konto), gibt es nichts anzubieten.
    const id = dailyId(challengeDay(Date.now()));
    if (offer !== 'daily' || cachedResult(id)) return;
    toast(t('nudge.account.rankedToast'), {
      durationMs: RANKED_TOAST_MS,
      action: { label: t('nudge.account.playRanked'), onClick: () => go(`#/challenge/${id}`) },
    });
  };

  const card = nudgeCard({
    icon: offer === 'daily' ? 'trophy' : 'sync',
    title: t(texts.title),
    text: t(texts.text, { n: DAILY_RANKED_COUNT }),
    primary: {
      label: t('nudge.account.create'),
      onClick: () => {
        if (getAccountState().status === 'signed-in') { onSignedIn(); return; }
        // Abbruch im Passkey-Dialog oder Sheet ohne Anmeldung geschlossen: die Karte bleibt, ein neuer Versuch geht
        openAccountSheet({ reason: offer, onSignedIn });
      },
    },
    // „Später“ zählt nur als gezeigt (Pause und Obergrenze regelt core/nudge.ts), nicht als erledigt
    secondary: { label: t('nudge.account.later'), onClick: () => card.close() },
  });
  return card;
}

/** Beim Start (vor warmNudges): Karte anmelden; eine Anmeldung anderswo erledigt den Hinweis ebenfalls. */
export function registerAccountNudge(): void {
  registerNudge('account', accountCard);
  onAccountChange((s) => { if (s.status === 'signed-in') accountDone(); });
}
