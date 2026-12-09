// Rundenergebnis (v14 Papier, höchstens sechs Blöcke): Kopf (Modus, „8 von 10 richtig“, Ø-Zeit), Duell oder Hinweis, eine
// Karte „Neu sicher“ bzw. „Dein Stand“ mit den Säulen, die Zahlenleiste (Tagesziel, XP, Skill), Belohnungen und die Fehler
// (Erkenntnis E20; die Aufgaben, falsche zuerst, im Sheet hinter „Aufgaben ansehen“).
// Dock: Nochmal · Fertig · „…“ (Fehler üben, Bild teilen, Herausfordern).
import type { Task } from '../../types.ts';
import { fmt, fmtSeconds } from '../../core/numbers.ts';
import { SUBTYPES } from '../../core/catalog.ts';
import { getMethod } from '../../core/methods.ts';
import { modeName } from '../../core/modes.ts';
import { dayKey } from '../../core/progress.ts';
import { currentHabit } from '../../features/habit.ts'; // v9 B, v10
import { confetti } from '../../ui/charts.ts'; // v9 B
import { roundRecap, type RoundRecap } from '../../core/recap.ts'; // v9 A
import { updateProgressRewards } from '../../features/rewards.ts'; // v9 J
import { rewardBlock } from '../../ui/rewards.ts'; // v9 J
import { addSession, getActivity, getAttempts, getSessions, getSettings, setDailyResult, setSettings } from '../../data/storage.ts';
import { go, addCleanup } from '../../router.ts';
import { toast } from '../../ui/toast.ts';
import { h } from '../../ui/dom.ts';
import { setTitle } from '../../ui/title.ts';
import { isModalOpen } from '../../ui/modal.ts';
import { button, card, group, icon, insight, list, resultRow, resultSegments, row, steps } from '../../ui/kit.ts';
import { dock } from '../../ui/dock.ts';
import { isSheetOpen, openSheet } from '../../ui/sheet.ts';
import { safeSteps } from '../../ui/widgets.ts';
import { answerText, givenAnswerText, roundInsight, type RoundInsight } from './diagnosis.ts';
import type { TrainCtx, TrainResult } from './index.ts';
import { t } from '../../i18n/index.ts';
import { publicUrl, shareText } from '../../platform/index.ts';
import { finishAttempt } from '../../features/challenge.ts';
import type { ChallengeResult } from '../../core/challenge.ts';
import { maybeAskForReview } from '../../features/app-store.ts';
import { buildShareCard } from '../../features/share-card.ts';
import { shareCardButton } from '../../ui/share-card.ts';
import { challengeFromQuery, cleanDuelName, duelOutcome, type DuelStats } from '../../core/duel-link.ts'; // v9 I, v13 F4
import { getAccountState } from '../../features/account.ts'; // v13 F4
import { openDuelShare } from '../../features/duel.ts'; // v9 I
import { startNewDuel } from '../duel.ts'; // v9 I
import { xpView } from '../../features/xp.ts'; // v10 F
import { on } from '../../core/features.ts'; // v16
import { resultNudge } from '../../features/nudge.ts'; // v13
import { freshCells, masteryMap, type MasteryMap } from '../../core/mastery-map.ts'; // v14
import { masteryColumns, masteryLegend } from '../../ui/mastery-chart.ts'; // v14

/** Gegebene Antwort als Text (Auswahl-Option oder Zahl mit Einheit, wie evaluate() sie gewertet hat). */
function givenText(r: TrainResult): string {
  if (r.given === null) return '–';
  if (r.task.kind === 'choice') return String(r.task.choices[r.given] ?? '–');
  return givenAnswerText(r.task, r.given);
}

/** Erkenntnis-Karte (E20): häufigster Fehlertyp mit einem Tipp. */
function insightCard(ins: RoundInsight): HTMLElement {
  const sub = SUBTYPES[ins.subtype];
  const subTip = sub?.tip || getMethod(ins.subtype)?.idea || '';
  const title = {
    nullen: () => t('train.insightZeros', { n: ins.count }),
    knapp: () => t('train.insightClose', { n: ins.count }),
    falsch: () => t('train.insightWrong', { n: ins.count, sub: sub ? sub.name : ins.subtype }),
    skip: () => t('train.insightSkip', { n: ins.count }),
  }[ins.type]();
  const tip = ins.type === 'nullen' ? t('train.tipZeros')
    : subTip || (ins.type === 'knapp' ? t('train.tipClose') : t('train.tipSkip'));
  return insight({ icon: 'bulb', tone: 'warn', title, text: t('train.insightTip', { tip }) });
}

