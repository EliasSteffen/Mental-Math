// v13 Paket E: Erinnerung nach der ersten Runde – Uhrzeit-Vorschlag, Ablauf nach dem Tipp, Texte, Anmeldung.
// Die Regeln, wann die Karte erscheint (reminder-Zeilen), prüft tests/v13-nudge.test.ts (Paket 0).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SUGGEST_FROM, SUGGEST_UNTIL, acceptReminder, clockLabel, enableOutcome, localMinutesOfDay, suggestReminderTime,
  type AcceptDeps, type EnableOutcome,
} from '../src/core/reminder-offer.ts';
import { DEFAULT_REMINDER_PREFS, type ReminderPrefs } from '../src/core/reminders.ts';
import { NO_OFFER, readOffer } from '../src/core/nudge.ts';
import { markNudgeDone } from '../src/features/nudge.ts';
import { nudgeReminder as de } from '../src/i18n/locales/de/nudge-reminder.ts';
import { nudgeReminder as en } from '../src/i18n/locales/en/nudge-reminder.ts';
import { dict as deDict } from '../src/i18n/locales/de/index.ts';
import { dict as enDict } from '../src/i18n/locales/en/index.ts';

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8');
const hm = (h: number, m: number): number => h * 60 + m;

// Gerätespeicher für die Merker (Node hat kein localStorage)
const mem = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
  },
});
beforeEach(() => mem.clear());

/* ---------- Uhrzeit-Vorschlag ---------- */

test('Vorschlag: auf 15 min gerundet, nachts 18:00', () => {
  const cases: Array<[number, number, string]> = [
    [hm(7, 40), hm(7, 45), '7:40 → 7:45 (Bahn)'],
    [hm(7, 37), hm(7, 30), '7:37 → 7:30'],
    [hm(7, 38), hm(7, 45), '7:38 → 7:45'],
    [hm(6, 59), DEFAULT_REMINDER_PREFS.dailyAt, '6:59 → 18:00 (nicht 7:00)'],
    [hm(7, 0), hm(7, 0), '7:00 bleibt'],
    [hm(12, 52), hm(12, 45), 'Mittag'],
    [hm(21, 29), hm(21, 30), '21:29 → 21:30'],
    [hm(21, 30), hm(21, 30), '21:30 bleibt'],
    [hm(21, 31), DEFAULT_REMINDER_PREFS.dailyAt, '21:31 → 18:00 (nicht 21:30)'],
    [hm(23, 59), DEFAULT_REMINDER_PREFS.dailyAt, '23:59 → 18:00'],
    [0, DEFAULT_REMINDER_PREFS.dailyAt, 'Mitternacht → 18:00'],
  ];
  for (const [input, want, label] of cases) assert.equal(suggestReminderTime(input), want, label);
  assert.equal(DEFAULT_REMINDER_PREFS.dailyAt, hm(18, 0));
});

test('Vorschlag: immer im Raster und im Tagesfenster, auch bei kaputter Eingabe', () => {
  for (let m = 0; m < 1440; m++) {
    const s = suggestReminderTime(m);
    assert.equal(s % 15, 0, `${m}`);
    assert.ok(s >= SUGGEST_FROM && s <= SUGGEST_UNTIL, `${m} → ${s}`);
  }
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, -5, 1440, 99_999]) {
    assert.equal(suggestReminderTime(bad), DEFAULT_REMINDER_PREFS.dailyAt, String(bad));
  }
  assert.equal(suggestReminderTime(hm(7, 40) + 0.9), hm(7, 45), 'Sekundenbruchteile zählen nicht');
});

test('Beginn der Runde → lokale Minuten (Zeitzone des Geräts)', () => {
  assert.equal(localMinutesOfDay(new Date(2026, 11, 10, 7, 40, 59).getTime()), hm(7, 40));
  assert.equal(localMinutesOfDay(new Date(2026, 11, 10, 0, 0).getTime()), 0);
  assert.equal(localMinutesOfDay(new Date(2026, 11, 10, 23, 59).getTime()), hm(23, 59));
  assert.ok(Number.isNaN(localMinutesOfDay(Number.NaN)));
  assert.equal(suggestReminderTime(localMinutesOfDay(Number.NaN)), DEFAULT_REMINDER_PREFS.dailyAt, 'ungültiger Beginn → 18:00');
  assert.equal(suggestReminderTime(localMinutesOfDay(new Date(2026, 11, 10, 7, 40).getTime())), hm(7, 45));
});

