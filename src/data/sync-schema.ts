// Fachregeln der Cloud-Synchronisierung (docs/PLAN-data.md §0, Merge-Tabelle) als SyncSchema für das Paket offline-sync.
// Reine Funktionen, tolerant gegen kaputte Eingaben. `profile` ist bewusst nicht enthalten (wird nie hochgeladen).
import type { MergeContext, SyncSchema } from 'offline-sync';
import { lwwByKey, maxByKey, stableEqual } from '../vendor/storage.ts';
import { normalizeChests, normalizeDays, normalizeQuestLog, normalizeStamps } from './schema.ts';

/** Einstellungen, die pro Gerät gelten und nie hochgeladen bzw. überschrieben werden. */
export const DEVICE_LOCAL_SETTINGS: readonly string[] = [
  'keypad', 'keypadSide', 'lastSeenVersion',
  'lastStoreCheck', 'updateNotifiedVersion', 'updateNotifiedAt', 'reviewAskedVersion', 'reviewAskedAt',
  'onboardingDone', 'usageStats', 'usageAsked', 'usageAskedAt',
];

/**
 * Uhren des Einstellungs-Dokuments (keine Einstellungen): `updatedAt` = letzte synchronisierte Änderung (LWW-Guard des
 * Servers), `prefsAt` = letzte Änderung einer Vorliebe, `prefsDocAt` = `updatedAt`, zu dem `prefsAt` zuletzt gesetzt
 * wurde. Ältere App-Versionen kennen `prefsAt` nicht und ändern nur `updatedAt` – daran ist ihr Schreiben erkennbar.
 */
export const SETTINGS_CLOCKS: readonly string[] = ['updatedAt', 'prefsAt', 'prefsDocAt'];

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => x !== null && typeof x === 'object' && !Array.isArray(x);
const obj = (x: unknown): Obj => (isObj(x) ? x : {});
const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);

export function stripDeviceLocal(settings: unknown): Record<string, unknown> {
  const out: Obj = { ...obj(settings) };
  for (const k of DEVICE_LOCAL_SETTINGS) delete out[k];
  return out;
}

/* ---------- Fortschritt in den Einstellungen: pro Feld zusammenführen statt LWW ---------- */
// Level, Rekorde, XP, Orden, Käufe … dürfen nie verloren gehen, nur weil ein anderes Gerät das Dokument später
// geschrieben hat. Regeln sind kommutativ; bei echtem Gleichstand gewinnt der Server-Stand (konvergiert ohne Pingpong).
// Schlüssel, die nur eine Seite kennt (z. B. Spiele einer neueren Version), bleiben erhalten.

type FieldMerge = (local: unknown, remote: unknown, remoteDocWins: boolean) => unknown;

const maxNum = (a: unknown, b: unknown): number | undefined => {
  const x = num(a);
  const y = num(b);
  if (x === null) return y ?? undefined;
  return y === null ? x : Math.max(x, y);
};
const minNum = (a: unknown, b: unknown): number | undefined => {
  const x = num(a);
  const y = num(b);
  if (x === null) return y ?? undefined;
  return y === null ? x : Math.min(x, y);
};

