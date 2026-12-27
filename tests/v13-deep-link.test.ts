// v13 F1/F5: Einladungslinks für Neulinge (aufgeschobene Begrüßung) und Universal Links der iOS-App.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  APP_LINK_HOSTS, APP_LINK_MAX_LEN, appLinkRoute, appOfferReplacesWelcome, deferredWelcomeStep, isInviteRoute, isTabStart,
  type DeferredWelcomeInput, type WelcomeOrOfferInput,
} from '../src/core/deep-link.ts';
import { encodeDuel, DUEL_MAX_LEN } from '../src/core/duel-link.ts';
import { newGroupCode } from '../src/core/challenge.ts';
import { newRaceId } from '../src/core/race-api.ts';
import { APP_OFFER_PAUSE_MS, NO_OFFER_YET } from '../src/core/app-offer.ts';
import { APP_LINK_COMPONENTS } from '../scripts/copy-static.ts';

const D = encodeDuel({ v: 1, kind: 'set', seed: 12345, cat: 'all', n: 10, lvl: 2, c: 8, p: 900, t: 52_000, name: 'Anna' });
const DAILY = encodeDuel({ v: 1, kind: 'daily', day: '2026-12-02', cat: 'all', n: 15, lvl: 2, c: 13, p: 1200, t: 161_000 });
const CODE = newGroupCode(() => 0.42);
const RACE = newRaceId(() => 0.42);
const ORIGIN = 'https://mental-math.elias-steffen.de/';

/** Einladungen, wie die App sie teilt (features/duel.ts, views/compete.ts, views/race/*.ts, Challenge-Seite) */
const INVITES = [
  `#/duell?d=${D}`,
  `#/duell?d=${DAILY}`,
  `#/wettbewerbe?join=${CODE}`,
  '#/challenge/daily-2026-12-02',
  '#/challenge/daily-2026-12-02?from=Anna&c=13&n=15&t=161000',
  '#/challenge/comp-g-abcdefghjk23',
  `#/rennen/${RACE}`,
  `#/rennen/${RACE}/live`,
];

/* ---------- isInviteRoute ---------- */

test('isInviteRoute: Duell, Gruppen-Beitritt, Challenge und Gruppen-Rennen', () => {
  for (const hash of INVITES) assert.equal(isInviteRoute(hash), true, hash);
  // wie der Router: ohne Schrägstrich nach „#“ und mit Schrägstrich am Ende des Pfads
  assert.equal(isInviteRoute(`#duell?d=${D}`), true);
  assert.equal(isInviteRoute(`#/duell/?d=${D}`), true);
  // Gruppen-Code wie normalizeGroupCode: Kleinschreibung und Bindestrich
  assert.equal(isInviteRoute(`#/wettbewerbe?join=${CODE.slice(0, 3).toLowerCase()}-${CODE.slice(3)}`), true);
});

test('isInviteRoute: alles andere ist keine Einladung', () => {
  const others = [
    '', '#', '#/', '#/lernen', '#/erfolge', '#/wettbewerbe', '#/wettbewerbe?name=1', '#/profil', '#/train/mult.2x1',
    '#/duell', '#/duell?d=', '#/duell?x=abc', '#/duell?d=a+b', '#/duell?d=<script>', `#/duell/extra?d=${D}`,
    `#/duell?d=${'A'.repeat(DUEL_MAX_LEN + 1)}`,
    '#/wettbewerbe?join=', '#/wettbewerbe?join=ABC', '#/wettbewerbe?join=ABCDEFG', '#/wettbewerbe?join=ABCDE1', // 1 nicht im Alphabet
    `#/wettbewerbe/x?join=${CODE}`,
    '#/challenge', '#/challenge/', '#/challenge/daily-2026-13-40', '#/challenge/foo', '#/challenge/daily-2026-12-02/x',
    '#/rennen', '#/rennen/reihum', '#/rennen/ABCDEFGHJK23', `#/rennen/${RACE}/x`, `#/rennen/${RACE}/live/x`, '#/rennen/kurz',
    '#/constructor', '#/__proto__?d=x',
  ];
  for (const hash of others) assert.equal(isInviteRoute(hash), false, hash);
  assert.equal(isInviteRoute(`#/challenge/daily-2026-12-02?x=${'a'.repeat(APP_LINK_MAX_LEN)}`), false, 'zu lang');
  assert.equal(isInviteRoute(undefined as unknown as string), false);
});

