// Versionsnummer automatisch, gemessen an der Version auf release:
//   develop   erster Push nach einem Release → nächste Minor-Version (2.5.0 → 2.6.0)
//   hotfix/*  erster Push → nächste Patch-Version (2.6.0 → 2.6.1)
// Weitere Pushes bis zum Release lassen sie stehen; jeder lädt einen neuen TestFlight-Build derselben Version hoch.
// Eine Major-Version (3.0.0) setzt man von Hand in package.json – die Automatik senkt nie.
// Sind die nativen Teile anders als im veröffentlichten Stand, wird minNative in ios/native-version.json die neue
// Version: Live-Updates mit diesem Stand erreichen nur Apps, die ihn haben (scripts/native-fingerprint.ts).
// Die Release Notes (src/releases.ts) schreibt man weiter selbst; der Pull Request auf release prüft, dass es sie gibt.
//   CI:     .github/workflows/version.yml (committet und startet danach den TestFlight-Build)
//   lokal:  npm run version:bump   (z. B. ohne GitHub Actions vor npm run local:testflight)
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareVersions } from '../src/releases.ts';
import { NATIVE_VERSION_FILE, type NativeVersion } from './native-fingerprint.ts';

const ROOT: string = fileURLToPath(new URL('..', import.meta.url));

export type BumpKind = 'develop' | 'hotfix';

/** Welche Erhöhung ein Branch bekommt; andere Branches bekommen keine */
export function kindOf(branch: string): BumpKind | null {
  if (branch === 'develop') return 'develop';
  if (branch.startsWith('hotfix/')) return 'hotfix';
  return null;
}

function parse(version: string): [number, number, number] {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  if (!m) throw new Error(`Keine Version x.y.z: „${version}“`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** Die Version, die nach dem Release `released` als nächste in den Store geht */
export function targetVersion(released: string, kind: BumpKind): string {
  const [major, minor, patch] = parse(released);
  return kind === 'develop' ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`;
}

/** Neue Version, oder null, wenn die aktuelle schon reicht (auch eine von Hand höher gesetzte) */
export function nextVersion(current: string, released: string, kind: BumpKind): string | null {
  parse(current);
  const target = targetVersion(released, kind);
  return compareVersions(current, target) >= 0 ? null : target;
}

/** package.json bzw. package-lock.json mit neuer Version (Wurzel), Format wie npm es schreibt */
export function withVersion(text: string, version: string): string {
  const json = JSON.parse(text) as { version?: string; packages?: Record<string, { version?: string }> };
  json.version = version;
  const root = json.packages?.[''];
  if (root) root.version = version;
  return `${JSON.stringify(json, null, 2)}\n`;
}

/** Native Teile anders als im Store (oder dort unbekannt): Live-Updates mit diesem Stand brauchen die neue Version */
export function nativeChanged(current: NativeVersion, released: NativeVersion | null): boolean {
  return released === null || current.fingerprint !== released.fingerprint;
}

/* ---------- CLI ---------- */

const git = (...args: string[]): string => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function output(values: Record<string, string>): void {
  const file = process.env.GITHUB_OUTPUT;
  if (file) appendFileSync(file, Object.entries(values).map(([k, v]) => `${k}=${v}\n`).join(''));
}

function main(): void {
  const branch = process.env.BRANCH?.trim() || git('rev-parse', '--abbrev-ref', 'HEAD');
  const kind = kindOf(branch);
  const pkgFile = join(ROOT, 'package.json');
  const current = (JSON.parse(readFileSync(pkgFile, 'utf8')) as { version: string }).version;
  if (!kind) {
    console.log(`${branch}: keine automatische Version (nur develop und hotfix/*), bleibt ${current}`);
    output({ changed: 'false', version: current });
    return;
  }
  git('fetch', '--quiet', 'origin', 'release');
  const released = (JSON.parse(git('show', 'origin/release:package.json')) as { version: string }).version;
  const next = nextVersion(current, released, kind);
  if (!next) {
    console.log(`${branch}: Version ${current} bleibt (release: ${released})`);
    output({ changed: 'false', version: current });
    return;
  }
  writeFileSync(pkgFile, withVersion(readFileSync(pkgFile, 'utf8'), next));
  const lockFile = join(ROOT, 'package-lock.json');
  writeFileSync(lockFile, withVersion(readFileSync(lockFile, 'utf8'), next));

  const nativeFile = join(ROOT, NATIVE_VERSION_FILE);
  const native = JSON.parse(readFileSync(nativeFile, 'utf8')) as NativeVersion;
  let releasedNative: NativeVersion | null = null;
  try { releasedNative = JSON.parse(git('show', `origin/release:${NATIVE_VERSION_FILE}`)) as NativeVersion; } catch { /* auf release noch nicht vorhanden */ }
  const stamp = nativeChanged(native, releasedNative) && compareVersions(native.minNative, next) < 0;
  if (stamp) writeFileSync(nativeFile, `${JSON.stringify({ ...native, minNative: next }, null, 2)}\n`);

  console.log(`${branch}: Version ${current} → ${next} (release: ${released})${stamp ? `, minNative → ${next} (native Teile geändert)` : ''}`);
  console.log(`Release Notes für ${next} in src/releases.ts ergänzen, bevor der Pull Request auf release gemergt wird.`);
  output({ changed: 'true', version: next });
}

if (import.meta.main) main();
