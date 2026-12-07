// Fokus · Spielstart (Fokus-Modus): drei Spielkarten (Tafel, Ringe, Flug) mit Level und Rekord – ein Tipp startet.
// Das Level stellt niemand ein: Es passt sich nach jeder Runde an (src/core/focus.ts nextLevel). Im Dock geht es mit der
// zuletzt gespielten Spielart weiter.
import type { FocusGame, FocusProgress } from '../../types.ts';
import { FOCUS_GAMES, FOCUS_MAX_LEVEL, NEW_PROGRESS, focusGameOf } from '../../core/focus.ts';
import { getSessions, getSettings } from '../../data/storage.ts';
import { app, h, svg, appendChildren } from '../../ui/dom.ts';
import { button, focusHead, fold, group } from '../../ui/kit.ts';
import { playDock } from '../play-ui.ts';
import { t } from '../../i18n/index.ts';

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const NAME: Record<FocusGame, 'focus.gameGrid' | 'focus.gameRings' | 'focus.gameFly'> = {
  grid: 'focus.gameGrid', rings: 'focus.gameRings', fly: 'focus.gameFly',
};
const SUB: Record<FocusGame, 'focus.gameGridSub' | 'focus.gameRingsSub' | 'focus.gameFlySub'> = {
  grid: 'focus.gameGridSub', rings: 'focus.gameRingsSub', fly: 'focus.gameFlySub',
};

export const gameName = (game: FocusGame): string => t(NAME[game]);

export const progressOf = (game: FocusGame): FocusProgress => getSettings().focusLevels[game] ?? NEW_PROGRESS;

/** Zuletzt gespielte Spielart (jüngste Fokus-Runde); ohne Runde die Tafel. */
export function lastGame(): FocusGame {
  let best: { ts: number; game: FocusGame } | null = null;
  for (const s of getSessions()) {
    const game = focusGameOf(s.mode);
    if (game && (!best || s.ts > best.ts)) best = { ts: s.ts, game };
  }
  return best?.game ?? 'grid';
}

/** Kleines Bild je Spielart (dekorativ): Raster, Ringe mit Punkten, verstreute Punkte mit Flugbahn. */
function art(game: FocusGame): SVGSVGElement {
  const root = svg('svg', { class: 'fx-art', viewBox: '0 0 48 48', 'aria-hidden': 'true', focusable: 'false' });
  const dot = (cx: number, cy: number, r = 3.2, cls = 'fx-art-dot'): void => { root.append(svg('circle', { cx, cy, r, class: cls })); };
  if (game === 'grid') {
    for (let i = 0; i < 3; i += 1) {
      for (let j = 0; j < 3; j += 1) {
        root.append(svg('rect', { x: 7 + j * 12, y: 7 + i * 12, width: 10, height: 10, rx: 2.5, class: i === 1 && j === 1 ? 'fx-art-hot' : 'fx-art-cell' }));
      }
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

/** Spielkarte: Bild, Name, Kurzbeschreibung bzw. Rekord, Level groß rechts, darunter der Weg bis Level 20. */
function gameCard(game: FocusGame, onPlay: (game: FocusGame) => void): HTMLButtonElement {
  const p = progressOf(game);
  const moving = game !== 'grid' && prefersReducedMotion();
  const sub = moving ? t('focus.movingNote') : t(SUB[game]);
  const record = p.top > 0 ? t('focus.record', { n: p.top }) : t('focus.recordNone');
  const btn = h('button', {
    type: 'button', class: 'fx-game press',
    'aria-label': t('focus.cardAria', { game: gameName(game), level: p.level, sub, record }),
    onclick: () => onPlay(game),
  },
  h('span', { class: 'fx-game-art' }, art(game)),
  h('span', { class: 'fx-game-body' },
    h('span', { class: 'fx-game-name' }, gameName(game)),
    h('span', { class: 'fx-game-sub' }, sub),
    h('span', { class: 'fx-game-meta' }, record)),
  h('span', { class: 'fx-game-level' },
    h('span', { class: 'fx-game-level-label' }, t('common.level')),
    h('span', { class: 'fx-game-level-num num' }, String(p.level))),
  h('span', { class: 'fx-game-bar' }, h('span', { class: 'fx-game-bar-fill' })));
  btn.style.setProperty('--p', String(p.level / FOCUS_MAX_LEVEL));
  return btn;
}

export function renderLaunch({ onPlay }: { onPlay: (game: FocusGame) => void }): void {
  const last = lastGame();
  const lastLevel = progressOf(last).level;
  app.replaceChildren();
  appendChildren(app, [
    focusHead({ title: t('focus.title') }),
    h('div', { class: 'stage is-start fx-launch' },
      h('p', { class: 'play-intro' }, t('focus.intro')),
      group(t('focus.pickGame'), h('div', { class: 'fx-games' }, ...FOCUS_GAMES.map((g) => gameCard(g, onPlay)))),
      fold({
        label: t('focus.whyTitle'),
        children: [h('div', { class: 'fx-why' },
          h('p', null, t('focus.why1')), h('p', null, t('focus.why2')), h('p', null, t('focus.why3')))],
      })),
    playDock(button({
      label: t('focus.playGame', { game: gameName(last) }), meta: t('common.levelN', { n: lastLevel }),
      kind: 'primary', icon: 'play', full: true, onClick: () => onPlay(last),
    })),
  ]);
}
