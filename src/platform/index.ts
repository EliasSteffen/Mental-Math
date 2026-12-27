// Plattform-Schicht: die einzige Stelle, an der sich Website (Browser/PWA) und iOS-App (Capacitor) unterscheiden.
// Feature-Code ruft nur diese Funktionen auf; tests/platform-guard.test.ts verbietet Web-only-APIs außerhalb von src/platform/.
import { PUBLIC_CONFIG } from '../generated/public-config.ts';
import type { PasskeyAuthOptions } from '../vendor/auth.ts';
import { appStorePlugin, loadNative, nativeIfLoaded, nativeLaunchRoute, onNativePause, onNativeResume, startNative, swipeBackPlugin } from './native.ts';
import { storeVersionOf } from '../features/app-update.ts';
import type { Probe } from '../core/launch-check.ts';
import {
  registerSW, webApplyUpdate, webHaptic, webProbeUpdate, webResetAppCache, webSaveFile, webShareImage, webShareText,
  webUpdateStaged,
} from './web.ts';
import type { ShareResult } from './web.ts';

export type { ShareResult } from './web.ts';

/** Läuft die App in der iOS-Hülle? */
export function isNative(): boolean {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.() === true) return true;
  return typeof location !== 'undefined' && location.protocol === 'capacitor:';
}

/** Adresse eines API-Pfads ('/api/…'): relativ auf der Website, absolut in der App. */
export function apiUrl(path: string): string {
  return isNative() ? `${PUBLIC_CONFIG.apiOrigin}${path}` : path;
}

/** Öffentliche Adresse der App, z. B. für geteilte Links. */
export function publicUrl(): string {
  return isNative() ? `${PUBLIC_CONFIG.apiOrigin}/` : `${location.origin}${location.pathname}`;
}

export type HapticKind = 'tap' | 'success' | 'soft';

/** Vibrationsdauer in ms je Art (bewusst kurz, nie ein Muster). */
const HAPTIC_MS: Record<HapticKind, number> = { tap: 8, success: 18, soft: 10 };

/** Kurze Haptik; in der App über die Taptic Engine. Prüft die Einstellung nicht selbst (siehe ui/fx.ts). */
export function haptic(kind: HapticKind): void {
  if (!isNative()) { webHaptic(HAPTIC_MS[kind]); return; }
  const m = nativeIfLoaded();
  if (!m) return;
  void m.Haptics.impact({ style: kind === 'success' ? m.ImpactStyle.Medium : m.ImpactStyle.Light }).catch(() => undefined);
}

/** Datei speichern: Download im Browser, Teilen-Menü („In Dateien sichern“) in der App. false = abgebrochen/fehlgeschlagen. */
export async function saveFile(name: string, mime: string, text: string): Promise<boolean> {
  if (!isNative()) return webSaveFile(name, mime, text);
  try {
    const m = await loadNative();
    const { uri } = await m.Filesystem.writeFile({ path: name, data: text, directory: m.Directory.Cache, encoding: m.Encoding.UTF8 });
    await m.Share.share({ title: name, files: [uri] });
    return true;
  } catch {
    return false;
  }
}

/** Text teilen (Teilen-Menü; im Browser ohne Web Share in die Zwischenablage). */
export async function shareText(text: string): Promise<ShareResult> {
  if (!isNative()) return webShareText(text);
  try {
    const m = await loadNative();
    await m.Share.share({ text });
    return 'shared';
  } catch {
    return 'cancelled';
  }
}

/** Blob → base64 ohne data:-Präfix (Filesystem.writeFile schreibt base64 ohne encoding als Binärdatei). */
function blobBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''));
    r.onerror = () => reject(r.error ?? new Error('FileReader'));
    r.readAsDataURL(blob);
  });
}

/**
 * Bild (PNG) mit Begleittext teilen: im Browser Web Share mit Datei, sonst Download ('saved');
 * in der App über den Cache ins Teilen-Menü wie saveFile („Bild sichern“ braucht NSPhotoLibraryAddUsageDescription).
 */
export async function shareImage(blob: Blob, fileName: string, text: string): Promise<ShareResult> {
  // synchron bis navigator.share(): die Nutzergeste muss noch gelten
  if (!isNative()) return webShareImage(blob, fileName, text);
  let m: Awaited<ReturnType<typeof loadNative>>;
  let uri: string;
  try {
    m = await loadNative();
    ({ uri } = await m.Filesystem.writeFile({ path: fileName, data: await blobBase64(blob), directory: m.Directory.Cache }));
  } catch {
    return 'failed';
  }
  try {
    await m.Share.share({ text, files: [uri] });
    return 'shared';
  } catch {
    return 'cancelled';
  }
}