test('Uhrzeit im Text folgt der UI-Sprache', () => {
  assert.equal(clockLabel(hm(7, 45), 'de-DE'), '7:45');
  assert.equal(clockLabel(hm(18, 0), 'de-DE'), '18:00');
  assert.match(clockLabel(hm(7, 45), 'en-US'), /^7:45\sAM$/u);
  assert.match(clockLabel(hm(18, 0), 'en-US'), /^6:00\sPM$/u);
  assert.equal(clockLabel(Number.NaN, 'de-DE'), '18:00', 'ohne gültige Zeit: Standard');
});

/* ---------- Ablauf nach dem Tipp auf „Erinnere mich“ ---------- */

/** Platzhalter für die Plattform: protokolliert die Aufrufe in Reihenfolge. */
function fakePlatform(result: EnableOutcome | Error, prefs: ReminderPrefs = { ...DEFAULT_REMINDER_PREFS }) {
  const calls: string[] = [];
  let saved: ReminderPrefs | null = null;
  const deps: AcceptDeps = {
    enablePush: async () => {
      calls.push('enablePush');
      if (result instanceof Error) throw result;
      return result;
    },
    getPushPrefs: () => { calls.push('getPushPrefs'); return prefs; },
    setPushPrefs: (p) => { calls.push('setPushPrefs'); saved = p; },
    markDone: () => { calls.push('markDone'); markNudgeDone('reminder'); },
  };
  return { deps, calls, saved: (): ReminderPrefs | null => saved };
}

test('Ablauf: zuerst die Erlaubnis, danach die Uhrzeit (auf der Website speichert setPushPrefs vor dem Abo nichts)', async () => {
  const f = fakePlatform('ok', { ...DEFAULT_REMINDER_PREFS, daily: false, streak: false, days: 0b0011111 });
  assert.equal(await acceptReminder(() => hm(7, 45), f.deps), 'ok');
  assert.deepEqual(f.calls, ['enablePush', 'getPushPrefs', 'setPushPrefs', 'markDone']);
  assert.deepEqual(f.saved(), { ...DEFAULT_REMINDER_PREFS, daily: true, dailyAt: hm(7, 45), streak: false, days: 0b0011111 },
    'tägliche Erinnerung an, übrige Einstellungen bleiben');
  assert.equal(readOffer('reminder').done, true, 'angenommen: nie wieder anbieten');
});

test('Ablauf: die Uhrzeit wird erst nach dem Systemdialog gelesen (Änderung währenddessen zählt)', async () => {
  let dailyAt = hm(7, 45);
  const f = fakePlatform('ok');
  const enable = f.deps.enablePush;
  f.deps.enablePush = async () => { const r = await enable(); dailyAt = hm(20, 0); return r; };
  await acceptReminder(() => dailyAt, f.deps);
  assert.equal(f.saved()?.dailyAt, hm(20, 0));
});

test('Ablauf: abgelehnt → erledigt, keine Einstellungen; Fehler → nur gezählt', async () => {
  const denied = fakePlatform('denied');
  assert.equal(await acceptReminder(() => hm(7, 45), denied.deps), 'denied');
  assert.deepEqual(denied.calls, ['enablePush', 'markDone']);
  assert.equal(readOffer('reminder').done, true);

  for (const r of ['unsupported', 'unavailable', 'error'] as const) {
    mem.clear();
    const f = fakePlatform(r);
    assert.equal(await acceptReminder(() => hm(7, 45), f.deps), r);
    assert.deepEqual(f.calls, ['enablePush'], `${r}: keine Uhrzeit, nicht erledigt`);
    assert.deepEqual(readOffer('reminder'), NO_OFFER, `${r}: später noch einmal`);
  }

  mem.clear();
  const thrown = fakePlatform(new Error('kaputt'));
  assert.equal(await acceptReminder(() => hm(7, 45), thrown.deps), 'error', 'Ausnahme zählt als Fehler');
  assert.equal(readOffer('reminder').done, false);
});

