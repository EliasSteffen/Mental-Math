// Tab „Wettkampf“ (#/wettbewerbe, v14 Papier): Rangliste als Balken (Top 5, umschaltbar), die Daily als Karte mit genau einem
// Knopf und drei Zeilen (Duell, Raketen-Rennen, Ranglisten & Gruppen). Die Unterseite #/wettbewerbe/gruppen trägt Ranglisten,
// laufende Wettbewerbe, Gruppen, den eigenen Namen und die Champions.
// ?join=CODE öffnet „Gruppe beitreten“ mit dem Code (Einladungslink), ?name=1 die Namens-Einstellung.
// v13 F2: Ohne Konto zeigt ?join= eine Einladungs-Karte; das Konto-Sheet geht über der Seite auf, der Link bleibt.
import { COUNT_CHOICES, DURATION_DAYS, GROUP_NAME_MAX, normalizeGroupCode, normalizeGroupName } from '../core/challenge.ts';
import type { ChallengeInfo, GroupInfo, Leaderboard, PublicProfile } from '../core/challenge.ts';
import { challengeDay } from '../core/challenge.ts';
import { LEVEL_NAMES, mixCategories } from '../core/catalog.ts';
import type { Level } from '../types.ts';
import { accountEnabled, getAccountState, onAccountChange } from '../features/account.ts';
import {
  createCompetition, createGroup, joinGroup, leaveGroup, loadBoard, loadOverview, loadWeek,
} from '../features/challenge.ts';
import type { Overview } from '../features/challenge.ts';
import { fmt, fmtSeconds } from '../core/numbers.ts';
import { ACTIVE_DAYS, MASTER_RATING, MIN_RANKED_DAILIES } from '../core/champion.ts'; // v9 K
import { challengeErrorCode } from '../features/challenge.ts'; // v9 K
import { loadChampions } from '../features/league-sync.ts'; // v9 K
import type { ChampionBoard } from '../features/league-sync.ts'; // v9 K
import { t } from '../i18n/index.ts';
import { addCleanup, go, rerender } from '../router.ts';
import { app, h } from '../ui/dom.ts';
import { backLink, button, card, columns, group, icon, largeTitle, list, row, segmented } from '../ui/kit.ts';
import { confirmDialog, isModalOpen } from '../ui/modal.ts';
import { openSheet } from '../ui/sheet.ts';
import type { SheetHandle } from '../ui/sheet.ts';
import { toast } from '../ui/toast.ts';
import { isTablet } from '../ui/viewport.ts';
import { publicUrl, shareText } from '../platform/index.ts';
import { openAccountOnProfile } from './settings.ts';
import { openAccountSheet } from './account-sheet.ts'; // v13 F2
import { boardList } from './leaderboard.ts';
import { duelCard } from './duel.ts'; // v9 I
import { groupRacesBlock, raceSheetRow } from './race/group.ts'; // v12 R2
import { liveRaceButton } from './race/live.ts'; // v12 R3
import { challengeTitle, errorText, notice, participantsText, profileForm, stateValue, whenLine } from './compete-ui.ts';
import { trackShare } from '../features/nutzung.ts'; // v13 M

/** So viele Plätze zeigt die Vorschau der Tagesrangliste ab 720 px. */
const PREVIEW_ROWS = 8;

function challengeRow(c: ChallengeInfo): HTMLElement {
  const v = stateValue(c);
  return row({
    icon: 'trophy', label: challengeTitle(c), sub: [c.groupName, whenLine(c), participantsText(c.participants)].filter(Boolean).join(' · '),
    value: v.text, valueTone: v.accent ? 'accent' : 'muted', href: `#/challenge/${c.id}`, attrs: { 'data-n': 'compete.challenge' },
  });
}

/**
 * v14 Papier: Die Daily als Karte mit genau einem Knopf. Offen: „15 Aufgaben · 1 Versuch“ und „Daily starten“;
 * danach Platz und Ergebnis mit „Ergebnis ansehen“.
 */
