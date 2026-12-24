import test from 'node:test';
import assert from 'node:assert/strict';
import { BTN, DT, SPEED } from '../shared/config.js';
import { TILES, props, boxes, cars, spot, roomOf, castBoxes, collide, groundAt } from '../shared/city.js';
import { HIPS, newMove, stepMove, HUG, cameraAt, eyeHeight, copyMove, ducked, tucked } from '../shared/move.js';
const body = { cap: 'stand', slow: 1, armed: true, busy: false }, run = (s, b, yaw, n) => { for (let i = 0; i < n; i++) stepMove(s, { b, yaw }, body, DT); return s; };
const tap = (s, b, yaw) => { stepMove(s, { b: b | BTN.COVER, yaw }, body, DT); stepMove(s, { b, yaw }, body, DT); };
// somewhere open: the middle of an avenue
const open = () => newMove(0, 60);

test('a jump leaves the ground, clears about a metre and lands', () => {
  const s = open(); stepMove(s, { b: BTN.JUMP, yaw: 0 }, body, DT); let top = 0, n = 0; while ((s.y > 0 || s.vy) && n++ < 60) { stepMove(s, { b: BTN.JUMP, yaw: 0 }, body, DT); top = Math.max(top, s.y); }
  assert.ok(top > 0.8 && top < 1.2, `${top}`); assert.equal(s.y, 0); assert.ok(n > 15 && n < 30, `${n}`); run(s, BTN.JUMP, 0, 5); assert.equal(s.y, 0, 'holding the key does not bounce');
});
test('you can jump through a shop window, but not walk through it', () => {
  const t = TILES.find((x) => x.kind === 'gun'), yaw = Math.atan2(-t.side, 0), p = spot(t, -2.5, 4.4);
  const w = run(newMove(p.x, p.z), BTN.FWD, yaw, 60); assert.equal(roomOf(w.x, w.z), null);
  const j = newMove(p.x, p.z); run(j, BTN.FWD, yaw, 6); stepMove(j, { b: BTN.FWD | BTN.JUMP, yaw }, body, DT); run(j, BTN.FWD, yaw, 40); assert.equal(roomOf(j.x, j.z), t); assert.equal(j.y, 0);
});
const wall = () => { const t = TILES.find((x) => x.kind === 'gun'); return { yaw: Math.atan2(-t.side, 0), at: spot(t, -2, 14), t }; };
test('Ctrl takes cover on the wall you aim at, holding and moving along it', () => {
  const { yaw, at, t } = wall(), s = newMove(at.x, at.z); tap(s, 0, yaw); run(s, 0, yaw, 30); assert.equal(s.cov, 1); assert.ok(Math.abs(Math.abs(s.x - t.faceX) - HUG) < 0.02, `${s.x - t.faceX}`);
  const z = s.z; run(s, BTN.RIGHT, yaw, 30); assert.equal(s.cov, 1); assert.ok(Math.abs(Math.abs(s.z - z) - SPEED.cover) < 0.3); assert.ok(Math.abs(Math.abs(s.x - t.faceX) - HUG) < 0.02);
  run(s, BTN.BACK, yaw, 12); assert.equal(s.cov, 0, 'pulling away leaves it');
});
test('Ctrl held in the open keeps you down, and a tap does not', () => {
  const s = open(); let b = BTN.COVER; stepMove(s, { b, yaw: 0 }, body, DT); assert.ok(!ducked(s, b, 'stand'), 'not on the tap'); run(s, b, 0, 8); assert.ok(ducked(s, b, 'stand')); assert.equal(s.cov, 0);
  b |= BTN.FWD; run(s, b, 0, 40); assert.ok(Math.abs(Math.hypot(s.vx, s.vz) - SPEED.crouch) < 0.1); run(s, 0, 0, 1); assert.ok(!ducked(s, 0, 'stand'), 'up again');
});
const twice = (s, b, yaw) => { run(s, b, yaw, 1); run(s, 0, yaw, 2); run(s, b, yaw, 1); };
test('Ctrl twice no longer rolls, and neither do two different directions or two slow taps', () => {
  let s = open(); tap(s, BTN.FWD, 0); tap(s, BTN.FWD | BTN.COVER, 0); s = open(); tap(s, 0, 0); tap(s, 0, 0); assert.equal(s.roll, 0); run(s, 0, 0, 20); run(s, BTN.LEFT, 0, 1); run(s, 0, 0, 1); run(s, BTN.RIGHT, 0, 1); assert.equal(s.roll, 0); run(s, 0, 0, 20); run(s, BTN.FWD, 0, 1); run(s, 0, 0, 10); run(s, BTN.FWD, 0, 1); assert.equal(s.roll, 0);
});
test('Ctrl in cover switches between crouching and standing, and a direction twice dives out of it', () => {
  const { yaw, at } = wall(), s = newMove(at.x, at.z); tap(s, 0, yaw); run(s, 0, yaw, 30); assert.equal(s.cov, 1); assert.ok(!ducked(s, 0, 'stand')); tap(s, 0, yaw); run(s, 0, yaw, 20); assert.equal(s.cov, 1); assert.ok(ducked(s, 0, 'stand')); assert.equal(copyMove(s).dk, 1);
  tap(s, 0, yaw); run(s, 0, yaw, 20); assert.ok(!ducked(s, 0, 'stand')); assert.equal(s.cov, 1); twice(s, BTN.BACK, yaw); assert.ok(s.roll > 0); assert.equal(s.cov, 0);
});
test('nothing to hide behind: Ctrl does nothing', () => { const s = open(); tap(s, 0, 0); assert.equal(s.cov, 0); });
test('reaching the end of cover and carrying on takes you out of it', () => {
  const { yaw, t } = wall(), p = spot(t, -1.2, 10), s = newMove(p.x, p.z); tap(s, 0, yaw); run(s, 0, yaw, 20); assert.equal(s.cov, 1);
  const toDoor = s.z > t.shopZ ? -1 : 1; let edge = false, z0 = s.z, dir = BTN.LEFT; run(s, dir, yaw, 3); if (Math.sign(s.z - z0) !== toDoor) dir = BTN.RIGHT; 
  for (let i = 0; i < 160 && s.cov; i++) { stepMove(s, { b: dir, yaw }, body, DT); if (s.cs) edge = true; } assert.ok(edge, 'it knew it was at the end'); assert.equal(s.cov, 0); const z = s.z; run(s, dir, yaw, 10); assert.ok(Math.abs(s.z - z) > 0.8, 'and kept going');
});
test('aiming at the end of a wall leans out and comes back', () => {
  const w = boxes.find((q) => q.surf === 'metal' && q.h === 2.6), nz = w.maxZ + 1, e = newMove(w.minX + 0.3, nz); tap(e, 0, Math.PI); run(e, 0, Math.PI, 20); assert.equal(e.cov, 1); assert.notEqual(e.cs, 0); const x = e.x;
  run(e, BTN.AIM, Math.PI, 20); assert.ok(x - e.x > 0.5, 'leaned past the edge'); assert.equal(e.cov, 1); run(e, 0, Math.PI, 25); assert.ok(Math.abs(e.x - x) < 0.05, 'and back');
});
test('a direction twice dives and rolls, out of cover too, and hits walls instead of passing them', () => {
  const s = open(); twice(s, BTN.FWD, 0); assert.ok(s.roll > 0); const z = s.z; run(s, BTN.FWD, 0, 26); assert.ok(s.z - z > 4 && s.z - z < 6.5, `${s.z - z}`); run(s, 0, 0, 20); assert.ok(s.roll === 0);
  const { yaw, at } = wall(), c = newMove(at.x, at.z); tap(c, 0, yaw); run(c, 0, yaw, 30); assert.equal(c.cov, 1); twice(c, BTN.BACK, yaw); assert.equal(c.cov, 0); assert.ok(c.roll > 0); const x = c.x; run(c, BTN.BACK, yaw, 15); assert.ok(Math.abs(c.x - x) > 2);
  const r = newMove(at.x, at.z); twice(r, BTN.FWD, yaw); assert.ok(r.roll > 0); run(r, BTN.FWD, yaw, 25); assert.equal(roomOf(r.x, r.z), null); const q = { x: r.x, z: r.z }; collide(q, 0.36); assert.ok(Math.hypot(q.x - r.x, q.z - r.z) < 0.01);
});
test('cars are low cover', () => { const c = cars.find((k) => !k.police && Math.abs(k.x) < 300), s = newMove(c.x + 2.4, c.z); tap(s, 0, -Math.PI / 2); run(s, 0, -Math.PI / 2, 20); assert.equal(s.cov, 2); assert.ok(Math.abs(s.x - c.x - 0.9 - HUG) < 0.03); assert.ok(eyeHeight('stand', ducked(s, 0, 'stand'), s) < 1.4); tap(s, 0, -Math.PI / 2); assert.equal(s.cov, 2, 'still behind it'); assert.ok(!tucked(s)); assert.ok(eyeHeight('stand', ducked(s, 0, 'stand'), s) > 1.6, 'standing up'); });
test('on top of a container the camera stays behind you', () => {
  const b = boxes.find((q) => !q.y0 && !q.low && q.h > 2 && q.h < 3 && q.maxX - q.minX > 1.5 && q.maxZ - q.minZ > 1.5); assert.ok(b); const x = (b.minX + b.maxX) / 2, z = (b.minZ + b.maxZ) / 2, o = {}, on = groundAt(x, z, b.h + 0.1);
  assert.ok(Math.abs(on - b.h) < 0.01); let far = 0; for (let y = 0; y < 6.3; y += 0.3) for (const p of [-0.6, 0, 0.5]) { cameraAt(x, z, y, p, 0, b.h + 1.68, o, 1, undefined, b.h); if (o.dist > 2.8) far++; assert.ok(o.y > b.h + 0.2); } assert.ok(far > 40, `${far} of 63`);
});
test('indoors the camera stays under the ceiling', () => { const t = TILES[5], p = spot(t, 5, 0), o = {}; for (let y = 0; y < 6.3; y += 0.3) for (const pitch of [-1.1, -0.6, 0]) { cameraAt(p.x, p.z, y, pitch, 0, 1.68, o); assert.ok(o.y < 2.95); } assert.ok(castBoxes(p.x, p.z, t.side, 0, 30, 2) > 5); });
test('replaying the same commands gives the same result', () => { const a = open(), b = open(); for (let i = 0; i < 300; i++) { const c = { b: (i * 7919) % 8192, yaw: i * 0.05 }; stepMove(a, c, body, DT); stepMove(b, c, body, DT); } assert.deepEqual(a, b); });
test('aiming a step or two short of the corner slides you to it and leans you out; further in, you stay put', () => {
  const c = props.find((p) => p.k === 'box'), street = Math.sign(TILES.find((t) => t.kind === 'hq' && Math.hypot(t.faceX - c.x, t.shopZ - c.z) < 40).shopZ - c.z), yaw = street > 0 ? Math.PI : 0, right = street > 0 ? 1 : -1;
  for (const [b, sd] of [[BTN.RIGHT, 1], [BTN.LEFT, -1]]) { // walk a little that way, stop about 1.3 m from the end, then aim
    const end = c.x + right * sd * c.w / 2, s = newMove(end - right * sd * 1.7, c.z + street * (c.d / 2 + 0.7)); tap(s, 0, yaw); run(s, 0, yaw, 20); assert.equal(s.cov, 1); run(s, b, yaw, 5); run(s, 0, yaw, 5); assert.equal(s.sd, sd); assert.ok(!s.cs);
    run(s, BTN.AIM, yaw, 40); assert.equal(s.pk, 1); assert.ok((s.x - end) * right * sd > 0.1, 'past the corner'); run(s, 0, yaw, 20); assert.ok((s.x - end) * right * sd < -0.05 && s.cov === 1, 'and back behind it');
    const m = newMove(c.x, s.z); tap(m, 0, yaw); run(m, 0, yaw, 20); m.sd = sd; const x = m.x; run(m, BTN.AIM, yaw, 30); assert.ok(Math.abs(m.x - x) < 0.05 && !m.pk); }
});
const hqOf = (f) => TILES.find((t) => t.kind === 'hq' && t.fac === f), propsOf = (f, k) => { const t = hqOf(f); return props.filter((p) => p.k === k && Math.abs(p.x - t.faceX) < 40 && Math.abs(p.z - t.shopZ) < 40); };
test('sprinting at a barrel or a road barrier takes you over it; jogging takes a push', () => {
  for (const [f, k] of [['A', 'drum'], ['P', 'cone'], ['P', 'jersey'], ['A', 'sand']]) { let done = 0; for (const p of propsOf(f, k)) for (const e of [-1, 1]) {
    const yaw = e > 0 ? 0 : Math.PI, s = newMove(p.x, p.z - e * 3.2), q = { ...s }; collide(q, 0.38); if (Math.hypot(q.x - s.x, q.z - s.z) > 0.01) continue; s.vz = e * 6; let peak = 0, saw = 0; for (let i = 0; i < 50 && (s.z - p.z) * e < 0.8; i++) { stepMove(s, { b: BTN.FWD | BTN.SPRINT, yaw }, body, DT); peak = Math.max(peak, s.y); saw = saw || s.mk; } if (saw === 1 && (s.z - p.z) * e > 0.7) { done++; assert.ok(HIPS + peak > p.h + 0.1, 'his hips clear it'); } } assert.ok(done > 0, `${f} ${k}`); }
  const p = propsOf('P', 'jersey')[0]; let s; for (const e of [1, -1]) { s = newMove(p.x, p.z - e * 0.9); run(s, BTN.FWD, e > 0 ? 0 : Math.PI, 5); assert.ok(!s.mt); run(s, BTN.FWD, e > 0 ? 0 : Math.PI, 40); if ((s.z - p.z) * e > 0.6) return; } assert.fail('never got over');
});
test('sprinting at the hood of a car slides you across it; the cabin takes Space', () => {
  const c = cars.find((q) => !q.police && q.yaw === 0 && Math.abs(q.x) < 300 && [1.6, -0.3].every((v) => [-3, 3].every((u) => { const o = { x: q.x + u, z: q.z + v }, w = { ...o }; collide(w, 0.4); return Math.hypot(w.x - o.x, w.z - o.z) < 0.01; }))); assert.ok(c);
  const go = (v, b) => { const s = newMove(c.x - 2.8, c.z + v); s.vx = 6; let k = 0; for (let i = 0; i < 60 && s.x < c.x + 1.3; i++) { stepMove(s, { b: b | BTN.FWD, yaw: Math.PI / 2 }, body, DT); k = k || s.mk; } return [k, s.x > c.x + 1.2, s.y < 0.1]; };
  assert.deepEqual(go(1.6, BTN.SPRINT), [3, true, true]); assert.equal(go(-0.3, BTN.SPRINT)[1], false);
  const s = newMove(c.x - 1.5, c.z - 0.3); stepMove(s, { b: BTN.JUMP, yaw: Math.PI / 2 }, body, DT); assert.equal(s.mk, 3); run(s, 0, Math.PI / 2, 40); assert.ok(s.x > c.x + 1.2 && s.y === 0);
});
test('Space climbs onto the shipping container, you can stand and walk up there, and step off', () => {
  for (const f of ['A', 'B']) { const p = propsOf(f, 'box')[0], e = [-1, 1].find((k) => { const o = { x: p.x, z: p.z + k * 2.2 }, w = { ...o }; collide(w, 0.38); return Math.hypot(w.x - o.x, w.z - o.z) < 0.01; }), yaw = e > 0 ? Math.PI : 0, s = newMove(p.x, p.z + e * 1.7);
    run(s, BTN.FWD, yaw, 30); assert.equal(s.y, 0, 'not by walking'); stepMove(s, { b: BTN.JUMP, yaw }, body, DT); assert.equal(s.mk, 2); const c = copyMove(s); run(s, 0, yaw, 40); run(c, 0, yaw, 40); assert.deepEqual(s, c); assert.ok(Math.abs(s.y - p.h) < 0.01); run(s, BTN.FWD, yaw, 6); assert.ok(Math.abs(s.y - p.h) < 0.01); run(s, BTN.BACK, yaw, 60); assert.equal(s.y, 0); }
});
test('Space goes over the low cover you are behind, and a wall is still a wall', () => {
  const p = propsOf('P', 'jersey').find((q) => q.w > 2.5), s = newMove(p.x, p.z - 0.85); tap(s, 0, 0); run(s, 0, 0, 20); assert.equal(s.cov, 2); stepMove(s, { b: BTN.JUMP, yaw: 0 }, body, DT); assert.equal(s.cov, 0); assert.equal(s.mk, 1); run(s, 0, 0, 30); assert.ok(s.z > p.z + 0.6);
  const { yaw, at } = wall(), w = newMove(at.x, at.z); run(w, BTN.FWD, yaw, 20); stepMove(w, { b: BTN.FWD | BTN.JUMP, yaw }, body, DT); assert.equal(w.mk, 0);
});
test('no flames or sandbags at the precinct', () => { for (const k of ['sand', 'drum', 'crate', 'wreck']) assert.equal(propsOf('P', k).length, 0); assert.ok(propsOf('P', 'steel').length === 2 && propsOf('P', 'jersey').length >= 4); });
