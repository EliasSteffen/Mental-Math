// Fokus · Einstellungen (Fokus-Modus): Spiel, Level und Zeit als Segmente, Bestwerte der Auswahl, Hintergrund, Start im Dock.
import type { FocusConfig, FocusGame, Level } from '../../types.ts';
import { FOCUS_DURATIONS, FOCUS_GAMES, FOCUS_LEVELS, GRID_SIDE, focusBestKey, focusTotal } from '../../core/focus.ts';
import { fmtSeconds } from '../../core/numbers.ts';
import { getSettings } from '../../data/storage.ts';
import { app, h, appendChildren } from '../../ui/dom.ts';
import { button, card, focusHead, fold, group, icon, kpis, list, segmented } from '../../ui/kit.ts';
import { playDock } from '../play-ui.ts';
import { t } from '../../i18n/index.ts';

type LevelKey = `${Level}`;

const TEMPO: Record<Level, 'focus.tempo1' | 'focus.tempo2' | 'focus.tempo3'> = { 1: 'focus.tempo1', 2: 'focus.tempo2', 3: 'focus.tempo3' };

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const gameName = (game: FocusGame): string => t(game === 'rings' ? 'focus.gameRings' : 'focus.gameGrid');

function gameHelp(game: FocusGame): string {
  if (game === 'grid') return t('focus.gameGridHelp');
  return prefersReducedMotion() ? t('focus.gameRingsReduced') : t('focus.gameRingsHelp');
}

function levelHelp(game: FocusGame, level: Level): string {
  const n = focusTotal(game, level);
  return game === 'rings'
    ? t('focus.levelHelpRings', { n, tempo: t(TEMPO[level]) })
    : t('focus.levelHelpGrid', { side: GRID_SIDE[level], n });
}

/** Bestwerte der gewählten Kombination (Spiel + Level) oder ein Hinweis, dass es noch keine Runde gibt. */
function bestBlock(game: FocusGame, level: Level): HTMLElement {
  const best = getSettings().focusBest[focusBestKey(game, level)];
  if (!best || best.rounds === 0) {
    return h('p', { class: 'play-note' }, icon('trophy', 18), h('span', null, t('focus.noRounds')));
  }
  return group({ title: t('focus.statsTitle'), meta: t('focus.statsMeta', { game: gameName(game), level }) },
    card([kpis([
      { label: t('focus.statBestTime'), value: best.ms > 0 ? fmtSeconds(best.ms) : t('focus.noValue') },
      { label: t('focus.statMostFound'), value: t('focus.progress', { found: best.found, total: focusTotal(game, level) }) },
      { label: t('focus.statRounds'), value: String(best.rounds) },
    ])]));
}

export interface SetupOptions {
  config: FocusConfig;
  onStart: (config: FocusConfig) => void;
}

export function renderSetup({ config, onStart }: SetupOptions): void {
  let draft: FocusConfig = { ...config };
  const bestSlot = h('div', { class: 'fx-best' }, bestBlock(draft.game, draft.level));
  const paintBest = (): void => { bestSlot.replaceChildren(bestBlock(draft.game, draft.level)); };

  const levelSeg = segmented<LevelKey>({
    label: t('common.level'), help: levelHelp(draft.game, draft.level),
    options: FOCUS_LEVELS.map((l) => [String(l) as LevelKey, t('common.levelN', { n: l })] as const),
    value: String(draft.level) as LevelKey,
    onChange: (v) => {
      draft = { ...draft, level: Number(v) as Level };
      levelSeg.setHelp(levelHelp(draft.game, draft.level));
      paintBest();
    },
  });
  const gameSeg = segmented<FocusGame>({
    label: t('focus.game'), help: gameHelp(draft.game),
    options: FOCUS_GAMES.map((g) => [g, gameName(g)] as const),
    value: draft.game,
    onChange: (v) => {
      draft = { ...draft, game: v };
      gameSeg.setHelp(gameHelp(v));
      levelSeg.setHelp(levelHelp(draft.game, draft.level));
      paintBest();
    },
  });
  const timeSeg = segmented<string>({
    label: t('focus.time'), help: t('focus.timeHelp'), numeric: true,
    options: FOCUS_DURATIONS.map((ms) => [String(ms), t('common.sec', { n: ms / 1000 })] as const),
    value: String(draft.durationMs),
    onChange: (v) => { draft = { ...draft, durationMs: Number(v) }; },
  });

  app.replaceChildren();
  appendChildren(app, [
    focusHead({ title: t('focus.title') }),
    h('div', { class: 'stage is-start' },
      h('p', { class: 'play-intro' }, t('focus.intro')),
      list([gameSeg.el, levelSeg.el, timeSeg.el]),
      bestSlot,
      fold({
        label: t('focus.whyTitle'),
        children: [h('div', { class: 'fx-why' },
          h('p', null, t('focus.why1')), h('p', null, t('focus.why2')), h('p', null, t('focus.why3')))],
      })),
    playDock(button({ label: t('common.start'), kind: 'primary', full: true, onClick: () => onStart(draft) })),
  ]);
}
