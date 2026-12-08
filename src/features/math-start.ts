// Startlevel der Rechen-Spiele mit Leiter (v17 §4.7): Wer schon im Training gerechnet hat, beginnt nicht bei Level 1,
// sondern zwei Level unter seinem Rechenwert (core/brain-profile.ts mathStartLevel). Gilt nur, solange das Spiel noch
// keinen eigenen Stand hat.
import { categoryValue, mathStartLevel } from '../core/brain-profile.ts';
import { getAttempts, getSettings } from '../data/storage.ts';

export const currentMathStartLevel = (): number => mathStartLevel(categoryValue(getAttempts(), getSettings().enabledCategories));