function dailyCard(c: ChallengeInfo): HTMLElement {
  const done = c.state === 'done' ? c.result : null;
  const open = c.state === 'open';
  const title = done && done.rank !== null ? t('fokus.dailyDoneTitle', { rank: done.rank, total: done.total }) : t('fokus.dailyTitle', { n: c.count });
  const text = done
    ? [t('compete.correctOf', { correct: done.correct, n: done.n }), t('compete.pointsTime', { points: fmt(done.points), time: fmtSeconds(done.timeMs) })].join(' · ')
    : c.participants > 0 ? t('fokus.dailyText', { n: fmt(c.participants, 0) }) : t('fokus.dailyTextFirst');
  return card([
    h('p', { class: 'fk-eyebrow is-accent' }, `${challengeTitle(c)} · ${whenLine(c)}`),
    h('h2', { class: 'fk-title compete-daily-title' }, title),
    h('p', { class: 'fk-body compete-daily-text' }, text),
    button({
      label: open ? t('fokus.dailyStart') : done ? t('fokus.dailyResult') : t('compete.heroDetails'),
      href: `#/challenge/${c.id}`, kind: open ? 'primary' : 'soft', full: true, n: 'compete.daily', class: 'fk-go',
    }),
  ], { label: t('home.dailyChallenge'), class: 'fk-card compete-hero' });
}

/* ---------- v14: Rangliste als Balken (Top 5, eigene Zeile hervorgehoben) ---------- */

type BoardScope = { kind: 'day' | 'week'; groupId: string | null; groupName: string | null };
/** Gewählte Rangliste der Startseite (bleibt beim Neuzeichnen und Wechsel der Tabs erhalten) */
let scope: BoardScope = { kind: 'day', groupId: null, groupName: null };

const scopeLabel = (s: BoardScope): string => {
  const base = s.kind === 'day' ? t('fokus.boardToday') : t('fokus.boardWeek');
  return s.groupName ? `${s.groupName} · ${s.kind === 'day' ? t('compete.scopeDay') : t('compete.scopeWeek')}` : base;
};

/** Top 5 als Balken; steht die eigene Zeile nicht darin, ersetzt sie die fünfte. Darunter ein Satz zum eigenen Platz. */
function rankBars(b: Leaderboard): HTMLElement[] {
  if (b.total === 0 || !b.top.length) return [h('p', { class: 'fk-body fk-rank-note' }, t('fokus.rankEmpty'))];
  let top = b.top.slice(0, 5);
  if (b.me && !top.some((e) => e.me)) top = [...top.slice(0, 4), b.me];
  const max = Math.max(1, ...top.map((e) => e.points));
  const list = h('ol', { class: 'fk-rank', 'aria-label': t('compete.boardTitle') }, ...top.map((e) => {
    const bar = h('span', { class: 'fk-rank-bar', 'aria-hidden': 'true' });
    bar.style.setProperty('--w', String(Math.round((e.points / max) * 1000) / 10));
    return h('li', { class: e.me ? 'is-me' : null },
      h('span', { class: 'fk-rank-no', 'aria-label': t('compete.rankAria', { rank: e.rank }) }, String(e.rank)),
      h('span', { class: 'fk-rank-name' }, e.me ? t('compete.you') : e.name || t('compete.anonymous')),
      bar,
      h('span', { class: 'fk-rank-pts' }, fmt(e.points, 0)));
  }));
  const me = b.me;
  const above = me ? b.top.find((e) => e.rank === me.rank - 1) : undefined;
  const note = !me ? null // Ohne eigenes Ergebnis sagt die Daily-Karte darunter, was zu tun ist
    : me.rank === 1 ? t('fokus.rankFirst')
      : above ? t('fokus.rankBehind', { rank: me.rank, n: fmt(above.points - me.points, 0), name: above.name || t('compete.anonymous') }) : null;
  return note ? [list, h('p', { class: 'fk-body fk-rank-note' }, note)] : [list];
}

