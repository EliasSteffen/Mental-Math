// Gehirnprofil und Serie oben im Tab Profil (v16, docs/PLAN-v16-gehirn-workout.md §4): Gesamtwert groß, darunter je
// Bereich ein Balken in Bereichsfarbe mit Wert (Text in Textfarbe), die Bereiche, die bald kommen (seit den Denkspielen
// keine mehr), und woher die Werte kommen. Einen Vergleich mit anderen („besser als N %“) gibt es erst, wenn der Server ihn liefert (Paket P2).
import { DOMAINS, isActiveDomain } from '../core/domains.ts';
import type { BrainProfile, DomainScore } from '../core/brain-profile.ts';
import { currentProfile } from '../features/workout.ts';
import { currentHabit } from '../features/habit.ts';
import { h } from '../ui/dom.ts';
import { card, group, icon, list, row } from '../ui/kit.ts';
import { progressBar } from '../ui/charts.ts';
import { domainMark } from '../ui/domain.ts';
import { t } from '../i18n/index.ts';
import { domainName } from './game-info.ts';

function basis(d: DomainScore): string {
  if (d.domain === 'rechnen') return t('brain.profileTasks', { n: d.n });
  return d.n === 1 ? t('brain.profileRoundsOne') : t('brain.profileRounds', { n: d.n });
}

function domainRow(d: DomainScore): HTMLElement {
  return h('a', { class: `bp-row press dom-${d.domain}`, href: `#/spiele/${d.domain}` },
    domainMark(d.domain, { size: 32 }),
    h('span', { class: 'bp-row-text' },
      h('span', { class: 'bp-row-head' },
        h('span', { class: 'bp-row-name' }, domainName(d.domain)),
        h('span', { class: 'bp-row-score num' }, d.score === null ? '–' : String(d.score))),
      d.score === null
        ? h('span', { class: 'bp-row-sub' }, t('brain.scoreNone'))
        : [progressBar(d.score, { label: `${domainName(d.domain)}: ${t('brain.scoreOf', { n: d.score })}` }), h('span', { class: 'bp-row-sub num' }, basis(d))]),
    h('span', { class: 'row-chevron' }, icon('chevron-right', 18)));
}

export function brainCard(profile: BrainProfile = currentProfile()): HTMLElement {
  const soon = DOMAINS.filter((d) => !isActiveDomain(d));
  return card([
    h('div', { class: 'bp-head' },
      h('h2', { class: 'fk-title' }, t('brain.profileTitle')),
      profile.overall === null ? null : h('p', { class: 'bp-overall num', 'aria-label': t('brain.profileOverallAria', { n: profile.overall }) }, String(profile.overall))),
    profile.overall === null ? h('p', { class: 'fk-body' }, t('brain.profileEmpty')) : null,
    h('div', { class: 'bp-rows' }, ...profile.domains.map(domainRow)),
    soon.length === 0 ? null : h('p', { class: 'bp-soon' }, ...soon.flatMap((d, i) => [
      i > 0 ? ' · ' : null, domainMark(d, { size: 18, muted: true }), ` ${domainName(d)}`,
    ]), ` · ${t('brain.profileSoon')}`),
    h('p', { class: 'fk-body bp-explain' }, t('brain.profileExplain')),
  ], { label: t('brain.profileTitle'), class: 'fk-card bp-card' });
}

/** Serie mit Rekord und Tagesziel. */
/** Serie (Tipp: Tagesziel ändern), Fortschritt und Erfolge unter der Überschrift „Serie & Fortschritt“. */
export function streakCard(): HTMLElement {
  const habit = currentHabit();
  const title = habit.streak === 0 ? t('brain.streakNone') : t(habit.streak === 1 ? 'brain.streakTitleOne' : 'brain.streakTitle', { n: habit.streak });
  return group(t('brain.groupProgress'), list([
    row({
      leading: h('span', { class: 'fk-flame bp-flame' }, icon('flame', 22)), label: title,
      sub: t('brain.streakGoal', { n: habit.goalRounds }),
      value: habit.best > 0 ? t('brain.streakBest', { n: habit.best }) : undefined,
      href: '#/profil/training',
    }),
    row({ icon: 'bars', label: t('brain.progressRow'), sub: t('brain.progressRowSub'), href: '#/fortschritt' }),
    row({ icon: 'medal', label: t('brain.achievementsRow'), sub: t('brain.achievementsRowSub'), href: '#/erfolge' }),
  ]));
}
