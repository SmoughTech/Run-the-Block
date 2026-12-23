import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { VERSION } from '../shared/config.js';
test('the published release matches the code version and its fingerprint', () => {
  const at = (p) => new URL('../' + p, import.meta.url), l = JSON.parse(readFileSync(at('release/latest.json'))), d = readFileSync(at('release/' + l.game.url.split('/').pop()));
  assert.deepEqual(JSON.parse(readFileSync(at(`release/${VERSION}.json`))), l); assert.equal(l.version, VERSION); assert.equal(l.game.size, d.length); assert.equal(l.game.sha256, createHash('sha256').update(d).digest('hex'));
});
