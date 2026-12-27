// Profil (Ruhiger Fokus): Hauptseite mit Konto und Menü (je Bereich eine Zeile mit dem aktuellen Stand), die Bereiche als
// Unterseiten (#/profil/:bereich), ab 1024 px Liste und Bereich nebeneinander. Eingaben kommen aus dem Kit, aktualisieren
// sich lokal und speichern sofort: kein Toast (E21), kein rerender() (Fix A11). Konto-Verwaltung und Kategorien liegen in modalen Sheets.
import { setUsageConsent } from '../ui/usage-consent.ts'; // v13 M
import { usageAllowed } from '../core/nutzung.ts'; // v13 M
import { profileCard, streakCard } from './brain-card.ts'; // v16, v18 Schwerpunkt
import { currentEmphasis } from '../features/workout.ts'; // v18
import type { Emphasis } from '../core/emphasis.ts'; // v18
import type { CategoryId, Level, Settings, ThemeSetting, TimerDisplay } from '../types.ts';
import { getSettings, setSettings, resetAll, exportJSON, getAttempts, getSessions, getProfile, onChange } from '../data/storage.ts';
import { importJSON } from '../data/transfer.ts';
import { applyTheme, THEMES, themeLabel } from '../ui/theme.ts';
import { toast } from '../ui/toast.ts';
import { confirmDialog } from '../ui/modal.ts';
import { openChangelog, fmtIsoDate } from '../features/whats-new.ts';
import { newsPending } from '../features/news.ts'; // v14 Abschluss P2
import { newsDot } from '../ui/news-dot.ts';
import { BUILD_INFO } from '../generated/build-info.ts';
import { detectLang, getLang, setLang, t, locale } from '../i18n/index.ts';
import { CATEGORIES } from '../core/catalog.ts';
import { fmt } from '../core/numbers.ts';
import { deviceKind, feedbackMailto, type FeedbackKind } from '../core/feedback.ts';
import { app, h, appendChildren, type Child } from '../ui/dom.ts';
import { rerender, addCleanup, go } from '../router.ts';
import { backLink, button, group, icon, largeTitle, list, row, segmented, stepper, switchRow, type IconName, type SwitchControl } from '../ui/kit.ts';
import { openSheet } from '../ui/sheet.ts';
import * as acct from '../features/account.ts';
import { getSyncStatus, onSyncStatus, syncStatusEntries, wipeCloudData } from '../features/sync.ts';
import { avatar, initial, openAccountSheet, passkeySub } from './account-sheet.ts'; // v13: eigenes Modul
import { remindersGroup } from './settings-reminders.ts';
import { themePicker, type ThemePick } from './theme-picker.ts'; // v10 P
import { effectiveTheme } from '../core/shop.ts'; // v10 P
import { isPushEnabled, pushConfig } from '../platform/reminders.ts';
import { APP_STORE_URL, isNative, liveUpdateBeta, openMailto, openStorePage, publicUrl, saveFile, setLiveUpdateBeta, unlockBetaUpdates } from '../platform/index.ts';
import { REPLAY_CHAPTERS } from '../features/tour-scripts.ts';
import { isTablet, isWide } from '../ui/viewport.ts';
import { PROFILE_GROUPS, PROFILE_SECTIONS, type ProfileSectionId } from '../core/profile-sections.ts'; // v14 Abschluss P1, v16 Gruppen

/** Wartezeit nach dem Routenwechsel zum Profil, bis das Konto-Sheet aufgeht (Tab-Überblendung 200 ms). */
const ROUTE_SETTLE_MS = 240;
const SOURCE_URL = 'https://github.com/EliasSteffen/Mental-Math';
/** Versteckte Beta-Freischaltung: so viele Tipps auf „Build“, je höchstens so weit auseinander */
const BETA_UNLOCK_TAPS = 7;
const BETA_TAP_GAP_MS = 1500;

/** Speichert sofort und still (E21). */
const save = (partial: Partial<Settings>): void => { setSettings(partial); };

/** v9 F: „1 Aufgabe“ / „11 Aufgaben“ (Einzahl nur bei genau 1) */
const countTasks = (n: number): string => (n === 1 ? t('settings.taskCountOne') : t('settings.taskCountMany', { n: fmt(n) }));
/** v9 F: „1 Runde“ / „11 Runden“ */
const countRounds = (n: number): string => (n === 1 ? t('settings.roundCountOne') : t('settings.roundCountMany', { n: fmt(n) }));
/** v9 F: „11 Aufgaben · 1 Runde“ für die Daten-Zusammenfassung */
const storedSummary = (): string =>
  t('settings.storedCount', { tasks: countTasks(getAttempts().length), rounds: countRounds(getSessions().length) });

/** Ungefähre Größe der gespeicherten Daten in KB – gemessen am Export (die Daten liegen in IndexedDB, nicht mehr in localStorage). */
function storageKB(): number {
  try {
    return Math.round(new Blob([exportJSON()]).size / 102.4) / 10;
  } catch {
    return 0;
  }
}

const short = (id: string): string => (id.length > 12 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id);

/** Ersetzt ein Element an Ort und Stelle (Sync-Zeile bei Statuswechsel). */
function swap(old: HTMLElement, fresh: HTMLElement): HTMLElement {
  old.replaceWith(fresh);
  return fresh;
}

