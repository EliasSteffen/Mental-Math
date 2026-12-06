// Das Architekturmodell (docs/architecture/*.c4, LikeC4) verlinkt Quelldateien und nennt Worker, Pakete, Workflows und
// API-Routen. Diese Tests merken, wenn Code umzieht oder dazukommt und das Modell nicht nachgezogen wurde.
// Schlägt einer fehl: das Modell anpassen und mit `npm run arch` ansehen (Syntax prüfen: `npm run arch:check`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DIR = join(ROOT, 'docs/architecture');

const model = readdirSync(DIR)
  .filter((name) => name.endsWith('.c4'))
  .map((name) => ({ name, text: readFileSync(join(DIR, name), 'utf8') }));
const all = model.map((m) => m.text).join('\n');

const LINK = /https:\/\/github\.com\/EliasSteffen\/Mental-Math\/(?:tree|blob)\/develop\/([^\s'"`)\]]+)/g;

test('Architekturmodell: verlinkte Dateien und Ordner gibt es', () => {
  const missing: string[] = [];
  let links = 0;
  for (const { name, text } of model) {
    for (const match of text.matchAll(LINK)) {
      links++;
      const path = decodeURIComponent(match[1] ?? '').replace(/#.*$/, '');
      if (!existsSync(join(ROOT, path))) missing.push(`${name}: ${path}`);
    }
  }
  assert.ok(links > 20, `nur ${links} Links gefunden – passt das Muster noch zu den Links im Modell?`);
  assert.deepEqual(missing, [], 'Links auf Pfade, die es nicht (mehr) gibt');
});

test('Architekturmodell: jeder Worker, jedes Paket, jeder Workflow und jede API-Route kommt vor', () => {
  const dirs = (rel: string): string[] =>
    readdirSync(join(ROOT, rel)).filter((name) => statSync(join(ROOT, rel, name)).isDirectory());
  const expected = [
    ...dirs('workers').map((name) => `workers/${name}`),
    ...dirs('packages').map((name) => `packages/${name}`),
    ...readdirSync(join(ROOT, '.github/workflows')).filter((name) => /\.ya?ml$/.test(name)),
    ...readdirSync(join(ROOT, 'functions/api'))
      .filter((name) => !name.startsWith('_'))
      .map((name) => `/api/${name.replace(/\.ts$/, '')}`),
  ];
  const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const missing = expected.filter((s) => !new RegExp(`${escape(s)}(?![\\w-])`).test(all));
  assert.deepEqual(missing, [], 'im Modell (docs/architecture/*.c4) nicht erwähnt');
});
