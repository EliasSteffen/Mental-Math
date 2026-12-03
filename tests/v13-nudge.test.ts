import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCOUNT_MAX, ACCOUNT_PAUSE_MS, DUEL_MAX, DUEL_PAUSE_MS, NO_OFFER, REMINDER_MAX, REMINDER_PAUSE_MS, eligibleNudges, goodRound,
  nudgeKey, nudgedToday, parseOffer, pickNudge, readOffer, recordShown, writeOffer, type NudgeInput, type OfferState,
} from '../src/core/nudge.ts';

// Lokale Zeiten (unabhängig von der Zeitzone der Testmaschine)
const at = (d: number, h = 12, m = 0): number => new Date(2026, 11, d, h, m).getTime();
const NOW = at(10, 18);
const DAY = 86_400_000;

/** Runden an den angegebenen Tagen (Dezember 2026), die letzte ist „diese“ Runde */
const rounds = (...days: number[]): Array<{ ts: number; n: number }> => days.map((d) => ({ ts: at(d, 9), n: 10 }));

const off = (): NudgeInput['reminder'] => ({ available: false, enabled: false, denied: false, state: NO_OFFER });

function input(o: Partial<NudgeInput> & { mode?: string; correct?: number; newBest?: boolean } = {}): NudgeInput {
  return {
    now: o.now ?? NOW,
    round: o.round ?? { mode: o.mode ?? 'all', n: 10, correct: o.correct ?? 6, startedAt: NOW - 120_000, newBest: o.newBest ?? false, ranked: false },
    sessions: o.sessions ?? rounds(10),
    demo: o.demo ?? false,
    reminder: o.reminder ?? off(),
    account: o.account ?? { available: false, state: NO_OFFER },
    duel: o.duel ?? { state: NO_OFFER },
  };
}

const reminderOn = (state: OfferState = NO_OFFER): NudgeInput['reminder'] => ({ available: true, enabled: false, denied: false, state });
const accountOn = (state: OfferState = NO_OFFER): NudgeInput['account'] => ({ available: true, state });

/* ---------- Erinnerung ---------- */

test('Erinnerung: ab der ersten Runde, wenn verfügbar und noch nicht an', () => {
  assert.equal(pickNudge(input({ reminder: reminderOn() })), 'reminder');
  assert.equal(pickNudge(input({ reminder: reminderOn(), sessions: [] })), null, 'keine abgeschlossene Runde');
  assert.equal(pickNudge(input({ reminder: { ...reminderOn(), available: false } })), null, 'kein Push (Server, Safari ohne Installation)');
  assert.equal(pickNudge(input({ reminder: { ...reminderOn(), enabled: true } })), null, 'schon an');
  assert.equal(pickNudge(input({ reminder: { ...reminderOn(), denied: true } })), null, 'Erlaubnis verweigert');
  assert.equal(pickNudge(input({ reminder: reminderOn({ shown: 1, lastAt: 0, done: true }) })), null, 'angenommen oder „Nein danke“');
});

test('Erinnerung: höchstens zweimal, das zweite Mal frühestens nach zwei Tagen', () => {
  const once = (lastAt: number): OfferState => ({ shown: 1, lastAt, done: false });
  assert.equal(pickNudge(input({ reminder: reminderOn(once(NOW - REMINDER_PAUSE_MS + 60_000)) })), null, 'Pause läuft');
  assert.equal(pickNudge(input({ reminder: reminderOn(once(NOW - REMINDER_PAUSE_MS)) })), 'reminder', 'Pause vorbei');
  assert.equal(pickNudge(input({ reminder: reminderOn({ shown: REMINDER_MAX, lastAt: 0, done: false }) })), null, 'genug gefragt');
});

/* ---------- Konto ---------- */

test('Konto: nach ≥ 3 Runden an ≥ 2 Tagen', () => {
  assert.equal(pickNudge(input({ account: accountOn(), sessions: rounds(9, 10, 10) })), 'account');
  assert.equal(pickNudge(input({ account: accountOn(), sessions: rounds(10, 10, 10) })), null, '3 Runden an einem Tag');
  assert.equal(pickNudge(input({ account: accountOn(), sessions: rounds(9, 10) })), null, 'nur 2 Runden');
  assert.equal(pickNudge(input({ account: { ...accountOn(), available: false }, sessions: rounds(8, 9, 10) })), null, 'angemeldet, offline, ohne Passkeys');
});

