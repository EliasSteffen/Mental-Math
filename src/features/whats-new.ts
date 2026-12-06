// „Was ist neu?“ – Modal nach einem Update auf eine große Version (v14: sonst ein Punkt am Profil) und vollständiger Changelog.
import type { Release, ReleaseNote } from '../types.ts';
import { getLang, locale, t } from '../i18n/index.ts';
import { BUILD_INFO } from '../generated/build-info.ts';
import { RELEASES, releasesSince } from '../releases.ts';
import { getSettings, setSettings } from '../data/storage.ts';
import { markNewsSeen, newsAction } from './news.ts'; // v14 Abschluss P2
import { clearNewsDots } from '../ui/news-dot.ts';
import { h } from '../ui/dom.ts';
import { markNavHintSeen } from '../core/nav-hint.ts';
import { openModal } from '../ui/modal.ts';
import { toast } from '../ui/toast.ts';
import { liveUpdatedTo } from '../platform/index.ts';

const MAX_SHOWN = 3;

/** Einzige Stelle der Sprachwahl: aktuelle Sprache. */
function noteText(n: ReleaseNote): string {
  return n[getLang()];
}

/** 'YYYY-MM-DD' lokalisiert (lokales Datum, ohne Zeitzonen-Versatz). */
export function fmtIsoDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium' }).format(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

function releaseBlock(r: Release): HTMLElement {
  return h('section', { class: 'release' },
    h('h3', {}, t('release.version', { version: r.version, date: fmtIsoDate(r.date) })),
    h('p', { class: 'release-title' }, noteText(r.title)),
    h('ul', {}, ...r.highlights.map((hl) => h('li', {}, noteText(hl)))),
  );
}

function body(releases: Release[]): HTMLElement {
  return h('div', { class: 'releases' }, ...releases.map(releaseBlock));
}

/** Modal „Was ist neu in …?“ für die Releases seit `seen` (ohne neue: ganzer Verlauf). */
function openWhatsNew(seen: string, onClose?: () => void): void {
  const list: Release[] = releasesSince(seen).slice(0, MAX_SHOWN);
  if (list.length === 0) { openChangelog(); onClose?.(); return; }
  const tour = list.find((r) => r.tour)?.tour;
  let wantsTour = false;
  openModal({
    title: t('release.whatsNew', { version: BUILD_INFO.version }),
    body: body(list),
    actions: tour
      ? [{ label: t('release.later') }, { label: t('release.showMe'), primary: true, onClick: () => { wantsTour = true; } }]
      : [{ label: t('release.letsGo'), primary: true }],
    // Erst nach dem Schließen: onClose merkt sich die Version noch in den echten Daten
    onClose: () => {
      onClose?.();
      if (tour && wantsTour) void import('./tour.ts').then((m) => { m.startTour(tour, { onEnd: (end) => { if (end === 'done') markNavHintSeen(); } }); }); // Rundgang gesehen = Hinweis erledigt (v11 T)
    },
  });
}

export function maybeShowWhatsNew(): void {
  const seen: string = getSettings().lastSeenVersion;
  // iOS-App, erster Start nach einem Live-Update: kurze Bestätigung statt Modal, „Was ist neu?“ auf Wunsch
  const live = liveUpdatedTo();
  if (live !== null) {
    setSettings({ lastSeenVersion: BUILD_INFO.version });
    toast(t('common.liveUpdateDone', { version: live }), {
      kind: 'success', durationMs: 8000,
      action: { label: t('common.liveUpdateWhatsNew'), onClick: () => openWhatsNew(seen) },
    });
    return;
  }
  // v14: von selbst nur bei großen Versionen; bei kleinen bleibt die Version ungemerkt und ein Punkt zeigt die Neuigkeit
  const action = newsAction();
  if (action === 'remember') markNewsSeen();
  else if (action === 'modal') openWhatsNew(seen, markNewsSeen);
}

/** Ganzer Verlauf (Profil → Hilfe & Info → „Was ist neu?“); gilt als gelesen und nimmt die Punkte weg. */
export function openChangelog(): void {
  markNewsSeen();
  clearNewsDots();
  openModal({
    title: t('release.history'),
    body: h('div', { class: 'releases' }, ...RELEASES.map(releaseBlock)),
    actions: [{ label: t('release.close'), primary: true }],
  });
}
