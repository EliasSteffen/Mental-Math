// v13 Paket 0: Platz für einen Hinweis unter dem Ergebnis (features/nudge.ts) – Auswahl unter den angemeldeten Karten.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { addSession, invalidateCache, resetAll } from '../src/data/storage.ts';
import { nudgeKey, readOffer, type NudgeKind } from '../src/core/nudge.ts';
import { _resetNudgesForTests, markNudgeDone, registerNudge, resultNudge, type NudgeRound } from '../src/features/nudge.ts';
import type { NudgeCard } from '../src/ui/nudge.ts';

// Gerätespeicher für die Merker (Node hat kein localStorage)
const mem = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
  },
});

const NOW = new Date(2026, 11, 10, 18).getTime();
const DAY = 86_400_000;
const round = (o: Partial<NudgeRound> = {}): NudgeRound => ({ mode: 'all', n: 10, correct: 9, startedAt: NOW - 60_000, newBest: false, ranked: false, ...o });

/** Merker der Hinweise (der Speicher hält auch die Runden) */
const marks = (): string[] => [...mem.keys()].filter((k) => k.startsWith('mm.nudge.'));

/** Karte ohne DOM: das Element ist nur ein Kennzeichen */
function fake(kind: NudgeKind): NudgeCard {
  return { el: { kind } as unknown as HTMLElement, settle: () => undefined, close: () => undefined };
}

beforeEach(() => {
  mem.clear();
  invalidateCache();
  resetAll();
  _resetNudgesForTests();
  // zwei Runden an zwei Tagen: Herausfordern ist nach einer guten Runde fällig
  addSession({ id: 'a', ts: NOW - DAY, mode: 'all', n: 10, correct: 9, points: 0, avgTimeMs: 1000 });
  addSession({ id: 'b', ts: NOW - 60_000, mode: 'all', n: 10, correct: 9, points: 0, avgTimeMs: 1000 });
});

test('ohne angemeldete Karten bleibt der Platz leer (Paket 0 allein ändert keinen Ergebnis-Bildschirm)', () => {
  assert.equal(resultNudge(round(), NOW), null);
  assert.deepEqual(marks(), [], 'nichts gemerkt');
});

test('angemeldete Karte erscheint und wird gemerkt', () => {
  registerNudge('duel', () => fake('duel'));
  const el = resultNudge(round(), NOW) as unknown as { kind: string } | null;
  assert.equal(el?.kind, 'duel');
  assert.deepEqual(readOffer('duel'), { shown: 1, lastAt: NOW, done: false });
  assert.equal(resultNudge(round(), NOW + 60_000), null, 'höchstens einer am Tag');
});

test('Arten ohne Karte zählen nicht; die Erinnerung braucht die vorgeladene Push-Konfiguration', () => {
  registerNudge('reminder', () => fake('reminder'));
  registerNudge('duel', () => fake('duel'));
  // Push ist in Node nicht verfügbar → Erinnerung nicht fällig, Herausfordern kommt zum Zug
  const el = resultNudge(round(), NOW) as unknown as { kind: string } | null;
  assert.equal(el?.kind, 'duel');
  assert.equal(mem.has(nudgeKey('reminder')), false);
});

test('liefert die Karte null oder einen Fehler, gibt es keinen Ersatz und keinen Merker', () => {
  registerNudge('duel', () => null);
  assert.equal(resultNudge(round(), NOW), null);
  assert.equal(mem.has(nudgeKey('duel')), false);
  registerNudge('duel', () => { throw new Error('kaputt'); });
  assert.equal(resultNudge(round(), NOW), null, 'Fehler kostet das Ergebnis nicht');
});

test('erledigt: nie wieder anbieten', () => {
  registerNudge('duel', () => fake('duel'));
  markNudgeDone('duel');
  assert.equal(readOffer('duel').done, true);
  assert.equal(resultNudge(round(), NOW), null);
});

test('gewertete Runden und Runden ohne Aufgaben bekommen keinen Hinweis', () => {
  registerNudge('duel', () => fake('duel'));
  assert.equal(resultNudge(round({ ranked: true }), NOW), null);
  assert.equal(resultNudge(round({ n: 0, correct: 0 }), NOW), null);
  assert.deepEqual(marks(), []);
});

test('Runde ohne Session (Einstufungstest) zählt als gespielte Runde', () => {
  registerNudge('duel', () => fake('duel'));
  resetAll();
  addSession({ id: 'a', ts: NOW - DAY, mode: 'all', n: 10, correct: 9, points: 0, avgTimeMs: 1000 });
  // eine gespeicherte Runde: Herausfordern braucht zwei
  assert.equal(resultNudge(round(), NOW), null);
  // dieselbe Runde, aber nicht gespeichert → zählt mit, also zwei Runden
  const el = resultNudge(round(), NOW, { unsaved: true }) as unknown as { kind: string } | null;
  assert.equal(el?.kind, 'duel');
});

test('nach dem Einstufungstest nie „Herausfordern“', () => {
  registerNudge('duel', () => fake('duel'));
  assert.equal(resultNudge(round({ mode: 'placement', correct: 10 }), NOW, { unsaved: true }), null);
  assert.deepEqual(marks(), []);
});
