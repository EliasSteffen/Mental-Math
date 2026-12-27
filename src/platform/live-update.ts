// Live-Updates in der iOS-App (docs/PLAN-live-updates.md): verdrahtet die reine Logik (core/live-update.ts) mit dem
// eigenen Plugin LiveUpdate (ios/App/App/LiveUpdatePlugin.swift: umschalten, Wächter, Startschutz), dem Dateisystem
// und CapacitorHttp. Nur in der App geladen (platform/index.ts importiert dynamisch); die Website bleibt unberührt.
// Geprüft, geladen und angewendet wird nur beim Öffnen der App, im Ladebildschirm (docs/PLAN-ladebildschirm.md).
//
// Bundles liegen in Library/NoCloud/ionic_built_snapshots/<id>/ – dort sucht Capacitor einen gespeicherten
// serverBasePath beim Start. Zustand (vorgemerkt, Probelauf, schwarze Liste) in localStorage: gilt für alle Bundles,
// weil alle unter derselben Origin capacitor://localhost laufen.
import { BUILD_INFO } from '../generated/build-info.ts';
import { PUBLIC_CONFIG } from '../generated/public-config.ts';
import {
  READY_TIMEOUT_MS, betaAllowed, bootStep, channelFor, checkStep, downloadedStep, fromBase64, keepIds, parseState,
  readManifest, readyStep, sha256Hex, toBase64, updatedTo,
  type LiveBundle, type LiveChannel, type LiveFile, type LiveState, type Running,
} from '../core/live-update.ts';
import type { Probe } from '../core/launch-check.ts';
import { liveUpdatePlugin, loadNative, type LiveUpdateInfo } from './native.ts';

const KEY = 'mm-live-update';
/** relativ zu Directory.Library (Capacitor: CAPBridgeViewController.instanceDescriptor) */
const SNAPSHOTS = 'NoCloud/ionic_built_snapshots';
const HTTP_TIMEOUT_MS = 20_000;
const PARALLEL = 4;
const NONE: Probe = { kind: 'none' };

function log(...args: unknown[]): void {
  console.info('[live-update]', ...args);
}

function load(): LiveState {
  try { return parseState(globalThis.localStorage.getItem(KEY)); } catch { return parseState(null); }
}

function save(s: LiveState): void {
  try { globalThis.localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* Speicher nicht verfügbar */ }
}

const runningOf = (info: { running: string | null }): Running => ({ id: info.running, version: BUILD_INFO.version });

function channelConfig(channel: LiveChannel): { url: string; keys: readonly string[] } {
  return channel === 'beta'
    ? { url: PUBLIC_CONFIG.liveUpdateBetaUrl, keys: PUBLIC_CONFIG.liveUpdateBetaKeys }
    : { url: PUBLIC_CONFIG.liveUpdateUrl, keys: PUBLIC_CONFIG.liveUpdateKeys };
}

export interface BootResult {
  /** 'reload': Die WebView lädt gleich ein anderes Bundle – nichts zeichnen. */
  action: 'ok' | 'reload';
  /** Erster Start nach einem Wechsel: neue Version (für „Aktualisiert auf …“), sonst null */
  updatedTo: string | null;
}

/** Offenen Probelauf auswerten, Reset oder vorgemerktes Bundle anwenden (beim Start und per „Jetzt aktualisieren“). */
async function applyStaged(state: LiveState): Promise<BootResult> {
  const lu = await liveUpdatePlugin();
  const info = await lu.info();
  const running = runningOf(info);
  const r = bootStep(state, { running, nativeVersion: info.nativeVersion, failed: info.failed });
  save(r.state);
  if (r.action.kind === 'trial') {
    log('Probelauf', r.action.id);
    try {
      await lu.trial({ id: r.action.id, timeoutMs: READY_TIMEOUT_MS });
      return { action: 'reload', updatedTo: null };
    } catch (e) {
      // Bundle fehlt oder ist unvollständig: gleich als fehlgeschlagen merken, weiter mit dem laufenden
      log('Probelauf nicht möglich', e);
      save(bootStep(r.state, { running, nativeVersion: info.nativeVersion, failed: [r.action.id] }).state);
      return { action: 'ok', updatedTo: null };
    }
  }
  if (r.action.kind === 'reset') {
    log('zurück zum eingebauten Bundle');
    await lu.reset();
    return { action: 'reload', updatedTo: null };
  }
  return { action: 'ok', updatedTo: updatedTo(r.state, running) };
}

