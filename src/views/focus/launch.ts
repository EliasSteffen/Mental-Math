// Fokus · Spielstart (Fokus-Modus): Karten in zwei Gruppen – „Suchen“ (Tafel, Ringe, Flug) und „Merken“ (Verschwinden,
// Schimpanse) – mit Level bzw. Rekord. Ein Tipp startet. Das Level stellt niemand ein: Es passt sich nach jeder Runde an
// (src/core/focus.ts nextLevel); der Schimpansen-Test steigert sich innerhalb der Serie. Im Dock geht es mit der zuletzt
// gespielten Spielart weiter.
import type { FocusGame, FocusLadderGame, FocusProgress } from '../../types.ts';
import { CHIMP_MAX, FOCUS_MAX_LEVEL, FOCUS_MEMORY_GAMES, FOCUS_SEARCH_GAMES, NEW_PROGRESS, focusGameOf } from '../../core/focus.ts';
import { getSessions, getSettings } from '../../data/storage.ts';
import { app, h, svg, appendChildren } from '../../ui/dom.ts';
import { button, focusHead, fold, group } from '../../ui/kit.ts';
import { playDock } from '../play-ui.ts';
import { t } from '../../i18n/index.ts';

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

type NameKey = 'focus.gameGrid' | 'focus.gameRings' | 'focus.gameFly' | 'focus.gameVanish' | 'focus.gameChimp';
type SubKey = 'focus.gameGridSub' | 'focus.gameRingsSub' | 'focus.gameFlySub' | 'focus.gameVanishSub' | 'focus.gameChimpSub';

const NAME: Record<FocusGame, NameKey> = {
  grid: 'focus.gameGrid', rings: 'focus.gameRings', fly: 'focus.gameFly', vanish: 'focus.gameVanish', chimp: 'focus.gameChimp',
};
const SUB: Record<FocusGame, SubKey> = {
  grid: 'focus.gameGridSub', rings: 'focus.gameRingsSub', fly: 'focus.gameFlySub', vanish: 'focus.gameVanishSub', chimp: 'focus.gameChimpSub',
};

export const gameName = (game: FocusGame): string => t(NAME[game]);

export const progressOf = (game: FocusLadderGame): FocusProgress => getSettings().focusLevels[game] ?? NEW_PROGRESS;

/** Zuletzt gespielte Spielart (jüngste Fokus-Runde); ohne Runde die Tafel. */
export function lastGame(): FocusGame {
  let best: { ts: number; game: FocusGame } | null = null;
  for (const s of getSessions()) {
    const game = focusGameOf(s.mode);
    if (game && (!best || s.ts > best.ts)) best = { ts: s.ts, game };
  }
  return best?.game ?? 'grid';
}

/** Kleines Bild je Spielart (dekorativ). */
function art(game: FocusGame): SVGSVGElement {
  const root = svg('svg', { class: 'fx-art', viewBox: '0 0 48 48', 'aria-hidden': 'true', focusable: 'false' });
  const dot = (cx: number, cy: number, r = 3.2, cls = 'fx-art-dot'): void => { root.append(svg('circle', { cx, cy, r, class: cls })); };
  const cell = (x: number, y: number, cls: string, size = 10): void => {
    root.append(svg('rect', { x, y, width: size, height: size, rx: 2.5, class: cls }));
  };
  if (game === 'grid' || game === 'vanish') {
    // Tafel: Raster, die Mitte hervorgehoben; Verschwinden: die ersten Felder schon leer (gefüllt), eines gesucht
    const filled = game === 'vanish' ? new Set([0, 1, 3]) : new Set<number>();
    for (let i = 0; i < 9; i += 1) {
      const hot = game === 'grid' ? i === 4 : i === 5;
      cell(7 + (i % 3) * 12, 7 + Math.floor(i / 3) * 12, hot ? 'fx-art-hot' : filled.has(i) ? 'fx-art-blank' : 'fx-art-cell');
    }
  } else if (game === 'chimp') {
    // Verstreute Felder auf leerem Raster, eines gesucht
    for (const [x, y, cls] of [[6, 6, 'fx-art-blank'], [30, 10, 'fx-art-blank'], [16, 22, 'fx-art-hot'], [34, 30, 'fx-art-blank'], [8, 34, 'fx-art-blank']] as const) {
      cell(x, y, cls, 9);
    }
  } else if (game === 'rings') {
    for (const r of [8, 15, 21]) root.append(svg('circle', { cx: 24, cy: 24, r, class: 'fx-art-track' }));
    dot(32, 24); dot(24 - 10.6, 24 - 10.6); dot(24 + 14.8, 24 + 14.8, 3.2, 'fx-art-hot-dot'); dot(3, 24); dot(24, 9);
  } else {
    root.append(svg('path', { d: 'M8 36 C 16 22, 26 34, 34 18', class: 'fx-art-trail' }));
    dot(34, 18, 3.6, 'fx-art-hot-dot'); dot(12, 12); dot(38, 38); dot(22, 28); dot(10, 40, 2.6);
  }
  return root;
}