/** Inhalt eines Bereichs; die Überschrift steht als Seitentitel darüber. */
function profGroup(...children: Child[]): HTMLElement {
  return group(null, ...children);
}

/* ---------- Training: was und wie viel ---------- */

const TIMER_HELP: Record<TimerDisplay, `settings.${string}`> = {
  calm: 'settings.timerCalmHelp', precise: 'settings.timerPreciseHelp', off: 'settings.timerOffHelp',
};

type DiffValue = 'auto' | '1' | '2' | '3';

/** Zeile „Kategorien“ mit Sheet: ein Switch je Kategorie (gemischte Runden, Empfehlung); mindestens eine bleibt aktiv. */
function categoriesRow(s: Settings): HTMLElement {
  // Versteckte Kategorien (z. B. „Eigenes“) gehören nicht in die Auswahl (wie activeCategories)
  const visible = CATEGORIES.filter((c) => !c.hidden);
  const all: CategoryId[] = visible.map((c) => c.id);
  let enabled: CategoryId[] = Array.isArray(s.enabledCategories) ? all.filter((id) => s.enabledCategories?.includes(id)) : all;
  if (enabled.length === 0) enabled = all;

  const catValue = (): string => (enabled.length >= all.length
    ? t('settings.catsAll') : t('settings.catsSome', { n: enabled.length, total: all.length }));
  const cats = row({
    icon: 'grid', label: t('settings.categories'), sub: t('settings.categoriesHelp'), value: catValue(), chevron: true, onClick: () => openCategories(),
    attrs: { 'aria-haspopup': 'dialog' },
  });
  const setEnabled = (ids: CategoryId[]): void => {
    enabled = ids;
    save({ enabledCategories: ids.length >= all.length ? null : ids });
    const v = cats.querySelector('.row-value');
    if (v) v.textContent = catValue();
  };

  function openCategories(): void {
    const box = list([]);
    const lastHint = h('p', { class: 'prof-note', role: 'status' });
    const allBtn = button({ label: t('settings.enableAll'), full: true });
    let ctls: Array<readonly [CategoryId, SwitchControl]> = [];
    const paint = (): void => {
      const last = enabled.length === 1;
      lastHint.textContent = last ? t('settings.lastCategory') : '';
      lastHint.hidden = !last;
      allBtn.disabled = enabled.length >= all.length;
      for (const [id, ctl] of ctls) ctl.setDisabled(last && enabled.includes(id));
    };
    const draw = (): void => {
      ctls = visible.map((c) => [c.id, switchRow({
        label: c.name, help: c.description, checked: enabled.includes(c.id),
        onChange: (on) => {
          setEnabled(on ? all.filter((id) => id === c.id || enabled.includes(id)) : enabled.filter((id) => id !== c.id));
          paint();
        },
      })] as const);
      box.replaceChildren(...ctls.map(([, ctl]) => ctl.el));
      paint();
    };
    allBtn.addEventListener('click', () => {
      setEnabled(all);
      draw();
      box.querySelector<HTMLElement>('button[role="switch"]')?.focus();
    });
    draw();
    openSheet({
      title: t('settings.categories'),
      children: [h('p', { class: 'prof-sheet-text' }, t('settings.categoriesHint')), box, lastHint, allBtn],
    });
  }
  return cats;
}

const EMPHASIS_OPTIONS = [
  ['training', 'emph.trainingShort'], ['math', 'emph.mathShort'], ['brain', 'emph.brainShort'],
] as const satisfies ReadonlyArray<readonly [Emphasis, `emph.${string}`]>;

/** v18: Im Workout heißt das Tagesziel „Länge“ – das Workout plant so viele Runden. */
function goalStepper(s: Settings, emphasis: Emphasis): HTMLElement {
  const workout = emphasis !== 'training';
  return stepper({
    label: t(workout ? 'emph.length' : 'settings.dailyGoal'), value: s.dailyGoalRounds, min: 1, max: 10, step: 1,
    help: t(workout ? 'emph.lengthHelp' : 'settings.dailyGoalHelp'),
    format: (n) => t(n === 1 ? 'settings.roundsNOne' : 'settings.roundsN', { n }), // v9 B: Runden statt Minuten
    onChange: (n) => save({ dailyGoalRounds: n }),
  });
}

/**
 * v18: Schwerpunkt als Auswahl aus drei Zeilen mit Beschreibung (für drei Segmente sind die Namen zu lang).
 * `onPick` läuft nach dem Speichern, nur bei einer Änderung.
 */
function emphasisGroup(start: Emphasis, onPick: (v: Emphasis) => void): HTMLElement {
  let current = start;
  const rows = EMPHASIS_OPTIONS.map(([v, key]) => {
    const check = h('span', { class: 'emph-check', 'aria-hidden': 'true' }, icon('check', 20));
    const el = row({
      label: t(key), sub: t(`emph.${v}Sub`), trailing: check, class: 'emph-option',
      onClick: () => {
        if (v === current) return;
        current = v;
        save({ emphasis: { mode: v, ts: Date.now() } });
        paint();
        onPick(v);
      },
      attrs: { role: 'radio', 'data-emph': v, 'data-n': `prof.${v}` },
    });
    return el;
  });
  const paint = (): void => {
    rows.forEach((el) => {
      const on = el.dataset['emph'] === current;
      el.setAttribute('aria-checked', String(on));
      el.classList.toggle('is-selected', on);
    });
  };
  paint();
  const box = list(rows);
  box.setAttribute('role', 'radiogroup');
  box.setAttribute('aria-label', t('emph.setting'));
  box.dataset['prof'] = 'emphasis';
  return group(t('emph.setting'), box);
}