test('Konto: nach der ungewerteten Daily schon ab der 2. Runde', () => {
  assert.equal(pickNudge(input({ mode: 'daily', account: accountOn(), sessions: rounds(10, 10) })), 'account');
  assert.equal(pickNudge(input({ mode: 'daily', account: accountOn(), sessions: rounds(10) })), null, 'erste Runde überhaupt');
});

test('Konto: höchstens dreimal mit drei Tagen Pause, „erledigt“ beendet', () => {
  const sessions = rounds(1, 2, 10);
  const shown = (lastAt: number, n = 1): OfferState => ({ shown: n, lastAt, done: false });
  assert.equal(pickNudge(input({ account: accountOn(shown(NOW - ACCOUNT_PAUSE_MS + 60_000)), sessions })), null, 'Pause läuft');
  assert.equal(pickNudge(input({ account: accountOn(shown(NOW - ACCOUNT_PAUSE_MS)), sessions })), 'account', 'Pause vorbei');
  assert.equal(pickNudge(input({ account: accountOn(shown(0, ACCOUNT_MAX)), sessions })), null, 'genug gefragt');
  assert.equal(pickNudge(input({ account: accountOn({ shown: 1, lastAt: 0, done: true }), sessions })), null, 'Konto angelegt');
});

/* ---------- Herausfordern ---------- */

test('Herausfordern: nach guten Runden ab der 2. Runde', () => {
  assert.equal(pickNudge(input({ correct: 8, sessions: rounds(9, 10) })), 'duel', '80 %');
  assert.equal(pickNudge(input({ correct: 7, sessions: rounds(9, 10) })), null, '70 %');
  assert.equal(pickNudge(input({ correct: 3, newBest: true, sessions: rounds(9, 10) })), 'duel', 'Bestzeit zählt auch');
  assert.equal(pickNudge(input({ correct: 10, sessions: rounds(10) })), null, 'erste Runde');
  for (const mode of ['duel', 'retry', 'review', 'warmup', 'placement']) {
    assert.equal(pickNudge(input({ mode, correct: 10, sessions: rounds(9, 10) })), null, mode);
  }
  assert.equal(pickNudge(input({ mode: 'daily', correct: 13, sessions: rounds(9, 10) })), 'duel', 'ungewertete Daily');
});

test('Herausfordern: zwei Tage Pause, höchstens viermal in Folge ohne Teilen', () => {
  const sessions = rounds(9, 10);
  const shown = (lastAt: number, n = 1): NudgeInput['duel'] => ({ state: { shown: n, lastAt, done: false } });
  assert.equal(pickNudge(input({ correct: 9, sessions, duel: shown(NOW - DUEL_PAUSE_MS + 60_000) })), null, 'Pause läuft');
  assert.equal(pickNudge(input({ correct: 9, sessions, duel: shown(NOW - DUEL_PAUSE_MS) })), 'duel', 'Pause vorbei');
  assert.equal(pickNudge(input({ correct: 9, sessions, duel: shown(0, DUEL_MAX) })), null, 'viermal ignoriert');
});

test('gute Runde', () => {
  assert.equal(goodRound({ n: 5, correct: 4, newBest: false }), true);
  assert.equal(goodRound({ n: 5, correct: 3, newBest: false }), false);
  assert.equal(goodRound({ n: 0, correct: 0, newBest: false }), false);
  assert.equal(goodRound({ n: 0, correct: 0, newBest: true }), true);
});

/* ---------- Gemeinsame Regeln ---------- */