/** Kurzbeschreibung; bewegte Spielarten mit „Bewegung reduzieren“: ein Hinweis statt der Beschreibung. */
const subText = (game: FocusGame): string =>
  (game === 'rings' || game === 'fly') && prefersReducedMotion() ? t('focus.movingNote') : t(SUB[game]);

/** Was die Karte rechts groß zeigt und wie weit die Linie unten reicht. */
function cardStats(game: FocusGame): { label: string; value: string; fill: number; record: string; aria: string } {
  const sub = subText(game);
  if (game === 'chimp') {
    const { best } = getSettings().focusChimp;
    const record = best > 0 ? t('focus.recordChimp', { n: best }) : t('focus.recordChimpNone');
    return {
      label: t('focus.rowRecord'), value: best > 0 ? String(best) : t('focus.noValue'), fill: best / CHIMP_MAX, record,
      aria: t('focus.cardAriaChimp', { game: gameName(game), sub, record }),
    };
  }
  const p = progressOf(game);
  const record = p.top > 0 ? t('focus.record', { n: p.top }) : t('focus.recordNone');
  return {
    label: t('common.level'), value: String(p.level), fill: p.level / FOCUS_MAX_LEVEL, record,
    aria: t('focus.cardAria', { game: gameName(game), level: p.level, sub, record }),
  };
}

/** Spielkarte: Bild, Name, Kurzbeschreibung und Rekord, rechts Level (bzw. Rekord) groß, darunter eine feine Linie. */
function gameCard(game: FocusGame, onPlay: (game: FocusGame) => void): HTMLButtonElement {
  const st = cardStats(game);
  const sub = subText(game);
  const btn = h('button', { type: 'button', class: 'fx-game press', 'aria-label': st.aria, onclick: () => onPlay(game) },
    h('span', { class: 'fx-game-art' }, art(game)),
    h('span', { class: 'fx-game-body' },
      h('span', { class: 'fx-game-name' }, gameName(game)),
      h('span', { class: 'fx-game-sub' }, sub),
      h('span', { class: 'fx-game-meta' }, st.record)),
    h('span', { class: 'fx-game-level' },
      h('span', { class: 'fx-game-level-label' }, st.label),
      h('span', { class: 'fx-game-level-num num' }, st.value)),
    h('span', { class: 'fx-game-bar' }, h('span', { class: 'fx-game-bar-fill' })));
  btn.style.setProperty('--p', String(Math.min(1, st.fill)));
  return btn;
}

export function renderLaunch({ onPlay }: { onPlay: (game: FocusGame) => void }): void {
  const last = lastGame();
  const cards = (games: readonly FocusGame[]): HTMLElement => h('div', { class: 'fx-games' }, ...games.map((g) => gameCard(g, onPlay)));
  app.replaceChildren();
  appendChildren(app, [
    focusHead({ title: t('focus.title') }),
    h('div', { class: 'stage is-start fx-launch' },
      h('p', { class: 'play-intro' }, t('focus.intro')),
      group(t('focus.groupSearch'), cards(FOCUS_SEARCH_GAMES)),
      group(t('focus.groupMemory'), cards(FOCUS_MEMORY_GAMES)),
      fold({
        label: t('focus.whyTitle'),
        children: [h('div', { class: 'fx-why' },
          h('p', null, t('focus.why1')), h('p', null, t('focus.why2')), h('p', null, t('focus.why4')), h('p', null, t('focus.why3')))],
      })),
    playDock(button({
      label: t('focus.playGame', { game: gameName(last) }),
      meta: last === 'chimp' ? undefined : t('common.levelN', { n: progressOf(last).level }),
      kind: 'primary', icon: 'play', full: true, onClick: () => onPlay(last),
    })),
  ]);
}
