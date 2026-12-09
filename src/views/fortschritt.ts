// Tab „Fortschritt“ (v14 Papier, #/fortschritt): drei Kennzahlen der Woche, die Aufgabentypen als Feldstreifen je
// Abschnitt (sicher, offen, neu sicher umrandet, als Nächstes in Akzentfarbe), genau ein Knopf „Gezielt üben“ und drei
// Zeilen: Fehlermuster, Erfolge (Liga, Orden, Shop) und Alle Statistiken (die bisherige Seite, #/fortschritt/statistik).
// Alle Daten liegen synchron vor (E22).
import { CATEGORIES } from '../core/catalog.ts';
import { BADGES } from '../core/badges.ts';
import { on } from '../core/features.ts';
import { firstOpen, masteryMap, weakestSection } from '../core/mastery-map.ts';
import { fmt } from '../core/numbers.ts';
import { recommendation } from '../core/progress.ts';
import { overall } from '../core/scoring.ts';
import { getActivity, getAttempts, getReviews, getSettings } from '../data/storage.ts';
import { rewardView } from '../features/rewards.ts';
import { activeFrame } from '../features/shop.ts';
import { xpView } from '../features/xp.ts';
import { t } from '../i18n/index.ts';
import { app, appendChildren, h } from '../ui/dom.ts';
import { backLink, button, largeTitle, list, row } from '../ui/kit.ts';
import { leagueEmblem } from '../ui/league-badge.ts';
import { masteryStrip, sectionName } from '../ui/mastery-chart.ts';
import { PATTERNS, rememberView } from './progress.ts';
import { accuracyOf, attemptsLastDays, minutesLastDays, patternCounts } from './progress-data.ts';

/** Fenster der Fehlermuster (wie auf der Statistik-Seite). */
const PATTERN_WINDOW = 50;
const DAY = 86_400_000;

export function renderFortschritt(): void {
  const attempts = getAttempts();
  const settings = getSettings();
  const now = Date.now();

  // Kennzahlen der Woche
  const week = attemptsLastDays(attempts, now, 7);
  const accuracy = accuracyOf(week);
  const skill = overall(attempts).score;
  const kpis = h('dl', { class: 'fk-kpis' },
    ...[
      [t('analyse.kpiSkill'), skill === null ? '–' : String(skill)],
      [t('analyse.kpiAccuracy'), accuracy === null ? '–' : t('analyse.percent', { n: Math.round(accuracy * 100) })],
      [t('analyse.kpiMinutes'), fmt(minutesLastDays(getActivity(), now, 7), 0)],
    ].map(([label, value]) => h('div', null, h('dt', null, label), h('dd', null, value))));

  // Aufgabentypen: neu sicher = seit 7 Tagen; als Nächstes = die Empfehlung von Heute
  const map = masteryMap({ attempts, before: attempts.filter((a) => a.ts < now - 7 * DAY), enabled: settings.enabledCategories });
  const next = recommendation(attempts, getReviews(), now, { enabledCategories: settings.enabledCategories }).subtype;
  const weakest = weakestSection(map);
  const head = h('p', { class: 'fk-sec' },
    h('span', null, map.fresh === 0 ? t('fokus.typesSolid') : map.fresh === 1 ? t('fokus.typesFreshOne') : t('fokus.typesFresh', { n: map.fresh })),
    h('span', { class: 'num' }, `${map.solid}/${map.total}`));
  const strips = h('ul', { class: 'prog-strips', 'aria-label': t('fokus.mapAria', { solid: map.solid, total: map.total }) },
    ...map.sections.map((s) => {
      const weak = s.id === weakest?.id;
      const name = sectionName(s.id);
      return h('li', { class: `prog-strip${weak ? ' is-weak' : ''}` },
        h('p', { class: 'prog-strip-head' },
          h('span', null, weak ? t('fokus.sectionOpen', { name, n: s.total - s.solid }) : name),
          h('span', { class: 'num' }, `${s.solid}/${s.total}`)),
        masteryStrip(s, { next }));
    }));

  // Gezielt üben: die Kategorie des ersten offenen Typs im schwächsten Abschnitt; alles sicher → gemischt
  const target = weakest ? firstOpen(weakest) : null;
  const targetCat = target ? CATEGORIES.find((c) => c.id === target.category) : undefined;
  const go = target && targetCat
    ? button({ label: t('fokus.focusGo'), meta: targetCat.name, href: `#/train/${target.category}`, kind: 'primary', full: true, class: 'fk-go prog-go' })
    : button({ label: t('analyse.ctaMixed'), href: '#/train/all', kind: 'primary', full: true, class: 'fk-go prog-go' });

  // Zeilen: Fehlermuster (häufigstes der letzten 50 Aufgaben), Erfolge, Alle Statistiken
  const { counts } = patternCounts(attempts, PATTERN_WINDOW);
  const top = PATTERNS.map(([k, key]) => ({ label: t(key), n: counts[k] })).sort((a, b) => b.n - a.n)[0];
  const xp = xpView();
  const v = rewardView();
  const earned = BADGES.filter((b) => (v.badges[b.id] ?? 0) > 0).length;
  const rows = list([
    row({
      icon: 'wrench', label: t('fokus.patterns'),
      sub: top && top.n > 0 ? t('fokus.patternsSub', { name: top.label, n: top.n, window: PATTERN_WINDOW }) : t('fokus.patternsNone', { window: PATTERN_WINDOW }),
      value: top && top.n > 0 ? `${top.n}×` : undefined,
      href: '#/fortschritt/statistik', onClick: () => rememberView('errors'),
    }),
    row({
      ...(on('league') ? { leading: leagueEmblem({ tier: v.tier, size: 26, labelled: false, frame: activeFrame() }) } : { icon: 'medal' as const }),
      label: t('fokus.achievements'),
      sub: on('xp') ? t('fokus.achievementsSub', { badges: earned, total: BADGES.length, level: xp.level }) : t('brain.achievementsBadges', { badges: earned, total: BADGES.length }), // v16
      href: '#/erfolge', attrs: { 'data-n': 'ach.card' },
    }),
    row({
      icon: 'bars', label: t('fokus.stats'), sub: t('fokus.statsSub'),
      href: '#/fortschritt/statistik', onClick: () => rememberView('overview'), attrs: { 'data-n': 'ach.stats' },
    }),
  ]);
  rows.classList.add('is-plain', 'prog-rows');

  appendChildren(app, [
    backLink({ label: t('settings.title'), href: '#/profil' }), // v16: Unterseite von Profil
    largeTitle(t('analyse.title'), t('fokus.week')),
    kpis,
    h('section', { class: 'prog-types', 'aria-label': t('fokus.typesSolid') }, head, strips),
    go,
    rows,
  ]);
}