/** „Ø 4,2 s pro Aufgabe · 1,1 s schneller als zuletzt“ – der Vergleich nur ab 0,1 s Unterschied (v9 A). */
function avgLine(avg: number, r: RoundRecap): string {
  const parts = [t('train.avgPerTask', { time: fmtSeconds(avg) })];
  const d = r.vsLast?.deltaAvgMs ?? 0;
  if (Math.abs(d) >= 100) parts.push(t(d < 0 ? 'recap.faster' : 'recap.slower', { time: fmtSeconds(Math.abs(d)) }));
  return parts.join(' · ');
}

/** Neue Bestzeit (v9 A) als eine Zeile unter dem Kopf. */
function newBestText(nb: NonNullable<RoundRecap['newBest']>): string {
  return nb.prevAvgMs === null
    ? `${t('recap.firstBest')}: ${t('recap.newBestFirst', { time: fmtSeconds(nb.avgMs) })}`
    : `${t('recap.newBest')}: ${t('recap.newBestPrev', { time: fmtSeconds(nb.avgMs), prev: fmtSeconds(nb.prevAvgMs) })}`;
}

/**
 * v14: die eine Fortschrittszeile als Karte. Neu sichere Typen → „Neu sicher“ mit Halo in den Säulen; sonst „Dein Stand“
 * mit dem Skill-Zuwachs der Runde. Darunter „40 von 49 Aufgabentypen sicher“.
 */
function masteryCard(map: MasteryMap, r: RoundRecap): HTMLElement {
  const fresh = freshCells(map);
  const first = fresh[0];
  const skillName = r.skill ? SUBTYPES[r.skill.subtype]?.name ?? r.skill.subtype : null;
  const lead = first
    ? fresh.length === 1 ? t('fokus.freshOne', { name: SUBTYPES[first.subtype]?.name ?? first.subtype }) : t('fokus.freshMany', { n: fresh.length })
    : r.skill && skillName
      ? r.skill.before === null ? t('fokus.skillNow', { name: skillName, after: r.skill.after }) : t('fokus.skillUp', { name: skillName, before: r.skill.before, after: r.skill.after })
      : null;
  return card([
    h('p', { class: `fk-eyebrow ${first ? 'is-good' : 'is-accent'}` }, first ? t('fokus.fresh') : t('fokus.standing')),
    lead ? h('p', { class: 'fk-lead result-lead' }, lead) : null,
    h('div', { class: 'fk-chart' }, masteryColumns(map, { showFresh: true }), masteryLegend(first ? 'fresh' : 'none')),
    h('p', { class: 'fk-body result-total' }, t('fokus.total', { solid: map.solid, total: map.total })),
  ], { label: first ? t('fokus.fresh') : t('fokus.standing'), class: 'fk-card result-card' });
}

/** v14: Zahlenleiste: Tagesziel, XP dieser Runde und Skill-Zuwachs (ohne Skill: Serie). */
function resultStrip(habit: { todayRounds: number; goalRounds: number; streak: number }, r: RoundRecap): HTMLElement {
  const items: Array<[string, string, boolean]> = [
    [`${habit.todayRounds}/${habit.goalRounds}`, t('fokus.goal'), habit.todayRounds >= habit.goalRounds],
  ];
  if (on('xp')) items.push([`+${fmt(r.level.gained, 0)}`, t('fokus.xp'), false]); // v16: XP nur mit Schalter
  if (r.skill && r.skill.before !== null && r.skill.after > r.skill.before) {
    items.push([`+${r.skill.after - r.skill.before}`, t('fokus.skill', { name: SUBTYPES[r.skill.subtype]?.name ?? '' }), false]);
  } else if (r.level.levelUp && on('xp')) {
    items.push([String(r.level.level), t('common.level'), false]);
  } else {
    items.push([String(habit.streak), t('fokus.streakLabel'), false]);
  }
  return h('dl', { class: 'fk-kpis is-small result-strip' },
    ...items.map(([value, label, good]) => h('div', null, h('dt', null, label), h('dd', { class: good ? 'is-good' : null }, value))));
}

/** Lösungsweg einer Aufgabe im modalen Sheet (auch vom Raketen-Rennen genutzt). */
export function openSolutionSheet(task: Task): void {
  const list = safeSteps(task);
  openSheet({
    title: task.prompt,
    children: [
      list.length ? steps(list) : h('p', { class: 'train-sheet-empty' }, t('train.noSteps')),
      SUBTYPES[task.subtype] && getMethod(task.subtype)
        ? button({ label: t('train.openInLearn'), kind: 'link', icon: 'book', href: `#/lernen/${task.subtype}` })
        : null,
    ],
  });
}

