// Parallel · Spielstart (Fokus-Modus): aktuelle Einstellung, Bestwerte und „Start“ mit einem Tipp. Level, Tempo und Dauer
// stehen im Anpassen-Sheet und werden gemerkt; die Zahl der Start-Ketten schlägt die App vor (passt sich dem Können an).
import type { Level, ParallelConfig } from '../../types.ts';
import { getParallelStats, getSettings, setSettings } from '../../data/storage.ts';
import { list, segmented } from '../../ui/kit.ts';
import { renderPlayLaunch } from '../play-launch.ts';
import { t } from '../../i18n/index.ts';

type LevelKey = `${Level}`;
type Chains = '2' | '3' | '4';
const LEVELS: readonly LevelKey[] = ['1', '2', '3'];
const TEMPOS = [3000, 4000, 5000] as const;
const DURATIONS = [45000, 60000, 90000] as const;
const CHAIN_COUNTS: readonly Chains[] = ['2', '3', '4'];

const LEVEL_HINT: Record<Level, 'parallel.hint1' | 'parallel.hint2' | 'parallel.hint3'> = {
  1: 'parallel.hint1',
  2: 'parallel.hint2',
  3: 'parallel.hint3',
};

const seconds = (ms: number): readonly [string, string] => [String(ms), t('common.sec', { n: ms / 1000 })] as const;

export interface SetupOptions {
  config: ParallelConfig;
  onStart: (config: ParallelConfig) => void;
}

export function renderSetup({ config, onStart }: SetupOptions): void {
  let draft: ParallelConfig = { ...config };
  const stats = getParallelStats();
  const suggestion = (): string => draft.startChains === stats.nextStart
    ? t('parallel.suggested', { n: stats.nextStart })
    : t('parallel.suggestedAlt', { n: stats.nextStart });
  const remember = (): void => {
    setSettings({
      playSetup: {
        ...getSettings().playSetup,
        parallel: {
          level: draft.level,
          intervalMs: draft.intervalMs as typeof TEMPOS[number],
          durationMs: draft.durationMs as typeof DURATIONS[number],
        },
      },
    });
  };

  const customize = (): HTMLElement[] => {
    const levelSeg = segmented<LevelKey>({
      label: t('common.level'), help: t(LEVEL_HINT[draft.level]),
      options: LEVELS.map((l) => [l, t('common.levelN', { n: l })] as const),
      value: String(draft.level) as LevelKey,
      onChange: (v) => {
        draft = { ...draft, level: Number(v) as Level };
        levelSeg.setHelp(t(LEVEL_HINT[draft.level]));
        remember();
      },
    });
    const tempoSeg = segmented<string>({
      label: t('parallel.tempo'), help: t('parallel.tempoHelp'),
      options: TEMPOS.map(seconds), value: String(draft.intervalMs),
      onChange: (v) => { draft = { ...draft, intervalMs: Number(v) }; remember(); },
    });
    const durationSeg = segmented<string>({
      label: t('parallel.duration'), inline: true, numeric: true,
      options: DURATIONS.map(seconds), value: String(draft.durationMs),
      onChange: (v) => { draft = { ...draft, durationMs: Number(v) }; remember(); },
    });
    const chainsSeg = segmented<Chains>({
      label: t('parallel.startChains'), help: suggestion(),
      options: CHAIN_COUNTS.map((n) => [n, n] as const), value: String(draft.startChains) as Chains,
      onChange: (v) => {
        draft = { ...draft, startChains: Number(v) as 2 | 3 | 4 };
        chainsSeg.setHelp(suggestion());
      },
    });
    return [list([levelSeg.el, tempoSeg.el, durationSeg.el, chainsSeg.el])];
  };

  renderPlayLaunch({
    title: t('parallel.title'),
    shortTitle: t('parallel.titleShort'),
    icon: 'bars',
    summary: () => t('parallel.summary', {
      level: draft.level, tempo: draft.intervalMs / 1000, duration: draft.durationMs / 1000,
    }),
    detail: () => (draft.startChains === stats.nextStart
      ? t('parallel.startWith', { n: draft.startChains })
      : t('parallel.startWithManual', { n: draft.startChains })),
    record: () => (stats.rounds === 0
      ? t('parallel.noRounds')
      : t('parallel.record', { n: stats.bestChains, rounds: stats.rounds })),
    intro: t('parallel.intro'),
    customize,
    onStart: () => onStart(draft),
  });
}