/**
 * Beim Start, bevor die Oberfläche zeichnet: offenen Probelauf auswerten, Reset oder vorgemerktes Bundle anwenden.
 * Ohne Zustand (nie ein Update) sofort fertig.
 */
export async function bootLiveUpdate(): Promise<BootResult> {
  const state = load();
  if (!state.pending && !state.trial && !state.reset) return { action: 'ok', updatedTo: null };
  return applyStaged(state);
}

/* ---------- Ladebildschirm: prüfen, laden, anwenden ---------- */

/** Liegt etwas fertig bereit (vorgemerktes Bundle nach „Überspringen“, Reset)? Ohne Netz. */
export function liveUpdateStaged(): boolean {
  const s = load();
  return s.pending !== null || s.reset;
}

/** Vorgemerktes anwenden (Probelauf bzw. Reset); true = die WebView lädt gleich neu. */
export async function applyLiveUpdate(): Promise<boolean> {
  return (await applyStaged(load())).action === 'reload';
}

/** Läuft ein Download (auch nach „Überspringen“)? Dann prüft niemand erneut, und das Aufräumen lässt ihn in Ruhe. */
let downloading = false;

/**
 * Manifest holen (CapacitorHttp, Frist timeoutMs), Signatur und Regeln prüfen. Liefert ein passendes Bundle zum Laden,
 * 'staged' bei einem verlangten Reset, sonst nichts. Wirft nie.
 */
export async function probeLiveUpdate(timeoutMs: number): Promise<Probe> {
  if (downloading) return NONE;
  try {
    const now = Date.now();
    const lu = await liveUpdatePlugin();
    const info = await lu.info();
    const state = load();
    const channel = channelFor(info.testFlight, state.beta, state.unlocked);
    const { url, keys } = channelConfig(channel);
    if (!url || !keys.length) return NONE; // Not-Aus im Build: kein vertrauter Schlüssel
    save({ ...state, lastCheck: now });

    const m = await loadNative();
    const res = await m.CapacitorHttp.get({
      url: `${url}?t=${now}`, connectTimeout: timeoutMs, readTimeout: timeoutMs, responseType: 'json',
    });
    if (res.status !== 200) { log('kein Manifest', res.status); return NONE; }
    const read = await readManifest(res.data, keys, channel);
    if (!read.ok) { log('Manifest verworfen:', read.error); return NONE; }
    if (downloading) return NONE;

    const running = runningOf(info);
    const r = checkStep(load(), read.value, { running, nativeVersion: info.nativeVersion, channel });
    save(r.state);
    const next = r.action.kind === 'download' ? r.action.bundle : null;
    await cleanup(r.state, running, next?.id ?? null);
    if (r.state.reset && running.id !== null) return { kind: 'staged' };
    if (!next) { log(r.action.kind === 'none' ? r.action.reason : ''); return NONE; }

    const createdAt = read.value.createdAt;
    return {
      kind: 'offer',
      offer: { version: next.version, download: (onProgress) => fetchBundle(next, url, channel, createdAt, onProgress) },
    };
  } catch (e) {
    log('Prüfung fehlgeschlagen', e);
    return NONE;
  }
}

/** Bundle laden und vormerken; gilt sofort (Ladebildschirm wendet es an) oder nach „Überspringen“ beim nächsten Öffnen. */
async function fetchBundle(
  bundle: LiveBundle, url: string, channel: LiveChannel, createdAt: string, onProgress: (done: number, total: number) => void,
): Promise<void> {
  if (downloading) throw new Error('Download läuft schon');
  downloading = true;
  try {
    log('lade', bundle.version, bundle.id);
    await download(bundle, url, onProgress);
    save(downloadedStep(load(), bundle, channel, createdAt));
    log('bereit', bundle.version, bundle.id);
  } catch (e) {
    log('Download fehlgeschlagen', e);
    throw e;
  } finally {
    downloading = false;
  }
}

/** Datei aus dem laufenden Bundle (gleiche Origin), wenn sie unverändert ist – spart den Download. */
async function localCopy(f: LiveFile): Promise<string | null> {
  try {
    const res = await fetch(f.path, { cache: 'no-store' });
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    return bytes.length === f.size && (await sha256Hex(bytes)) === f.sha256 ? toBase64(bytes) : null;
  } catch {
    return null;
  }
}

