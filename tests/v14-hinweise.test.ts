// v14 Abschluss P2 (docs/PLAN-v14-abschluss.md §4): „Was ist neu?“ öffnet sich nur bei großen Versionen von selbst,
// sonst zeigt ein Punkt am Profil die Neuigkeit, bis sie gelesen ist. Store-Hinweis einmal je Version: tests/app-update.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isHighlight, whatsNewAction, type WhatsNewInput } from '../src/core/whats-new.ts';
import { RELEASES, releasesSince } from '../src/releases.ts';
import { dict as de } from '../src/i18n/locales/de/index.ts';
import { dict as en } from '../src/i18n/locales/en/index.ts';

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8');
const small = {};
const big = { highlight: true } as const;
const base: WhatsNewInput = { seen: '2.5.0', current: '2.5.1', attempts: 12, since: [small] };

test('Groß ist eine Version mit highlight oder mit eigenem Rundgang', () => {
  assert.equal(isHighlight(small), false);
  assert.equal(isHighlight(big), true);
  assert.equal(isHighlight({ tour: 'v2' }), true);
});

test('Schon gesehen → nichts; neues Gerät ohne Versuche oder nichts Neues → still merken', () => {
  assert.equal(whatsNewAction({ ...base, seen: '2.5.1' }), 'none');
  assert.equal(whatsNewAction({ ...base, seen: '', attempts: 0, since: [big] }), 'remember', 'neue Person: kein Fenster, kein Punkt');
  assert.equal(whatsNewAction({ ...base, since: [] }), 'remember', 'z. B. zurückgestellte Version');
});

test('Nur kleine Versionen → Punkt, nichts gemerkt; eine große darunter → Fenster', () => {
  assert.equal(whatsNewAction(base), 'dot');
  assert.equal(whatsNewAction({ ...base, since: [small, small, small] }), 'dot');
  assert.equal(whatsNewAction({ ...base, since: [small, big, small] }), 'modal');
  assert.equal(whatsNewAction({ ...base, seen: '', attempts: 3, since: [small] }), 'dot', 'Bestandsnutzer ohne gemerkte Version');
});

test('Versionen: 2.6.0 ist groß; Hotfixes danach bringen Nutzer älterer Versionen trotzdem ins Fenster', () => {
  const v260 = RELEASES.find((r) => r.version === '2.6.0');
  assert.ok(v260 && isHighlight(v260));
  for (const r of RELEASES) if (/\.\d+\.[1-9]\d*$/.test(r.version)) assert.equal(r.highlight, undefined, `${r.version}: Hotfix ist nie groß`);
  assert.equal(whatsNewAction({ seen: '2.5.3', current: '2.6.0', attempts: 5, since: releasesSince('2.5.3') }), 'modal');
});

test('Verdrahtung: Fenster nur bei „modal“, Lesen nimmt die Punkte weg, Punkte am Profil', () => {
  const wn = read('../src/features/whats-new.ts');
  assert.match(wn, /if \(action === 'remember'\) markNewsSeen\(\);\n  else if \(action === 'modal'\) openWhatsNew\(seen, markNewsSeen\);/);
  assert.match(wn, /export function openChangelog\(\): void \{\n  markNewsSeen\(\);\n  clearNewsDots\(\);/);
  const btn = read('../src/ui/account-button.ts');
  assert.match(btn, /a\[data-tab="profile"\] \.tab-pill/, 'Tab Profil (v16)');
  assert.match(btn, /!newsPending\(\)\) return;\n  pill\.append\(newsDot\(\)\);/, 'Punkt am Tab');
  const settings = read('../src/views/settings.ts');
  assert.match(settings, /trailing: sec\.id === 'hilfe' && newsPending\(\) \? newsDot\(\) : undefined/, 'Menüzeile Hilfe & Info');
  assert.match(settings, /trailing: newsPending\(\) \? newsDot\(\) : undefined/, 'Zeile „Was ist neu?“');
});

test('Texte de/en für den Punkt', () => {
  for (const d of [de, en]) {
    assert.ok(d.common.newsUnread.trim());
    assert.match(d.common.newsLabel, /\{label\}/);
  }
});
