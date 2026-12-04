// v13 M: Katalog, Routen-Normalisierung, Puffer und Bündel der anonymen Nutzungsstatistik (src/core/nutzung.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CONSENT_VERSION, consentAskStep, usageAllowed,
  checkEvent, createTracker, dayActiveData, isoWeekKey, KEY_BUFFER, KEY_OUT, KEY_PAUSE, MAX_BATCH, MAX_BUFFER, normalizeRoute,
  parseBatch, parseWireEvent, roundData, stripReminderSrc, TAP_IDS, URL_RE, usageDayKey, withReminderSrc,
} from '../src/core/nutzung.ts';
import type { Batch, SendResult, TrackerDeps } from '../src/core/nutzung.ts';
import { composeMessage } from '../src/core/reminder-messages.ts';

function harness(over: Partial<TrackerDeps> = {}) {
  const mem = new Map<string, string>();
  const sent: Batch[] = [];
  let now = Date.parse('2026-12-03T09:41:00+01:00');
  let result: SendResult = 'ok';
  let ids = 0;
  const deps: TrackerDeps = {
    now: () => now,
    load: (k) => mem.get(k) ?? null,
    save: (k, v) => { if (v === null) mem.delete(k); else mem.set(k, v); },
    enabled: () => true,
    context: () => ({ p: 'web', v: '2.5.0', l: 'de' }),
    send: async (b) => { sent.push(structuredClone(b)); return result; },
    newId: () => `batch-id-${String(++ids).padStart(8, '0')}`,
    strict: true,
    ...over,
  };
  return { deps, mem, sent, tick: (ms: number) => { now += ms; }, setResult: (r: SendResult) => { result = r; }, nowMs: () => now };
}

test('Katalog: gültige Ereignisse, unbekannte Namen, Schlüssel und Werte', () => {
  assert.equal(checkEvent('tap', { id: 'home.hero' }), null);
  assert.equal(checkEvent('round', { m: 'mult.2x1', c: 'multiplication', n: 10, acc: 75, src: 'hero' }), null);
  assert.equal(checkEvent('review_ask', {}), null);
  assert.equal(checkEvent('reminder', { a: 'on' }), null);
  assert.match(checkEvent('nope', {}) ?? '', /unbekannt/);
  assert.match(checkEvent('tap', { id: 'home.hero', extra: 1 }) ?? '', /unbekannter Schlüssel/);
  assert.match(checkEvent('tap', { id: 'home.unknown' }) ?? '', /ungültig/);
  assert.match(checkEvent('tap', {}) ?? '', /fehlt/);
  assert.match(checkEvent('round', { m: 'x', c: 'all', n: 10, acc: 60, src: 'hero' }) ?? '', /acc/);
  assert.match(checkEvent('onb', { s: 'welcome ' }) ?? '', /ungültig/);
  assert.match(checkEvent('constructor', {}) ?? '', /unbekannt/);
  assert.match(checkEvent('tap', null) ?? '', /Daten/);
  assert.ok(TAP_IDS.every((id) => /^[a-zA-Z.]+$/.test(id)));
});

test('Routen-Normalisierung: nur Namen, keine IDs, Codes oder Query', () => {
  assert.equal(normalizeRoute('#/'), '/heute');
  assert.equal(normalizeRoute(''), '/heute');
  assert.equal(normalizeRoute('#/lernen'), '/lernen');
  assert.equal(normalizeRoute('#/lernen/pct.of'), '/lernen/detail');
  assert.equal(normalizeRoute('#/lernen/pct.of/schritte'), '/lernen/detail');
  assert.equal(normalizeRoute('#/erfolge/shop'), '/erfolge/shop');
  assert.equal(normalizeRoute('#/erfolge/geheim'), '/erfolge');
  assert.equal(normalizeRoute('#/rennen/ABCDEF123/live'), '/rennen/live');
  assert.equal(normalizeRoute('#/rennen/ABCDEF123'), '/rennen/gruppe');
  assert.equal(normalizeRoute('#/rennen/reihum'), '/rennen/reihum');
  assert.equal(normalizeRoute('#/rennen'), '/rennen');
  assert.equal(normalizeRoute('#/train/mult.2x1?n=5'), '/train');
  assert.equal(normalizeRoute('#/challenge/2026-12-03'), '/challenge');
  assert.equal(normalizeRoute('#/duell?d=abcdef'), '/duell');
  assert.equal(normalizeRoute('#/rangliste?group=ABCD'), '/rangliste');
  assert.equal(normalizeRoute('#/wettbewerbe?join=ABCD'), '/wettbewerbe');
  assert.equal(normalizeRoute('#/analyse'), '/fortschritt');
  assert.equal(normalizeRoute('#/constructor'), '/heute');
  assert.equal(normalizeRoute('#/profil/Hallo Welt'), '/profil');
  assert.equal(normalizeRoute('#/profil/darstellung'), '/profil/darstellung');
  for (const h of ['#/rennen/Secret/live', '#/lernen/x', '#/train/a?b=c', '#/profil/zzz']) assert.match(normalizeRoute(h), URL_RE);
});

