// Anbindung an die Release-Pipeline (EliasSteffen/App-Store-App-Release-Template): app-release.json passt zum Projekt, alle Workflows
// rufen dieselbe Version auf, und die Namen der Pflicht-Checks bleiben. Die Logik selbst testet die Pipeline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NATIVE_VERSION_FILE } from '../scripts/native-fingerprint.ts';

const read = (p: string): string => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const workflows = readdirSync(new URL('../.github/workflows/', import.meta.url)).map((f) => ({ f, text: read(`.github/workflows/${f}`) }));

interface AppRelease {
  bundleId: string; versionFile: string; releaseNotes: string; deployWorkflow: string; requiredChecks: string[];
  ios: { project: string; infoPlist: string; requiredEntitlements: string[] };
  commands: { check: string; prepare: string }; liveUpdate: { nativeVersionFile: string };
}

test('app-release.json: Dateien gibt es, Bundle-ID wie in Capacitor, Passkeys und Universal Links Pflicht', () => {
  const c = JSON.parse(read('app-release.json')) as AppRelease;
  for (const p of [c.versionFile, c.releaseNotes, c.ios.project, c.ios.infoPlist, c.liveUpdate.nativeVersionFile, `.github/workflows/${c.deployWorkflow}`]) {
    assert.ok(existsSync(fileURLToPath(new URL(`../${p}`, import.meta.url))), p);
  }
  assert.equal(c.bundleId, (JSON.parse(read('capacitor.config.json')) as { appId: string }).appId);
  assert.equal(c.liveUpdate.nativeVersionFile, NATIVE_VERSION_FILE);
  assert.deepEqual(c.ios.requiredEntitlements, ['webcredentials:', 'applinks:']);
  // Kein Build geht ungetestet nach TestFlight
  assert.match(c.commands.check, /typecheck.*npm test/);
  assert.equal(c.commands.prepare, 'npm run ios:sync');
  for (const job of c.requiredChecks) assert.match(read('.github/workflows/deploy.yml'), new RegExp(`\\n {2}${job}:\\n`));
});

test('Workflows: eine Version der Pipeline für alle, nichts ruft mehr eigene Release-Skripte auf', () => {
  const refs = workflows.flatMap(({ f, text }) =>
    [...text.matchAll(/uses: EliasSteffen\/App-Store-App-Release-Template\/\.github\/workflows\/([\w-]+)\.yml@(\S+)/g)].map((m) => ({ f, name: m[1]!, ref: m[2]! })));
  assert.equal(new Set(refs.map((r) => r.ref)).size, 1, JSON.stringify(refs));
  assert.deepEqual([...new Set(refs.map((r) => r.name))].sort(), ['app-review-poll', 'app-store', 'ios', 'release-gate', 'store-promo', 'tag', 'version']);
  for (const { f, text } of workflows) {
    for (const m of text.matchAll(/node (scripts\/\S+\.ts)/g)) assert.ok(existsSync(fileURLToPath(new URL(`../${m[1]!}`, import.meta.url))), `${f}: ${m[1]!}`);
  }
});

test('Produktion erst nach dem Release-Gate, Tag nach dem Deploy; Namen der Pflicht-Checks', () => {
  const deploy = read('.github/workflows/deploy.yml');
  assert.match(deploy, /release-gate:\n\s+name: Release-Gate\n\s+if: .*refs\/heads\/release.*\n\s+uses: \S+\/release-gate\.yml@/);
  assert.match(deploy, /needs: \[test, release-gate\]/);
  assert.match(deploy, /tag:\n\s+name: Tag\n\s+needs: deploy\n/);
  assert.match(read('.github/workflows/ios.yml'), /\n {2}ios:\n {4}needs: app\n {4}if: always\(\)/);
  assert.match(read('.github/workflows/release-gate.yml'), /name: Release-Gate\n {4}uses:/);
});

test('öffentliches Repo: Kontaktdaten für die Prüfung und erzeugte Dateien sind ignoriert', () => {
  const ignore = read('.gitignore').split('\n');
  for (const p of ['fastlane/metadata/*/release_notes.txt', 'fastlane/metadata/review_information/', '.pipeline/']) assert.ok(ignore.includes(p), p);
});
