import test from 'node:test';
import assert from 'node:assert/strict';
import { BTN, DT, SPEED } from '../shared/config.js';
import { TILES, props, boxes, cars, spot, roomOf, castBoxes, collide } from '../shared/city.js';
import { newMove, stepMove, HUG, cameraAt, eyeHeight } from '../shared/move.js';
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
test('nothing to hide behind: Ctrl does nothing', () => { const s = open(); tap(s, 0, 0); assert.equal(s.cov, 0); });
test('reaching the end of cover and carrying on takes you out of it', () => {
  const { yaw, t } = wall(), p = spot(t, -1.2, 10), s = newMove(p.x, p.z); tap(s, 0, yaw); run(s, 0, yaw, 20); assert.equal(s.cov, 1);
  const toDoor = s.z > t.shopZ ? -1 : 1; let edge = false, z0 = s.z, dir = BTN.LEFT; run(s, dir, yaw, 3); if (Math.sign(s.z - z0) !== toDoor) dir = BTN.RIGHT; 
  for (let i = 0; i < 160 && s.cov; i++) { stepMove(s, { b: dir, yaw }, body, DT); if (s.cs) edge = true; } assert.ok(edge, 'it knew it was at the end'); assert.equal(s.cov, 0); const z = s.z; run(s, dir, yaw, 10); assert.ok(Math.abs(s.z - z) > 0.8, 'and kept going');
});
test('aiming at the end of a wall leans out and comes back', () => {
  const w = boxes.find((q) => q.surf === 'metal' && q.h === 2.6), nz = w.maxZ + 1, e = newMove(w.maxX - 0.3, nz); tap(e, 0, Math.PI); run(e, 0, Math.PI, 20); assert.equal(e.cov, 1); assert.notEqual(e.cs, 0); const x = e.x;
  run(e, BTN.AIM, Math.PI, 20); assert.ok(e.x - x > 0.5, 'leaned past the edge'); assert.equal(e.cov, 1); run(e, 0, Math.PI, 25); assert.ok(Math.abs(e.x - x) < 0.05, 'and back');
});
test('double tap rolls, out of cover too, and hits walls instead of passing them', () => {
  const s = open(); tap(s, BTN.FWD, 0); tap(s, BTN.FWD, 0); assert.ok(s.roll > 0); const z = s.z; run(s, BTN.FWD, 0, 16); assert.ok(s.z - z > 2.5 && s.z - z < 5, `${s.z - z}`); run(s, 0, 0, 20); assert.ok(s.roll === 0);
  const { yaw, at } = wall(), c = newMove(at.x, at.z); tap(c, 0, yaw); run(c, 0, yaw, 30); assert.equal(c.cov, 1); tap(c, BTN.BACK, yaw); tap(c, BTN.BACK, yaw); assert.equal(c.cov, 0); assert.ok(c.roll > 0); const x = c.x; run(c, BTN.BACK, yaw, 15); assert.ok(Math.abs(c.x - x) > 2);
  const r = newMove(at.x, at.z); tap(r, BTN.FWD, yaw); tap(r, BTN.FWD, yaw); run(r, BTN.FWD, yaw, 25); assert.equal(roomOf(r.x, r.z), null); const q = { x: r.x, z: r.z }; collide(q, 0.36); assert.ok(Math.hypot(q.x - r.x, q.z - r.z) < 0.01);
});
test('cars are low cover', () => { const c = cars.find((k) => !k.police && Math.abs(k.x) < 300), s = newMove(c.x + 2.4, c.z); tap(s, 0, -Math.PI / 2); run(s, 0, -Math.PI / 2, 20); assert.equal(s.cov, 2); assert.ok(Math.abs(s.x - c.x - 0.9 - HUG) < 0.03); assert.ok(eyeHeight('stand', false, s) < 1.4); });
test('indoors the camera stays under the ceiling', () => { const t = TILES[5], p = spot(t, 5, 0), o = {}; for (let y = 0; y < 6.3; y += 0.3) for (const pitch of [-1.1, -0.6, 0]) { cameraAt(p.x, p.z, y, pitch, 0, 1.68, o); assert.ok(o.y < 2.95); } assert.ok(castBoxes(p.x, p.z, t.side, 0, 30, 2) > 5); });
test('replaying the same commands gives the same result', () => { const a = open(), b = open(); for (let i = 0; i < 300; i++) { const c = { b: (i * 7919) % 8192, yaw: i * 0.05 }; stepMove(a, c, body, DT); stepMove(b, c, body, DT); } assert.deepEqual(a, b); });
test('aiming a step or two short of the corner slides you to it and leans you out; further in, you stay put', () => {
  const c = props.find((p) => p.k === 'box'), street = Math.sign(TILES.find((t) => t.kind === 'hq' && Math.hypot(t.faceX - c.x, t.shopZ - c.z) < 40).shopZ - c.z), yaw = street > 0 ? Math.PI : 0, right = street > 0 ? 1 : -1;
  for (const [b, sd] of [[BTN.RIGHT, 1], [BTN.LEFT, -1]]) { // walk a little that way, stop about 1.3 m from the end, then aim
    const end = c.x + right * sd * c.w / 2, s = newMove(end - right * sd * 1.7, c.z + street * (c.d / 2 + 0.7)); tap(s, 0, yaw); run(s, 0, yaw, 20); assert.equal(s.cov, 1); run(s, b, yaw, 5); run(s, 0, yaw, 5); assert.equal(s.sd, sd); assert.ok(!s.cs);
    run(s, BTN.AIM, yaw, 40); assert.equal(s.pk, 1); assert.ok((s.x - end) * right * sd > 0.1, 'past the corner'); run(s, 0, yaw, 20); assert.ok((s.x - end) * right * sd < -0.05 && s.cov === 1, 'and back behind it');
    const m = newMove(c.x, s.z); tap(m, 0, yaw); run(m, 0, yaw, 20); m.sd = sd; const x = m.x; run(m, BTN.AIM, yaw, 30); assert.ok(Math.abs(m.x - x) < 0.05 && !m.pk); }
});