const openTaskSheet = (r: TrainResult): void => openSolutionSheet(r.task);

/** v14: eine ruhige Zeile „Aufgaben ansehen · 2 falsch · 8 richtig“; öffnet die Liste im Sheet. */
function reviewList(right: number, wrong: number, onClick: () => void): HTMLElement {
  const el = list([row({
    label: t('fokus.reviewTasks'), sub: t('fokus.reviewSub', { wrong, right }), onClick, chevron: true,
    attrs: { 'aria-haspopup': 'dialog', 'data-n': 'result.tasks' },
  })]);
  el.classList.add('is-plain', 'result-review');
  return el;
}

/** Zeile einer Aufgabe: Punkt (richtig/falsch), Aufgabe, darunter deine/richtige Antwort bzw. Zeit. */
function taskRow(r: TrainResult): HTMLElement {
  const ok = r.ev.correct;
  const right = answerText(r.task);
  const sub = ok
    ? `${fmtSeconds(r.timeMs)} · +${t('common.pointsValue', { n: r.ev.points })}`
    : r.given === null ? t('train.rowSkipped', { right }) : t('train.rowWrong', { given: givenText(r), right });
  return resultRow({ ok, label: r.task.prompt, sub, onClick: () => openTaskSheet(r) });
}

/** Vergleichskarte der Herausforderung (v9 I): „Gewonnen / Knapp verloren / Unentschieden“ mit beiden Ergebnissen. */
function duelCard(ctx: TrainCtx, mine: DuelStats): HTMLElement | null {
  const d = ctx.duel;
  if (!d) return null;
  if (!d.them) return insight({ icon: 'trophy', tone: 'accent', title: t('duel.readyTitle'), text: t('duel.readyText') });
  const out = duelOutcome(mine, d.them);
  const close = Math.abs(mine.c - d.them.c) <= 1;
  const title = out === 'win' ? t('duel.win') : out === 'draw' ? t('duel.draw') : t(close ? 'duel.loseClose' : 'duel.lose');
  const n = d.base.n;
  return h('div', { class: 'duel-result' },
    insight({
      icon: 'trophy', tone: out === 'win' ? 'good' : 'accent', title,
      text: `${t('duel.you', { correct: mine.c, n, time: fmtSeconds(mine.t) })}\n${t('duel.them', { name: d.them.name ?? t('duel.friend'), correct: d.them.c, n, time: fmtSeconds(d.them.t) })}`,
    }));
}

/** Text der Platz-Karte zu einem (Server-)Ergebnis; null = noch nicht abgegeben (offline). */
function rankLines(r: ChallengeResult | null): { title: string; text: string; tone: 'good' | 'accent' | 'warn' } {
  if (!r) return { title: t('compete.pendingTitle'), text: t('compete.pendingText'), tone: 'warn' };
  if (r.status === 'flagged') return { title: t('compete.flaggedTitle'), text: t('compete.flaggedText'), tone: 'warn' };
  if (r.status === 'expired') return { title: t('compete.expiredTitle'), text: t('compete.expiredText'), tone: 'warn' };
  const title = r.rank !== null ? t('compete.rankOf', { rank: r.rank, total: r.total }) : t('compete.ranked');
  const text = [
    t('compete.pointsTime', { points: fmt(r.points), time: fmtSeconds(r.timeMs) }),
    r.percentile ? t('compete.percentile', { p: r.percentile }) : null,
  ].filter(Boolean).join(' · ');
  return { title, text, tone: r.rank === 1 ? 'good' : 'accent' };
}

