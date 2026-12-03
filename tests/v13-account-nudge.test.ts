// v13 Paket K: Konto im richtigen Moment – Wahl des Textes (K1 nach der ungewerteten Daily, sonst K2), App- vs. Web-Text,
// die Texte selbst und der Weg durch die Regeln aus core/nudge.ts (Moment, „Später“ mit Pause).
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { accountOffer, accountOfferTexts, type AccountOfferKey } from '../src/core/account-offer.ts';
import { DAILY_RANKED_COUNT } from '../src/core/challenge.ts';
import { ACCOUNT_PAUSE_MS, NO_OFFER, pickNudge, recordShown, type NudgeInput, type OfferState } from '../src/core/nudge.ts';
import { setLang, t } from '../src/i18n/index.ts';
import { nudgeAccount as de } from '../src/i18n/locales/de/nudge-account.ts';
import { nudgeAccount as en } from '../src/i18n/locales/en/nudge-account.ts';

afterEach(() => setLang('de'));

const at = (d: number, h = 12): number => new Date(2026, 11, d, h).getTime();
const NOW = at(10, 18);

function input(mode: string, days: number[], state: OfferState = NO_OFFER, now = NOW): NudgeInput {
  return {
    now,
    round: { mode, n: 10, correct: 6, startedAt: now - 120_000, newBest: false, ranked: false },
    sessions: days.map((d) => ({ ts: at(d, 9), n: 10 })),
    demo: false,
    reminder: { available: false, enabled: false, denied: false, state: NO_OFFER },
    account: { available: true, state },
    duel: { state: NO_OFFER },
  };
}

const allKeys = (native: boolean): AccountOfferKey[] => (['daily', 'progress'] as const)
  .flatMap((o) => Object.values(accountOfferTexts(o, native)));

test('K1 nur nach der ungewerteten Daily, sonst K2', () => {
  assert.equal(accountOffer('daily'), 'daily');
  for (const mode of ['all', 'weak', 'review', 'mult.2x1', 'mult', 'chain', 'case:shop', 'parallel', 'duel', 'retry', 'warmup', 'custom']) {
    assert.equal(accountOffer(mode), 'progress', mode);
  }
});

test('K2 nennt in der App Face ID, auf der Website den Passkey; K1 ist überall gleich', () => {
  assert.deepEqual(accountOfferTexts('daily', true), accountOfferTexts('daily', false));
  assert.equal(accountOfferTexts('progress', true).text, 'nudge.account.progressTextApp');
  assert.equal(accountOfferTexts('progress', false).text, 'nudge.account.progressTextWeb');
  assert.equal(accountOfferTexts('progress', true).title, accountOfferTexts('progress', false).title);
  for (const lang of ['de', 'en'] as const) {
    setLang(lang);
    assert.match(t('nudge.account.progressTextApp'), /Face ID/, lang);
    assert.doesNotMatch(t('nudge.account.progressTextApp'), /passkey/i, `${lang}: App sagt nicht „Passkey“`);
    assert.match(t('nudge.account.progressTextWeb'), /passkey/i, lang);
    assert.doesNotMatch(t('nudge.account.progressTextWeb'), /Face ID|iPhone|iPad/, `${lang}: Website nennt keine Apple-Geräte`);
  }
});

test('alle Schlüssel der Karte gibt es auf Deutsch und Englisch', () => {
  const keys: string[] = [...new Set([...allKeys(true), ...allKeys(false)]),
    'nudge.account.create', 'nudge.account.later', 'nudge.account.doneTitle', 'nudge.account.rankedToast', 'nudge.account.playRanked'];
  for (const key of keys) {
    const local = key.replace(/^nudge\./, '');
    assert.ok(local in de, `de: ${key}`);
    assert.ok(local in en, `en: ${key}`);
    for (const lang of ['de', 'en'] as const) {
      setLang(lang);
      assert.notEqual(t(key as `nudge.${string}`), key, `${lang}: ${key} aufgelöst`);
    }
  }
  assert.deepEqual(Object.keys(en).sort(), Object.keys(de).sort(), 'gleiche Schlüssel');
});