/**
 * Training: Schwerpunkt (v18), Tagesziel bzw. Länge des Workouts, Schwierigkeit, Rundenlänge, Kategorien
 * (v14: der Einstufungstest steht unter „Erweitert“).
 */
function trainingGroup(s: Settings): HTMLElement[] {
  const start = currentEmphasis();
  const emphasis = emphasisGroup(start, (v) => {
    const next = goalStepper(getSettings(), v);
    goal.replaceWith(next);
    goal = next;
  });

  const diff = segmented<DiffValue>({
    label: t('settings.difficulty'),
    options: [['auto', t('settings.diffAuto')], ['1', t('settings.diffEasy')], ['2', t('settings.diffMedium')], ['3', t('settings.diffHard')]],
    value: s.difficulty === 'auto' ? 'auto' : (String(s.difficulty) as DiffValue),
    help: t('settings.diffHelp'),
    onChange: (v) => save({ difficulty: v === 'auto' ? 'auto' : (Number(v) as Level) }),
  });

  let goal = goalStepper(s, start);

  // Alte Werte (z. B. 30) bleiben wählbar, bis man umstellt
  const lengths = [5, 10, 15, 20];
  if (!lengths.includes(s.sessionLength)) lengths.push(s.sessionLength);
  lengths.sort((a, b) => a - b);
  const len = segmented<string>({
    label: t('settings.roundLength'), help: t('settings.roundLengthHelp'), inline: true, even: true, numeric: true,
    options: lengths.map((n) => [String(n), String(n)] as const),
    value: String(s.sessionLength),
    onChange: (v) => save({ sessionLength: Number(v) }),
  });

  return [emphasis, group(t('emph.amount'), list([goal, diff.el, len.el, categoriesRow(s)]))];
}

/* ---------- Erweitert (v14): Während der Runde · Eingabe · Darstellung · Einstufung ---------- */
// Seltener Gebrauchtes, als Gruppen mit Überschrift auf einer Seite. Keine Option entfällt (docs/PLAN-v14-abschluss.md §4 P1).

/* Während der Runde: Zeit, Abgabe, Hilfen */

function roundGroup(s: Settings): HTMLElement {
  const timer = segmented<TimerDisplay>({
    label: t('settings.timerDisplay'),
    options: [['calm', t('settings.timerCalm')], ['precise', t('settings.timerPrecise')], ['off', t('settings.timerOff')]],
    value: s.timerDisplay,
    help: t(TIMER_HELP[s.timerDisplay]),
    onChange: (v) => {
      save({ timerDisplay: v });
      timer.setHelp(t(TIMER_HELP[v]));
    },
  });

  // Auto-Fail ist nur mit Zeitwertung sinnvoll: gesperrt und als „aus“ gezeigt, solange `timer` aus ist
  const autoFailHelp = (on: boolean): string => t(on ? 'settings.autoFailOn' : 'settings.autoFailNeedsTimer');
  const autoFail = switchRow({
    label: t('settings.autoFail'), help: autoFailHelp(s.timer),
    checked: s.autoFail && s.timer, disabled: !s.timer, onChange: (v) => save({ autoFail: v }),
  });
  const onTimer = (v: boolean): void => {
    save({ timer: v });
    autoFail.set(getSettings().autoFail && v);
    autoFail.setDisabled(!v);
    autoFail.setHelp(autoFailHelp(v));
  };

  return group(t('settings.inRound'), list([
    timer.el,
    switchRow({ label: t('settings.timer'), help: t('settings.timerHint'), checked: s.timer, onChange: onTimer }).el,
    autoFail.el,
    switchRow({ label: t('settings.autoSubmit'), help: t('settings.autoSubmitHint'), checked: s.autoSubmit, onChange: (v) => save({ autoSubmit: v }) }).el,
    switchRow({ label: t('settings.autoAdvance'), help: t('settings.autoAdvanceHint'), checked: s.autoAdvance, onChange: (v) => save({ autoAdvance: v }) }).el, // v9 A
    switchRow({ label: t('settings.estimate'), help: t('settings.estimateHint'), checked: s.estimateMode, onChange: (v) => save({ estimateMode: v }) }).el,
    switchRow({ label: t('settings.ghost'), help: t('settings.ghostHint'), checked: s.ghost, onChange: (v) => save({ ghost: v }) }).el,
    switchRow({ label: t('settings.breathe'), help: t('settings.breatheHelp'), checked: s.breathe, onChange: (v) => save({ breathe: v }) }).el,
  ]));
}

/* Eingabe: Tastenfeld */