/* ---------- isTabStart ---------- */

test('isTabStart: Heute, Lernen, Erfolge und Wettkampf ohne Query', () => {
  for (const hash of ['', '#', '#/', '#/lernen', '#/erfolge', '#/wettbewerbe', '#/lernen/', '#wettbewerbe']) {
    assert.equal(isTabStart(hash), true, hash);
  }
  const others = [
    `#/wettbewerbe?join=${CODE}`, '#/wettbewerbe?name=1', '#/?x=1', '#/lernen/mult.2x1', '#/erfolge/badges', '#/fortschritt',
    '#/profil', '#/train/mult.2x1', `#/duell?d=${D}`, '#/challenge/daily-2026-12-02', '#/rennen', '#/quests', '#/custom',
  ];
  for (const hash of others) assert.equal(isTabStart(hash), false, hash);
});

test('Keine Einladung ist eine Tab-Startseite (sonst erschiene die Begrüßung über der Einladung)', () => {
  for (const hash of INVITES) assert.equal(isTabStart(hash), false, hash);
});

/* ---------- appLinkRoute (Filter der Universal Links in platform/native.ts) ---------- */

test('appLinkRoute: eigene Hosts, Wurzel und Einladung → Hash-Route', () => {
  for (const hash of INVITES) assert.equal(appLinkRoute(`${ORIGIN}${hash}`), hash, hash);
  assert.equal(appLinkRoute(`https://preview.mental-math.elias-steffen.de/#/wettbewerbe?join=${CODE}`), `#/wettbewerbe?join=${CODE}`);
  assert.equal(appLinkRoute(`https://MENTAL-MATH.elias-steffen.de/#/rennen/${RACE}`), `#/rennen/${RACE}`, 'Host ohne Groß/klein');
  assert.equal(appLinkRoute(`https://mental-math.elias-steffen.de#/rennen/${RACE}`), `#/rennen/${RACE}`, 'leerer Pfad = „/“');
  assert.equal(appLinkRoute(`${ORIGIN}?fbclid=abc#/challenge/daily-2026-12-02`), '#/challenge/daily-2026-12-02', 'Query vor dem Hash egal');
  assert.deepEqual([...APP_LINK_HOSTS], ['mental-math.elias-steffen.de', 'preview.mental-math.elias-steffen.de']);
});

test('appLinkRoute: fremde Hosts, andere Pfade, Schemata und Nicht-Einladungen → null', () => {
  const bad: unknown[] = [
    undefined, null, 42, {}, '', 'kein Link', `#/duell?d=${D}`,
    ORIGIN, `${ORIGIN}#/`, `${ORIGIN}#/profil`, `${ORIGIN}#/train/mult.2x1`, `${ORIGIN}#/wettbewerbe`,
    `http://mental-math.elias-steffen.de/#/duell?d=${D}`,
    `https://evil.example/#/duell?d=${D}`,
    `https://mental-math.elias-steffen.de.evil.example/#/duell?d=${D}`,
    `https://evil.mental-math.elias-steffen.de/#/duell?d=${D}`,
    `https://elias-steffen.de/#/duell?d=${D}`,
    `https://mental-math.elias-steffen.de./#/duell?d=${D}`,
    `https://mental-math.elias-steffen.de:8443/#/duell?d=${D}`,
    `https://user:pw@mental-math.elias-steffen.de/#/duell?d=${D}`,
    `https://mental-math.elias-steffen.de/hilfe#/duell?d=${D}`,
    `https://mental-math.elias-steffen.de/index.html#/duell?d=${D}`,
    `capacitor://localhost/#/duell?d=${D}`,
    `javascript:alert(1)//#/duell?d=${D}`,
    `${ORIGIN}#/duell?d=${'A'.repeat(APP_LINK_MAX_LEN)}`,
  ];
  for (const url of bad) assert.equal(appLinkRoute(url), null, String(url));
});

test('appLinkRoute: Steuer- und Sonderzeichen im Hash machen keine Einladung daraus', () => {
  assert.equal(appLinkRoute(`${ORIGIN}#/duell?d=${D}%0A`), null);
  assert.equal(appLinkRoute(`${ORIGIN}#/duell?d=<img src=x onerror=alert(1)>`), null);
  assert.equal(appLinkRoute(`${ORIGIN}#/challenge/daily-2026-12-02%2F..%2Fprofil`), null);
});