/**
 * mailto:-Link (Feedback, v9 F) öffnen: im Browser die Mail-App; in der App übergibt die WebView mailto: an das System
 * (native.ts fängt nur http(s) ab). Die Seite bleibt dabei stehen.
 */
export function openMailto(url: string): void {
  location.href = url;
}

/** Notfall „App-Cache leeren“: Website ohne alten Service-Worker-Stand neu laden; in der App nur neu laden. */
export function resetAppCache(): Promise<void> {
  if (isNative()) { location.reload(); return Promise.resolve(); }
  return webResetAppCache();
}

/** v13 F: So lange wartet der Start der App höchstens auf den Link, mit dem sie geöffnet wurde (ms). */
const LAUNCH_ROUTE_WAIT_MS = 300;

/**
 * v13 F: App per Einladungslink gestartet (Universal Link)? Setzt dann dessen Route (vor dem ersten Zeichnen) und liefert
 * sie; in der App höchstens 300 ms Wartezeit. Website: null – der Link steht dort schon in der Adresse.
 */
export function launchRoute(): Promise<string | null> {
  if (!isNative()) return Promise.resolve(null);
  return nativeLaunchRoute(LAUNCH_ROUTE_WAIT_MS);
}

/** Einmal beim Start: Service Worker auf der Website, App-Einrichtung in iOS. */
export function startPlatform(): void {
  if (isNative()) startNative();
  else registerSW();
}

/**
 * Ganz am Anfang, vor dem Laden der Daten: In der App ein vorgemerktes Live-Update anwenden (docs/PLAN-live-updates.md).
 * 'reload': Die WebView lädt gleich ein anderes Bundle, nichts zeichnen. Auf der Website immer 'ok'.
 */
export async function bootPlatform(): Promise<'ok' | 'reload'> {
  if (!isNative()) return 'ok';
  try {
    const m = await import('./live-update.ts');
    const r = await m.bootLiveUpdate();
    liveUpdated = r.updatedTo;
    return r.action;
  } catch {
    return 'ok';
  }
}

/** Erster Start nach einem Live-Update: die neue Version (nach bootPlatform), sonst null. Auf der Website immer null. */
let liveUpdated: string | null = null;

/** Läuft gerade der Probelauf eines Live-Updates (erster Start nach dem Wechsel)? Dann prüft der Ladebildschirm nicht. */
export function isTrialLaunch(): boolean {
  return liveUpdated !== null;
}

let readySent = false;

/**
 * Die Oberfläche läuft: In der App bestätigt das das laufende Bundle (Wächter aus, Startschutz zurück). Im Probelauf
 * erst nach dem ersten Bild, sonst schon vor der Prüfung im Ladebildschirm (docs/PLAN-ladebildschirm.md §5.3).
 * Höchstens einmal je Start.
 */
export function appReady(): void {
  if (!isNative() || readySent) return;
  readySent = true;
  void import('./live-update.ts').then((m) => m.liveUpdateReady()).catch(() => undefined);
}

/* ---------- Updates beim Öffnen (Ladebildschirm, features/launch.ts) ---------- */

/** Liegt ein Update fertig bereit (ohne Netz)? Website: wartender Service Worker; App: vorgemerktes Bundle oder Reset. */
export async function updateStaged(): Promise<boolean> {
  if (!isNative()) return webUpdateStaged();
  try {
    return (await import('./live-update.ts')).liveUpdateStaged();
  } catch {
    return false;
  }
}

/** Nach einem Update fragen; timeoutMs gilt für das native HTTP der App. Wirft nie. */
export async function probeUpdate(timeoutMs: number): Promise<Probe> {
  if (!isNative()) return webProbeUpdate();
  try {
    return await (await import('./live-update.ts')).probeLiveUpdate(timeoutMs);
  } catch {
    return { kind: 'none' };
  }
}

/** Fertiges Update anwenden; true = die App startet gleich neu (Website: Neuladen, App: Probelauf des Bundles). */
export async function applyUpdate(): Promise<boolean> {
  if (!isNative()) return webApplyUpdate();
  try {
    return await (await import('./live-update.ts')).applyLiveUpdate();
  } catch {
    return false;
  }
}

/** App geht in den Hintergrund bzw. kommt zurück: Website über die Sichtbarkeit, App über pause/resume. */
export function onAppVisibility(onHidden: () => void, onShown: () => void): void {
  if (isNative()) {
    onNativePause(onHidden);
    onNativeResume(onShown);
    return;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') onHidden();
    else onShown();
  });
}

