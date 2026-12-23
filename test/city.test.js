import test from 'node:test';
import assert from 'node:assert/strict';
import { TILES, ROOM, FH, MAP, SW, boxes, cars, route, collide, los2D, tileAt, roomOf, roomSpot, spot, castBoxes, castCover, cast3D, groundAt } from '../shared/city.js';
const LANES = [{ ox: 9.5, oz: 7 }, { ox: -8.8, oz: -8.1 }, { ox: 2, oz: 7.6 }];
function walk(p, g, l, max = 12000) { const o = {}, lane = { ...l }; for (let i = 0; i < max; i++) { const d = route(p.x, p.z, g.x, g.z, lane, o); if (!d) return Math.hypot(p.x - g.x, p.z - g.z) < 1.6; p.x += d.x * 0.15; p.z += d.z * 0.15; collide(p, 0.36); } return false; }

test('a walker can get inside every business from every base, on any lane', () => {
  const stuck = [];
  for (const f of ['A', 'B', 'P']) for (const t of TILES) for (const lane of LANES) { const h = TILES.find((x) => x.fac === f), p = { x: h.capX, z: h.capZ }; if (!walk(p, { x: t.capX, z: t.capZ }, lane)) stuck.push(`${f} -> ${t.name} at ${p.x.toFixed(1)},${p.z.toFixed(1)}`); }
  assert.deepEqual(stuck, []);
});
test('and from the street to the safe room and back out again', () => {
  const stuck = [];
  for (const t of TILES) for (const lane of LANES) for (const [a, b] of [[{ x: t.outX, z: t.outZ }, spot(t, ...ROOM.DROP)], [spot(t, ...ROOM.DROP), { x: t.outX, z: t.outZ }], [spot(t, 7.8, -6.5), spot(t, 11, 6)]]) { const p = { ...a }; if (!walk(p, b, lane, 1500)) stuck.push(`${t.name} ${JSON.stringify(a)} -> ${p.x.toFixed(1)},${p.z.toFixed(1)}`); }
  assert.deepEqual(stuck, []);
});
test('districts: 39, linked both ways, all businesses connected to both gangs', () => {
  assert.equal(TILES.length, 39);
  for (const t of TILES) for (const n of t.near) assert.ok(TILES[n].near.includes(t.i));
  for (const f of ['A', 'B']) { const seen = new Set([TILES.find((t) => t.fac === f).i]); for (const i of seen) for (const n of TILES[i].near) seen.add(n); assert.equal(seen.size, 39); }
});
test('businesses are captured indoors, headquarters stand in the street, and every spot is clear', () => {
  for (const t of TILES) {
    assert.equal(roomOf(t.capX, t.capZ), t.kind === 'hq' ? null : t, t.name); assert.equal(tileAt(t.capX, t.capZ), t.i, t.name);
    for (const p of [{ x: t.capX, z: t.capZ }, { x: t.outX, z: t.outZ }, spot(t, ...ROOM.DROP), ...(t.posts || [])]) { const q = { x: p.x, z: p.z }; collide(q, 0.4); assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.01, `${t.name} ${JSON.stringify(p)}`); }
    for (let i = 0; i < 40; i++) { const p = roomSpot(t), q = { ...p }; collide(q, 0.36); assert.ok(roomOf(p.x, p.z) === t && Math.hypot(p.x - q.x, p.z - q.z) < 0.02); }
    const s = spot(t, 5, 3.9), o = spot(t, -3, 3.9); assert.ok(los2D(s.x, s.z, o.x, o.z), 'windows can be seen through'); const w = { x: s.x, z: s.z }; for (let i = 0; i < 80; i++) { w.x += t.side * 0.15; collide(w, 0.36); } assert.ok(roomOf(w.x, w.z), 'but not walked through');
    const up = cast3D({ y: 1.5, ...spot(t, 5.2, 0) }, { x: 0, y: 1, z: 0 }, 50); assert.ok(Math.abs(up.t - ((t.tall ? FH - 0.2 : ROOM.H) - 1.5)) < 0.01, 'there is a ceiling');
  }
});
test('the map ends in walls: nobody sees past the last street', () => {
  for (let a = -MAP; a <= MAP; a += 7) for (const [x, z, dx, dz] of [[a, MAP - 2, 0, 1], [a, 2 - MAP, 0, -1], [MAP - 2, a, 1, 0], [2 - MAP, a, -1, 0]]) assert.ok(castBoxes(x, z, dx, dz, 60, 20) < 2 + SW + 0.01);
  const p = { x: 900, z: -900 }; collide(p, 0.38); assert.ok(Math.abs(p.x) < MAP + SW && Math.abs(p.z) < MAP + SW);
});
test('nobody can shoot straight down the street into a spawn', () => {
  for (const t of TILES.filter((x) => x.kind === 'hq')) for (const e of [-1, 1]) { let open = 0, n = 0; for (let a = -7; a <= 7; a += 0.5) for (let q = -4; q <= 4; q += 1) { n++; if (cast3D({ x: t.outX + t.side * (5 + a), y: 1.0, z: t.shopZ + 40 * e }, norm({ x: t.capX + q - t.outX - t.side * (5 + a), y: 0, z: t.capZ - t.shopZ - 40 * e }), 38).t > 38) open++; } assert.ok(open / n < 0.5, `${t.name}: ${open}/${n} lines open`); }
});
const norm = (d) => { const l = Math.hypot(d.x, d.y, d.z); return { x: d.x / l, y: d.y / l, z: d.z / l }; };
test('cover is found on walls and cars, and low things can be stood on', () => {
  const c = cars[0], h = castCover(c.x - 3, c.z, 1, 0, 4); assert.ok(h && h.low && h.nx === -1 && Math.abs(h.t - 2.1) < 0.01);
  const sill = boxes.find((b) => b.low && b.h === 0.9); assert.equal(groundAt((sill.minX + sill.maxX) / 2, (sill.minZ + sill.maxZ) / 2, 0.7), 0.9); assert.equal(groundAt((sill.minX + sill.maxX) / 2, (sill.minZ + sill.maxZ) / 2, 0), 0);
});