/** Datei vom Server (CapacitorHttp: ohne CORS), Größe und SHA-256 geprüft; als Base64. */
async function remoteCopy(f: LiveFile, origin: string): Promise<string> {
  const m = await loadNative();
  const res = await m.CapacitorHttp.get({
    url: `${origin}${f.path}`, responseType: 'arraybuffer', connectTimeout: HTTP_TIMEOUT_MS, readTimeout: HTTP_TIMEOUT_MS,
  });
  if (res.status !== 200 || typeof res.data !== 'string') throw new Error(`${f.path}: HTTP ${res.status}`);
  const bytes = fromBase64(res.data);
  if (!bytes || bytes.length !== f.size || (await sha256Hex(bytes)) !== f.sha256) throw new Error(`${f.path}: Hash passt nicht`);
  return res.data;
}

/**
 * Bundle nach SNAPSHOTS/<id>/ schreiben. index.html zuletzt: Das native Plugin startet nur Ordner mit index.html,
 * und vorgemerkt wird erst nach dem letzten geprüften Schreiben – ein abgebrochener Download wird nie gestartet und beim
 * nächsten Aufräumen gelöscht.
 */
async function download(bundle: LiveBundle, manifestUrl: string, onProgress: (done: number, total: number) => void): Promise<void> {
  const m = await loadNative();
  const dir = `${SNAPSHOTS}/${bundle.id}`;
  const origin = new URL(manifestUrl).origin;
  await m.Filesystem.rmdir({ path: dir, directory: m.Directory.Library, recursive: true }).catch(() => undefined);
  const files = [...bundle.files].sort((a, b) => Number(a.path === '/index.html') - Number(b.path === '/index.html'));
  const last = files.pop();
  let fetched = 0;
  let done = 0;
  const total = bundle.files.length;
  const write = async (f: LiveFile): Promise<void> => {
    let data = await localCopy(f);
    if (data === null) { data = await remoteCopy(f, origin); fetched++; }
    await m.Filesystem.writeFile({ path: `${dir}${f.path}`, data, directory: m.Directory.Library, recursive: true });
    onProgress(++done, total);
  };
  for (let i = 0; i < files.length; i += PARALLEL) await Promise.all(files.slice(i, i + PARALLEL).map(write));
  if (last) await write(last);
  log(`${bundle.files.length} Dateien, davon ${fetched} geladen`);
}

/** Alte Bundles und abgebrochene Downloads löschen; behalten: laufendes, vorgemerktes, im Probelauf, gleich zu ladendes. */
async function cleanup(state: LiveState, running: Running, next: string | null): Promise<void> {
  const m = await loadNative();
  const keep = keepIds(state, running);
  if (next) keep.add(next);
  let names: string[];
  try {
    const r = await m.Filesystem.readdir({ path: SNAPSHOTS, directory: m.Directory.Library });
    names = r.files.map((f) => f.name);
  } catch {
    return; // noch kein Ordner
  }
  for (const name of names) {
    if (keep.has(name)) continue;
    await m.Filesystem.rmdir({ path: `${SNAPSHOTS}/${name}`, directory: m.Directory.Library, recursive: true }).catch(() => undefined);
  }
}

/** Die Oberfläche meldet sich (Wächter aus, Startbundle merken). Nach Updates sucht nur der Ladebildschirm. */
export async function liveUpdateReady(): Promise<void> {
  const lu = await liveUpdatePlugin();
  const { running } = await lu.ready();
  const before = load();
  const after = readyStep(before, runningOf({ running }));
  if (after.trial !== before.trial || after.reset !== before.reset) {
    save(after);
    if (before.trial && !after.trial) log('Probelauf bestanden', before.trial.version, before.trial.id);
  }
}

/** Für Profil → Über: Stand der Live-Updates. */
export async function liveUpdateStatus(): Promise<{ info: LiveUpdateInfo; state: LiveState; channel: LiveChannel; betaAvailable: boolean }> {
  const info = await (await liveUpdatePlugin()).info();
  const state = load();
  return {
    info, state, channel: channelFor(info.testFlight, state.beta, state.unlocked),
    betaAvailable: betaAllowed(info.testFlight, state.unlocked) && PUBLIC_CONFIG.liveUpdateBetaKeys.length > 0,
  };
}

/** Beta-Updates auf diesem Gerät auch ohne TestFlight erlauben (versteckt, Profil → Hilfe & Info, 7 × „Build“). */
export function unlockLiveUpdateBeta(): void {
  save({ ...load(), unlocked: true });
}

/** Beta-Updates ein/aus (TestFlight oder freigeschaltet); gilt ab dem nächsten Öffnen der App. */
export function setLiveUpdateBeta(on: boolean): void {
  // seen bleibt je Kanal; beim Wechsel zählt das nächste Manifest des neuen Kanals
  save({ ...load(), beta: on, pending: null });
}