function inputGroup(s: Settings): HTMLElement {
  const keypad = segmented<Settings['keypad']>({
    label: t('settings.keypad'),
    options: [['auto', t('settings.keypadAuto')], ['on', t('settings.keypadOn')], ['off', t('settings.keypadOff')]],
    value: s.keypad || 'auto', help: t('settings.keypadHint'),
    onChange: (v) => save({ keypad: v }),
  });
  const pad = segmented<Settings['numpadLayout']>({
    label: t('settings.numpadLayout'), help: t('settings.numpadLayoutHelp'), inline: true, even: true,
    options: [['calculator', t('settings.numpadCalculator')], ['phone', t('settings.numpadPhone')]],
    value: s.numpadLayout,
    onChange: (v) => save({ numpadLayout: v }),
  });
  // Nur auf dem iPad: Auf dem Telefon sitzt das Tastenfeld immer unten
  const side = isTablet()
    ? segmented<Settings['keypadSide']>({
      label: t('settings.keypadSide'), help: t('settings.keypadSideHelp'),
      options: [['left', t('settings.keypadLeft')], ['center', t('settings.keypadCenter')], ['right', t('settings.keypadRight')]],
      value: s.keypadSide,
      onChange: (v) => save({ keypadSide: v }),
    }).el
    : null;
  side?.setAttribute('data-prof', 'keypad-side');
  return group(t('settings.input'), list([keypad.el, pad.el, side]));
}

/* Darstellung: Reines Schwarz und Konfetti */

/** Reines Schwarz nur bei Nacht/System bzw. solange OLED aktiv ist (wie früher neben dem Theme): an → 'oled', aus → 'night'. */
function lookGroup(s: Settings): HTMLElement {
  const theme = effectiveTheme(s.theme, s.purchases); // v10 P: nicht gekauftes Theme → System
  const oled = switchRow({
    label: t('settings.oled'), help: t('settings.oledHelp'), checked: theme === 'oled',
    onChange: (on) => { const v: ThemeSetting = on ? 'oled' : 'night'; save({ theme: v }); applyTheme(v); },
  });
  oled.el.hidden = !(theme === 'night' || theme === 'system' || theme === 'oled');
  return group(t('settings.groupLook'), list([
    oled.el,
    switchRow({ label: t('settings.confetti'), help: t('settings.confettiHelp'), checked: s.confetti, onChange: (v) => save({ confetti: v }) }).el,
  ]));
}

/* Einstufung: Startstufe neu bestimmen (stellt die Schwierigkeit auf „Auto“) */

function placementGroup(s: Settings): HTMLElement {
  const placed = s.placement;
  return group(t('settings.groupPlacement'), list([row({
    icon: 'target', label: t('settings.placement'), href: '#/einstufung',
    sub: placed
      ? t('settings.placementDone', { name: t(`placement.theta${placed.theta}`), date: new Date(placed.ts).toLocaleDateString(locale()) })
      : t('settings.placementNone'),
  })]));
}

/* ---------- Darstellung & Feedback ---------- */

/** Segment ohne OLED (E2): OLED ist der Switch „Reines Schwarz“ unter dem Segment. */
const THEME_PICKS: readonly ThemePick[] = THEMES.map((x) => x.value).filter((v): v is ThemePick => v !== 'oled');

/** Theme, Sprache, Haptik, Ton (v14: Reines Schwarz und Konfetti stehen unter „Erweitert“). */
function appearanceGroup(s: Settings): HTMLElement {
  const theme: ThemeSetting = effectiveTheme(s.theme, s.purchases); // v10 P: nicht gekauftes Theme → System
  // Sofort anwenden, nicht neu zeichnen
  const setTheme = (v: ThemeSetting): void => { save({ theme: v }); applyTheme(v); };

  const themeSeg = themePicker({ // v10 P: Kacheln mit Schloss und Preis statt Segment
    label: t('settings.theme'), help: t('settings.themeHelp'),
    options: THEME_PICKS, value: theme === 'oled' ? 'night' : theme, // OLED zeigt sich als Nacht
    onChange: setTheme,
  });

  const lang = segmented<Settings['lang']>({
    label: t('settings.language'), help: t('settings.languageHelp'),
    options: [['auto', t('settings.langAuto')], ['de', t('settings.langDe')], ['en', t('settings.langEn')]],
    value: s.lang,
    onChange: (v) => {
      save({ lang: v });
      // Andere Sprache → der Router zeichnet mit keepScroll neu; danach den Fokus auf die Auswahl zurücklegen
      setLang(detectLang(v));
      document.querySelector<HTMLElement>('[data-prof="lang"] button[aria-pressed="true"]')?.focus({ preventScroll: true });
    },
  });
  lang.el.setAttribute('data-prof', 'lang');
  themeSeg.el.setAttribute('data-prof', 'theme');

  return profGroup(list([
    themeSeg.el, lang.el,
    switchRow({ label: t('settings.haptics'), help: t(isNative() ? 'settings.hapticsHelpApp' : 'settings.hapticsHelp'), checked: s.haptics, onChange: (v) => save({ haptics: v }) }).el,
    switchRow({ label: t('settings.sound'), help: t('settings.soundHelp'), checked: s.sound, onChange: (v) => save({ sound: v }) }).el,
  ]));
}

/* ---------- Daten ---------- */