/** Rangliste der Startseite: lädt im Hintergrund, der Kopf wechselt sie per Sheet (alle / Gruppen, heute / Woche). */
function rankBlock(dailyIdNow: string, groups: readonly GroupInfo[], isAlive: () => boolean, onScope: () => void): { el: HTMLElement; pick: () => void } {
  const holder = h('div', { class: 'compete-rank-block' }, notice(t('compete.loading')));
  const day = challengeDay(Date.now());
  const load = scope.kind === 'day' ? loadBoard(dailyIdNow, scope.groupId) : loadWeek(day, scope.groupId);
  void load.then((b) => { if (isAlive()) holder.replaceChildren(...rankBars(b)); }, () => { if (isAlive()) holder.replaceChildren(notice(t('compete.err.network'))); });
  const options: BoardScope[] = [
    { kind: 'day', groupId: null, groupName: null }, { kind: 'week', groupId: null, groupName: null },
    ...groups.flatMap((g): BoardScope[] => [{ kind: 'day', groupId: g.id, groupName: g.name }, { kind: 'week', groupId: g.id, groupName: g.name }]),
  ];
  const pick = (): void => openOne(t('fokus.boardSwitch'), [list(options.map((o) => row({
    label: scopeLabel(o), chevron: false,
    trailing: o.kind === scope.kind && o.groupId === scope.groupId ? h('span', { class: 'row-value is-accent' }, icon('check', 18)) : undefined,
    onClick: () => { scope = o; closeSheet(); onScope(); },
  })))]);
  return { el: holder, pick };
}

/** Ranglisten-Einstiege; mit `previewId` (nur angemeldet) ab 720 px zusätzlich die Top-Plätze dieser Challenge. */
function boardsGroup(previewId: string | null): HTMLElement {
  const preview = previewId !== null && isTablet() ? h('div', { class: 'compete-preview' }, notice(t('compete.loading'))) : null;
  if (preview && previewId !== null) {
    void loadBoard(previewId, null).then((b) => preview.replaceChildren(boardList(b, false, PREVIEW_ROWS)), () => preview.remove());
  }
  return group(t('compete.boards'), preview, list([
    row({ icon: 'trophy', label: t('compete.boardToday'), value: preview ? t('compete.boardAll') : undefined, href: '#/rangliste', attrs: { 'data-n': 'compete.board' } }),
    row({ icon: 'bars', label: t('compete.boardWeek'), href: '#/rangliste?tab=week', attrs: { 'data-n': 'compete.boardWeek' } }),
  ]));
}

/**
 * Karte „Champions“ (v9 K): die besten Meister als Liste; ohne Konto mit Hinweis. Ohne Liga-SQL auf dem Server
 * (503 unavailable) verschwindet sie ganz. Die Liste lädt im Hintergrund, die Seite wartet nicht darauf.
 */
function championsGroup(signedIn: boolean, isAlive: () => boolean): HTMLElement {
  const holder = h('div', { class: 'compete-champions' });
  const title = t('compete.championsTitle');
  const rule = (n: number): HTMLElement => h('p', { class: 'compete-foot' }, t('compete.championsRule', { n, min: MIN_RANKED_DAILIES, days: ACTIVE_DAYS }));
  const hint = signedIn ? null : notice(t('compete.championsNeedAccount'));
  holder.replaceChildren(group(title, hint ?? notice(t('compete.loading'))));

  const draw = (b: ChampionBoard): void => {
    const rows = b.champions.map((c) => row({
      leading: h('span', { class: 'compete-rank-no num', 'aria-label': t('compete.rankAria', { rank: c.rank }) }, String(c.rank)),
      label: c.name || t('compete.anonymous'), sub: c.me ? t('compete.you') : undefined,
      value: t('compete.championsRating', { n: fmt(c.rating, 0) }), class: c.me ? 'is-me' : undefined,
    }));
    const me = b.me;
    const note = !me ? null
      : me.champion ? t('compete.championsYou', { rank: me.rank ?? 0 })
        : me.rank !== null ? t('compete.championsYouBelow', { rank: me.rank, n: b.count })
          : me.rating >= MASTER_RATING ? t('compete.championsYouNot', { min: MIN_RANKED_DAILIES, days: ACTIVE_DAYS }) : null;
    holder.replaceChildren(group({ title, meta: t('compete.championsMeta', { n: b.count }) },
      hint,
      rows.length ? list(rows) : notice(t('compete.championsEmpty', { min: MIN_RANKED_DAILIES, days: ACTIVE_DAYS })),
      note ? h('p', { class: 'compete-foot' }, note) : null,
      rule(b.count)));
  };
  void loadChampions().then((b) => { if (isAlive()) draw(b); }, (e: unknown) => {
    if (!isAlive()) return;
    if (challengeErrorCode(e) === 'unavailable') holder.remove();
    else holder.replaceChildren(group(title, hint ?? notice(t('compete.err.network'))));
  });
  return holder;
}