test('Vorrang: Erinnerung vor Konto vor Herausfordern', () => {
  const all = input({ mode: 'daily', correct: 10, sessions: rounds(8, 9, 10), reminder: reminderOn(), account: accountOn() });
  assert.deepEqual(eligibleNudges(all), ['reminder', 'account', 'duel']);
  assert.equal(pickNudge(all), 'reminder');
  assert.equal(pickNudge({ ...all, reminder: { ...all.reminder, enabled: true } }), 'account');
  assert.equal(pickNudge({ ...all, reminder: off(), account: { available: false, state: NO_OFFER } }), 'duel');
});

test('Höchstens ein Hinweis am Tag, gleich welcher Art', () => {
  const sessions = rounds(8, 9, 10);
  const earlierToday: OfferState = { shown: 1, lastAt: at(10, 8), done: false };
  assert.equal(pickNudge(input({ correct: 10, sessions, account: accountOn(), duel: { state: earlierToday } })), null);
  assert.equal(pickNudge(input({ correct: 10, sessions, account: accountOn({ ...earlierToday, done: true }) })), null, 'auch wenn erledigt');
  // Mitternacht trennt: gestern 23:59 gezeigt, heute 00:01 wieder erlaubt (Pausen der Art gelten weiter)
  const lateYesterday: OfferState = { shown: 1, lastAt: at(9, 23, 59), done: false };
  assert.equal(nudgedToday(at(10, 0, 1), [lateYesterday]), false);
  assert.equal(nudgedToday(at(9, 23, 59), [lateYesterday]), true);
  assert.equal(pickNudge(input({ now: at(10, 0, 1), reminder: reminderOn(), duel: { state: lateYesterday } })), 'reminder');
});

test('Nie im Rundgang, nach gewerteten Runden oder ohne Aufgaben', () => {
  const ok = input({ reminder: reminderOn() });
  assert.equal(pickNudge(ok), 'reminder');
  assert.equal(pickNudge({ ...ok, demo: true }), null);
  assert.equal(pickNudge({ ...ok, round: { ...ok.round, ranked: true } }), null);
  assert.equal(pickNudge({ ...ok, round: { ...ok.round, n: 0, correct: 0 } }), null);
});

test('Runden ohne Aufgaben oder mit kaputtem Zeitpunkt zählen nicht', () => {
  const sessions = [{ ts: at(8), n: 0 }, { ts: Number.NaN, n: 10 }, { ts: at(10), n: 10 }];
  assert.equal(pickNudge(input({ correct: 10, sessions })), null, 'nur eine echte Runde');
});

/* ---------- Merker ---------- */

test('Merker: zeigen zählt hoch, robust lesen und schreiben', () => {
  assert.deepEqual(recordShown(NO_OFFER, NOW), { shown: 1, lastAt: NOW, done: false });
  assert.deepEqual(parseOffer(null), NO_OFFER);
  assert.deepEqual(parseOffer('kaputt'), NO_OFFER);
  assert.deepEqual(parseOffer('[1,2]'), NO_OFFER);
  assert.deepEqual(parseOffer('{"shown":-3,"lastAt":"x","done":"ja"}'), NO_OFFER);
  assert.deepEqual(parseOffer('{"shown":2.7,"lastAt":5,"done":true}'), { shown: 2, lastAt: 5, done: true });

  const mem = new Map<string, string>();
  const s = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
  writeOffer('account', { shown: 1, lastAt: NOW, done: false }, s);
  assert.equal(mem.has(nudgeKey('account')), true);
  assert.deepEqual(readOffer('account', s), { shown: 1, lastAt: NOW, done: false });
  assert.deepEqual(readOffer('duel', s), NO_OFFER, 'getrennt je Art');
  assert.deepEqual(readOffer('reminder', null), NO_OFFER, 'ohne Speicher');
  const broken = { getItem: () => { throw new Error('gesperrt'); }, setItem: () => { throw new Error('voll'); } };
  assert.deepEqual(readOffer('reminder', broken), NO_OFFER);
  assert.doesNotThrow(() => writeOffer('reminder', NO_OFFER, broken));
});

test('Pausen sind in Tagen bemessen', () => {
  assert.equal(REMINDER_PAUSE_MS, 2 * DAY);
  assert.equal(ACCOUNT_PAUSE_MS, 3 * DAY);
  assert.equal(DUEL_PAUSE_MS, 2 * DAY);
});
