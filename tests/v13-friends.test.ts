// v13 Paket F2–F4: Herausfordern nach guten Runden (Kategorie der Runde), Ergebnis im geteilten Challenge-Link,
// Anmelden ohne Linkverlust (Konto-Sheet statt Profil).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CHALLENGE_FROM_MAX_N, DUEL_NAME_MAX, challengeFromQuery, duelCategoryFor, duelTasks, parseChallengeFrom,
} from '../src/core/duel-link.ts';
import { CATEGORIES, SUBTYPES } from '../src/core/catalog.ts';
import { dict as de } from '../src/i18n/locales/de/index.ts';
import { dict as en } from '../src/i18n/locales/en/index.ts';

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8');
const q = (s: string): URLSearchParams => new URLSearchParams(s);

/* ---------- duelCategoryFor ---------- */

test('duelCategoryFor: Kategorie direkt, Subtyp → seine Kategorie', () => {
  assert.equal(duelCategoryFor('pct'), 'pct');
  assert.equal(duelCategoryFor('table'), 'table');
  assert.equal(duelCategoryFor('mult.2x1'), 'mult');
  assert.equal(duelCategoryFor('pct.change'), 'pct');
  for (const s of Object.values(SUBTYPES)) {
    const hidden = CATEGORIES.find((c) => c.id === s.category)?.hidden === true;
    assert.equal(duelCategoryFor(s.id), hidden ? 'all' : s.category, s.id);
  }
});

test('duelCategoryFor: gemischte und besondere Modi, versteckte Kategorien und Unsinn → all', () => {
  for (const mode of ['all', 'daily', 'chain', 'parallel', 'case:pricing', 'weak', 'custom', 'review', '', '__proto__', 'constructor', 'toString']) {
    assert.equal(duelCategoryFor(mode), 'all', mode);
  }
  for (const c of CATEGORIES.filter((x) => x.hidden)) assert.equal(duelCategoryFor(c.id), 'all', c.id);
});

test('duelCategoryFor: jede wählbare Kategorie ergibt eine spielbare Herausforderung mit 10 Aufgaben', () => {
  for (const c of CATEGORIES.filter((x) => !x.hidden)) {
    const cat = duelCategoryFor(c.id);
    assert.equal(cat, c.id);
    const tasks = duelTasks({ kind: 'set', seed: 42, cat, n: 10, lvl: 2 });
    assert.equal(tasks.length, 10, c.id);
    assert.ok(tasks.every((tk) => SUBTYPES[tk.subtype]?.category === c.id), c.id);
  }
});

/* ---------- parseChallengeFrom ---------- */

test('parseChallengeFrom: gültiger Link', () => {
  assert.deepEqual(parseChallengeFrom(q('from=Anna&c=13&n=15&t=161000')), { name: 'Anna', c: 13, n: 15, t: 161_000 });
  assert.deepEqual(parseChallengeFrom(q('from=J%C3%B6rg+%F0%9F%9A%80&c=0&n=1&t=0')), { name: 'Jörg 🚀', c: 0, n: 1, t: 0 });
  // Grenzen sind erlaubt
  assert.deepEqual(parseChallengeFrom(q(`from=A&c=${CHALLENGE_FROM_MAX_N}&n=${CHALLENGE_FROM_MAX_N}&t=3600000`)), { name: 'A', c: 50, n: 50, t: 3_600_000 });
  assert.equal(parseChallengeFrom(q(`from=${'x'.repeat(DUEL_NAME_MAX)}&c=1&n=1&t=1`))?.name, 'x'.repeat(DUEL_NAME_MAX));
});

test('parseChallengeFrom: ohne Ergebnis oder ohne Namen → null', () => {
  assert.equal(parseChallengeFrom(q('')), null);
  assert.equal(parseChallengeFrom(q('c=13&n=15&t=161000')), null);
  assert.equal(parseChallengeFrom(q('from=Anna')), null);
  assert.equal(parseChallengeFrom(q('from=Anna&c=13&n=15')), null);
  assert.equal(parseChallengeFrom(q('from=&c=13&n=15&t=161000')), null);
  assert.equal(parseChallengeFrom(q('from=+++&c=13&n=15&t=161000')), null);
});

test('parseChallengeFrom: zu langer Name → null', () => {
  assert.equal(parseChallengeFrom(q(`from=${'x'.repeat(DUEL_NAME_MAX + 1)}&c=1&n=1&t=1`)), null);
  assert.equal(parseChallengeFrom(q(`from=${encodeURIComponent('🚀'.repeat(DUEL_NAME_MAX + 1))}&c=1&n=1&t=1`)), null);
  assert.equal(parseChallengeFrom(q(`from=${'x'.repeat(5000)}&c=1&n=1&t=1`)), null);
});

