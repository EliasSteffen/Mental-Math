// Automatische Versionsnummer (scripts/version-bump.ts, .github/workflows/version.yml).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kindOf, nativeChanged, nextVersion, targetVersion, withVersion } from '../scripts/version-bump.ts';

const read = (p: string): string => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('kindOf: develop → Minor, hotfix/* → Patch, sonst nichts', () => {
  assert.equal(kindOf('develop'), 'develop');
  assert.equal(kindOf('hotfix/login'), 'hotfix');
  assert.equal(kindOf('release'), null);
  assert.equal(kindOf('feat/store-screenshots'), null);
});

test('targetVersion: gemessen an der Version auf release', () => {
  assert.equal(targetVersion('2.5.0', 'develop'), '2.6.0');
  assert.equal(targetVersion('2.4.1', 'develop'), '2.5.0');
  assert.equal(targetVersion('2.9.0', 'develop'), '2.10.0');
  assert.equal(targetVersion('2.6.0', 'hotfix'), '2.6.1');
  assert.throws(() => targetVersion('2.6', 'develop'), /x\.y\.z/);
});

test('nextVersion: einmal je Release, nie nach unten', () => {
  // erster Push nach dem Release
  assert.equal(nextVersion('2.5.0', '2.5.0', 'develop'), '2.6.0');
  // weitere Merges vor dem Release: bleibt
  assert.equal(nextVersion('2.6.0', '2.5.0', 'develop'), null);
  // von Hand gesetzte Major-Version bleibt
  assert.equal(nextVersion('3.0.0', '2.5.0', 'develop'), null);
  // Hotfix
  assert.equal(nextVersion('2.6.0', '2.6.0', 'hotfix'), '2.6.1');
  assert.equal(nextVersion('2.6.1', '2.6.0', 'hotfix'), null);
  // develop nach dem Zurückmergen eines Hotfixes
  assert.equal(nextVersion('2.6.1', '2.6.1', 'develop'), '2.7.0');
});

test('withVersion: package.json und package-lock.json bleiben bis auf die Version gleich', () => {
  for (const file of ['package.json', 'package-lock.json']) {
    const text = read(file);
    const json = JSON.parse(text) as { version: string };
    assert.equal(withVersion(text, json.version), text, `${file}: Format wie npm`);
    const changed = JSON.parse(withVersion(text, '9.9.9')) as { version: string; packages?: Record<string, { version?: string }> };
    assert.equal(changed.version, '9.9.9');
    if (changed.packages) assert.equal(changed.packages['']?.version, '9.9.9');
  }
});

test('nativeChanged: minNative nur nachziehen, wenn sich die nativen Teile seit dem Release geändert haben', () => {
  const a = { minNative: '2.5.0', fingerprint: 'aaa' };
  assert.equal(nativeChanged(a, { minNative: '2.5.0', fingerprint: 'aaa' }), false);
  assert.equal(nativeChanged(a, { minNative: '2.4.0', fingerprint: 'bbb' }), true);
  assert.equal(nativeChanged(a, null), true);
});

test('version.yml: committet die Version und startet danach den TestFlight-Build', () => {
  const wf = read('.github/workflows/version.yml');
  assert.match(wf, /branches: \[develop, 'hotfix\/\*\*'\]/);
  assert.match(wf, /contents: write/);
  assert.match(wf, /actions: write/);
  assert.match(wf, /fetch-depth: 0/);
  assert.match(wf, /node scripts\/version-bump\.ts/);
  assert.match(wf, /git commit -q -am "chore\(version\): \$VERSION"/);
  // Commits mit dem GITHUB_TOKEN lösen ios.yml nicht aus; Run workflow schon, und das Gate zählt solche Läufe
  assert.match(wf, /gh workflow run ios\.yml --ref "\$BRANCH" -f upload=true/);
  // develop nimmt nur PRs an: Mit Release-Bot pusht dessen Token (löst ios.yml selbst aus), dann kein zweiter Start
  assert.match(wf, /uses: actions\/create-github-app-token@/);
  assert.match(wf, /token: \$\{\{ steps\.bot\.outputs\.token \|\| github\.token \}\}/);
  assert.match(wf, /if: steps\.bump\.outputs\.changed == 'true' && steps\.bot\.outputs\.token == ''/);
  const ios = read('.github/workflows/ios.yml');
  assert.match(ios, /workflow_dispatch:\n\s+inputs:\n\s+upload:/);
  assert.match(read('scripts/release-gate.ts'), /UPLOAD_EVENTS: readonly string\[\] = \['push', 'workflow_dispatch'\]/);
});

test('Release-PR prüft Release Notes und Store-Texte, bevor gemergt wird', () => {
  const gate = read('.github/workflows/release-gate.yml');
  const notes = gate.indexOf('run: node scripts/store-metadata.ts');
  assert.ok(notes > 0, 'Release-Gate prüft die Release Notes');
  assert.match(gate.slice(gate.lastIndexOf('- name:', notes), notes), /if: github\.event_name == 'pull_request'/);
  const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
  assert.equal(pkg.scripts['version:bump'], 'node scripts/version-bump.ts');
});
