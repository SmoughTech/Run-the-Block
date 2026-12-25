import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// .screen sets its own display, so without !important every "hidden" screen would cover the game
test('hidden screens really are hidden', () => { assert.match(readFileSync(new URL('../client/style.css', import.meta.url), 'utf8'), /\[hidden\] \{ display: none !important; \}/); });

// A note written with // in the middle of one of the long lines switches off everything after it on that line.
// It happened: the shop's click handler and the Quit button went dead that way.
test('no note in the client hides code that listens for something', async () => {
  const { readdirSync, readFileSync } = await import('node:fs'), dir = new URL('../client/', import.meta.url), bad = [];
  for (const f of readdirSync(dir)) if (f.endsWith('.js')) readFileSync(new URL(f, dir), 'utf8').split('\n').forEach((line, i) => { const k = line.search(/(^|[\s;})])\/\/ /); if (k >= 0 && /addEventListener\(/.test(line.slice(k))) bad.push(`${f}:${i + 1}`); });
  assert.deepEqual(bad, []);
});