/** `live`: unsichtbare Statusmeldung der Seite (Export ohne Toast, nur gezeichneter Haken). */
function dataGroup(live: HTMLElement): HTMLElement {
  const done = h('span', { class: 'prof-done', 'aria-hidden': 'true' });
  const exportRow = row({
    icon: 'download', label: t('settings.exportBtn'), trailing: done,
    onClick: () => {
      const failed = (): void => { toast(t('settings.exportError'), { kind: 'error' }); };
      let text: string;
      try { text = exportJSON(); } catch { failed(); return; }
      // Browser: Download; iOS-App: Teilen-Menü (abgebrochen → kein Haken)
      void saveFile('calchead-export.json', 'application/json', text).then((ok) => {
        if (!ok) return;
        done.replaceChildren(h('span', { class: 'draw' }, icon('check', 20))); // neues Element → Haken zeichnet sich erneut
        live.textContent = '';
        requestAnimationFrame(() => { live.textContent = t('settings.exported'); });
      }, failed);
    },
  });

  const fileInput: HTMLInputElement = h('input', {
    type: 'file', accept: 'application/json,.json', hidden: true, 'aria-label': t('settings.fileAria'),
    onchange: () => { void onFile(); },
  });
  async function onFile(): Promise<void> {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    let text: string;
    try {
      text = await file.text();
    } catch {
      toast(t('settings.readError'), { kind: 'error' });
      return;
    }
    const ok = await confirmDialog(t('settings.importConfirm'),
      { title: t('settings.importTitle'), confirmLabel: t('settings.importLabel'), danger: true });
    if (!ok) return;
    const res = importJSON(text);
    if (!res.ok) { toast(res.error, { kind: 'error' }); return; }
    applyTheme(getSettings().theme);
    setLang(detectLang(getSettings().lang));
    const counts = { tasks: countTasks(res.attempts), rounds: countRounds(res.sessions) };
    if (res.skipped > 0) {
      const skipped = res.skipped === 1 ? t('settings.skippedOne') : t('settings.skippedMany', { n: fmt(res.skipped) });
      toast(t('settings.importDoneSkipped', { ...counts, skipped }), { kind: 'info', durationMs: 6000 });
    } else toast(t('settings.importDone', counts), { kind: 'success' });
    rerender({ keepScroll: true }); // alle Einstellungen können sich geändert haben
  }

  const onReset = (): void => {
    // Auch 'offline' (A1) ist ein verknüpftes Konto: ohne Cloud-Löschung kämen die Daten beim nächsten Sync zurück
    const status = acct.getAccountState().status;
    const cloud = status === 'signed-in' || status === 'offline';
    void confirmDialog(t(cloud ? 'settings.resetConfirmCloud' : 'settings.resetConfirm'),
      { title: t('settings.resetTitle'), confirmLabel: t('settings.deleteLabel'), danger: true }).then(async (yes) => {
      if (!yes) return;
      if (cloud) {
        // erst Cloud löschen; bei Fehler lokal nichts löschen (sonst käme alles beim nächsten Sync zurück)
        try { await wipeCloudData(); } catch { toast(t('account.sync.wipeFailed'), { kind: 'error' }); return; }
      }
      resetAll();
      applyTheme('system');
      setLang(detectLang('auto'));
      toast(t('settings.resetDone'), { kind: 'info' });
      rerender({ keepScroll: true });
    });
  };

  const usage = `${storedSummary()} · ${t('settings.storageUsed', { kb: fmt(storageKB()) })}`;
  return profGroup(
    list([
      exportRow,
      row({ icon: 'upload', label: t('settings.importLabel'), onClick: () => fileInput.click() }),
      row({ icon: 'trash', label: t('settings.deleteAll'), tone: 'danger', onClick: onReset }),
    ]),
    h('p', { class: 'prof-note' }, usage),
    fileInput);
}

/* ---------- Über ---------- */

/** Rundgang ganz oder kapitelweise; startet erst nach dem Schließen des Sheets. */
function openTourList(): void {
  let chosen: { chapter?: string } | null = null;
  const pick = (choice: { chapter?: string }): void => { chosen = choice; sheet.close(); };
  const sheet = openSheet({
    title: t('tour.replay'),
    children: [
      list([row({ icon: 'play', label: t('tour.replayAll'), sub: t('tour.replaySub'), onClick: () => pick({}), chevron: true })]),
      h('h3', { class: 'prof-subhead' }, t('tour.replayChapters')),
      list(REPLAY_CHAPTERS.map((c) => row({ label: t(c.title), onClick: () => pick({ chapter: c.id }), chevron: true }))),
    ],
    onClose: () => {
      const choice = chosen;
      if (choice) void import('../features/tour.ts').then((m) => { m.startTour('intro', choice); });
    },
  });
}

