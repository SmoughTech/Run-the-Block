import test from 'node:test';
import assert from 'node:assert/strict';
import { cast3D, clutter, faceOf, faceDir } from '../shared/city.js';
import { rayCar } from '../shared/carshape.js';
import { rayHusk, HUSKS } from '../shared/husks.js';
import { NEAR } from '../client/husk.js';
const W = clutter.filter((c) => c.k === 'wreck'), out = (w, u, y, v) => { const s = Math.sin(w.ry), c = Math.cos(w.ry); return { x: w.x + u * c + v * s, y, z: w.z - u * s + v * c }; };
const shoot = (w, a, b) => { const o = out(w, ...a), e = out(w, ...b), l = Math.hypot(e.x - o.x, e.y - o.y, e.z - o.z); return cast3D(o, { x: (e.x - o.x) / l, y: (e.y - o.y) / l, z: (e.z - o.z) / l }, l); };
test('bullets meet the burnt-out car that is drawn', () => { // checked one triangle at a time, the slow way
  for (let k = 0; k < HUSKS; k++) { const T = NEAR[k].attributes.position.array; let hits = 0; for (let n = 0; n < 40; n++) {
    const a = Math.random() * 6.283, P = [Math.sin(a) * 4, 0.3 + Math.random() * 1.6, Math.cos(a) * 4], E = [Math.random() * 1.6 - 0.8, 0.2 + Math.random() * 1.2, Math.random() * 4 - 2], l = Math.hypot(...E.map((v, i) => v - P[i])), Q = E.map((v, i) => (v - P[i]) / l); let best = 9;
    for (let o = 0; o < T.length; o += 9) { const u = [0, 1, 2].map((i) => T[o + 3 + i] - T[o + i]), v = [0, 1, 2].map((i) => T[o + 6 + i] - T[o + i]), X = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], D = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], h = X(Q, v), d = D(u, h); if (d < 1e-10) continue; const w = [0, 1, 2].map((i) => P[i] - T[o + i]), b = D(w, h) / d, q = X(w, u), c = D(Q, q) / d, t = D(v, q) / d; if (b >= 0 && c >= 0 && b + c <= 1 && t > 0 && t < best) best = t; }
    const r = rayHusk(k, P, Q, 9); assert.ok(Math.abs((r ? r.t : 9) - best) < 1e-4, `${k}: ${r?.t} ${best}`); if (r) hits++; } assert.ok(hits > 10); }
});
test('they fly through its windows and its missing doors', () => {
  assert.ok(W.length > 3); assert.deepEqual([...new Set(W.map((w) => w.v))].sort(), [0, 1, 2, 3]); for (const w of W) assert.ok(!shoot(w, [1.1, 1.13, 0.15], [-1.1, 1.13, 0.15]).husk, `kind ${w.v}: in one window and out of the other`);
  for (const w of W) { const d = shoot(w, [1.4, 0.6, 1.95], [-1.4, 0.6, 1.95]); assert.ok(d.husk && !d.shell && d.surf === 'metal', 'the front of it is solid'); }
});
test('nothing stops in the air: every hit on one is on its metal, whichever way it faces', () => {
  let n = 0; for (const w of W) for (let i = 0; i < 300; i++) { const a = Math.random() * 6.283, h = shoot(w, [Math.sin(a) * 4, 0.3 + Math.random() * 1.6, Math.cos(a) * 4], [Math.random() * 1.6 - 0.8, 0.2 + Math.random() * 1.2, Math.random() * 4 - 2]); if (!h.husk) continue; n++; const f = faceDir(faceOf(h)); assert.ok(f[0] * h.nx + f[1] * h.ny + f[2] * h.nz > 0.99); }
  assert.ok(n > 500);
});
test('a car that has blown up has no glass to stop anything', () => {
  const P = [3, 1.2, 0.1], Q = [-1, 0, 0]; assert.ok(rayCar(P, Q).glass); assert.equal(rayCar(P, Q, null, true), null); assert.equal(rayCar([3, 0.7, 0.3], Q, null, true), null, 'in one doorway and out of the other'); assert.ok(Math.abs(rayCar([3, 0.7, -0.6], Q, null, true).t - 3.72) < 0.01, 'the right rear door is still there'); assert.ok(Math.abs(rayCar([3, 0.7, 0.3], Q).t - 2.13) < 0.05, 'a car in one piece still has its doors'); assert.ok(rayCar([3, 0.7, 1.7], Q, null, true));
});
