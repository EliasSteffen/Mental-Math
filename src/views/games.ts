// Tab „Spiele“ (v16, docs/PLAN-v16-gehirn-workout.md §1/§2, #/spiele): Ziel Case Interview oben, dann je aktivem Bereich
// seine Spiele mit Level, „Mit Freunden“ (Duell, Rennen, Daily & Ranglisten – früher Tab Wettkampf) und „Bald dabei“
// (seit den Denkspielen leer, dann ohne Abschnitt).
// v18 (docs/PLAN-v18-schwerpunkt.md §4): Mit Schwerpunkt Training oder Rechenspiele folgen auf Rechnen „Mit Freunden“
// und dann „Mehr fürs Gehirn“ mit den übrigen Bereichen.
// Ein Bereich hat eine eigene Seite (#/spiele/<bereich>) mit Wert, allen Spielen und einem ehrlichen Satz zur Wirkung.
import type { Settings } from '../types.ts';
import { activeCategories } from '../core/catalog.ts';
import { categoryStats } from '../core/scoring.ts';
import { ACTIVE_DOMAINS, DOMAINS, gamesOf, isActiveDomain, lastPlayed, type DomainId, type GameInfo } from '../core/domains.ts';
import { scoreOf, type BrainProfile } from '../core/brain-profile.ts';
import { gamesByStaleness } from '../core/workout.ts';
import { isMathFirst } from '../core/emphasis.ts';
import { currentEmphasis, currentProfile } from '../features/workout.ts';
import { getAttempts, getSessions, getSettings, setSettings } from '../data/storage.ts';
import { app, appendChildren, h } from '../ui/dom.ts';
import { backLink, button, card, icon, insight, largeTitle, list, masteryMark, masteryOf, row, switchRow } from '../ui/kit.ts';
import { progressBar } from '../ui/charts.ts';
import { domainMark } from '../ui/domain.ts';
import { openSheet, type SheetHandle } from '../ui/sheet.ts';
import { addCleanup } from '../router.ts';
import { t } from '../i18n/index.ts';
import { domainName, gameSub, gameTitle, gameValue, ladderOf, levelOfMax, playedText } from './game-info.ts';

/* ---------- Kategorien (Frei üben) ---------- */

/** Sheet „Frei üben“: Gemischt und alle aktiven Kategorien mit Meisterungs-Punkt. Liefert die Aufräum-Funktion. */
function categorySheet(s: Settings): { open(): void } {
  let sheet: SheetHandle | null = null;
  const close = (): void => sheet?.close();
  addCleanup(close);
  return {
    open(): void {
      if (sheet) return;
      const stats = categoryStats(getAttempts());
      sheet = openSheet({
        title: t('brain.freePlay'),
        children: [list([
          row({ icon: 'grid', label: t('home.mixedShort'), sub: t('fokus.mixedSub'), href: '#/train/all', onClick: close, attrs: { 'data-n': 'home.mixed' } }),
          ...activeCategories(s.enabledCategories).map((c) => row({
            leading: masteryMark(masteryOf(stats[c.id]?.score)), label: c.name, href: `#/train/${c.id}`, onClick: close,
            attrs: { 'data-n': 'sheet.category' },
          })),
        ])],
        onClose: () => { sheet = null; },
      });
    },
  };
}

/** Zusätzliche Zeilen im Bereich Rechnen: Frei üben, Eigenes Training, Einstufungstest (solange keiner gemacht ist). */
function mathExtras(s: Settings): HTMLElement[] {
  const sheet = categorySheet(s);
  const n = activeCategories(s.enabledCategories).length;
  return [
    row({
      icon: 'grid', label: t('brain.freePlay'), sub: t('brain.freePlaySub', { n }), onClick: () => sheet.open(), chevron: true,
      attrs: { 'aria-haspopup': 'dialog', 'data-n': 'games.free' },
    }),
    row({ icon: 'wrench', label: t('home.customTitle'), sub: t('home.customSub'), href: '#/custom', attrs: { 'data-n': 'games.custom' } }),
    s.placement ? null : row({ icon: 'target', label: t('home.placementTitle'), sub: t('home.placementSub'), href: '#/einstufung', attrs: { 'data-n': 'games.placement' } }),
  ].filter((x): x is HTMLElement => x !== null);
}

