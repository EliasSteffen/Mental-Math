// v13 F: Fehlerberichte – Fingerabdruck, Bereinigung, Ignorierliste, Drosselung, Startfehler (src/features/fehlerbericht.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReport, createReporter, describeError, fingerprint, isIgnored, MAX_MSG, MAX_PER_DAY, MAX_PER_START, parseBootError,
  sanitizeMessage, topFrame,
} from '../src/features/fehlerbericht.ts';
import type { ReporterDeps } from '../src/features/fehlerbericht.ts';
import { checkEvent } from '../src/core/nutzung.ts';
import type { EventData } from '../src/core/nutzung.ts';

const chromeStack = (line: number): string =>
  `TypeError: x is undefined\n    at render (https://mental-math.example.test/js/views/home.js:${line}:17)\n    at https://mental-math.example.test/js/router.js:55:3`;
const safariStack = (line: number): string =>
  `render@https://mental-math.example.test/js/views/home.js:${line}:17\nglobal code@https://mental-math.example.test/js/app.js:9:1`;

function err(message: string, stack = chromeStack(120), name = 'TypeError'): Error {
  const e = new Error(message);
  e.name = name;
  e.stack = stack;
  return e;
}

function rig(over: Partial<ReporterDeps> = {}) {
  const out: EventData[] = [];
  const mem = new Map<string, string>();
  let now = Date.parse('2026-12-03T09:41:00+01:00');
  const deps: ReporterDeps = {
    enabled: () => true,
    emit: (d) => { out.push(d); },
    now: () => now,
    load: (k) => mem.get(k) ?? null,
    save: (k, v) => { mem.set(k, v); },
    route: () => '/lernen/detail',
    build: () => 'ec3ebdd',
    ...over,
  };
  return { reporter: createReporter(deps), out, mem, nextDay: () => { now += 24 * 3_600_000; } };
}

test('Fingerabdruck: stabil bei wechselnden Zahlen, IDs und Zeilennummern, anders bei anderem Fehler', () => {
  const a = fingerprint(describeError(err('Cannot read item 42 of list 9f8e7d6c5b4a')));
  const b = fingerprint(describeError(err('Cannot read item 7 of list 0a1b2c3d4e5f', chromeStack(300))));
  assert.equal(a, b);
  assert.match(a, /^[a-z0-9]{4,16}$/);
  assert.notEqual(a, fingerprint(describeError(err('Cannot write item 42 of list 9f8e7d6c5b4a'))));
  assert.notEqual(a, fingerprint(describeError(err('Cannot read item 42 of list 9f8e7d6c5b4a', chromeStack(1).replace('views/home.js', 'views/other.js')))), 'andere Datei');
  assert.notEqual(a, fingerprint(describeError(err('Cannot read item 42 of list 9f8e7d6c5b4a', chromeStack(1), 'RangeError'))), 'anderer Name');
  const uuid = '3f2b8c1e-9d4a-4e6b-8a7c-1d2e3f4a5b6c';
  assert.equal(fingerprint(describeError(err(`row ${uuid} missing`))), fingerprint(describeError(err('row aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee missing'))));
  // Safari und Chrome: gleicher Rahmen, gleicher Fingerabdruck
  assert.equal(fingerprint(describeError(err('boom', chromeStack(5)))), fingerprint(describeError(err('boom', safariStack(5)))));
});

test('Stelle: oberster eigener Rahmen unter /js/, Erweiterungen und fremde Dateien zählen nicht', () => {
  assert.equal(topFrame(chromeStack(120)), '/js/views/home.js:120');
  assert.equal(topFrame(safariStack(77)), '/js/views/home.js:77');
  assert.equal(topFrame('Error: x\n    at https://cdn.example.test/lib.js:1:1'), '');
  assert.equal(topFrame('x@safari-web-extension://abc/js/inject.js:3:4\nrender@https://h.example/js/app.js:9:1'), '/js/app.js:9');
  assert.equal(topFrame(''), '');
});

test('Bereinigung: Adressen ohne Query/Hash, lange Zahlen, Mail-Adressen, Länge', () => {
  assert.equal(sanitizeMessage('Laden fehlgeschlagen: https://mental-math.example.test/js/views/home.js?v=abc#frag'), 'Laden fehlgeschlagen: /js/views/home.js');
  assert.equal(sanitizeMessage('bad id 12345678 and 1234'), 'bad id # and 1234');
  assert.equal(sanitizeMessage('send to anna@example.org failed'), 'send to # failed');
  assert.equal(sanitizeMessage('a\n\tb   c'), 'a b c');
  const long = sanitizeMessage('x'.repeat(500));
  assert.equal(long.length, MAX_MSG);
  assert.ok(long.endsWith('…'));
  assert.ok(!sanitizeMessage('GET https://x.example.test/api/n?token=geheim failed').includes('geheim'));
});

test('Ignorierliste: AbortError, Erweiterungen, ResizeObserver', () => {
  assert.equal(isIgnored(describeError(new DOMException('aborted', 'AbortError'))), true);
  assert.equal(isIgnored({ name: 'Error', message: 'AbortError: The operation was aborted', stack: '' }), true);
  assert.equal(isIgnored({ name: 'TypeError', message: 'x', stack: 'at safari-web-extension://abc/content.js:1:1' }), true);
  assert.equal(isIgnored({ name: 'TypeError', message: 'x', stack: 'at chrome-extension://abc/content.js:1:1' }), true);
  assert.equal(isIgnored({ name: 'Error', message: 'ResizeObserver loop completed with undelivered notifications.', stack: '' }), true);
  assert.equal(isIgnored(describeError(err('echter Fehler'))), false);
  const t = rig();
  assert.equal(t.reporter.report(new DOMException('x', 'AbortError'), 'global'), false);
  assert.equal(t.out.length, 0);
});