let sheet: SheetHandle | null = null;
function openOne(title: string, children: Array<Node | null>): void {
  sheet?.close();
  sheet = openSheet({ title, children, onClose: () => { sheet = null; } });
}
const closeSheet = (): void => { sheet?.close(); };

function inviteText(g: GroupInfo): string {
  return t('compete.inviteText', { name: g.name, code: g.code, url: `${publicUrl()}#/wettbewerbe?join=${g.code}` });
}

/** Nach einer Änderung neu zeichnen; Einladungs- bzw. Namens-Links (?join=, ?name=) dabei verlassen. */
function refresh(): void {
  const base = location.hash.startsWith('#/wettbewerbe/gruppen') ? '#/wettbewerbe/gruppen' : '#/wettbewerbe'; // v14
  if (location.hash !== base) go(base);
  else rerender({ keepScroll: true });
}

function errorLine(): HTMLParagraphElement {
  return h('p', { class: 'prof-err', role: 'alert' });
}

/* ---------- Sheets ---------- */

/** Name festlegen; mit `then` geht es danach direkt weiter (z. B. Beitreten per Einladungslink). */
function nameSheet(profile: PublicProfile | null, suggestion: string, then?: () => void): void {
  openOne(t('compete.nameTitle'), [
    h('p', { class: 'prof-sheet-text' }, t('compete.nameIntro')),
    profileForm({
      profile, suggestion,
      onSaved: () => {
        closeSheet();
        toast(t('compete.nameSaved'), { kind: 'success' });
        if (then) then();
        else refresh();
      },
    }),
  ]);
}

function createGroupSheet(): void {
  const inputId = 'cg-name';
  const input = h('input', { class: 'prof-input', id: inputId, type: 'text', maxlength: GROUP_NAME_MAX, placeholder: t('compete.groupNamePlaceholder') });
  const err = errorLine();
  const save = button({ label: t('compete.createGroup'), kind: 'primary', full: true, cta: false, type: 'submit' });
  const form = h('form', { class: 'prof-form', novalidate: true },
    h('label', { class: 'prof-field', for: inputId }, t('compete.groupName')), input, err, save);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = normalizeGroupName(input.value);
    if (!name) { err.textContent = t('compete.err.name_invalid'); input.focus(); return; }
    save.disabled = true;
    createGroup(name).then((g) => {
      closeSheet();
      toast(t('compete.groupCreated', { code: g.code }), { kind: 'success', durationMs: 6000 });
      refresh();
    }, (ex: unknown) => { err.textContent = errorText(ex); }).finally(() => { save.disabled = false; });
  });
  openOne(t('compete.createGroup'), [h('p', { class: 'prof-sheet-text' }, t('compete.createGroupIntro')), form]);
  input.focus();
}

function joinSheet(code: string): void {
  const inputId = 'cj-code';
  const input = h('input', {
    class: 'prof-input compete-code', id: inputId, type: 'text', maxlength: 8, autocapitalize: 'characters', autocomplete: 'off',
    placeholder: 'ABC234', value: code,
  });
  const err = errorLine();
  const save = button({ label: t('compete.join'), kind: 'primary', full: true, cta: false, type: 'submit' });
  const form = h('form', { class: 'prof-form', novalidate: true },
    h('label', { class: 'prof-field', for: inputId }, t('compete.codeLabel')), input, err, save);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const c = normalizeGroupCode(input.value);
    if (!c) { err.textContent = t('compete.err.invalid_code'); input.focus(); return; }
    save.disabled = true;
    joinGroup(c).then((r) => {
      closeSheet();
      toast(r.joined ? t('compete.joined', { name: r.group.name }) : t('compete.alreadyMember', { name: r.group.name }), { kind: 'success' });
      refresh();
    }, (ex: unknown) => { err.textContent = errorText(ex); }).finally(() => { save.disabled = false; });
  });
  openOne(t('compete.joinGroup'), [h('p', { class: 'prof-sheet-text' }, t('compete.joinIntro')), form]);
  if (!code) input.focus();
}