/* ---------- Bausteine ---------- */

const scoreText = (score: number | null): string => (score === null ? '–' : String(score));

function gameRow(g: GameInfo, s: Settings): HTMLElement {
  return row({ label: gameTitle(g.id), sub: gameSub(g.id), value: gameValue(g.id, s), href: g.href, attrs: { 'data-n': `games.${g.id}` } });
}

/** Karte „Case Interview“: Mini-Case starten und als Ziel fürs Workout setzen. */
function caseCard(s: Settings): HTMLElement {
  const eyebrow = h('p', { class: 'fk-eyebrow is-accent' }, t('brain.caseGoalOn'));
  eyebrow.hidden = !s.caseGoal;
  const goal = switchRow({
    label: t('brain.caseGoal'), help: t('brain.caseGoalHelp'), checked: s.caseGoal,
    onChange: (v) => { setSettings({ caseGoal: v }); eyebrow.hidden = !v; },
  });
  return card([
    eyebrow,
    h('div', { class: 'fk-heading' }, h('h2', { class: 'fk-title' }, t('brain.caseTitle'))),
    h('p', { class: 'fk-body' }, t('brain.caseText')),
    button({ label: t('brain.caseStart'), meta: t('brain.caseMeta'), href: '#/case', kind: 'primary', full: true, n: 'games.case', icon: 'case' }),
    h('div', { class: 'games-case-goal' }, goal.el),
  ], { label: t('brain.caseTitle'), class: 'fk-card games-case' });
}

/** Kopf eines Bereichs auf der Spiele-Seite: Zeichen, Name, Wert → Bereichsseite. */
function domainSection(d: DomainId, profile: BrainProfile, s: Settings): HTMLElement {
  const id = `games-${d}`;
  const score = scoreOf(profile, d);
  const rows = [...gamesOf(d).map((g) => gameRow(g, s)), ...(d === 'rechnen' ? mathExtras(s) : [])];
  return h('section', { class: `games-domain dom-${d}`, 'aria-labelledby': id },
    h('a', { class: 'games-domain-head press', href: `#/spiele/${d}` },
      domainMark(d, { size: 32 }),
      h('h2', { class: 'games-domain-title', id }, domainName(d)),
      h('span', { class: 'games-domain-score num', 'aria-label': score === null ? t('brain.scoreNone') : t('brain.scoreOf', { n: score }) }, scoreText(score)),
      h('span', { class: 'row-chevron' }, icon('chevron-right', 18))),
    list(rows));
}

function friendsSection(): HTMLElement {
  return h('section', { class: 'games-friends', 'aria-label': t('brain.withFriends') },
    h('h2', { class: 'group-title' }, t('brain.withFriends')),
    list([
      row({ icon: 'vs', label: t('duel.title'), sub: t('brain.duelSub'), href: '#/duell', attrs: { 'data-n': 'games.duel' } }),
      row({ icon: 'rocket', label: t('race.title'), sub: t('race.homeSub'), href: '#/rennen', attrs: { 'data-n': 'games.race' } }),
      row({ icon: 'trophy', label: t('brain.competeRow'), sub: t('brain.competeRowSub'), href: '#/wettbewerbe', attrs: { 'data-n': 'games.compete' } }),
    ]));
}

function soonSection(): HTMLElement | null {
  const soon = DOMAINS.filter((d) => !isActiveDomain(d));
  if (soon.length === 0) return null;
  return h('section', { class: 'games-soon', 'aria-label': t('brain.comingSoon') },
    h('h2', { class: 'group-title' }, t('brain.comingSoon')),
    list(soon.map((d) => row({
      leading: domainMark(d, { size: 28, muted: true }), label: domainName(d), sub: t(`brain.domainSub.${d}`), value: t('brain.soon'),
    }))));
}

