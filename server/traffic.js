// Ordinary people out driving. They turn up out of sight of every player, keep to the right-hand lane, slow for corners, stop for
// people and for whatever is in the road, and go on from one place to the next. They also keep an eye out for anybody after their car.
import { cars as PARKED, movers, aveX, stZ, NX, NZ, PX, PZ, TILES, los2D } from '../shared/city.js';
import { carSpeed } from '../shared/car.js';
import { rand, d2 } from './util.js';
import { plan, shut, MAX_TRAFFIC, LANE } from './drive.js';

const NEAR = 75, FAR = 190, GONE = 215, SLOTS = PARKED.filter((p) => p.kind === 'traffic').map((p) => p.i);
const roaming = (g) => [...g.cars.live.values()].filter((c) => c.trip && c.trip.roam);
// somewhere else to be. from: a place to get away from
export function onward(c, from = null) {
  for (let k = 0; k < 8; k++) {
    const t = TILES[(Math.random() * TILES.length) | 0], d = Math.hypot(t.faceX - c.x, t.shopZ - c.z); if (d < 130 || (from && k < 6 && Math.hypot(t.faceX - from.x, t.shopZ - from.z) < Math.hypot(c.x - from.x, c.z - from.z) + 40)) continue;
    const p = plan(c, t.faceX + t.side * 10, t.shopZ); if (p) return { ...p, gx: t.faceX + t.side * 10, gz: t.shopZ, k: 0, t: 0 };
  }
  return null;
}
// a stretch of road that suits: in its lane, clear, and where no player can see it
function place(g, P) {
  const p = P[(Math.random() * P.length) | 0], a = Math.random() * 6.283, r = rand(NEAR + 10, FAR), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, toward = (d) => (d < 0 ? 1 : -1); let q, way = 1, mine = Math.random() < 0.65; // most are on the player's own street, coming his way
  if (Math.random() < 0.5) { way = toward(z - p.z); const i = Math.round(((mine ? p.x : x) - aveX(0)) / PX), j = Math.floor((z - stZ(0)) / PZ); if (i < 0 || i > NX || j < 0 || j >= NZ || shut.has(`${i},${j}`)) return null; q = { x: aveX(i) - way * LANE, z: stZ(j) + rand(16, PZ - 16), yaw: way > 0 ? 0 : Math.PI }; }
  else { way = toward(x - p.x); const j = Math.round(((mine ? p.z : z) - stZ(0)) / PZ), i = Math.floor((x - aveX(0)) / PX); if (i < 0 || i >= NX || j < 0 || j > NZ) return null; q = { x: aveX(i) + rand(18, PX - 18), z: stZ(j) + way * LANE, yaw: way * Math.PI / 2 }; }
  if (P.some((h) => { const d = d2(h, q); return d < NEAR || (d < 160 && los2D(h.x, h.z, q.x, q.z, 1.5)); }) || movers.some((m) => d2(m, q) < 16) || PARKED.some((m) => !m.box.off && d2(m, q) < 7) || g.actors.some((m) => !m.dead && d2(m, q) < 5)) return null; return q;
}
export function trafficTick(g) { // twice a second
  const P = [...g.humans.values()].filter((h) => h.actor && !h.actor.dead).map((h) => h.actor), on = roaming(g);
  for (const c of on) if (!P.some((p) => d2(p, c) < GONE)) { const n = c.trip.by; c.trip = null; n.gone = true; for (const a of c.seats) if (a && !a.human) a.gone = true; g.cars.home(c); }
  if (!P.length || on.length >= Math.min(MAX_TRAFFIC, 5 + P.length * 2) || g.cars.live.size > 38) return; const i = SLOTS.find((k) => !g.cars.live.has(k)); if (i === undefined) return; let q = null; for (let k = 0; k < 6 && !q; k++) q = place(g, P); if (!q) return;
  const s = PARKED[i]; s.there = true; const c = g.cars.wake(i); s.there = false; if (!c) return; Object.assign(c, q); const T = onward(c); if (!T) { g.cars.home(c); return; }
  const n = g.spawnAI('C', { x: q.x, z: q.z }, null); g.cars.sit(n, c, 0); c.eng = 1; c.vx = Math.sin(q.yaw) * 7; c.vz = Math.cos(q.yaw) * 7; n.dest = { x: T.gx, z: T.gz };
  c.trip = { ...T, by: n, roam: true, wait: 0, stuck: 0, back: 0, tries: 0, shift: 0, block: 0, pass: null, look: rand(0, 0.2), fear: 0, flee: 0, cool: Math.random() < 0.32, hp: c.hp, react: rand(0.4, 1.4) };
}
// Is somebody after this car? Anyone with a gun near it, or walking up to a door; and shots, or being hit
function menace(g, n, c, v) {
  let worst = null, w = 0; for (const a of g.actors) {
    if (a.dead || a.car || a.fac === 'C' || a.downT > 0 || a.cap !== 'stand' || (a.fac === 'P' && !(a.human && a.ready > 0.5))) continue; const dx = a.x - c.x, dz = a.z - c.z, d = Math.hypot(dx, dz); if (d > 16) continue;
    const near = Math.max(0, 1 - d / 16), closing = -((a.vx || 0) * dx + (a.vz || 0) * dz) / (d || 1), aim = a.weapon && a.ready > 0.5 && Math.cos(a.yaw - Math.atan2(-dx, -dz)) > 0.94; let k = (aim ? 1.6 : 0) + (closing > 1 && d < 11 ? 0.9 : 0) + (d < 4 && Math.abs(v) < 5 ? 1 : 0) + (a.weapon ? 0.25 : 0); k *= 0.5 + near; if (k > w) { w = k; worst = a; }
  }
  return w > 0.85 ? worst : null;
}
// What the driver makes of it. Returns null to drive as usual, 'freeze' to sit there with the brakes on, or 'flee'
export function nerves(g, n, c, dt) {
  const T = c.trip, v = carSpeed(c); T.flee = Math.max(0, T.flee - dt); if ((T.look -= dt) <= 0) {
    T.look = 0.2; const shot = g.time - g.shotT < 1 && Math.hypot(g.shotX - c.x, g.shotZ - c.z) < 42, hit = c.hp < T.hp - 1; T.hp = c.hp; const a = menace(g, n, c, v); T.foe = a;
    if (hit || shot || a) { T.fear += hit ? 1 : 0.2; if (T.fear >= T.react) { const from = a || (shot || hit ? { x: g.shotX, z: g.shotZ } : c); if (T.flee <= 0) { const o = onward(c, from); if (o) { Object.assign(T, o); n.dest = { x: o.gx, z: o.gz }; } T.frozen = T.cool && a ? 4 : 0; T.cool = false; } T.flee = Math.max(T.flee, rand(5, 8)); } } else T.fear = Math.max(0, T.fear - 0.1);
  }
  if (T.frozen > 0) { T.frozen -= dt; return 'freeze'; } return T.flee > 0 ? 'flee' : null;
}
