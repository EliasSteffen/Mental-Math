// Feste Datenstände für die Screenshot-Tests (tests/visual, docs/PLAN-v13-fundament.md §3.2).
// Die Suite setzt `<meta name="mm-fixture" content="aktiv theme=night lang=en">`; app.ts lädt dieses Modul nur dann.
// Alles liegt nur im Speicher (data/storage.ts: enterDemoData): keine echten Daten, kein Sync, kein Onboarding,
// kein „Was ist neu?“, keine Hinweise. Ohne das Meta-Tag passiert nichts – die Produktion bleibt unverändert.
import { SUBTYPES } from '../core/catalog.ts';
import { markNavHintSeen } from '../core/nav-hint.ts';
import { shopItem, SHOP_ITEMS, themeItemId } from '../core/shop.ts';
import { enterDemoData, getSettings, setReviews, setSettings } from '../data/storage.ts';
import { BUILD_INFO } from '../generated/build-info.ts';
import { updateProgressRewards } from './rewards.ts';
import type { AccountState } from './account.ts';
import { setDemoAccount } from './account.ts';
import { setDemoChallenge } from './challenge.ts';
import { demoChallengeResponder, seedDemoData, type DemoKeep } from './tour-demo.ts';
import type { Emphasis, Reviews, ThemeSetting } from '../types.ts';

export const FIXTURE_NAMES = ['neu', 'aktiv', 'comeback', 'voll'] as const;
export type FixtureName = typeof FIXTURE_NAMES[number];

export interface FixtureSpec {
  name: FixtureName;
  theme: ThemeSetting;
  lang: 'de' | 'en';
  /** Konto: angemeldet (Standard außer bei „neu“) oder abgemeldet */
  signedIn: boolean;
  /** „frage“: die Einwilligungsfrage zeigen (sonst fragt die App in Screenshot-Tests nie; gesendet wird nie) */
  ask: boolean;
  /** v18: Schwerpunkt („emph=training|math|brain“, Standard Gehirnjogging wie 2.6); „emph=none“: keiner gewählt */
  emphasis: Emphasis | null;
  /** v18: Tagesziel = Workout-Länge („goal=7“); sonst wie im Datenstand */
  goal: number | null;
}

const EMPHASES: readonly Emphasis[] = ['training', 'math', 'brain'];

const THEMES: readonly ThemeSetting[] = ['system', 'paper', 'night', 'oled', 'aurora', 'neon', 'sunset', 'sand', 'ocean'];
const DAY = 86_400_000;

/** `„aktiv theme=night lang=en out“` → Spezifikation; unbekannte Namen → null (dann bleibt alles wie in der Produktion). */
export function parseFixture(content: string): FixtureSpec | null {
  const [name, ...rest] = content.trim().split(/\s+/);
  if (!name || !(FIXTURE_NAMES as readonly string[]).includes(name)) return null;
  const spec: FixtureSpec = { name: name as FixtureName, theme: 'paper', lang: 'de', signedIn: name !== 'neu', ask: false, emphasis: 'brain', goal: null };
  for (const part of rest) {
    if (part === 'frage') spec.ask = true;
    else if (part === 'out') spec.signedIn = false;
    else if (part === 'in') spec.signedIn = true;
    else if (part === 'lang=en') spec.lang = 'en';
    else if (part === 'emph=none') spec.emphasis = null;
    else if (/^goal=\d+$/.test(part)) spec.goal = Math.min(10, Math.max(1, Number(part.slice(5))));
    else if (part.startsWith('emph=')) {
      const emphasis = EMPHASES.find((x) => x === part.slice(5));
      if (emphasis) spec.emphasis = emphasis;
    }
    else if (part.startsWith('theme=')) {
      const theme = THEMES.find((x) => x === part.slice(6));
      if (theme) spec.theme = theme;
    }
  }
  return spec;
}

/** Wiederholungen, die heute fällig sind (Karte „Wiederholen“ auf Heute). */
function dueReviews(now: number): Reviews {
  const out: Reviews = {};
  for (const sub of Object.values(SUBTYPES).filter((s) => s.category !== 'custom').slice(0, 5)) {
    out[sub.id] = { box: 1, dueAt: now - 2 * 3600_000, lastTs: now - 3 * DAY };
  }
  return out;
}

/** Stellt die Oberfläche auf den benannten Datenstand um. Vor dem ersten Rendern aufrufen (nach initStorage). */
export function applyFixture(content: string, now: number = Date.now()): FixtureSpec | null {
  const spec = parseFixture(content);
  if (!spec) return null;
  enterDemoData();
  const keep: DemoKeep = {
    lang: spec.lang, theme: spec.theme, keypadSide: 'right', numpadLayout: 'calculator',
    emphasis: spec.emphasis ? { mode: spec.emphasis, ts: now - 20 * DAY } : null,
  };
  if (spec.name === 'neu') {
    // Erster Start nach dem Onboarding: Einstellungen gewählt, noch nichts geübt
    setSettings({ ...keep, keypad: 'on', timerDisplay: 'calm', autoSubmit: false, onboardingDone: true });
  } else {
    // Comeback: Der Verlauf endet vor fünf Tagen
    seedDemoData(keep, spec.name === 'comeback' ? now - 5 * DAY : now);
    if (spec.name !== 'comeback') setReviews(dueReviews(now));
  }
  const purchases: Record<string, number> = { ...getSettings().purchases };
  // Das gewählte Theme gehört der Person (Premium-Themes aus dem Shop); „voll“ besitzt alles
  if (spec.name === 'voll') {
    for (const it of SHOP_ITEMS) if (it.kind !== 'freeze') purchases[it.id] = now - 20 * DAY;
  } else if (shopItem(themeItemId(spec.theme))) {
    purchases[themeItemId(spec.theme)] = now - 20 * DAY;
  }
  setSettings({ purchases, lastSeenVersion: BUILD_INFO.version });
  if (spec.goal !== null) setSettings({ dailyGoalRounds: spec.goal });
  markNavHintSeen();
  updateProgressRewards('start'); // Liga, Orden und Karten still nachholen – sonst käme der Einmal-Hinweis für Bestandsnutzer
  const account: AccountState = spec.signedIn ? { status: 'signed-in', user: { id: 'demo', username: 'Demo' } } : { status: 'signed-out' };
  setDemoAccount(account);
  setDemoChallenge(demoChallengeResponder(now));
  if (spec.ask) document.documentElement.dataset['mmAskConsent'] = '1'; // ui/usage-consent.ts
  if (spec.emphasis === null) document.documentElement.dataset['mmAskEmphasis'] = '1'; // v18: ui/emphasis-ask.ts
  return spec;
}