/* ---------- Seiten ---------- */

/** v18: Überschrift über den übrigen Bereichen, wenn Rechnen im Vordergrund steht. */
function moreBrainHead(): HTMLElement {
  return h('div', { class: 'games-more' },
    h('h2', { class: 'group-title' }, t('emph.moreBrain')),
    h('p', { class: 'games-more-sub' }, t('emph.moreBrainSub')));
}

export function renderGames(): void {
  const s = getSettings();
  const profile = currentProfile();
  const section = (d: DomainId): HTMLElement => domainSection(d, profile, s);
  const domains = isMathFirst(currentEmphasis())
    ? [section('rechnen'), friendsSection(), moreBrainHead(), ...ACTIVE_DOMAINS.filter((d) => d !== 'rechnen').map(section)]
    : [...ACTIVE_DOMAINS.map(section), friendsSection()];
  appendChildren(app, [
    largeTitle(t('brain.gamesTitle'), t('brain.gamesSub')),
    caseCard(s),
    ...domains,
    soonSection(),
  ]);
}

/** Bereichsseite: Wert mit Balken und Herkunft, alle Spiele mit Level, Rekord und „zuletzt“, ehrlicher Satz zur Wirkung. */
export function renderDomain(d: DomainId): void {
  const s = getSettings();
  const now = Date.now();
  const score = scoreOf(currentProfile(), d);
  const last = lastPlayed(getSessions());
  const next = gamesByStaleness(d, last)[0];
  const nextHref = next ? gamesOf(d).find((g) => g.id === next)?.href : undefined;

  const scoreCard = card([
    h('p', { class: 'dom-score num' },
      h('span', { class: `dom-score-value${score === null ? ' is-none' : ''}` }, score === null ? t('brain.scoreNone') : String(score)),
      score === null ? null : h('span', { class: 'dom-score-max' }, ` / 100`)),
    score === null ? h('p', { class: 'fk-body' }, t('brain.scoreNoneText')) : progressBar(score, { label: t('brain.scoreOf', { n: score }) }),
    h('p', { class: 'fk-body dom-score-explain' }, t(`brain.scoreExplain.${d}`)),
    h('p', { class: 'dom-score-soon' }, t('brain.compareSoon')),
  ], { label: domainName(d), class: `fk-card dom-score-card dom-${d}` });

  const rows = gamesOf(d).map((g) => {
    const p = ladderOf(g.id, s);
    const sub = p ? [levelOfMax(p.level), p.top > 0 ? t('brain.recordLevel', { n: p.top }) : null].filter(Boolean).join(' · ') : gameSub(g.id);
    const value = g.id === 'chimp' ? gameValue(g.id, s) : undefined;
    return row({ label: gameTitle(g.id), sub, note: playedText(last[g.id], now), value, href: g.href });
  });

  appendChildren(app, [
    backLink({ label: t('brain.backGames'), href: '#/spiele' }),
    h('header', { class: `dom-head dom-${d}` },
      domainMark(d, { size: 48 }),
      largeTitle(domainName(d)),
      h('p', { class: 'dom-head-sub' }, t(`brain.domainSub.${d}`))),
    scoreCard,
    h('h2', { class: 'group-title' }, t('brain.gamesTitle')),
    list([...rows, ...(d === 'rechnen' ? mathExtras(s) : [])]),
    insight({ icon: 'info', tone: 'accent', title: t('brain.claimTitle'), text: t('brain.claimText') }),
    nextHref ? button({ label: t('brain.playRound'), href: nextHref, kind: 'primary', full: true, icon: 'play', n: 'domain.play', class: 'dom-play' }) : null,
  ]);
}
