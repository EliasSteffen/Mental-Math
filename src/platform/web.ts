// Website/PWA: Browser-APIs der Plattform-Schicht (Service Worker, Vibration, Download, Web Share).
import type { Probe } from '../core/launch-check.ts';
import { createReloadFlow, type ReloadFlow } from '../features/pwa-update.ts';

/** Kommt nach SKIP_WAITING kein controllerchange (z. B. schon in einem anderen Tab aktiviert), trotzdem neu laden (ms). */
const APPLY_FALLBACK_MS = 4_000;

/** Service Worker nur unter https oder localhost. */
function swAllowed(): boolean {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  const { protocol, hostname } = location;
  return protocol === 'https:' || hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

let reloads: ReloadFlow | null = null;

/** Einmal verdrahtet: Aktiviert ein Tab die neue Version, laden die übrigen neu (features/pwa-update.ts). */
function watchReloads(): ReloadFlow {
  if (reloads) return reloads;
  const container = navigator.serviceWorker;
  const flow = createReloadFlow({ hash: () => location.hash, reload: () => { location.reload(); } }, container.controller !== null);
  container.addEventListener('controllerchange', () => flow.controllerChanged());
  window.addEventListener('hashchange', () => flow.routeChanged());
  reloads = flow;
  return flow;
}

/**
 * Registriert den Service Worker (nur https oder localhost); Fehler werden verschluckt. Nach neuen Versionen sucht nur
 * der Ladebildschirm beim Öffnen (webProbeUpdate); eine neue Version wartet im SW, bis er sie anwendet.
 */
export function registerSW(): void {
  try {
    if (!swAllowed()) return;
    watchReloads();
    const p = (): void => { navigator.serviceWorker.register('/sw.js').catch(() => {}); };
    if (document.readyState === 'complete') p();
    else window.addEventListener('load', p, { once: true });
  } catch { /* ignorieren */ }
}

/** Wartet schon eine fertig installierte neue Version (z. B. nach „Überspringen“)? */
export async function webUpdateStaged(): Promise<boolean> {
  try {
    if (!swAllowed() || !navigator.serviceWorker.controller) return false;
    const reg = await navigator.serviceWorker.getRegistration();
    return Boolean(reg?.waiting) && !reg?.installing;
  } catch {
    return false;
  }
}

/**
 * Nach einer neuen Version fragen (sw.js neu laden). Erstbesuch ohne Service Worker: nichts zu prüfen. Die Frist setzt
 * der Ladebildschirm (core/launch-check.ts); wirft nie.
 */
export async function webProbeUpdate(): Promise<Probe> {
  const none: Probe = { kind: 'none' };
  try {
    if (!swAllowed() || !navigator.serviceWorker.controller) return none;
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return none;
    if (!reg.installing && !reg.waiting) await reg.update();
    const worker = reg.installing;
    if (!worker) return reg.waiting ? { kind: 'staged' } : none;
    return { kind: 'offer', offer: { version: null, download: (onProgress) => installed(worker, onProgress) } };
  } catch {
    return none; // offline, sw.js nicht erreichbar
  }
}

/** Wartet, bis die neue Version installiert ist (Precache vollständig); meldet den Fortschritt des Service Workers. */
function installed(worker: ServiceWorker, onProgress: (done: number, total: number) => void): Promise<void> {
  const container = navigator.serviceWorker;
  return new Promise<void>((resolve, reject) => {
    const onMessage = (e: MessageEvent): void => {
      const d = e.data as { type?: unknown; done?: unknown; total?: unknown } | null;
      if (d?.type === 'PRECACHE_PROGRESS' && typeof d.done === 'number' && typeof d.total === 'number') onProgress(d.done, d.total);
    };
    const settle = (): void => {
      if (worker.state === 'parsed' || worker.state === 'installing') return;
      container.removeEventListener('message', onMessage);
      worker.removeEventListener('statechange', settle);
      if (worker.state === 'redundant') reject(new Error('Installation der neuen Version fehlgeschlagen'));
      else resolve();
    };
    container.addEventListener('message', onMessage);
    container.startMessages();
    worker.addEventListener('statechange', settle);
    settle();
  });
}

/** Wartende Version aktivieren und neu laden; false = es wartet keine (mehr). */
export async function webApplyUpdate(): Promise<boolean> {
  try {
    if (!swAllowed() || !navigator.serviceWorker.controller) return false;
    const reg = await navigator.serviceWorker.getRegistration();
    const waiting = reg?.waiting;
    if (!waiting) return false;
    const flow = watchReloads();
    flow.request();
    waiting.postMessage({ type: 'SKIP_WAITING' });
    setTimeout(() => { flow.reloadNow(); }, APPLY_FALLBACK_MS);
    return true;
  } catch {
    return false;
  }
}

/** Kurze Vibration, wenn das Gerät sie kann. Ohne vorherige Nutzergeste (z. B. Parallel-Stream direkt nach dem Laden)
 * blockiert der Browser vibrate() und meldet einen Fehler – dann still. */
/**
 * App-Cache zurücksetzen (Notfall bei leerer Seite): Service Worker abmelden und dessen Caches löschen, dann neu laden.
 * Trainingsdaten (IndexedDB, localStorage) bleiben unberührt.
 */
export async function webResetAppCache(): Promise<void> {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
    await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
  } catch { /* ohne Service Worker */ }
  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('mentalmath-')).map((k) => caches.delete(k)));
  } catch { /* Cache API nicht verfügbar */ }
  location.reload();
}

export function webHaptic(ms: number): void {
  try {
    if (typeof navigator === 'undefined' || !('vibrate' in navigator)) return;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    navigator.vibrate(ms);
  } catch { /* ignorieren */ }
}

export function webSaveFile(name: string, mime: string, text: string): Promise<boolean> {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return Promise.resolve(true);
}

/** 'saved': Bild heruntergeladen, weil der Browser keine Dateien teilen kann (shareImage) */
export type ShareResult = 'shared' | 'cancelled' | 'copied' | 'failed' | 'saved';

/** Teilen-Menü des Systems, sonst in die Zwischenablage. */
export async function webShareText(text: string): Promise<ShareResult> {
  if (typeof navigator.share === 'function') {
    try { await navigator.share({ text }); return 'shared'; } catch { return 'cancelled'; }
  }
  if (!navigator.clipboard) return 'cancelled';
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch { return 'failed'; }
}

/** Datei als Download anbieten (Anker + Objekt-URL wie webSaveFile). */
function downloadBlob(blob: Blob, name: string): boolean {
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

/**
 * Bild über das Teilen-Menü (Web Share mit Datei), sonst als PNG herunterladen. Kein await vor share():
 * der Aufruf muss noch in der Nutzergeste liegen. Abbruch → 'cancelled'; andere Fehler → Download.
 */
export async function webShareImage(blob: Blob, name: string, text: string): Promise<ShareResult> {
  const data: ShareData = { files: [new File([blob], name, { type: blob.type || 'image/png' })], text };
  if (typeof navigator.share === 'function' && navigator.canShare?.(data) === true) {
    try {
      await navigator.share(data);
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
    }
  }
  return downloadBlob(blob, name) ? 'saved' : 'failed';
}