function aboutGroup(): HTMLElement {
  const profile = getProfile();
  const news = row({
    icon: 'info', label: t('settings.news'), value: BUILD_INFO.version, chevron: true, onClick: () => openChangelog(),
    trailing: newsPending() ? newsDot() : undefined, // v14: ungelesene Neuigkeiten
  });
  const intro = row({
    icon: 'bulb', label: t('tour.replay'), sub: t('tour.replaySub'), chevron: true, onClick: openTourList,
    attrs: { 'aria-haspopup': 'dialog' },
  });
  // „Version 1.10.0“; das Wort entfällt unter 360 px (profile.css)
  const ver = news.querySelector('.row-value');
  ver?.classList.add('num');
  ver?.prepend(h('span', { class: 'prof-ver-word' }, `${t('settings.version')} `));
  const source = row({ icon: 'link', label: t('settings.sourceCode'), value: 'GitHub', href: SOURCE_URL, target: '_blank' });
  // Öffentliche Seiten (scripts/pages.ts); absolut, damit die iOS-App sie im In-App-Browser öffnet
  const help = row({ icon: 'chat', label: t('settings.help'), href: `${publicUrl()}hilfe`, target: '_blank' });
  // v9 F: Feedback-Mail mit App-Version, Build, Plattform, Sprache und Gerätetyp – keine Trainings- oder Kontodaten
  const mail = (kind: FeedbackKind): void => {
    openMailto(feedbackMailto(kind, {
      version: BUILD_INFO.version, build: BUILD_INFO.build, platform: isNative() ? 'iOS' : 'Web',
      lang: getLang(), device: deviceKind(window.innerWidth),
    }));
  };
  const feedback = row({ icon: 'chat', label: t('settings.feedbackSend'), chevron: true, onClick: () => mail('feedback') });
  const bug = row({ icon: 'info', label: t('settings.reportBug'), chevron: true, onClick: () => mail('bug') });
  const privacy = row({ icon: 'key', label: t('settings.privacy'), href: `${publicUrl()}datenschutz`, target: '_blank' });
  // v13 M: anonyme Nutzungsstatistik und Fehlerberichte – nur mit Einwilligung, nur dieses Gerät (DEVICE_LOCAL_SETTINGS).
  // Einschalten hier ist eine Einwilligung wie das Ja auf die Frage, Ausschalten ihr Widerruf.
  const usage = switchRow({
    label: t('settings.usageStats'), help: t('settings.usageStatsHelp'), checked: usageAllowed(getSettings()),
    onChange: (on) => { setUsageConsent(on); },
  });
  // App bewerten (App Store) bzw. auf der Website der Weg zur iOS-App
  const store = isNative()
    ? row({ icon: 'sparkles', label: t('settings.rateApp'), chevron: true, onClick: () => { void openStorePage(true); } })
    : row({ icon: 'download', label: t('settings.iosApp'), value: 'App Store', href: APP_STORE_URL, target: '_blank' });
  // Beta-Updates (docs/PLAN-live-updates.md): nur in TestFlight-Installationen, erst sichtbar, wenn die App es bestätigt
  const beta = switchRow({
    label: t('settings.betaUpdates'), help: t('settings.betaUpdatesHelp'), checked: false,
    onChange: (on) => { setLiveUpdateBeta(on); toast(t('settings.betaUpdatesNext')); },
  });
  beta.el.hidden = true;
  const showBeta = (): void => {
    void liveUpdateBeta().then((on) => {
      if (on === null) return;
      beta.set(on);
      beta.el.hidden = false;
    });
  };
  showBeta();
  const meta = (label: string, value: string, title?: string): HTMLElement =>
    h('div', null, h('dt', null, label), h('dd', { class: 'num', title }, value));
  const buildRow = meta(t('settings.build'), [BUILD_INFO.build, fmtIsoDate(BUILD_INFO.date), BUILD_INFO.channel === 'preview' ? t('settings.channelPreview') : '']
    .filter(Boolean).join(' · '));
  // Versteckt: 7 × schnell auf „Build“ schaltet Beta-Updates auch in App-Store-Installationen frei (nur dieses Gerät)
  let taps = 0;
  let lastTap = 0;
  buildRow.addEventListener('click', () => {
    const now = Date.now();
    taps = now - lastTap < BETA_TAP_GAP_MS ? taps + 1 : 1;
    lastTap = now;
    if (taps < BETA_UNLOCK_TAPS || !beta.el.hidden) return;
    taps = 0;
    void unlockBetaUpdates().then((ok) => {
      if (!ok) return;
      toast(t('settings.betaUnlocked'), { kind: 'success' });
      showBeta();
    });
  });
  return profGroup(
    list([help, feedback, bug, intro, news, store, beta.el, usage.el, privacy, source]),
    h('dl', { class: 'prof-meta' },
      buildRow,
      meta(t('settings.deviceId'), short(profile.deviceId), profile.deviceId),
      meta(t('settings.profileId'), short(profile.id), profile.id)));
}

const PROFILE_HREF = '#/profil';

/** Konto-Sheet von außerhalb (Einführung): erst zum Profil, dann öffnen – ein Routenwechsel schlösse das Sheet sofort. */
export function openAccountOnProfile(): void {
  if (location.hash.startsWith(PROFILE_HREF)) { openAccountSheet(); return; }
  // Nach dem Zeichnen des Profils (inkl. Tab-Überblendung, --dur-state)
  window.addEventListener('hashchange', () => { setTimeout(openAccountSheet, ROUTE_SETTLE_MS); }, { once: true });
  location.hash = PROFILE_HREF;
}