test('Puffer: Kappung auf 200, die ältesten fallen weg', () => {
  const x = harness();
  const tr = createTracker(x.deps);
  for (let i = 0; i < MAX_BUFFER + 25; i++) { tr.track('tap', { id: 'home.hero' }); x.tick(1); }
  assert.equal(tr.pending(), MAX_BUFFER);
  const buf = JSON.parse(x.mem.get(KEY_BUFFER) ?? '[]') as Array<{ ts: number }>;
  assert.equal(buf.length, MAX_BUFFER);
  assert.ok((buf[0]?.ts ?? 0) < (buf[buf.length - 1]?.ts ?? 0));
});

test('Bündeln: höchstens 25 je Bündel, jedes mit eigener Id, Reihenfolge bleibt', async () => {
  const x = harness();
  const tr = createTracker(x.deps);
  for (let i = 0; i < 60; i++) { tr.track('tap', { id: 'home.hero' }); x.tick(1); }
  await tr.flush();
  assert.equal(x.sent.length, 3);
  assert.deepEqual(x.sent.map((b) => b.e.length), [MAX_BATCH, MAX_BATCH, 10]);
  assert.equal(new Set(x.sent.map((b) => b.b)).size, 3);
  assert.equal(tr.pending(), 0);
  const first = x.sent[0]?.e[0];
  assert.deepEqual(first?.d, { id: 'home.hero', p: 'web', v: '2.5.0', l: 'de' });
});

test('Wiederholung: bei Fehler bleibt dasselbe Bündel mit derselben Id liegen', async () => {
  const x = harness();
  const tr = createTracker(x.deps);
  tr.track('review_ask');
  x.setResult('retry');
  await tr.flush();
  await tr.flush();
  assert.equal(x.sent.length, 2);
  assert.equal(x.sent[0]?.b, x.sent[1]?.b);
  tr.track('review_ask'); // landet im Puffer, nicht im offenen Bündel
  x.setResult('ok');
  await tr.flush();
  assert.equal(x.sent[2]?.b, x.sent[0]?.b);
  assert.equal(x.sent[2]?.e.length, 1);
  assert.equal(x.sent[3]?.e.length, 1);
  assert.notEqual(x.sent[3]?.b, x.sent[0]?.b);
});

test('503 = 24 h Sendepause, danach geht es weiter', async () => {
  const x = harness();
  const tr = createTracker(x.deps);
  tr.track('review_ask');
  x.setResult('pause');
  await tr.flush();
  assert.ok(Number(x.mem.get(KEY_PAUSE)) > x.nowMs());
  x.setResult('ok');
  await tr.flush();
  assert.equal(x.sent.length, 1, 'Pause: kein weiterer Versuch');
  x.tick(24 * 3_600_000 + 1);
  await tr.flush();
  assert.equal(x.sent.length, 2);
});

test('drop (400/413) verwirft das Bündel', async () => {
  const x = harness();
  const tr = createTracker(x.deps);
  tr.track('review_ask');
  x.setResult('drop');
  await tr.flush();
  await tr.flush();
  assert.equal(x.sent.length, 1);
  assert.equal(x.mem.get(KEY_OUT), undefined);
});

test('Abschalter: aus → nichts wird gepuffert oder gesendet, Puffer wird geleert', async () => {
  let on = true;
  const x = harness({ enabled: () => on });
  const tr = createTracker(x.deps);
  tr.track('review_ask');
  tr.page('#/lernen');
  assert.equal(tr.pending(), 2);
  on = false;
  assert.equal(tr.track('review_ask'), false);
  tr.page('#/erfolge');
  await tr.flush();
  assert.equal(x.sent.length, 0);
  assert.equal(tr.pending(), 0);
});

test('strict: ungültige Ereignisse werfen, sonst werden sie still verworfen', () => {
  const strict = createTracker(harness().deps);
  assert.throws(() => strict.track('unbekannt', {}), /unbekannt/);
  assert.throws(() => strict.track('tap', { id: 'x' }), /ungültig/);
  const lax = createTracker(harness({ strict: false }).deps);
  assert.equal(lax.track('unbekannt', {}), false);
  assert.equal(lax.pending(), 0);
});

