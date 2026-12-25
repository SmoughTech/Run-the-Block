// A thief's other work: selling vehicles to the chop shop, and other people's pockets.
import { cars as PARKED } from '../shared/city.js';
import { WEAPONS } from '../shared/config.js';
import { MOVES } from '../shared/fight.js';
import { shapeOf, KIND } from '../shared/car.js';
import { CHOP, chopPrice } from '../shared/chop.js';
import { d2 } from './util.js';
const BY_HAND = new Set([...Object.values(MOVES).map((m) => m.name), ...Object.values(WEAPONS).filter((w) => w.melee).map((w) => w.name)]), BLAST = /grenade|bomb|charge|mine|bazooka|molotov|explosion/i;
// which classes a killing is the work of
export function tradeOf(k, a) { const w = a.hitWith || '', L = []; if (BY_HAND.has(w)) L.push('enforcer'); else if (w === 'Run over') L.push('driver'); else if (BLAST.test(w)) L.push('chemist'); else if (Math.hypot(k.x - a.x, k.z - a.z) > 35) L.push('marksman'); if (k.human?.squad.length) L.push('boss'); return L; }
// every few minutes the shop is after one kind, and pays double for it
export function wantTick(g) { if (g.time < (g.wantT || 0)) return; const K = Object.keys(CHOP).filter((k) => k !== g.want); g.want = K[Math.floor(Math.random() * K.length)]; g.wantT = g.time + 360; g.worldDirty = true; }
export function sellCar(h, B) {
  const g = h.g, a = h.actor, no = (s) => h.say(s, 'warn'); if (B.t.name !== 'CHOP SHOP') return;
  const c = a.car || [...g.cars.live.values()].filter((q) => d2(q, a) < 7).sort((p, q) => d2(p, a) - d2(q, a))[0]; if (!c) return no('Bring the vehicle to the shop'); if (c.blown || c.hp <= 0 || c.burn > 0) return no('They will not take that'); if (Math.hypot(c.vx, c.vz) > 1) return no('Stop first');
  const P = PARKED[c.i]; if ((P.kind === 'buy' && P.fac === h.fac) || (c.police && h.fac === 'P')) return no('That belongs to your own side'); if (c.seats.some((q) => q && q.fac !== a.fac)) return no('There is somebody in it'); if (!c.used && !c.hot && !c.eng) return no('Get it started first'); if (c.hold.length) return no('Empty the trunk first');
  const n = h.chop[c.mod] || 0, want = g.want === c.mod, v = chopPrice(c, n, h.st('sell'), want); h.chop[c.mod] = n + 1; const name = c.label || `a ${shapeOf(c).name.toLowerCase()}`;
  if (c.owner && g.humans.get(c.owner)) g.humans.get(c.owner).events.push(['fd', `${c.label} has been sold for parts`, 'gone']); else if (c.gang) g.team(c.gang, ['fd', `${c.label} has been sold for parts`, 'gone']);
  for (const q of [...c.seats]) if (q) g.cars.leave(q); c.used = 1; g.cars.home(c); h.cash += v; h.dirty = true; g.award(h, 40, 0, `Sold a ${shapeOf(c).name} for parts`); h.say(`The chop shop paid $${v} for ${name.replace(/^The /, 'the ')}`, 'good'); const o = g.tiles[B.t.i].owner; if (g.gang[o]) g.bank(o, Math.round(v * 0.25));
}
// from behind, on foot and unseen
export function pickPocket(h) {
  const g = h.g, a = h.actor; if (!h.fx.has('pocket') || a.cap !== 'stand' || g.time < (h.pickAt || 0)) return false; let m = null, r = 1.5; for (const q of g.actors) { if (q.fac === a.fac || q.dead || q.car || q.guard || Math.abs(q.y - a.y) > 1 || (q.pickedT || 0) > g.time) continue; const d = d2(q, a), dx = a.x - q.x, dz = a.z - q.z; if (d < r && (dx * Math.sin(q.yaw) + dz * Math.cos(q.yaw)) / (d || 1) < -0.2 && q.tgt !== a) { r = d; m = q; } }
  if (!m) return false; h.pickAt = g.time + 2; m.pickedT = g.time + 240; let v = Math.round(15 + Math.random() * 35); if (m.human) { v = Math.min(150, Math.floor(m.human.cash * 0.1)); m.human.cash -= v; m.human.dirty = true; if (v) tellLater(g, m.human, v); } h.cash += v; h.dirty = true; h.say(v ? `$${v} out of their pocket` : 'Nothing in there', v ? 'good' : 'dead'); if (v) g.award(h, 15, 0, 'Picked a pocket'); return true;
}
// they notice a little later
const tellLater = (g, h, v) => (g.later ||= []).push({ t: g.time + 6, f: () => h.say(`$${v} is missing from your pocket`, 'gone') });
export function laterTick(g) { wantTick(g); if (!g.later?.length) return; g.later = g.later.filter((q) => (q.t > g.time ? true : (q.f(), false))); }
