import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// .screen sets its own display, so without !important every "hidden" screen would cover the game
test('hidden screens really are hidden', () => { assert.match(readFileSync(new URL('../client/style.css', import.meta.url), 'utf8'), /\[hidden\] \{ display: none !important; \}/); });