function competeSheet(g: GroupInfo): void {
  const inputId = 'cc-title';
  const titleInput = h('input', { class: 'prof-input', id: inputId, type: 'text', maxlength: GROUP_NAME_MAX, placeholder: t('compete.compTitlePlaceholder') });
  let category = 'all';
  let count = 15;
  let level: Level = 2;
  let days = 3;
  const catSelectId = 'cc-cat';
  const catSelect = h('select', { class: 'prof-input', id: catSelectId },
    h('option', { value: 'all' }, t('compete.allCategories')),
    ...mixCategories(null).map((c) => h('option', { value: c.id }, c.name)));
  catSelect.addEventListener('change', () => { category = catSelect.value; });
  const countSeg = segmented({
    label: t('compete.compCount'), inline: true, even: true, numeric: true, options: COUNT_CHOICES.map((n) => [String(n), String(n)] as const),
    value: String(count), onChange: (v) => { count = Number(v); },
  });
  const levelSeg = segmented<'1' | '2' | '3'>({
    label: t('compete.compLevel'), options: [['1', LEVEL_NAMES[1]], ['2', LEVEL_NAMES[2]], ['3', LEVEL_NAMES[3]]],
    value: '2', onChange: (v) => { level = Number(v) as Level; },
  });
  const daysSeg = segmented({
    label: t('compete.compDays'), inline: true, even: true,
    options: DURATION_DAYS.map((d) => [String(d), t(d === 1 ? 'compete.oneDay' : 'compete.nDays', { n: d })] as const),
    value: String(days), onChange: (v) => { days = Number(v); },
  });
  const err = errorLine();
  const save = button({ label: t('compete.compStart'), kind: 'primary', full: true, cta: false, type: 'submit' });
  const form = h('form', { class: 'prof-form', novalidate: true },
    h('label', { class: 'prof-field', for: inputId }, t('compete.compTitle')), titleInput,
    h('label', { class: 'prof-field', for: catSelectId }, t('compete.compCategory')), catSelect,
    countSeg.el, levelSeg.el, daysSeg.el, err, save);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = normalizeGroupName(titleInput.value);
    if (!title) { err.textContent = t('compete.err.title_invalid'); titleInput.focus(); return; }
    save.disabled = true;
    createCompetition({ groupId: g.id, title, count, level, days, categories: category === 'all' ? null : [category] }).then((c) => {
      closeSheet();
      toast(t('compete.compCreated'), { kind: 'success' });
      go(`#/challenge/${c.id}`);
    }, (ex: unknown) => { err.textContent = errorText(ex); }).finally(() => { save.disabled = false; });
  });
  openOne(t('compete.compSheetTitle', { name: g.name }), [h('p', { class: 'prof-sheet-text' }, t('compete.compIntro')), form]);
}

