// Lernen-Tab (v16): Spiele der übrigen Bereiche erklärt – je Bereich ein Abschnitt in der Liste, je Spiel eine Seite
// (#/lernen/spiel/<spiel>: Worum es geht, So spielst du, Level, Tipp, Was das Spiel übt) und der Artikel
// „Was Gehirntraining kann – und was nicht“ (#/lernen/wissen/training). Rechnen erklären die Methoden (views/lernen.ts).
// Ein Spiel erscheint hier, sobald es in GUIDED steht und Texte in i18n/locales/*/wissen.ts hat (seit B2 auch die
// Denkspiele aus Logik, Sprache und Reaktion, seit v17 alle Denkspiele inklusive Gedächtnis und Rechnen).
import type { DrillGame, FocusGame, Settings } from '../types.ts';
import { ACTIVE_DOMAINS, gamesOf, domainOf, isRetiredGame, type DomainId, type GameInfo } from '../core/domains.ts';
import { FOCUS_MAX_LEVEL, NEW_PROGRESS } from '../core/focus.ts';
import { DRILL_GAMES, DRILL_MAX_LEVEL, NEW_DRILL, drillDurationS, drillKind, isDrillGame } from '../core/drill.ts';
import { getSettings } from '../data/storage.ts';
import { h } from '../ui/dom.ts';
import { backLink, card, fold, group, insight, largeTitle, list, row } from '../ui/kit.ts';
import { domainMark } from '../ui/domain.ts';
import { setPrimaryAction } from '../ui/shell.ts';
import { stepsList } from '../ui/widgets.ts';
import { t } from '../i18n/index.ts';
import { normalizeSearch } from './lernen-search.ts';
import { domainName, gameSub, gameTitle, gameValue } from './game-info.ts';

/** Spiele mit Erklärseite (Fokus-, Gedächtnis- und Denkspiele). Die Reihenfolge in der Liste kommt aus GAMES. */
type GuidedGame = FocusGame | DrillGame;
export const GUIDED: readonly GuidedGame[] = ['vanish', 'chimp', 'grid', 'rings', 'fly', ...DRILL_GAMES];
/** v19: Ausgemusterte Spiele haben keine Erklärseite mehr (alte Links führen zur Liste). */
const isGuided = (x: unknown): x is GuidedGame =>
  typeof x === 'string' && (GUIDED as readonly string[]).includes(x) && !isRetiredGame(x as GuidedGame);
const ARTICLE = 'training';

export type LearnPick = { kind: 'game'; game: GuidedGame } | { kind: 'article' };

/** Pfad-Rest einer Lernen-Seite für Spiel oder Artikel („spiel/grid“, „wissen/training“), sonst null. */
export function learnPickOf(parts: readonly (string | undefined)[]): string | null {
  const [kind, id] = parts;
  if (kind === 'spiel' && isGuided(id)) return `spiel/${id}`;
  if (kind === 'wissen' && id === ARTICLE) return `wissen/${ARTICLE}`;
  return null;
}

export function parsePick(id: string | null): LearnPick | null {
  if (!id) return null;
  if (id === `wissen/${ARTICLE}`) return { kind: 'article' };
  const game = id.startsWith('spiel/') ? id.slice(6) : null;
  return isGuided(game) ? { kind: 'game', game } : null;
}

export const pickHref = (p: LearnPick): string => (p.kind === 'article' ? `#/lernen/wissen/${ARTICLE}` : `#/lernen/spiel/${p.game}`);
export const pickKey = (p: LearnPick): string => pickHref(p).slice('#/lernen/'.length);

/* ---------- Liste ---------- */

export interface BrainEntry { el: HTMLElement; hay: string }
export interface BrainSection { el: HTMLElement; entries: BrainEntry[] }
export interface BrainParts {
  sections: BrainSection[];
  /** Zeilen je Seite („spiel/grid“ …), für das Master-Detail */
  rows: ReadonlyMap<string, HTMLElement>;
}

const guidedOf = (d: DomainId): GameInfo[] => gamesOf(d).filter((g) => isGuided(g.id));

/** Abschnitte je Bereich mit Spielen (Zeichen, Name, „3 Spiele“) und „Hintergrund“ mit dem Artikel. */
export function brainParts(): BrainParts {
  const s = getSettings();
  const rows = new Map<string, HTMLElement>();
  const sections: BrainSection[] = [];
  for (const d of ACTIVE_DOMAINS) {
    const games = guidedOf(d);
    if (!games.length) continue;
    const entries = games.map((g): BrainEntry => {
      const pick: LearnPick = { kind: 'game', game: g.id as GuidedGame };
      const el = row({ label: gameTitle(g.id), sub: gameSub(g.id), value: gameValue(g.id, s), href: pickHref(pick), class: 'learn-game-row' });
      rows.set(pickKey(pick), el);
      return { el, hay: normalizeSearch([gameTitle(g.id), gameSub(g.id), domainName(d)].join(' ')) };
    });
    const id = `learn-dom-${d}`;
    const el = h('section', { class: `group learn-dom dom-${d}`, 'aria-labelledby': id },
      h('div', { class: 'learn-dom-head' },
        domainMark(d, { size: 28 }),
        h('h2', { class: 'group-title', id }, domainName(d)),
        h('p', { class: 'group-meta' }, t('wissen.gamesCount', { n: games.length }))),
      list(entries.map((e) => e.el)));
    sections.push({ el, entries });
  }
  const article: LearnPick = { kind: 'article' };
  const articleRow = row({ icon: 'info', label: t('wissen.articleTitle'), sub: t('wissen.articleSub'), href: pickHref(article), class: 'learn-game-row' });
  rows.set(pickKey(article), articleRow);
  sections.push({
    el: group(t('focus.whyTitle'), list([articleRow])),
    entries: [{ el: articleRow, hay: normalizeSearch([t('wissen.articleTitle'), t('wissen.articleSub')].join(' ')) }],
  });
  return { sections, rows };
}

