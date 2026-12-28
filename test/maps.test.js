// Each map file fills the one shared list of solid things, cars and props as it loads, so only the map
// that is being played may ever be loaded: everything else has to ask shared/city.js for it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

test('only shared/city.js loads a map file', () => {
  for (const dir of ['client', 'server', 'shared']) for (const f of readdirSync(dir)) {
    if (!f.endsWith('.js') || (dir === 'shared' && f === 'city.js')) continue;
    const s = readFileSync(`${dir}/${f}`, 'utf8');
    assert.ok(!/(import|from)[^\n;]*(frontmap|turfmap)\.js/.test(s), `${dir}/${f} loads a map file itself`);
  }
});
