// surfaces in one plane flicker: client/geo.js moves them apart
import test from 'node:test';
import assert from 'node:assert/strict';
import { settle } from '../client/geo.js';
const B = (a, b, c) => ({ a, b, c }), face = (q) => q.b[1];
test('of two faces in one plane the smaller stands out, and a third on top of that', () => {
  const L = settle([B([4, 0, 4], [5, 1, 5], 3), B([0, 0, 0], [10, 1, 10], 1), B([2, 0, 2], [7, 1, 7], 2)]); assert.equal(face(L[1]), 1); assert.ok(face(L[2]) > 1.004); assert.ok(face(L[0]) > face(L[2]) + 0.004); assert.ok(face(L[0]) < 1.02);
});
test('things that only touch, or are the same colour, stay where they are', () => {
  const L = settle([B([0, 0, 0], [1, 1, 1], 1), B([1, 0, 0], [2, 1, 1], 2), B([0.5, 0, 0], [0.8, 1, 1], 1)]); for (const q of L) assert.equal(face(q), 1);
});