/** Beta-Updates (develop) an? null: nicht verfügbar – nur TestFlight-Installationen mit Beta-Schlüssel im Build. */
export async function liveUpdateBeta(): Promise<boolean | null> {
  if (!isNative()) return null;
  try {
    const m = await import('./live-update.ts');
    const s = await m.liveUpdateStatus();
    return s.betaAvailable ? s.state.beta : null;
  } catch {
    return null;
  }
}

/**
 * Beta-Updates auf diesem Gerät auch ohne TestFlight freischalten (versteckt: 7 × „Build“ unter Profil → Hilfe & Info).
 * true = der Schalter ist jetzt verfügbar; Website und Builds ohne Beta-Schlüssel: false.
 */
export async function unlockBetaUpdates(): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const m = await import('./live-update.ts');
    m.unlockLiveUpdateBeta();
    return (await m.liveUpdateStatus()).betaAvailable;
  } catch {
    return false;
  }
}

/** Beta-Updates ein/aus; gilt ab dem nächsten Öffnen der App. */
export function setLiveUpdateBeta(on: boolean): void {
  if (!isNative()) return;
  void import('./live-update.ts').then((m) => m.setLiveUpdateBeta(on)).catch(() => undefined);
}

/** Optionen für den Passkey-Client: Browser-Standard auf der Website, native Passkeys + Keychain in der App. */
export async function authOptions(): Promise<PasskeyAuthOptions> {
  if (!isNative()) return {};
  const m = await import('./native-auth.ts');
  return m.nativeAuthOptions();
}

/** Kann dieses Gerät Passkeys? In der App immer (Face ID/Touch ID), im Browser mit WebAuthn (v13: Konto-Hinweis). */
export function passkeysAvailable(): boolean {
  return isNative() || (typeof window !== 'undefined' && 'PublicKeyCredential' in window);
}

/* ---------- App Store (nur iOS) ---------- */

/** Apple-ID der App im App Store */
export const APP_STORE_ID = '6829427727';
/** App-Seite im App Store (Website: Verweis auf die iOS-App) */
export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;
/** Bundle-ID der iOS-App (appId in capacitor.config.json) */
export const APP_BUNDLE_ID = 'de.eliassteffen.mentalmath';

/** Systemdialog „App bewerten“ anfragen; ob er erscheint, entscheidet iOS. true = angefragt. */
export async function requestStoreReview(): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const p = await appStorePlugin();
    return (await p.requestReview()).requested === true;
  } catch {
    return false;
  }
}

/** App-Seite im App Store öffnen, mit writeReview gleich „Bewertung schreiben“. */
export async function openStorePage(writeReview: boolean): Promise<void> {
  if (!isNative()) return;
  try {
    const p = await appStorePlugin();
    await p.openStorePage({ appId: APP_STORE_ID, writeReview });
  } catch { /* kein App Store (z. B. Simulator) */ }
}

/**
 * Aktuelle Version im App Store oder null (noch nicht veröffentlicht, offline, Fehler); wirft nie. Natives HTTP: ohne CORS.
 * timeoutMs: Frist für Verbindung und Antwort.
 */
export async function fetchStoreVersion(timeoutMs = 10_000): Promise<string | null> {
  if (!isNative()) return null;
  try {
    const m = await loadNative();
    const res = await m.CapacitorHttp.get({
      url: `https://itunes.apple.com/lookup?bundleId=${APP_BUNDLE_ID}&country=de&t=${Date.now()}`,
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
    });
    return res.status === 200 ? storeVersionOf(res.data) : null;
  } catch {
    return null;
  }
}


/* ---------- Zurück-Wisch (nur iOS) ---------- */

/**
 * Kennt diese App das native Plugin „SwipeBack“ (ab dem App-Build mit der neuen Regel in MainViewController.swift)?
 * Dann entscheidet die Web-Schicht per reportSwipeBack(), und WebKit macht die Geste; sonst zeichnet src/ui/edge-swipe.ts sie.
 */
export function swipeBackPluginAvailable(): boolean {
  if (!isNative()) return false;
  const cap = (globalThis as { Capacitor?: { isPluginAvailable?: (n: string) => boolean; PluginHeaders?: ReadonlyArray<{ name?: string }> } }).Capacitor;
  try {
    return cap?.isPluginAvailable?.('SwipeBack') === true || (cap?.PluginHeaders?.some((p) => p.name === 'SwipeBack') ?? false);
  } catch {
    return false;
  }
}

/** Dem nativen Plugin melden, ob auf der Seite path (ohne „#“) der Zurück-Wisch gelten soll. Ohne Plugin ohne Wirkung. */
export function reportSwipeBack(path: string, enabled: boolean): void {
  if (!swipeBackPluginAvailable()) return;
  void swipeBackPlugin().then((p) => p.set({ path, enabled })).catch(() => undefined);
}
