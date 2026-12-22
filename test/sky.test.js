import test from 'node:test';
import assert from 'node:assert/strict';
import { skyAt, kindAt, DAY_LENGTH } from '../shared/sky.js';
test('the sky is the same for everyone, changes smoothly, and has every kind of weather', () => {
  assert.deepEqual(skyAt(1234.5), skyAt(1234.5)); let p = skyAt(0), day = 0; const kinds = new Set(); for (let t = 0.5; t < DAY_LENGTH * 12; t += 0.5) { const w = skyAt(t); for (const k of ['day', 'dusk', 'lamps', 'cover', 'rain', 'storm', 'fog', 'wet', 'pool']) { assert.ok(w[k] >= 0 && w[k] <= 1, k); assert.ok(Math.abs(w[k] - p[k]) < 0.06, `${k} jumped at ${t}`); } kinds.add(w.kind); if (w.day > 0.5) day++; p = w; } assert.equal(kinds.size, 5); assert.equal(kindAt(0).name, 'Clear'); assert.equal(skyAt(0).wet, 0); let wet = 0; for (let i = 0; i < 700; i++) { const n = kindAt(i).name; if (n === 'Rain' || n === 'Storm') { wet++; assert.equal(kindAt(i - 1).name, 'Cloudy', 'cloud builds up first'); } } assert.ok(wet / 700 > 0.08 && wet / 700 < 0.18, `${wet}`); const share = day / (DAY_LENGTH * 24); assert.ok(share > 0.4 && share < 0.6, `${share}`);
});