test('Seitenaufrufe: normalisiert, gleiche Seite nur einmal, Ereignisse tragen die Seite', () => {
  const x = harness();
  const tr = createTracker(x.deps);
  tr.page('#/');
  tr.page('#/?x=1');
  tr.page('#/rennen/ABCDEF123/live');
  tr.track('tap', { id: 'home.hero' });
  const buf = JSON.parse(x.mem.get(KEY_BUFFER) ?? '[]') as Array<{ n: string; u?: string }>;
  assert.deepEqual(buf.map((e) => [e.n, e.u]), [['page', '/heute'], ['page', '/rennen/live'], ['tap', '/rennen/live']]);
  assert.ok(!JSON.stringify(buf).includes('ABCDEF'));
});

test('day_active: höchstens 1× je Kalendertag; k/t aus dem Verlauf, auch bei leerem Verlauf', () => {
  const x = harness();
  const tr = createTracker(x.deps);
  const first = Date.parse('2026-11-26T10:00:00+01:00');
  assert.equal(tr.dayActive(() => first), true);
  assert.equal(tr.dayActive(() => first), false, 'am selben Tag nicht noch einmal');
  x.tick(3_600_000);
  assert.equal(tr.dayActive(() => first), false);
  x.tick(24 * 3_600_000);
  assert.equal(tr.dayActive(() => first), true);
  const buf = JSON.parse(x.mem.get(KEY_BUFFER) ?? '[]') as Array<{ n: string; d: Record<string, unknown> }>;
  assert.deepEqual([buf[0]?.d['k'], buf[0]?.d['t']], ['2026-W48', 7]);
  assert.equal(buf[1]?.d['t'], 8);
  // leerer Verlauf: diese Woche, Tag 0
  const now = Date.parse('2026-12-03T09:41:00+01:00');
  assert.deepEqual(dayActiveData(null, now), { k: '2026-W49', t: 0 });
  assert.equal(dayActiveData(now - 1000 * 86_400_000, now).t, 400, 'bei 400 gekappt');
  assert.equal(dayActiveData(now + 5 * 86_400_000, now).t, 0, 'Zeitstempel aus der Zukunft');
  assert.equal(isoWeekKey(Date.parse('2026-12-31T12:00:00')), '2026-W53');
  assert.equal(isoWeekKey(Date.parse('2027-01-01T12:00:00')), '2026-W53');
  assert.equal(usageDayKey(Date.parse('2026-12-03T09:41:00')), '2026-12-03');
});

test('?src=reminder: Erinnerungen tragen es, der Router liest und entfernt es', () => {
  assert.equal(withReminderSrc('/#/', 'daily'), '/#/?src=reminder&k=daily');
  assert.equal(withReminderSrc('/#/train/review', 'review'), '/#/train/review?src=reminder&k=review');
  assert.deepEqual(stripReminderSrc('#/?src=reminder&k=streak'), { hash: '#/', kind: 'streak' });
  assert.deepEqual(stripReminderSrc('#/train/review?src=reminder&k=review'), { hash: '#/train/review', kind: 'review' });
  assert.deepEqual(stripReminderSrc('#/train/all?n=5&src=reminder&k=tip'), { hash: '#/train/all?n=5', kind: 'tip' });
  assert.deepEqual(stripReminderSrc('#/train/all?n=5'), { hash: '#/train/all?n=5', kind: null });
  assert.deepEqual(stripReminderSrc('#/?src=other'), { hash: '#/?src=other', kind: null });
  assert.equal(stripReminderSrc('#/?src=reminder&k=boom').kind, 'daily', 'unbekannte Art → daily');
  const now = Date.parse('2026-01-15T17:00:00Z');
  const m = composeMessage('streak', { lang: 'de', now, tz: 'Europe/Berlin', state: null });
  assert.ok(m.url.includes('src=reminder&k=streak'));
  assert.equal(composeMessage('test', { lang: 'de', now, tz: 'Europe/Berlin', state: null }).url, '/#/profil', 'Testnachricht zählt nicht');
});