/* ---------- Seite eines Spiels ---------- */

function statusText(game: GuidedGame, s: Settings): string {
  if (game === 'chimp') return s.focusChimp.best > 0 ? t('wissen.recordChimp', { n: s.focusChimp.best }) : t('wissen.notPlayed');
  const p = isDrillGame(game) ? s.gameLevels[game] ?? NEW_DRILL : s.focusLevels[game] ?? NEW_PROGRESS;
  if (p.rounds === 0) return t('wissen.notPlayed');
  return [
    t('wissen.levelOf', { n: p.level, max: isDrillGame(game) ? DRILL_MAX_LEVEL : FOCUS_MAX_LEVEL }),
    isDrillGame(game) && drillKind(game) === 'span'
      ? (p.best ? t('wissen.recordLen', { n: p.best }) : null)
      : p.top > 0 ? t('wissen.recordLevel', { n: p.top }) : null,
    p.rounds === 1 ? t('wissen.roundsOne') : t('wissen.rounds', { n: p.rounds }),
  ].filter(Boolean).join(' · ');
}

const text = (p: string): HTMLElement => h('p', { class: 'method-text' }, p);

/** Wie das Level steigt: Fokus-Spiele, Denkspiele mit Ziel je Runde, v17 Spannen-Spiele. */
function ladderText(game: GuidedGame): string {
  if (!isDrillGame(game)) return t('wissen.ladder');
  return drillKind(game) === 'span' ? t('wissen.ladderSpan') : t('wissen.ladderDrill', { s: drillDurationS(game) });
}

function gameNodes(game: GuidedGame, back: boolean): HTMLElement[] {
  const d = domainOf(game);
  const s = getSettings();
  return [
    back ? backLink({ label: t('lernen.title'), href: '#/lernen', ariaLabel: t('wissen.back') }) : null,
    h('div', { class: 'learn-head' },
      h('div', { class: `learn-game-head dom-${d}` }, domainMark(d, { size: 40 }), largeTitle(gameTitle(game), domainName(d))),
      h('p', { class: 'learn-status' }, h('span', null, statusText(game, s)))),
    group(t('wissen.ideaTitle'), card([text(t(`wissen.${game}.idea`))])),
    group(t('wissen.howTitle'), card([stepsList([1, 2, 3].map((i) => t(`wissen.${game}.step${i}`)))])),
    group(game === 'chimp' ? t('wissen.seriesTitle') : t('wissen.levelTitle'),
      card([text(t(`wissen.${game}.level`)), game === 'chimp' ? null : text(ladderText(game))])),
    insight({ icon: 'bulb', tone: 'accent', title: t('wissen.tipTitle'), text: t(`wissen.${game}.tip`) }),
    group(t('wissen.claimTitle'), card([text(t(`wissen.claim.${d}`))]),
      list([row({ icon: 'info', label: t('wissen.articleTitle'), sub: t('wissen.articleSub'), href: pickHref({ kind: 'article' }) })])),
  ].filter((x): x is HTMLElement => x !== null);
}

/* ---------- Artikel ---------- */

function articleNodes(back: boolean): HTMLElement[] {
  return [
    back ? backLink({ label: t('lernen.title'), href: '#/lernen', ariaLabel: t('wissen.back') }) : null,
    h('div', { class: 'learn-head' }, largeTitle(t('wissen.articleTitle'), t('wissen.articleSub'))),
    group(t('wissen.provenTitle'), card([text(t('wissen.proven'))])),
    group(t('wissen.unprovenTitle'), card([text(t('wissen.unproven'))])),
    group(t('wissen.calcheadTitle'), card([text(t('wissen.calchead1')), text(t('wissen.calchead2')), text(t('wissen.calchead3'))])),
    fold({
      label: t('wissen.sourcesTitle'),
      children: [h('ul', { class: 'method-list learn-sources' }, [1, 2, 3, 4].map((i) => h('li', null, t(`wissen.source${i}`))))],
    }),
  ].filter((x): x is HTMLElement => x !== null);
}

/* ---------- Einstieg ---------- */

/** Inhalt der Seite; ohne `back`, wenn die Liste danebensteht (Master-Detail). */
export function pickNodes(p: LearnPick, back: boolean): HTMLElement[] {
  return p.kind === 'game' ? gameNodes(p.game, back) : articleNodes(back);
}

/** Spielseite: „<Spiel> spielen“ als Primärknopf; der Artikel hat keinen. */
export function pickAction(p: LearnPick): void {
  if (p.kind !== 'game') return;
  const g = gamesOf(domainOf(p.game)).find((x) => x.id === p.game);
  if (!g) return;
  const value = gameValue(p.game, getSettings());
  setPrimaryAction({ label: t('focus.playGame', { game: gameTitle(p.game) }), meta: value, href: g.href });
}