/** Zeile „Geräte-Sync“ mit Status; „bald verfügbar“ nur ohne Konto-Funktion. */
function syncRow(): HTMLElement {
  const st = acct.getAccountState();
  const label = t('account.syncTitle');
  let el: HTMLElement;
  if (!acct.accountEnabled() || st.status === 'disabled') el = row({ icon: 'sync', label, value: t('account.syncSoon') });
  else if (st.status === 'loading') el = row({ icon: 'sync', label });
  else if (st.status === 'offline') el = row({ icon: 'sync', label, sub: t('account.sync.offline') });
  else if (st.status === 'signed-out') el = row({ icon: 'sync', label, value: t('account.syncSignedOut') });
  else el = row({ icon: 'sync', label, sub: syncStatusEntries(getSyncStatus()).map((e) => t(e.key, e.params)).join(' · ') });
  el.classList.add('prof-sync');
  return el;
}

/** Kopfzeile der Konto-Karte je Zustand; null ohne Konto-Funktion. */
function accountHead(st: acct.AccountState): HTMLElement | null {
  if (st.status === 'disabled') return null;
  const chevron = h('span', { class: 'row-chevron' }, icon('chevron-right', 18));
  if (st.status === 'loading') {
    return h('div', { class: 'prof-acct' }, avatar(icon('person', 22)),
      h('span', { class: 'prof-acct-text' }, h('span', { class: 'prof-acct-sub' }, t('account.loading'))));
  }
  // Offline-Kaltstart (A1): Hinweis statt Anmelden – die Sitzung kommt automatisch zurück
  if (st.status === 'offline') {
    return h('div', { class: 'prof-acct', role: 'status' }, avatar(icon('person', 22)),
      h('span', { class: 'prof-acct-text' },
        h('span', { class: 'prof-acct-name' }, t('account.offlineTitle')),
        h('span', { class: 'prof-acct-sub' }, t('account.offlineHint'))));
  }
  const text = st.status === 'signed-in'
    ? h('span', { class: 'prof-acct-text' }, h('span', { class: 'prof-acct-name' }, st.user.username), passkeySub())
    : h('span', { class: 'prof-acct-text' },
      h('span', { class: 'prof-acct-name' }, t('account.signInRow')),
      h('span', { class: 'prof-acct-sub' }, t('account.signInSub')));
  return h('button', { type: 'button', class: 'prof-acct press', 'aria-haspopup': 'dialog', onclick: () => openAccountSheet() },
    avatar(st.status === 'signed-in' ? initial(st.user.username) : icon('person', 22)), text, chevron);
}

/** Konto-Karte: Konto-Zeile (→ Sheet) und Geräte-Sync; folgt Konto- und Sync-Status live. */
function accountCard(): HTMLElement {
  const box = list([]);
  let lastKey = '';
  let sync: HTMLElement | null = null;
  const draw = (): void => {
    const st = acct.getAccountState();
    const key = st.status === 'signed-in' ? `in:${st.user.id}:${st.user.username}` : st.status;
    if (key === lastKey) return;
    lastKey = key;
    sync = syncRow();
    box.replaceChildren(...[accountHead(st), sync].filter((x): x is HTMLElement => x !== null));
  };
  draw();
  addCleanup(acct.onAccountChange(draw));
  addCleanup(onSyncStatus(() => { if (sync) sync = swap(sync, syncRow()); }));
  return group(t('account.title'), box); // v16: mit Überschrift, wie die Gruppen darunter
}

/* ---------- Bereiche und Seite ---------- */

const DIFF_LABEL = { auto: 'settings.diffAuto', 1: 'settings.diffEasy', 2: 'settings.diffMedium', 3: 'settings.diffHard' } as const;
const LANG_LABEL = { auto: 'settings.langAuto', de: 'settings.langDe', en: 'settings.langEn' } as const;

interface Section {
  id: ProfileSectionId;
  icon: IconName;
  title: `settings.${string}`;
  intro: `settings.${string}`;
  /** Aktueller Stand in einer Zeile (Menü) */
  summary(s: Settings): string;
  /** `live`: unsichtbare Statusmeldung der Seite */
  body(s: Settings, live: HTMLElement): Child[];
}

/** Inhalt je Bereich; Reihenfolge und alte Adressen (`runde`, `eingabe` → `erweitert`) in core/profile-sections.ts. */
const SECTION_DEFS: { readonly [K in ProfileSectionId]: Omit<Section, 'id'> } = {
  training: {
    icon: 'target', title: 'settings.training', intro: 'settings.introTraining',
    // v18: Schwerpunkt zuerst („Rechenspiele · 3 Runden · Auto“); die Aufgaben je Runde gelten nur im Training
    summary: (s) => [
      t(EMPHASIS_OPTIONS.find(([v]) => v === currentEmphasis())?.[1] ?? 'emph.trainingShort'),
      t(s.dailyGoalRounds === 1 ? 'settings.roundsNOne' : 'settings.roundsN', { n: s.dailyGoalRounds }), t(DIFF_LABEL[s.difficulty]),
    ].join(' · '),
    body: (s) => trainingGroup(s),
  },
  erinnerungen: {
    icon: 'bell', title: 'settings.reminders', intro: 'settings.introReminders',
    summary: () => t(isPushEnabled() ? 'settings.summaryOn' : 'settings.summaryOff'),
    body: () => [remindersGroup()],
  },
  darstellung: {
    icon: 'sun', title: 'settings.appearanceFeedback', intro: 'settings.introAppearance',
    summary: (s) => [themeLabel(effectiveTheme(s.theme, s.purchases)), t(LANG_LABEL[s.lang])].join(' · '),
    body: (s) => [appearanceGroup(s)],
  },
  // v14: Während der Runde, Eingabe, Reines Schwarz, Konfetti und Einstufungstest (docs/PLAN-v14-abschluss.md §4 P1)
  erweitert: {
    icon: 'gear', title: 'settings.advanced', intro: 'settings.introAdvanced',
    summary: () => t('settings.summaryAdvanced'),
    body: (s) => [roundGroup(s), inputGroup(s), lookGroup(s), placementGroup(s)],
  },
  daten: {
    icon: 'download', title: 'settings.data', intro: 'settings.introData',
    summary: storedSummary,
    body: (_s, live) => [dataGroup(live)],
  },
  hilfe: {
    icon: 'info', title: 'settings.aboutHelp', intro: 'settings.introHelp',
    summary: () => `${t('settings.version')} ${BUILD_INFO.version}`,
    body: () => [aboutGroup()],
  },
};

