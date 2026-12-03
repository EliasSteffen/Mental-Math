import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACCOUNT_NAME_MAX, ACCOUNT_NAME_MIN, suggestAccountName, validAccountName } from '../src/core/account-name.ts';
import { dict as de } from '../src/i18n/locales/de/index.ts';
import { dict as en } from '../src/i18n/locales/en/index.ts';

test('Konto-Name: Vorschlag aus dem Namen von „Freund herausfordern“', () => {
  assert.equal(suggestAccountName('Anna'), 'Anna');
  assert.equal(suggestAccountName('  Anna  '), 'Anna', 'ohne Leerzeichen am Rand');
  assert.equal(suggestAccountName(''), '', 'kein Name gespeichert');
  assert.equal(suggestAccountName('A'), '', 'zu kurz');
  assert.equal(suggestAccountName('x'.repeat(ACCOUNT_NAME_MAX + 1)), '', 'zu lang');
  assert.equal(suggestAccountName('x'.repeat(ACCOUNT_NAME_MAX)), 'x'.repeat(ACCOUNT_NAME_MAX));
});

test('Konto-Name: dieselben Grenzen wie beim Absenden', () => {
  assert.equal(ACCOUNT_NAME_MIN, 2);
  assert.equal(ACCOUNT_NAME_MAX, 32);
  assert.equal(validAccountName('ab'), true);
  assert.equal(validAccountName(' a '), false);
});

test('Konto-Sheet: Kontext-Zeilen und App-Einleitung in beiden Sprachen', () => {
  for (const reason of ['daily', 'progress', 'invite', 'challenge']) {
    assert.ok(de.account[`reason.${reason}` as keyof typeof de.account], `de reason.${reason}`);
    assert.ok(en.account[`reason.${reason}` as keyof typeof en.account], `en reason.${reason}`);
  }
  assert.match(de.account.introApp, /Face ID/);
  assert.match(en.account.introApp, /Face ID/);
  assert.doesNotMatch(de.account.introApp, /Passkey/, 'in der App ohne Fachwort');
});
