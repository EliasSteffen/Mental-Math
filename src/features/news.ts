// Ungelesene Neuigkeiten (v14 Abschluss P2): Zustand aus den Einstellungen für Profil-Knopf, Seitenleiste, Profil und
// „Was ist neu?“. Bewusst ohne UI-Importe, damit ui/account-button.ts es nutzen kann, ohne einen Kreis zu bilden.
import { BUILD_INFO } from '../generated/build-info.ts';
import { getAttempts, getSettings, setSettings } from '../data/storage.ts';
import { releasesSince } from '../releases.ts';
import { whatsNewAction, type WhatsNewAction } from '../core/whats-new.ts';

/** Was „Was ist neu?“ für diese Version tun soll (core/whats-new.ts). */
export function newsAction(): WhatsNewAction {
  const seen = getSettings().lastSeenVersion;
  return whatsNewAction({ seen, current: BUILD_INFO.version, attempts: getAttempts().length, since: releasesSince(seen) });
}

/** Punkt zeigen: nur kleine Versionen seit dem letzten Lesen. */
export const newsPending = (): boolean => newsAction() === 'dot';

/** „Was ist neu?“ gelesen bzw. gezeigt: diese Version merken. */
export function markNewsSeen(): void {
  if (getSettings().lastSeenVersion !== BUILD_INFO.version) setSettings({ lastSeenVersion: BUILD_INFO.version });
}