test('Bericht: passt zum Katalog (Ereignis error), Felder gekürzt und bereinigt', () => {
  const data = buildReport(describeError(err('Cannot read item 42')), 'route', '/lernen/detail', 'ec3ebdd');
  assert.equal(checkEvent('error', data), null);
  assert.equal(data['at'], '/js/views/home.js:120');
  assert.equal(data['w'], 'route');
  assert.equal(data['r'], '/lernen/detail');
  assert.equal(data['b'], 'ec3ebdd');
  assert.equal(data['msg'], 'TypeError: Cannot read item 42');
  const odd = buildReport(describeError('nur ein Text'), 'global', 'KAPUTT ROUTE', 'bad build!');
  assert.equal(checkEvent('error', odd), null);
  assert.equal(odd['r'], '');
  assert.equal(odd['b'], '');
});

test('Drosselung: je Fingerabdruck 1× je Start, höchstens 10 je Start', () => {
  const t = rig();
  assert.equal(t.reporter.report(err('gleicher Fehler 1'), 'global'), true);
  assert.equal(t.reporter.report(err('gleicher Fehler 2'), 'global'), false, 'gleicher Fingerabdruck');
  for (let i = 0; i < 20; i++) t.reporter.report(err(`Fehler Nummer ${i} verschieden`.replace(/\d+/, String.fromCharCode(97 + i))), 'promise');
  assert.equal(t.out.length, MAX_PER_START);
  assert.equal(new Set(t.out.map((d) => d['fp'])).size, MAX_PER_START);
});

test('Drosselung: höchstens 30 je Tag (über Starts hinweg), am nächsten Tag wieder frei', () => {
  const mem = new Map<string, string>();
  const shared = { load: (k: string) => mem.get(k) ?? null, save: (k: string, v: string) => { mem.set(k, v); } };
  let emitted = 0;
  let day = 0;
  const start = (): ReturnType<typeof createReporter> => createReporter({
    enabled: () => true,
    emit: () => { emitted++; }, now: () => Date.parse('2026-12-03T09:41:00+01:00') + day * 24 * 3_600_000, route: () => '/heute', build: () => 'x', ...shared,
  });
  for (let s = 0; s < 4; s++) {
    const r = start();
    for (let i = 0; i < 10; i++) r.report(err(`Fehler ${s}-${i} verschieden`.replace(/\d/g, (d) => String.fromCharCode(97 + Number(d)))), 'global');
  }
  assert.equal(emitted, MAX_PER_DAY);
  day = 1;
  assert.equal(start().report(err('neuer Tag'), 'global'), true);
  assert.equal(emitted, MAX_PER_DAY + 1);
});

test('kaputter Tageszähler und werfendes emit: nie ein Fehler nach außen', () => {
  const t = rig({ load: () => '{kaputt', emit: () => { throw new Error('emit kaputt'); } });
  assert.doesNotThrow(() => t.reporter.report(err('x'), 'global'));
  assert.doesNotThrow(() => t.reporter.report(undefined, 'global'), 'auch Nicht-Fehler werden beschrieben');
});

test('Startfehler des Wächters werden übernommen (boot), Duplikate und Müll nicht', () => {
  const t = rig();
  const list = [
    'TypeError: x is undefined\n    at render (https://h.example/js/views/home.js:12:3)',
    'TypeError: x is undefined\n    at render (https://h.example/js/views/home.js:99:3)',
    'Laden fehlgeschlagen: https://h.example/js/views/analyse.js',
    42, null, 'AbortError: The operation was aborted',
  ];
  assert.equal(t.reporter.adoptBootErrors(list), 2);
  assert.equal(t.reporter.adoptBootErrors('kein Array'), 0);
  assert.deepEqual(t.out.map((d) => d['w']), ['boot', 'boot']);
  assert.equal(t.out[1]?.['msg'], 'Laden fehlgeschlagen: /js/views/analyse.js');
  assert.equal(t.out[0]?.['at'], '/js/views/home.js:12');
  assert.deepEqual(parseBootError('RangeError: zu groß\nzeile'), { name: 'RangeError', message: 'zu groß', stack: 'zeile' });
  assert.equal(parseBootError('irgendwas').message, 'irgendwas');
});

test('Ohne Einwilligung: nichts melden und auch keinen Tageszähler auf dem Gerät anlegen (§ 25 TDDDG)', () => {
  let allowed = false;
  const t = rig({ enabled: () => allowed });
  assert.equal(t.reporter.report(err('Cannot read item 1 of list'), 'global'), false);
  assert.equal(t.reporter.adoptBootErrors(['TypeError: x is undefined']), 0);
  assert.equal(t.out.length, 0);
  assert.equal(t.mem.size, 0);
  allowed = true;
  assert.equal(t.reporter.report(err('Cannot read item 1 of list'), 'global'), true);
  assert.equal(t.out.length, 1);
});