/** Ergebnis einer gewerteten Runde: Abgabe an den Server, Platz und Perzentil; danach ungewertet nachüben. */
function showRankedResult(ctx: TrainCtx, o: { n: number; correct: number; totalMs: number; avg: number }): void {
  const ranked = ctx.ranked;
  if (!ranked) return;
  const { results, root } = ctx;
  const rankBox = h('div', { class: 'compete-rank', 'aria-live': 'polite' },
    insight({ icon: 'trophy', tone: 'accent', title: t('compete.submitting'), text: t('compete.submittingText') }));
  let server: ChallengeResult | null = null;
  const boardBtn = button({ label: t('compete.toBoard'), kind: 'soft', icon: 'trophy', href: `#/rangliste?id=${encodeURIComponent(ranked.id)}`, n: 'result.board' });
  const share = button({
    label: t('compete.share'), kind: 'outline', icon: 'link',
    onClick: () => {
      const r = server;
      const place = r && r.rank !== null ? { rank: r.rank, total: r.total } : null;
      const correct = r?.correct ?? o.correct;
      const n = r?.n ?? o.n;
      const timeMs = r?.timeMs ?? o.totalMs;
      // v13 F4: Die Daily geht als spielbarer Link mit dem eigenen Ergebnis raus (Name: duelName, sonst der Kontoname)
      const st = getAccountState();
      const name = cleanDuelName(getSettings().duelName) || (st.status === 'signed-in' ? cleanDuelName(st.user.username) : '');
      let text: string;
      if (ranked.mode === 'daily' && name && n > 0) {
        const url = `${publicUrl()}#/challenge/${ranked.id}?${challengeFromQuery({ name, c: correct, n, t: timeMs })}`;
        const rank = place ? t('compete.shareChallengeRank', place) : '';
        text = t('compete.shareChallenge', { name, correct, n, time: fmtSeconds(timeMs), rank, url });
      } else {
        const line = t('compete.shareText', {
          title: ranked.title, correct, n, points: fmt(r?.points ?? ctx.points), time: fmtSeconds(timeMs),
          rank: place ? t('compete.shareRank', place) : '',
        });
        text = `${line.trim()}\n${publicUrl()}`;
      }
      void shareText(text).then((res) => {
        if (res === 'copied') toast(t('compete.copied'), { kind: 'success' });
      });
    },
  });
  const practice = button({
    label: t('compete.practiceAgain'), kind: 'primary', full: true, icon: 'refresh',
    onClick: () => {
      try { sessionStorage.setItem('mm.retry', JSON.stringify(ranked.tasks)); } catch { toast(t('train.notPossible')); return; }
      go('#/train/retry');
    },
  });

  const wrongRows = results.filter((r) => !r.ev.correct).map(taskRow);
  const rightRows = results.filter((r) => r.ev.correct).map(taskRow);
  const title = h('h1', { class: 'train-result-title num', tabindex: '-1' }, t('train.resultScore', { good: o.correct, n: o.n }));
  root.replaceChildren(
    h('div', { class: 'stage is-start train-result' },
      h('header', { class: 'train-result-head' },
        h('p', { class: 'train-result-sub' }, `${ranked.title} · ${t('compete.rankedShort')}`),
        title,
        h('p', { class: 'train-result-avg num' }, t('train.avgPerTask', { time: fmtSeconds(o.avg) }))),
      o.n ? resultSegments(results.map((r) => r.ev.correct)) : null,
      rankBox,
      o.n ? group({ title: t('train.tasks'), meta: wrongRows.length ? t('train.wrongFirst') : undefined },
        list([...wrongRows, ...rightRows])) : null),
    dock(
      h('div', { class: 'train-result-actions' }, button({ label: t('train.done'), href: '#/wettbewerbe', n: 'result.done' }), boardBtn, share),
      practice));
  setTitle(t('common.roundDone'));
  window.scrollTo(0, 0);
  title.focus({ preventScroll: true });

  const show = (r: ChallengeResult | null): void => {
    server = r;
    const l = rankLines(r);
    rankBox.replaceChildren(insight({ icon: 'trophy', tone: l.tone, title: l.title, text: l.text }));
  };
  void finishAttempt(ranked.id).then(show, () => show(null));
}