test('Texte wie im Plan: Titel, Aktionen, 15 Aufgaben der gewerteten Daily', () => {
  assert.equal(t('nudge.account.dailyTitle'), 'Heute noch in die Rangliste?');
  assert.equal(t('nudge.account.progressTitle'), 'Nimm deinen Fortschritt mit');
  assert.equal(t('nudge.account.create'), 'Konto anlegen');
  assert.equal(t('nudge.account.later'), 'Später');
  assert.equal(t('nudge.account.playRanked'), 'Gewertete Daily spielen');
  assert.equal(DAILY_RANKED_COUNT, 15);
  assert.match(t('nudge.account.dailyText', { n: DAILY_RANKED_COUNT }), /dieselben 15 Aufgaben/);
  assert.match(t('nudge.account.dailyText', { n: DAILY_RANKED_COUNT }), /noch frei\.$/);
  setLang('en');
  assert.equal(t('nudge.account.dailyTitle'), 'Make today’s Daily count?');
  assert.equal(t('nudge.account.progressTitle'), 'Take your progress with you');
  assert.equal(t('nudge.account.create'), 'Create account');
  assert.equal(t('nudge.account.later'), 'Later');
  assert.match(t('nudge.account.dailyText', { n: DAILY_RANKED_COUNT }), /the same 15 tasks, one attempt each/);
});

test('Typografie: Englisch mit ’, Deutsch ohne gerade Anführungszeichen; keine Verlustangst', () => {
  for (const [k, v] of Object.entries(en)) assert.doesNotMatch(v, /'/, `en ${k}`);
  for (const [k, v] of Object.entries(de)) assert.doesNotMatch(v, /["']/, `de ${k}`);
  for (const v of [...Object.values(de), ...Object.values(en)]) {
    assert.doesNotMatch(v, /verlier|verloren|stirbt|\blose\b|\blost\b|dies\b|!$/i, v);
  }
});

test('Moment K1: Daily ab der 2. Runde; Moment K2: ≥ 3 Runden an ≥ 2 Tagen', () => {
  assert.equal(pickNudge(input('daily', [10, 10])), 'account');
  assert.equal(accountOffer(input('daily', [10, 10]).round.mode), 'daily');
  assert.equal(pickNudge(input('daily', [10])), null, 'erste Runde überhaupt: noch nichts zu sichern');
  assert.equal(pickNudge(input('all', [9, 10, 10])), 'account');
  assert.equal(accountOffer(input('all', [9, 10, 10]).round.mode), 'progress');
  assert.equal(pickNudge(input('all', [10, 10, 10])), null, 'alles an einem Tag');
});

test('„Später“: zählt als gezeigt – am selben und am nächsten Tag keine Konto-Karte, nach drei Tagen wieder', () => {
  const later = recordShown(NO_OFFER, NOW); // resultNudge merkt die Anzeige, „Später“ schließt nur die Karte
  assert.equal(later.done, false);
  assert.equal(pickNudge(input('all', [9, 10, 10], later, NOW + 3_600_000)), null, 'gleicher Tag');
  assert.equal(pickNudge(input('all', [9, 10, 10, 11], later, at(11, 18))), null, 'nächster Tag');
  assert.equal(pickNudge(input('daily', [9, 10, 10, 11], later, at(11, 18))), null, 'nächster Tag, auch nach der Daily');
  assert.equal(pickNudge(input('all', [9, 10, 13], later, NOW + ACCOUNT_PAUSE_MS)), 'account', 'nach der Pause');
  assert.equal(pickNudge(input('all', [9, 10, 13], { ...later, done: true }, NOW + ACCOUNT_PAUSE_MS)), null, 'angemeldet: erledigt');
});

test('app.ts meldet die Konto-Karte vor warmNudges an', () => {
  const src = readFileSync(new URL('../src/app.ts', import.meta.url), 'utf8');
  const reg = src.indexOf("safely('nudge-account', registerAccountNudge)");
  assert.ok(reg > 0, 'angemeldet (nicht auskommentiert)');
  assert.doesNotMatch(src, /\/\/\s*safely\('nudge-account'/);
  assert.ok(reg < src.indexOf("safely('nudges', warmNudges)"), 'vor warmNudges');
});