function groupSheet(g: GroupInfo): void {
  const invite = button({
    label: t('compete.invite'), kind: 'soft', icon: 'link', full: true,
    onClick: () => { void shareText(inviteText(g)).then((r) => { trackShare('group', r); if (r === 'copied') toast(t('compete.copied'), { kind: 'success' }); }); },
  });
  const leave = button({
    label: g.owner ? t('compete.deleteGroup') : t('compete.leaveGroup'), kind: 'quiet', tone: 'danger',
    onClick: () => {
      void confirmDialog(g.owner ? t('compete.deleteGroupText', { name: g.name }) : t('compete.leaveGroupText', { name: g.name }), {
        confirmLabel: g.owner ? t('compete.deleteGroup') : t('compete.leaveGroup'), danger: true,
      }).then((yes) => {
        if (!yes) return;
        leaveGroup(g.id).then(() => { closeSheet(); refresh(); }, (e: unknown) => toast(errorText(e), { kind: 'error' }));
      });
    },
  });
  openOne(g.name, [
    h('div', { class: 'compete-code-box' },
      h('p', { class: 'compete-code-label' }, t('compete.codeLabel')),
      h('p', { class: 'compete-code-value num' }, g.code),
      h('p', { class: 'prof-sheet-text' }, g.members === 1 ? t('compete.groupMembersOne') : t('compete.groupMembers', { n: g.members }))),
    invite,
    liveRaceButton(g, closeSheet), // v12 R3
    list([
      row({ icon: 'trophy', label: t('compete.groupBoard'), href: `#/rangliste?group=${g.id}`, onClick: closeSheet }),
      row({ icon: 'bars', label: t('compete.groupWeek'), href: `#/rangliste?tab=week&group=${g.id}`, onClick: closeSheet }),
      raceSheetRow(g, closeSheet), // v12 R2: Raketen-Rennen der Gruppe
      g.owner ? row({ icon: 'play', label: t('compete.compSheetTitle', { name: g.name }), onClick: () => competeSheet(g), chevron: true }) : null,
    ]),
    leave,
  ]);
}

/* ---------- Einladung ohne Konto (v13 F2) ---------- */

/**
 * Konto-Sheet aus der Einladung offen: Nach einer Registrierung liegt der Dialog mit dem Wiederherstellungscode über der
 * Seite, dann wartet der Beitritt auf onSignedIn (sonst verdeckte das Beitritts-Sheet den Code bzw. umgekehrt).
 */
let joinWaitsForAccount = false;

/** „Du bist eingeladen“: beide Knöpfe öffnen dasselbe Konto-Sheet (Anmelden steht dort schon). */
function inviteCard(code: string, signIn: () => void): HTMLElement {
  return card([
    h('h2', { class: 'compete-invite-title' }, icon('person', 22), h('span', null, t('compete.invitedTitle'))),
    h('p', { class: 'compete-text' }, t('compete.invitedText', { code })),
    button({ label: t('compete.invitedCreate'), kind: 'primary', full: true, cta: false, onClick: signIn }),
    button({ label: t('compete.invitedSignIn'), kind: 'link', onClick: signIn }),
  ], { hero: true, class: 'compete-invite' });
}

/* ---------- Seite ---------- */

/** Kopf der Startseite: v16 Zurück zu Spiele (Unterseite von „Mit Freunden“), darüber der Titel. */
function head(o: { pick?: () => void; label?: string } = {}): HTMLElement[] {
  return [backLink({ label: t('common.tabGames'), href: '#/spiele' }), titleHead(o)];
}

/** Titel der Startseite: kleiner Umschalter der Rangliste über dem Titel (sonst die Unterzeile). */
function titleHead(o: { pick?: () => void; label?: string }): HTMLElement {
  const sub = o.pick && o.label
    ? h('button', { type: 'button', class: 'fk-switch large-title-sub', 'aria-haspopup': 'dialog', 'aria-label': `${t('fokus.boardSwitch')}: ${o.label}`, onclick: o.pick },
      h('span', null, o.label), icon('chevron-down', 14))
    : h('p', { class: 'large-title-sub' }, t('compete.subtitle'));
  return h('header', { class: 'large-title' }, sub, h('h1', null, t('compete.title')));
}

/** Die drei Zeilen der Startseite; ohne Konto steht oben „Daily ungewertet üben“. */
function hubRows(o: { groups: readonly GroupInfo[] | null; practice: boolean; groupsPage: boolean }): HTMLElement {
  const g = o.groups;
  const groupsSub = !g || g.length === 0 ? t('fokus.groupsSubNone')
    : g.length === 1 ? t('fokus.groupsSubOne', { name: g[0]?.name ?? '' }) : t('fokus.groupsSub', { name: g[0]?.name ?? '', n: g.length - 1 });
  const el = list([
    o.practice ? row({ icon: 'calendar', label: t('compete.practiceUnranked'), sub: t('fokus.practiceSub'), href: '#/train/daily', attrs: { 'data-n': 'compete.practice' } }) : null,
    row({
      icon: 'vs', label: t('fokus.duel'), sub: t('fokus.duelSub'), chevron: true, attrs: { 'aria-haspopup': 'dialog' },
      onClick: () => openOne(t('fokus.duel'), [duelCard()]),
    }),
    row({ icon: 'rocket', label: t('race.title'), sub: t('fokus.raceSub'), href: '#/rennen', attrs: { 'data-n': 'compete.race' } }),
    o.groupsPage ? row({
      icon: 'users', label: t('fokus.groups'), sub: groupsSub, value: g && g.length ? String(g.length) : undefined,
      href: '#/wettbewerbe/gruppen', attrs: { 'data-n': 'compete.group' },
    }) : null,
  ]);
  el.classList.add('is-plain', 'compete-rows');
  return el;
}