/** Reihenfolge nach Häufigkeit; die Adressen `#/profil/:id` nutzen auch die alten `?tab=`-Links (router.ts). */
const SECTIONS: readonly Section[] = PROFILE_SECTIONS.map((id) => ({ id, ...SECTION_DEFS[id] }));

/** Menü der Bereiche; `paint` zieht den Stand nach, wenn nebeneinander im Bereich etwas geändert wird. */
function sectionMenu(s: Settings, active: Section | null): { el: HTMLElement; paint(): void } {
  const rows = SECTIONS.map((sec) => ({
    sec,
    el: row({
      icon: sec.icon, label: t(sec.title), sub: sec.summary(s), href: `#/profil/${sec.id}`,
      attrs: sec === active ? { 'aria-current': 'true' } : undefined,
      trailing: sec.id === 'hilfe' && newsPending() ? newsDot() : undefined, // v14: dort steht „Was ist neu?“
    }),
  }));
  // Erinnerungen gibt es nur, wenn das Gerät bzw. der Server sie anbietet (Website ohne Push: keine Zeile)
  const reminders = rows.find((r) => r.sec.id === 'erinnerungen')?.el;
  if (reminders) {
    reminders.hidden = true;
    void pushConfig().then((cfg) => { reminders.hidden = !cfg.enabled; });
  }
  // v16: zwei Gruppen mit Überschrift statt einer langen Liste (core/profile-sections.ts PROFILE_GROUPS)
  const groups = PROFILE_GROUPS.map((g) => group(t(g.id === 'hilfe' ? 'brain.groupHelp' : 'brain.groupSettings'),
    list(rows.filter((r) => g.sections.includes(r.sec.id)).map((r) => r.el))));
  return {
    el: h('nav', { class: 'prof-menu', 'aria-label': t('settings.title') }, ...groups),
    paint: () => {
      const now = getSettings();
      for (const { sec, el } of rows) {
        const sub = el.querySelector('.row-sub');
        if (sub) sub.textContent = sec.summary(now);
      }
    },
  };
}

function sectionNodes(sec: Section, s: Settings, live: HTMLElement, back: boolean): Child[] {
  return [
    back ? backLink({ label: t('settings.title'), href: PROFILE_HREF }) : null,
    h('div', { class: 'prof-head' }, largeTitle(t(sec.title)), h('p', { class: 'prof-intro' }, t(sec.intro))),
    sec.body(s, live),
    live,
  ];
}

/** Kopf der Profil-Startseite (v16: Profil ist ein Tab, kein „Schließen“ mehr). */
function profileHead(): HTMLElement {
  return largeTitle(t('settings.title'));
}

/** v16: Gehirnprofil, Serie, Fortschritt und Erfolge über Konto und Einstellungen (statt der Spielerkarte mit Liga und XP).
 *  v18: Mit Schwerpunkt Training oder Rechenspiele steht das Rechenprofil oben, das Gehirnprofil als Zeile darunter. */
function profileTop(): HTMLElement[] {
  const emphasis = currentEmphasis();
  return [profileCard(emphasis), streakCard(emphasis)];
}

/** Hauptseite, Bereich oder ab 1024 px beides nebeneinander. Kein Floating CTA (der Router setzt setPrimaryAction(null)). */
export function renderSettings(sectionId: string | null): void {
  const s = getSettings();
  const live = h('p', { class: 'sr-only', role: 'status' });
  const section = SECTIONS.find((x) => x.id === sectionId) ?? null;

  if (isWide()) {
    const shown = section ?? SECTIONS[0] ?? null;
    if (!shown) return;
    const menu = sectionMenu(s, shown);
    addCleanup(onChange(() => menu.paint()));
    appendChildren(app, [
      h('div', { class: 'split' },
        h('div', { class: 'split-master' }, profileHead(), ...profileTop(), accountCard(), menu.el),
        h('div', { class: 'split-detail' }, sectionNodes(shown, s, live, false))),
    ]);
    return;
  }
  if (section) {
    appendChildren(app, sectionNodes(section, s, live, true));
    return;
  }
  appendChildren(app, [profileHead(), ...profileTop(), accountCard(), sectionMenu(s, null).el]);
}
