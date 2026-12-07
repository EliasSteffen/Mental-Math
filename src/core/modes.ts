// Trainingsmodi: Kategorie-ID | Subtyp-ID | 'all' | 'weak' | 'review' | 'daily' | 'retry' | 'custom' | 'challenge'
// ('challenge' = gewerteter Wettbewerb, 'placement' = Einstufungstest – nur über #/challenge/<id> bzw. #/einstufung;
// #/train/challenge und #/train/placement spielen eine gemischte Runde)
import { t } from '../i18n/index.ts';
import type { ExtraSessionMode, Mode } from '../types.ts';
import { caseById } from './cases/index.ts'; // v9 C
import { isFocusMode } from './focus.ts'; // Fokus-Spiele
import { drillGameOf } from './drill.ts'; // v16: Denkspiele
import { CATEGORIES, SUBTYPES } from './catalog.ts';

/** Fokus-Spiele: Modus → Name der Spielart */
const FOCUS_GAME_NAME = {
  'focus:grid': 'focus.gameGrid', 'focus:rings': 'focus.gameRings', 'focus:fly': 'focus.gameFly',
  'focus:vanish': 'focus.gameVanish', 'focus:chimp': 'focus.gameChimp',
} as const;

const SPECIAL = ['all', 'weak', 'review', 'daily', 'retry', 'custom', 'challenge', 'placement', 'duel', 'warmup'] as const; // v9 I: duel, v10 C: warmup

const has = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

/** Gültigen Modus zurückgeben (unverändert) oder null */
export function parseMode(raw: string): Mode | null {
  if (typeof raw !== 'string' || raw === '') return null;
  if ((SPECIAL as readonly string[]).includes(raw)) return raw;
  if (has(SUBTYPES, raw)) return raw;
  if (CATEGORIES.some((c) => c.id === raw)) return raw;
  return null;
}

export function isValidMode(raw: string): boolean {
  return parseMode(raw) !== null;
}

export function modeName(mode: Mode | ExtraSessionMode): string {
  // v9 B: Runden außerhalb von #/train
  if (mode === 'chain') return t('chain.title');
  if (mode === 'parallel') return t('parallel.title');
  if (mode === 'race') return t('race.title'); // v12 R1
  if (mode === 'sprint') return t('brain.sprintTitle'); // v16
  if (isFocusMode(mode)) return t('focus.modeName', { game: t(FOCUS_GAME_NAME[mode]) });
  const drill = drillGameOf(mode); // v16
  if (drill) return t(`drill.${drill}.title`);
  // v9 C: Mini-Case-Runden („case:<Vorlage>“)
  if (mode.startsWith('case:')) {
    const tpl = caseById(mode.slice(5));
    return tpl ? t('cases.modeName', { title: tpl.title() }) : t('cases.title');
  }
  if ((SPECIAL as readonly string[]).includes(mode)) return t(`core.mode.${mode}`);
  const s = has(SUBTYPES, mode) ? SUBTYPES[mode] : undefined;
  if (s) {
    const cat = CATEGORIES.find((x) => x.id === s.category);
    return t('core.mode.sub', { cat: cat ? cat.name : s.category, sub: s.name });
  }
  const c = CATEGORIES.find((x) => x.id === mode);
  return c ? c.name : mode;
}