/** Pro Schlüssel zusammenführen; ein Schlüssel nur einer Seite wird übernommen. */
function byKey(l: unknown, r: unknown, pick: (a: unknown, b: unknown) => unknown): Obj {
  const a = obj(l);
  const b = obj(r);
  const out: Obj = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const v = !Object.hasOwn(a, k) ? b[k] : !Object.hasOwn(b, k) ? a[k] : pick(a[k], b[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/** Nur eine Seite ist ein Objekt → diese; keine → remote (sofern vorhanden). null = beide sind Objekte. */
function oneSided(a: unknown, b: unknown): { v: unknown } | null {
  if (isObj(a) && isObj(b)) return null;
  if (isObj(a)) return { v: a };
  return { v: isObj(b) || b !== undefined ? b : a };
}

/** Level-Leiter (Fokus- und Rechenspiele): Stand mit mehr Runden (dann höherem top, level); top und best als Maximum. */
function ladder(a: unknown, b: unknown): unknown {
  const one = oneSided(a, b);
  if (one) return one.v;
  const x = a as Obj;
  const y = b as Obj;
  const key = (p: Obj): number[] => [num(p.rounds) ?? 0, num(p.top) ?? 0, num(p.level) ?? 0];
  const [kx, ky] = [key(x), key(y)];
  const i = kx.findIndex((v, j) => v !== ky[j]);
  const w = i >= 0 && (kx[i] ?? 0) > (ky[i] ?? 0) ? x : y; // Gleichstand → remote
  const out: Obj = { ...w };
  const top = maxNum(x.top, y.top);
  if (top !== undefined) out.top = top;
  const best = maxNum(x.best, y.best);
  if (best !== undefined) out.best = best;
  return out;
}

/** Orden: höhere Stufe, bei Gleichstand der frühere Zeitpunkt. */
function badge(a: unknown, b: unknown): unknown {
  const one = oneSided(a, b);
  if (one) return one.v;
  const x = a as Obj;
  const y = b as Obj;
  const tx = num(x.tier) ?? 0;
  const ty = num(y.tier) ?? 0;
  if (tx !== ty) return tx > ty ? x : y;
  return (num(x.ts) ?? Infinity) < (num(y.ts) ?? Infinity) ? x : y;
}

/** Neuerer Zeitpunkt `ts` gewinnt (Gleichstand → remote); optional ein Feld als Maximum (Liga: `peak`). */
const newest = (maxField?: string) => (a: unknown, b: unknown): unknown => {
  const one = oneSided(a, b);
  if (one) return one.v;
  const x = a as Obj;
  const y = b as Obj;
  const w = (num(x.ts) ?? 0) > (num(y.ts) ?? 0) ? x : y;
  const m = maxField === undefined ? undefined : maxNum(x[maxField], y[maxField]);
  return m === undefined ? w : { ...w, [maxField as string]: m };
};

const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const nums = (v: unknown): number[] => (Array.isArray(v) ? v.filter((x): x is number => num(x) !== null) : []);

/** Vereinigung zweier Listen; enthält eine Seite schon alles, bleibt deren Reihenfolge (zuerst remote), sonst sortiert. */
function unionList(l: string[], r: string[]): string[] {
  if (l.every((x) => r.includes(x))) return r;
  if (r.every((x) => l.includes(x))) return l;
  return [...new Set([...l, ...r])].sort();
}

/** Tagesquests: gutgeschriebene vereinigt; gezogene von der Seite, die mehr davon abdeckt (Gleichstand → remote). */
function questDay(a: unknown, b: unknown): unknown {
  const one = oneSided(a, b);
  if (one) return one.v;
  const x = a as Obj;
  const y = b as Obj;
  const done = unionList(strs(x.done), strs(y.done));
  const cover = (p: string[]): number => p.filter((id) => done.includes(id)).length;
  const px = strs(x.picks);
  const py = strs(y.picks);
  const picks = py.length > 0 && (px.length === 0 || cover(py) >= cover(px)) ? py : px;
  return { picks, done };
}

const PROGRESS: Readonly<Record<string, FieldMerge>> = {
  focusLevels: (l, r) => byKey(l, r, ladder),
  gameLevels: (l, r) => byKey(l, r, ladder),
  focusChimp: (l, r) => byKey(l, r, maxNum),
  xp: (l, r) => byKey(l, r, maxNum),
  purchases: (l, r) => byKey(l, r, minNum),
  cards: (l, r) => byKey(l, r, minNum),
  badges: (l, r) => byKey(l, r, badge),
  chests: (l, r) => normalizeChests(byKey(l, r, maxNum)),
  questLog: (l, r) => normalizeQuestLog(byKey(l, r, questDay)),
  freezesBought: (l, r) => normalizeStamps([...new Set([...nums(l), ...nums(r)])]),
  streakRepairs: (l, r) => normalizeDays([...strs(l), ...strs(r)]),
  comebackDays: (l, r) => normalizeDays([...strs(l), ...strs(r)]),
  league: newest('peak'),
  placement: newest(),
  emphasis: newest(), // v18: eine Wahl geht nie an ein Gerät ohne Wahl verloren
  celebrated: (l, r) => (typeof l === 'string' && (typeof r !== 'string' || l > r) ? l : r),
  lpSeen: (l, r, remoteDocWins) => (remoteDocWins || l === undefined ? r ?? l : l),
};

/** Fortschritt (pro Feld zusammengeführt); alle übrigen synchronisierten Einstellungen sind Vorlieben (LWW). */
export const isProgressSetting = (key: string): boolean => Object.hasOwn(PROGRESS, key);

/** Zeitpunkt der letzten Vorlieben-Änderung; fehlt er oder hat eine ältere App-Version danach geschrieben: `updatedAt`. */
export function prefsTime(doc: unknown): number {
  const d = obj(doc);
  const p = num(d.prefsAt);
  return p !== null && num(d.prefsDocAt) === num(d.updatedAt) ? p : num(d.updatedAt) ?? 0;
}

/** Was hat sich zwischen zwei (normalisierten) Einstellungsständen geändert? 'prefs' schließt Fortschritt ein. */
export function settingsChange(before: unknown, after: unknown): 'none' | 'progress' | 'prefs' {
  const a = obj(before);
  const b = obj(after);
  let out: 'none' | 'progress' = 'none';
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (SETTINGS_CLOCKS.includes(k) || DEVICE_LOCAL_SETTINGS.includes(k) || stableEqual(a[k], b[k])) continue;
    if (!isProgressSetting(k)) return 'prefs';
    out = 'progress';
  }
  return out;
}

/** Synchronisierter Inhalt ohne Uhren und geräte-lokale Schlüssel. */
function syncedPart(d: Obj): Obj {
  const out = stripDeviceLocal(d);
  for (const k of SETTINGS_CLOCKS) delete out[k];
  return out;
}

/**
 * Vorlieben (Theme, Sitzungslänge, …) per LWW über `prefsTime`; Fortschritt pro Feld (PROGRESS); geräte-lokale
 * Schlüssel bleiben lokal. Weicht das Ergebnis vom Server-Stand ab, bekommt es ein `updatedAt` über dem Server-Stand,
 * damit der Upload den LWW-Guard passiert; sonst gelten die Uhren des Server-Stands (kein unnötiger Upload).
 */
function mergeSettings(local: Obj, remote: Obj, ctx: MergeContext): Obj {
  const lt = num(local.updatedAt) ?? 0;
  const rt = Math.max(num(remote.updatedAt) ?? 0, num(ctx.remoteUpdatedAt) ?? 0); // Server-Spalte zählt für den LWW-Guard
  const prefsFrom = prefsTime(local) > prefsTime(remote) ? local : remote; // Gleichstand → remote
  const out: Obj = {};
  for (const [k, v] of Object.entries(prefsFrom)) {
    if (!SETTINGS_CLOCKS.includes(k) && !DEVICE_LOCAL_SETTINGS.includes(k) && !isProgressSetting(k)) out[k] = v;
  }
  for (const [k, merge] of Object.entries(PROGRESS)) {
    if (!Object.hasOwn(local, k) && !Object.hasOwn(remote, k)) continue;
    const v = merge(local[k], remote[k], rt >= lt);
    if (v !== undefined) out[k] = v;
  }
  if (stableEqual(out, syncedPart(remote))) {
    for (const k of SETTINGS_CLOCKS) if (Object.hasOwn(remote, k)) out[k] = remote[k];
  } else {
    const at = Math.max(lt, rt + 1);
    out.updatedAt = at;
    out.prefsAt = prefsTime(prefsFrom);
    out.prefsDocAt = at;
  }
  for (const k of DEVICE_LOCAL_SETTINGS) if (Object.hasOwn(local, k)) out[k] = local[k];
  return out;
}

/** Pro Datum gewinnt der Eintrag mit mehr Punkten, bei Gleichstand der frühere `ts`. */
function mergeDaily(local: Obj, remote: Obj): Obj {
  const out: Obj = {};
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const l = local[k];
    const r = remote[k];
    if (!isObj(r)) { if (isObj(l)) out[k] = l; continue; }
    if (!isObj(l)) { out[k] = r; continue; }
    const lp = num(l.points) ?? 0;
    const rp = num(r.points) ?? 0;
    if (rp !== lp) out[k] = rp > lp ? r : l;
    else out[k] = (num(r.ts) ?? Infinity) < (num(l.ts) ?? Infinity) ? r : l; // früherer ts gewinnt
  }
  return out;
}

/** Bestwerte nach Maximum; `nextStart` ist pro Gerät adaptiv und bleibt lokal. */
function mergeParallel(local: Obj, remote: Obj): Obj {
  const out: Obj = {};
  for (const k of ['bestChains', 'bestCorrectStreak', 'rounds']) {
    out[k] = Math.max(num(local[k]) ?? 0, num(remote[k]) ?? 0);
  }
  out.nextStart = local.nextStart ?? 2;
  return out;
}

export const APP_SYNC_SCHEMA: SyncSchema = {
  collections: [
    { name: 'results', limit: 5000 },
    { name: 'sessions', limit: 500 },
  ],
  docs: [
    {
      name: 'settings',
      merge: (l, r, ctx) => mergeSettings(obj(l), obj(r), ctx),
      toRemote: (l) => stripDeviceLocal(l),
      updatedAt: (l) => num(obj(l).updatedAt),
    },
    { name: 'reviews', merge: (l, r) => lwwByKey(l, r, 'lastTs') },
    { name: 'dailyResults', merge: (l, r) => mergeDaily(obj(l), obj(r)) },
    { name: 'chainBest', merge: (l, r) => maxByKey(l, r) },
    { name: 'parallel', merge: (l, r) => mergeParallel(obj(l), obj(r)) },
    { name: 'activity', merge: (l, r) => maxByKey(l, r), perDevice: true },
  ],
};
