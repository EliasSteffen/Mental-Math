import type { Level, Task } from '../../types.ts';
import { t } from '../../i18n/index.ts';
import { lw } from '../l10n.ts';
import { fmt, randInt, pick, round } from '../numbers.ts';
import type { Rng } from '../numbers.ts';
import { task, lv, decHint, placesHint, pctHint, UNIT_VALUE, bigStr } from './helpers.ts';
import type { Gen } from './helpers.ts';

export const growthGen: Record<string, Gen> = {
  'growth.compound': (rng: Rng, L: Level): Task => {
    const r = pick(lv(L, [1, 2, 3, 4, 5, 6, 8, 10], [2, 3, 4, 5, 6, 8, 10, 15, 20], [3, 6, 7, 8, 12, 15, 25]), rng);
    const n = randInt(L === 3 ? 3 : 2, L === 1 ? 3 : r >= 15 ? 3 : L === 3 ? 6 : 5, rng);
    const expected = ((1 + r / 100) ** n - 1) * 100;
    // Toleranz in Prozentpunkten, damit der Hinweis genau das sagt, was gewertet wird („±2 %“ las sich bei einer
    // Antwort in % wie ±2 Punkte): mindestens 0,5, bei großen Ergebnissen 2 % davon, auf 0,1 abgerundet.
    const tol = Math.max(0.5, Math.floor(expected * 0.2) / 10);
    return task('growth.compound', { params: { r, n },
      prompt: t('core.p.compound', { r: fmt(r), n }),
      unit: '%',
      hint: t('core.hint.pp', { tol: fmt(tol, 1) }),
      expected,
      abs: tol,
    });
  },
  'growth.rule72': (rng: Rng, L: Level): Task => {
    const r = pick(lv(L, [2, 3, 4, 6, 8, 9, 12, 18, 24, 36], [2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 18, 24], [1.5, 2.5, 4.5, 5, 7, 10, 11, 14, 15, 16, 20, 30]), rng);
    return task('growth.rule72', { params: { r },
      prompt: t('core.p.rule72', { r: fmt(r) }),
      unit: lw('Jahre'),
      expected: 72 / r,
      rel: 0.1,
    });
  },
  'growth.cagr': (rng: Rng, L: Level): Task => {
    for (;;) {
      const r = pick(lv(L, [10, 20, 30, 50, 100], [5, 10, 20, 25, 50], [8, 12, 15, 25, 30]), rng);
      const n = pick(lv(L, [2], [2, 3], [2, 3, 4]), rng);
      const S = pick(lv(L, [100, 200, 300, 400, 500], [100, 200, 400, 800, 1000], [100, 250, 400, 500, 800]), rng);
      const E = S * (1 + r / 100) ** n;
      if (Math.abs(E * 100 - Math.round(E * 100)) > 1e-6) continue;
      return task('growth.cagr', { params: { r, n, S, E },
        prompt: t('core.p.cagr', { n, s: fmt(S), e: fmt(E) }),
        unit: '%',
        expected: r,
        abs: 1,
      });
    }
  },
};
