import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('no two messages from the server share a name in the client', () => {
  const s = readFileSync(new URL('../client/main.js', import.meta.url), 'utf8'), seen = {}; for (const m of s.matchAll(/[ ,{]([a-z][a-z0-9]{1,3})\(\[,? ?[^\]]*\]\) \{/g)) seen[m[1]] = (seen[m[1]] || 0) + 1; assert.ok(seen.vn && seen.ow && Object.keys(seen).length > 15); assert.deepEqual(Object.entries(seen).filter(([, n]) => n > 1), []);
});