test('AASA und isInviteRoute passen zusammen: jede Einladung auf der Wurzel öffnet die App, Tab-Startseiten nicht', () => {
  const aasaMatch = (pattern: string, text: string): boolean =>
    new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\/]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`).test(text);
  const opensApp = (url: string): boolean => {
    const u = new URL(url);
    return APP_LINK_COMPONENTS.some((c) => aasaMatch(c['/'], u.pathname) && aasaMatch(c['#'], u.hash.slice(1)));
  };
  for (const hash of INVITES) assert.equal(opensApp(`${ORIGIN}${hash}`), true, hash);
  for (const hash of ['', '#/', '#/lernen', '#/erfolge', '#/wettbewerbe']) assert.equal(opensApp(`${ORIGIN}${hash}`), false, hash);
});

test('App.entitlements: Associated Domains mit webcredentials und applinks für den Produktions-Host', () => {
  const ents = readFileSync(new URL('../ios/App/App/App.entitlements', import.meta.url), 'utf8');
  assert.match(ents, /<string>webcredentials:mental-math\.elias-steffen\.de<\/string>/);
  assert.match(ents, /<string>applinks:mental-math\.elias-steffen\.de<\/string>/);
  assert.equal(APP_LINK_HOSTS[0], 'mental-math.elias-steffen.de');
  const release = JSON.parse(readFileSync(new URL('../app-release.json', import.meta.url), 'utf8')) as { ios: { requiredEntitlements: string[] } };
  assert.ok(release.ios.requiredEntitlements.includes('applinks:'), 'CI lädt ohne applinks nicht hoch');
});

/* ---------- Aufgeschobene Begrüßung ---------- */

const step = (o: Partial<DeferredWelcomeInput> = {}): ReturnType<typeof deferredWelcomeStep> =>
  deferredWelcomeStep({ onboardingDone: false, tabStart: true, overlay: false, tourRunning: false, ...o });

test('Aufgeschobene Begrüßung: auf einer freien Tab-Startseite zeigen', () => {
  assert.equal(step(), 'show');
});

test('Aufgeschobene Begrüßung: nie über Dialog, Sheet, Toast oder Rundgang – erneut prüfen', () => {
  assert.equal(step({ overlay: true }), 'retry');
  assert.equal(step({ tourRunning: true }), 'retry');
});

test('Aufgeschobene Begrüßung: außerhalb der Tab-Startseiten bis zum nächsten Zeichnen warten', () => {
  assert.equal(step({ tabStart: false }), 'wait');
  assert.equal(step({ tabStart: false, overlay: true }), 'wait');
});

test('Aufgeschobene Begrüßung: entfällt, sobald die Einführung gewählt ist', () => {
  assert.equal(step({ onboardingDone: true }), 'drop');
  assert.equal(step({ onboardingDone: true, tabStart: false }), 'drop');
});

/* ---------- Website auf iPhone/iPad: App-Angebot statt Begrüßung ---------- */

const NOW = Date.UTC(2026, 11, 3, 12);
const offer = (o: Partial<WelcomeOrOfferInput> = {}): boolean =>
  appOfferReplacesWelcome({ appleWeb: true, state: { ...NO_OFFER_YET }, launchedAt: NOW - 60_000, now: NOW, rounds: 1, ...o });

test('App-Angebot statt Begrüßung: Website auf iPhone/iPad nach einer Runde', () => {
  assert.equal(offer(), true);
});

test('App-Angebot statt Begrüßung: nicht in der App und nicht auf anderen Geräten', () => {
  assert.equal(offer({ appleWeb: false }), false);
});

test('App-Angebot statt Begrüßung: kommt es nicht (keine Runde, schon im App Store, Pause), dann doch die Begrüßung', () => {
  assert.equal(offer({ rounds: 0 }), false);
  assert.equal(offer({ state: { shown: 1, lastAt: 0, done: true } }), false);
  assert.equal(offer({ state: { shown: 3, lastAt: 0, done: false } }), false);
  assert.equal(offer({ state: { shown: 1, lastAt: NOW - APP_OFFER_PAUSE_MS / 2, done: false } }), false, 'Pause seit dem letzten Mal');
});

test('App-Angebot statt Begrüßung: kam es in diesem Start schon, keine Begrüßung hinterher', () => {
  assert.equal(offer({ state: { shown: 1, lastAt: NOW - 30_000, done: false } }), true);
  assert.equal(offer({ state: { shown: 1, lastAt: NOW - 30_000, done: true }, rounds: 0 }), true);
});