export function renderCompete(query: URLSearchParams, groupsPage = false): void {
  let alive = true;
  addCleanup(() => { alive = false; closeSheet(); });
  const isAlive = (): boolean => alive;
  const st = getAccountState();
  if (groupsPage) { renderGroups(isAlive); return; }

  if (!accountEnabled() || st.status === 'disabled') {
    app.replaceChildren(...head(), hubRows({ groups: null, practice: true, groupsPage: false }), notice(t('compete.noAccountBuild')));
    return;
  }
  if (st.status !== 'signed-in') {
    const unsub = onAccountChange(() => { if (alive) rerender(); });
    addCleanup(unsub);
    // v13 F2: Konto-Sheet über der Seite statt Sprung ins Profil – der Hash (?join=CODE) bleibt. Nach der Anmeldung zeichnet
    // onAccountChange die Seite neu und der Beitritt startet; offline (Konto vorhanden, Netz fehlt) wie bisher übers Profil.
    const join = normalizeGroupCode(query.get('join') ?? '');
    const here = location.hash;
    joinWaitsForAccount = false;
    const signIn = st.status !== 'signed-out' ? openAccountOnProfile : (): void => {
      if (!join) { openAccountSheet(); return; }
      joinWaitsForAccount = true;
      openAccountSheet({
        reason: 'invite',
        onSignedIn: () => {
          joinWaitsForAccount = false;
          if (location.hash === here) rerender({ keepScroll: true });
        },
      });
    };
    app.replaceChildren(...head(),
      st.status === 'loading'
        ? notice(t('compete.loading'))
        : join && st.status === 'signed-out'
          ? inviteCard(join, signIn)
          : card([
            h('p', { class: 'fk-eyebrow is-accent' }, t('fokus.accountEyebrow')),
            h('h2', { class: 'fk-title' }, t('fokus.accountTitle')),
            h('p', { class: 'fk-body' }, t('fokus.accountText')),
            button({ label: t('compete.createAccount'), kind: 'primary', full: true, onClick: signIn, class: 'fk-go' }),
          ], { class: 'fk-card compete-account' }),
      hubRows({ groups: null, practice: true, groupsPage: true }));
    return;
  }

  // Nachgeladene Fassungen ersetzen den Kopf: das Profil-Emblem (sonst vom Router gesetzt) kommt jedes Mal wieder dazu
  const paint = (...nodes: Node[]): void => { app.replaceChildren(...nodes); };
  app.replaceChildren(...head(), notice(t('compete.loading')));
  void loadOverview().then((o) => { if (alive) draw(o); }, (e: unknown) => {
    if (alive) paint(...head(), notice(errorText(e), { label: t('compete.retry'), onClick: () => rerender() }));
  });

  function draw(o: Overview): void {
    const username = st.status === 'signed-in' ? st.user.username : '';
    // Gewählte Gruppe gibt es nicht mehr (verlassen): zurück auf alle
    if (scope.groupId && !o.groups.some((g) => g.id === scope.groupId)) scope = { kind: 'day', groupId: null, groupName: null };
    const ranks = rankBlock(o.daily.id, o.groups, isAlive, () => { if (alive) draw(o); });
    paint(
      ...head({ pick: ranks.pick, label: scopeLabel(scope) }),
      ranks.el,
      dailyCard(o.daily),
      hubRows({ groups: o.groups, practice: false, groupsPage: true }));

    const needName = (fn: () => void) => (): void => { if (o.profile) fn(); else nameSheet(null, username, fn); };
    const join = normalizeGroupCode(query.get('join') ?? '');
    if (join) {
      // v13 F2: Registrierung aus der Einladung – erst den Wiederherstellungscode lesen lassen, onSignedIn öffnet dann
      if (!(joinWaitsForAccount && isModalOpen())) needName(() => joinSheet(join))();
    } else if (query.get('name') === '1') nameSheet(o.profile, username);
  }
}