test('Runden: Modus, Kategorie, Trefferquote in Vierteln', () => {
  const cat = (m: string): string => (m === 'mult.2x1' ? 'multiplication' : 'all');
  assert.deepEqual(roundData({ mode: 'mult.2x1', n: 10, correct: 8 }, cat, 'hero'), { m: 'mult.2x1', c: 'multiplication', n: 10, acc: 75, src: 'hero' });
  assert.deepEqual(roundData({ mode: 'case:market-entry', n: 5, correct: 5 }, cat, 'other'), { m: 'case', c: 'all', n: 5, acc: 100, src: 'other' });
  assert.equal(roundData({ mode: 'all', n: 0, correct: 0 }, cat, 'tile')['acc'], 0);
  assert.equal(roundData({ mode: 'chain', n: 400, correct: 1 }, cat, 'tile')['n'], 100);
  for (const mode of ['mult.2x1', 'case:abc', 'weird mode!']) assert.equal(checkEvent('round', roundData({ mode, n: 7, correct: 3 }, cat, 'other')), null);
});

test('Leitung: parseWireEvent und parseBatch prüfen streng', () => {
  const ts = Date.now();
  const ok = { n: 'tap', u: '/heute', d: { id: 'home.hero', p: 'web', v: '2.5.0', l: 'de' }, ts };
  assert.ok(parseWireEvent(ok));
  assert.equal(parseWireEvent({ ...ok, d: { ...ok.d, p: 'mac' } }), null);
  assert.equal(parseWireEvent({ ...ok, d: { ...ok.d, extra: 'x' } }), null);
  assert.equal(parseWireEvent({ ...ok, u: '/heute?x=1' }), null);
  assert.equal(parseWireEvent({ ...ok, u: '/Lernen/ABC123' }), null);
  assert.equal(parseWireEvent({ n: 'page', d: { p: 'web', v: '1', l: 'en' }, ts }), null, 'page braucht u');
  assert.ok(parseWireEvent({ n: 'page', u: '/lernen', d: { p: 'web', v: '1', l: 'en' }, ts }));
  assert.equal(parseWireEvent({ ...ok, ts: 'x' }), null);
  const b = 'abcdefghijklmnop';
  assert.ok(parseBatch({ b, e: [ok] }));
  assert.equal(parseBatch({ b: 'kurz', e: [ok] }), null);
  assert.equal(parseBatch({ b, e: [] }), null);
  assert.equal(parseBatch({ b, e: Array.from({ length: 26 }, () => ok) }), null);
  assert.equal(parseBatch({ b, e: [{ ...ok, n: 'secret' }] }), null);
  assert.equal(parseBatch(null), null);
});

test('Einwilligung: nur ein Ja auf die aktuelle Fassung der Frage erlaubt Zählen und Senden', () => {
  assert.equal(usageAllowed({ usageStats: false, usageAsked: 0 }), false); // Standard: nie gefragt
  assert.equal(usageAllowed({ usageStats: true, usageAsked: 0 }), false); // altes „an“ ohne Frage zählt nicht
  assert.equal(usageAllowed({ usageStats: false, usageAsked: CONSENT_VERSION }), false); // Nein
  assert.equal(usageAllowed({ usageStats: true, usageAsked: CONSENT_VERSION }), true); // Ja
  assert.equal(usageAllowed({ usageStats: true, usageAsked: CONSENT_VERSION - 1 }), false); // ältere Fassung
});

test('Einwilligungsfrage für Bestandsnutzer: nur auf einer ruhigen Tab-Startseite nach der Begrüßung, einmal', () => {
  const base = { usageAsked: 0, onboardingDone: true, quiet: false, tabStart: true, overlay: false };
  assert.equal(consentAskStep(base), 'show');
  assert.equal(consentAskStep({ ...base, usageAsked: CONSENT_VERSION }), 'drop');
  assert.equal(consentAskStep({ ...base, overlay: true }), 'retry');
  assert.equal(consentAskStep({ ...base, tabStart: false }), 'wait');
  assert.equal(consentAskStep({ ...base, onboardingDone: false }), 'wait'); // Neulinge fragt die Begrüßung
  assert.equal(consentAskStep({ ...base, quiet: true }), 'wait'); // Rundgang, Aufnahme, Screenshot-Test
});

test('Ohne Einwilligung schreibt der Tracker nichts auf das Gerät und sendet nichts', async () => {
  let allowed = false;
  const t = harness({ enabled: () => allowed });
  const tracker = createTracker(t.deps);
  tracker.page('#/heute');
  tracker.track('tap', { id: TAP_IDS[0] ?? '' });
  tracker.dayActive(() => null);
  await tracker.flush();
  assert.equal(t.mem.size, 0);
  assert.equal(t.sent.length, 0);
  allowed = true;
  tracker.page('#/heute');
  assert.notEqual(t.mem.get(KEY_BUFFER) ?? null, null);
});