test('parseChallengeFrom: Steuer- und Richtungszeichen werden entfernt', () => {
  // U+202E (Rechts-nach-links): würde den Rest der Zeile umdrehen
  assert.equal(parseChallengeFrom(q('from=%E2%80%AEAnna&c=13&n=15&t=161000'))?.name, 'Anna');
  assert.equal(parseChallengeFrom(q('from=An%00na%0A&c=13&n=15&t=161000'))?.name, 'An na');
  assert.equal(parseChallengeFrom(q('from=%E2%80%8B%E2%80%AE%EF%BB%BF&c=13&n=15&t=161000')), null, 'nur Steuerzeichen');
});

test('parseChallengeFrom: Zahlen außerhalb der Grenzen oder nicht ganzzahlig → null', () => {
  const bad = [
    'c=16&n=15&t=1000', // c > n
    'c=13&n=15&t=-1', // negative Zeit
    'c=-1&n=15&t=1000',
    'c=13&n=15&t=3600001', // länger als 1 h
    'c=0&n=0&t=1000', // keine Aufgaben
    `c=1&n=${CHALLENGE_FROM_MAX_N + 1}&t=1000`,
    'c=1.5&n=15&t=1000', 'c=13&n=15&t=1e5', 'c=+3&n=15&t=1000', 'c=%203&n=15&t=1000', 'c=0x3&n=15&t=1000',
    'c=13&n=15&t=99999999999', 'c=13&n=15&t=', 'c=&n=15&t=1000',
  ];
  for (const s of bad) assert.equal(parseChallengeFrom(q(`from=Anna&${s}`)), null, s);
});

test('challengeFromQuery ↔ parseChallengeFrom: Roundtrip, auch mit Sonderzeichen im Namen', () => {
  for (const name of ['Anna', 'Jörg Müller', 'A&B=C', 'wer?#1', '100% 🚀', 'Ünal+Ö']) {
    const from = { name, c: 12, n: 15, t: 158_321 };
    assert.deepEqual(parseChallengeFrom(q(challengeFromQuery(from))), from, name);
  }
});

test('challengeFromQuery: bereinigt und begrenzt, was in den Link geht', () => {
  const back = parseChallengeFrom(q(challengeFromQuery({ name: '‮Anna\u0000', c: 99, n: 15, t: 9_999_999 })));
  assert.deepEqual(back, { name: 'Anna', c: 15, n: 15, t: 3_600_000 });
  assert.deepEqual(parseChallengeFrom(q(challengeFromQuery({ name: 'Bo', c: -3, n: 15.4, t: -5 }))), { name: 'Bo', c: 0, n: 15, t: 0 });
  // Der Link steht in einem Hash-Fragment: kein #, kein zweites ?, keine Leerzeichen
  assert.doesNotMatch(challengeFromQuery({ name: 'a #b ?c', c: 1, n: 2, t: 3 }), /[#?\s]/);
});

/* ---------- Texte ---------- */

type Dict = Record<string, Record<string, string>>;
const D = { de: de as unknown as Dict, en: en as unknown as Dict };

test('Texte F2–F4 wie im Plan, in beiden Sprachen', () => {
  assert.equal(D.de['nudge']?.['friends.title'], 'Starke Runde!');
  assert.equal(D.en['nudge']?.['friends.title'], 'Great round!');
  assert.equal(D.de['nudge']?.['friends.dailyTitle'], 'Wer schafft die Daily besser?');
  assert.equal(D.en['nudge']?.['friends.dailyTitle'], 'Who does better on the Daily?');
  assert.equal(D.de['compete']?.['invitedTitle'], 'Du bist eingeladen');
  assert.equal(D.en['compete']?.['invitedTitle'], 'You’re invited');
  assert.equal(D.de['compete']?.['invitedCreate'], 'Konto anlegen und beitreten');
  assert.match(D.de['compete']?.['shareChallenge'] ?? '', /^\{name\} hat die Daily von heute .*\{rank\}\. Schaffst du mehr\?\n\{url\}$/);
  assert.match(D.en['compete']?.['shareChallenge'] ?? '', /\{rank\}\. Can you beat it\?\n\{url\}$/);
  // Englisch mit typografischem Apostroph
  for (const [k, v] of Object.entries(D.en['nudge'] ?? {})) if (k.startsWith('friends.')) assert.doesNotMatch(v, /'/, k);
});

/* ---------- Einbau ---------- */

test('Einbau: Karte angemeldet, Konto-Sheet statt Sprung ins Profil auf Wettkampf, Challenge und Rennen', () => {
  assert.match(read('../src/app.ts'), /^safely\('nudge-friends', registerFriendsNudge\); \/\/ v13 F$/m);
  assert.match(read('../src/views/compete.ts'), /openAccountSheet\(\{\s*reason: 'invite'/);
  assert.match(read('../src/views/challenge.ts'), /openAccountSheet\(\{ reason: 'challenge' \}\)/);
  assert.match(read('../src/views/race/group.ts'), /openAccountSheet\(\)/);
  assert.match(read('../src/views/race/live.ts'), /openAccountSheet\(\)/);
});