/**
 * v14: Unterseite „Ranglisten & Gruppen“ (#/wettbewerbe/gruppen): Ranglisten, Gruppen-Rennen, laufende Wettbewerbe,
 * Gruppen (gründen, beitreten), der eigene Name und die Champions – alles, was vorher die Startseite füllte.
 */
function renderGroups(isAlive: () => boolean): void {
  const st = getAccountState();
  const top = [backLink({ label: t('compete.backToHub'), href: '#/wettbewerbe' }), largeTitle(t('fokus.groups'))];
  if (st.status !== 'signed-in') {
    if (accountEnabled()) addCleanup(onAccountChange(() => { if (isAlive()) rerender(); }));
    const signIn = st.status === 'signed-out' ? (): void => openAccountSheet() : openAccountOnProfile;
    app.replaceChildren(...top,
      accountEnabled() && st.status !== 'disabled'
        ? card([
          h('p', { class: 'compete-text' }, t('compete.needAccount')),
          button({ label: t('compete.createAccount'), kind: 'primary', full: true, cta: false, onClick: signIn }),
        ], { hero: true })
        : notice(t('compete.noAccountBuild')),
      boardsGroup(null), championsGroup(false, isAlive));
    return;
  }
  app.replaceChildren(...top, notice(t('compete.loading')));
  void loadOverview().then((o) => { if (isAlive()) draw(o); }, (e: unknown) => {
    if (isAlive()) app.replaceChildren(...top, notice(errorText(e), { label: t('compete.retry'), onClick: () => rerender() }));
  });

  function draw(o: Overview): void {
    const username = st.status === 'signed-in' ? st.user.username : '';
    const comps = o.competitions;
    const groupsList = o.groups.map((g) => row({
      icon: 'person', label: g.name, sub: g.members === 1 ? t('compete.groupSubOne', { code: g.code }) : t('compete.groupSub', { n: g.members, code: g.code }), onClick: () => groupSheet(g), chevron: true, attrs: { 'data-n': 'compete.group' },
    }));
    const needName = (fn: () => void) => (): void => { if (o.profile) fn(); else nameSheet(null, username, fn); };
    app.replaceChildren(...top, columns(
      [boardsGroup(o.daily.id), groupRacesBlock(o.groups, isAlive), championsGroup(true, isAlive)], // v9 K, v12 R2
      [
        group(t('compete.competitions'), comps.length
          ? list(comps.map((c) => challengeRow(c)))
          : notice(o.groups.some((g) => g.owner) ? t('compete.noCompetitionsOwner') : t('compete.noCompetitions'))),
        group({ title: t('compete.groups'), meta: o.groups.length ? undefined : t('compete.groupsHint') }, list([
          ...groupsList,
          row({ icon: 'person', label: t('compete.createGroup'), onClick: needName(createGroupSheet), chevron: true, attrs: { 'data-n': 'compete.createGroup' } }),
          row({ icon: 'key', label: t('compete.joinGroup'), onClick: needName(() => joinSheet('')), chevron: true, attrs: { 'data-n': 'compete.joinGroup' } }),
        ])),
        group(t('compete.nameTitle'), list([
          row({
            icon: 'person', label: o.profile?.displayName ?? t('compete.noName'),
            sub: o.profile ? (o.profile.listed ? t('compete.listedOn') : t('compete.listedOff')) : t('compete.noNameSub'),
            onClick: () => nameSheet(o.profile, username), chevron: true,
          }),
        ])),
        h('p', { class: 'compete-foot' }, t('compete.privacyFoot')),
      ],
    ));
  }
}