export function showResult(ctx: TrainCtx): void {
  ctx.stop();
  const { mode, results, root } = ctx;
  const n = results.length;
  const correct = results.filter((r) => r.ev.correct).length;
  const totalMs = results.reduce((s, r) => s + r.timeMs, 0);
  const avg = n ? totalMs / n : 0;

  // v9 A: Stand vor dieser Runde (für die Bilanz), bevor die Runde gespeichert wird
  const sessionsBefore = getSessions();
  const leagueTier = getSettings().league?.tier ?? null; // v10 F: Liga-Stufe vor dieser Runde (für die LP-Zeile)
  addSession({ id: ctx.sessionId, ts: ctx.startedAt, mode, n, correct, points: ctx.points, avgTimeMs: Math.round(avg) });
  if (ctx.ranked) {
    showRankedResult(ctx, { n, correct, totalMs, avg });
    return;
  }

  const endedAt = Date.now();
  if (ctx.dailyKey) setDailyResult(ctx.dailyKey, { n, correct, points: ctx.points, timeMs: totalMs, ts: endedAt });

  // v9 I: Ergebnis dieser Runde für Herausforderungen (Vergleich, Revanche, Daily-Link)
  const mine: DuelStats = { c: correct, p: ctx.points, t: totalMs };
  const duelBox = duelCard(ctx, mine);

  // Smart Retry: falsch, übersprungen oder deutlich zu langsam – angeboten wird es nur bei Fehlern
  const weak = results.filter((r) => !r.ev.correct || r.given === null || r.timeMs > 1.5 * r.task.targetMs).map((r) => r.task);

  /**
   * v14: Weitere Aktionen im Sheet hinter „…“ (Fehler üben, Bild teilen, Freund herausfordern). Die Knöpfe entstehen bei
   * jedem Öffnen neu, weil das Sheet beim Schließen samt Inhalt verschwindet.
   */
  const moreActions = (): HTMLElement[] => {
    const out: HTMLElement[] = [];
    if (correct < n && weak.length > 0) {
      out.push(button({
        label: t('train.practiceMistakes'), kind: 'soft', icon: 'refresh', full: true, n: 'result.retry',
        onClick: () => {
          try { sessionStorage.setItem('mm.retry', JSON.stringify(weak)); } catch { toast(t('train.notPossible')); return; }
          go('#/train/retry');
        },
      }));
    }
    if (n) {
      // Ergebniskarte als Bild teilen; beim Daily begleitet dailyShareText das Bild (ersetzt das reine Text-Teilen)
      const share = shareCardButton(buildShareCard({
        kind: 'train', mode, n, correct, points: ctx.points, totalMs, ts: endedAt, dailyKey: ctx.dailyKey,
        marks: results.map((r) => r.ev.correct),
      }, publicUrl()));
      share.setAttribute('data-n', 'result.share'); // v13 M
      share.classList.add('is-full');
      out.push(share);
    }
    if (ctx.duel && n) {
      const base = ctx.duel.base;
      out.push(button({
        label: t('duel.newChallenge'), kind: 'soft', icon: 'play', full: true, onClick: () => startNewDuel(base.kind === 'set' ? base.cat : 'all'),
      }));
    } else if (ctx.dailyKey && n) {
      const day = ctx.dailyKey;
      out.push(button({
        label: t('duel.challengeFriend'), kind: 'soft', icon: 'link', full: true,
        onClick: () => openDuelShare({ kind: 'daily', day, cat: 'all', n: 15, lvl: 2 }, mine),
      }));
    }
    return out;
  };

  // v14: Die Aufgaben stehen im Sheet hinter „Aufgaben ansehen“ (falsche zuerst), damit das Ergebnis auf einen Bildschirm
  // passt; die Erkenntnis bleibt auf der Seite. Die Zeilen entstehen bei jedem Öffnen neu (das Sheet räumt sie ab).
  const openTasks = (): void => {
    const rows = [...results.filter((r) => !r.ev.correct), ...results.filter((r) => r.ev.correct)].map(taskRow);
    openSheet({ title: t('train.tasks'), children: [list(rows)] });
  };

  const attemptsAfter = getAttempts();
  const attemptsBefore = attemptsAfter.filter((a) => a.sessionId !== ctx.sessionId);
  const settings = getSettings();
  // v9 B: Runden heute (die eben gespeicherte Runde zählt mit); erreicht genau diese Runde das Ziel → ggf. Konfetti
  const habit = currentHabit(); // v10: mit gekauften Freezes und Reparaturen
  const goalHit = habit.todayRounds === habit.goalRounds && dayKey(ctx.startedAt) === dayKey(Date.now());
  if (goalHit && settings.celebrated !== dayKey(Date.now())) {
    setSettings({ celebrated: dayKey(Date.now()) });
    if (settings.confetti === true) confetti();
  }
  // v10 F: XP-Konto vor den Belohnungen (diese Runde inkl.) und danach (Geschenke dieser Runde inkl.)
  const xpRound = xpView().lifetime;
  const rewards = n ? rewardBlock(updateProgressRewards()) : null; // v9 J: Aufstieg, Orden, Karten dieser Runde
  // Bilanz erst nach den Belohnungen: Liga, Orden und XP sind dann gespeichert
  const recap = roundRecap({
    mode, n, correct, avgMs: avg,
    assistedAny: attemptsAfter.some((a) => a.sessionId === ctx.sessionId && a.assisted === true),
    sessionsBefore,
    attemptsBefore,
    attemptsAfter,
    xp: { before: xpRound - ctx.points, after: xpView().lifetime },
    leagueTier,
  });
  const habitNow = currentHabit(); // v10 C: nach den Belohnungen (eine Reparatur durch Runden verlängert die Serie)
  const ins = roundInsight(results);
  const tasksText = n === 1 ? t('train.tasksOne') : t('train.tasksMany', { n });
  // v13: höchstens ein Hinweis (Erinnerung, Konto, Herausfordern) – nur ohne Duell-Karte (v14: höchstens sechs Blöcke)
  const nudge = duelBox ? null : resultNudge({ mode: ctx.duel ? 'duel' : mode, n, correct, startedAt: ctx.startedAt, newBest: Boolean(recap.newBest), ranked: false });
  // v14: Meisterung vor und nach der Runde – „Neu sicher“ und die Säulen
  const map = masteryMap({ attempts: attemptsAfter, before: attemptsBefore, enabled: settings.enabledCategories });

  // Überschrift bekommt den Fokus: Screenreader lesen „8 von 10 richtig“, Enter = Nochmal, Esc = Übersicht
  const title = h('h1', { class: 'train-result-title num', tabindex: '-1' }, recap.perfect ? t('recap.perfect', { n }) : t('train.resultScore', { good: correct, n }));
  const again = ctx.duel && n
    ? button({
      label: t(ctx.duel.them ? 'duel.rematch' : 'duel.send'), kind: 'primary', icon: 'link', class: 'result-again',
      onClick: () => ctx.duel && openDuelShare(ctx.duel.base, mine),
    })
    : button({ label: t('common.again'), kind: 'primary', n: 'result.again', class: 'result-again', onClick: () => go(ctx.restart) });
  const more = n
    ? button({
      label: '…', kind: 'outline', class: 'result-more',
      onClick: () => openSheet({ title: t('fokus.more'), children: [h('div', { class: 'result-more-actions' }, ...moreActions())] }),
    })
    : null;
  if (more) {
    more.replaceChildren(icon('more', 22));
    more.setAttribute('aria-label', t('fokus.moreActions'));
    more.setAttribute('aria-haspopup', 'dialog');
  }
  const round = dayKey(ctx.startedAt) === dayKey(Date.now()) && habitNow.todayRounds <= habitNow.goalRounds
    ? t('fokus.roundOf', { n: habitNow.todayRounds, goal: habitNow.goalRounds }) : null;
  const errors = n - correct;
  root.replaceChildren(
    h('div', { class: 'stage is-start train-result' },
      h('header', { class: 'train-result-head' },
        h('p', { class: 'train-result-sub' }, [modeName(mode), tasksText, round].filter(Boolean).join(' · ')),
        title,
        h('p', { class: 'train-result-avg num' }, avgLine(avg, recap)),
        recap.newBest ? h('p', { class: 'train-result-best' }, icon('trophy', 16), newBestText(recap.newBest)) : null),
      duelBox ?? nudge, // v9 I, v13
      n ? masteryCard(map, recap) : null, // v14
      n ? resultStrip(habitNow, recap) : null, // v14
      rewards,
      n ? group(errors === 0 ? t('fokus.allRight') : errors === 1 ? t('fokus.errorsOne') : t('fokus.errors', { n: errors }),
        ins ? insightCard(ins) : null,
        reviewList(n - errors, errors, openTasks)) : null),
    dock(h('div', { class: 'result-actions' },
      again,
      button({ label: t('train.done'), href: '#/', n: 'result.done', class: 'result-done' }),
      more)));

  // Enter = Nochmal, Esc = Übersicht (nicht bei offenem Sheet/Modal oder in Buttons/Links)
  const onKey = (e: KeyboardEvent): void => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isSheetOpen() || isModalOpen()) return;
    const el = e.target;
    if (e.key === 'Enter') {
      if (el instanceof Element && el.closest('a, button, summary, input, textarea, select')) return;
      e.preventDefault();
      go(ctx.restart);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      go('#/');
    }
  };
  document.addEventListener('keydown', onKey);
  addCleanup(() => document.removeEventListener('keydown', onKey));
  setTitle(t('common.roundDone'));
  window.scrollTo(0, 0);
  title.focus({ preventScroll: true });
  // Bitte um eine Bewertung (nur iOS, selten)
  addCleanup(maybeAskForReview({ correct, n, newBest: recap.newBest !== null }));
}