test('Ergebnis → Ansicht und Merker (Tabelle aus dem Plan)', () => {
  assert.deepEqual(enableOutcome('ok'), { view: 'ok', done: true });
  assert.deepEqual(enableOutcome('denied'), { view: 'denied', done: true });
  for (const r of ['unsupported', 'unavailable', 'error'] as const) assert.deepEqual(enableOutcome(r), { view: 'failed', done: false });
});

/* ---------- Texte ---------- */

test('Texte: Karte wie im Plan (de und en)', () => {
  assert.equal(de['reminder.title'], 'Morgen wieder?');
  assert.equal(de['reminder.text'],
    'Ein paar Minuten am Tag reichen. Soll ich dich täglich um {time} erinnern? Wenn du dein Ziel schon geschafft hast, bleibt es still.');
  assert.equal(de['reminder.enable'], 'Erinnere mich');
  assert.equal(de['reminder.otherTime'], 'Andere Uhrzeit');
  assert.equal(de['reminder.noThanks'], 'Nein danke');
  assert.equal(en['reminder.title'], 'Same time tomorrow?');
  assert.equal(en['reminder.text'], 'A few minutes a day is enough. Want a daily reminder at {time}? If you’ve already hit your goal, it stays quiet.');
  assert.equal(en['reminder.enable'], 'Remind me');
  assert.equal(en['reminder.otherTime'], 'Different time');
  assert.equal(en['reminder.noThanks'], 'No thanks');
});

test('Texte: gleiche Schlüssel, Präfix reminder., Platzhalter, typografische Apostrophe', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(de).sort());
  for (const k of Object.keys(de)) assert.ok(k.startsWith('reminder.'), k);
  for (const k of ['reminder.text', 'reminder.okTitle'] as const) {
    assert.match(de[k], /\{time\}/, `de ${k}`);
    assert.match(en[k], /\{time\}/, `en ${k}`);
  }
  for (const [k, v] of Object.entries(en)) assert.doesNotMatch(v, /'/, `en ${k}: ’ statt '`);
  for (const [k, v] of Object.entries(de)) assert.doesNotMatch(v, /"/, `de ${k}: „…“ statt "…"`);
  // Im Namensraum 'nudge' angekommen
  const deNudge = deDict.nudge as Record<string, string>;
  const enNudge = enDict.nudge as Record<string, string>;
  assert.equal(deNudge['reminder.title'], de['reminder.title']);
  assert.equal(enNudge['reminder.title'], en['reminder.title']);
});

test('Texte: ruhig, keine Verlustangst', () => {
  for (const v of [...Object.values(de), ...Object.values(en)]) {
    assert.doesNotMatch(v, /Serie|streak|verlier|lose|!/i, v);
  }
});

/* ---------- Anmeldung und Wege ---------- */

test('Anmeldung in app.ts vor warmNudges, Zeitfeld aus dem Profil, Ziel Profil → Erinnerungen', () => {
  const app = read('../src/app.ts');
  const reg = app.indexOf("\nsafely('nudge-reminder', registerReminderNudge); // v13 E");
  assert.ok(reg > 0, 'Anmeldung einkommentiert');
  assert.ok(reg < app.indexOf("safely('nudges', warmNudges);"), 'vor warmNudges');
  assert.match(read('../src/views/settings-reminders.ts'), /^export function timeControl\(/m);
  const feature = read('../src/features/reminder-nudge.ts');
  assert.match(feature, /REMINDERS_HREF = '#\/profil\/erinnerungen'/);
  assert.match(read('../src/core/profile-sections.ts'), /'erinnerungen'/, 'Bereich existiert'); // v14: Reihenfolge in core
  assert.match(read('../src/views/settings.ts'), /^  erinnerungen: \{/m, 'Bereich hat Inhalt');
  assert.match(read('../src/views/settings.ts'), /href: `#\/profil\/\$\{sec\.id\}`/, 'Bereiche liegen unter #/profil/<id>');
});
