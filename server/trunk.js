// Trunks and throwing things: the lid, what lies under it, and whatever is on its way through the air.
import { DT, clamp, WEAPONS } from '../shared/config.js';
import { SLOTS } from '../shared/items.js';
import { cars as PARKED, groundAt, land } from '../shared/city.js';
import { shapeOf, isBig, overTrunk, trunkSpot } from '../shared/car.js';
import { GRAV, toss } from '../shared/items.js';
import { CRATES } from '../shared/frontgame.js';
const boxOf = (a) => 'i:' + CRATES[a.crate].item;
const r2 = (v) => Math.round(v * 100) / 100;
export const trunkEvent = (g, c) => ['tb', c.i, c.open ? 1 : 0, c.hold.map((q) => [g.codeOf(q.type), q.v])];
const tell = (g, c) => { c.idle = 0; g.all(trunkEvent(g, c)); };
export const bigs = (c) => c.hold.filter((q) => isBig(q.type)).length;
export const roomFor = (c, type) => (isBig(type) ? bigs(c) < shapeOf(c).big : c.hold.length - bigs(c) < shapeOf(c).small);
export function lid(g, c, on) { if (c.open === on) return; c.open = on; tell(g, c); }
export function load(g, c, type, v) { if (!roomFor(c, type)) return false; c.hold.push({ type, v }); tell(g, c); return true; }
// everything in it ends up in the street
export function spill(g, c, hard = 0) { for (const q of c.hold) { const a = Math.random() * 6.283, s = hard ? 2 + Math.random() * 5 : 0, x = c.x + Math.sin(a) * 1.4, z = c.z + Math.cos(a) * 1.4; if (hard) throwPickup(g, q.type, q.v, { x: c.x, y: 1.9, z: c.z }, { x: Math.sin(a) * s, y: 3 + Math.random() * 3, z: Math.cos(a) * s }); else g.addPickup(q.type, x, z, q.v); } c.hold = []; c.open = false; }
// the trunk this player can reach into right now
function reach(h) { const g = h.g, a = h.actor; if (!a || a.dead || a.car || a.cap !== 'stand' || a.drag || a.mt > 0 || a.roll > 0 || g.time - (h.lidAt ?? -9) < 0.12) return null; const c = g.cars.trunk(a); if (c) h.lidAt = g.time; return c; }
// lift the lid, take one thing out, or shut it again
export function useTrunk(h, n, code) {
  const g = h.g, a = h.actor, c = reach(h); if (!c) return;
  if (!c.open) { lid(g, c, true); return; } const q = c.hold[n]; if (!q) { if (n < 0) lid(g, c, false); return; } if (g.codeOf(q.type) !== code) return; if (a.crate) { h.say('Put the box down first', 'warn'); return; }
  const W = WEAPONS[q.type], old = W && !h.owned[q.type] && Object.keys(h.owned).find((w) => WEAPONS[w].slot === W.slot); h.collect({ ...q, tile: -1, x: a.x, z: a.z, y: a.y, from: c, item: q });
  if (old && h.owned[q.type]) { const p = g.pickups.at(-1); if (p?.type === old && load(g, c, old, p.v)) g.takePickup(p); } // the gun it replaces goes where it came from
}
// put one thing in by hand: k is gun, bag, box or item
export function stash(h, k, id, slot) {
  const g = h.g, a = h.actor, c = reach(h); if (!c || !c.open) return; if (!(a.leftOK || a.rightOK)) return; const full = (type) => { if (roomFor(c, type)) return false; h.say(isBig(type) ? 'No room for another bag or box' : 'No room for more guns or items', 'warn'); return true; };
  if (k === 'box') { if (!a.crate || full(boxOf(a))) return; load(g, c, boxOf(a), 1); h.setDown(false); } else if (k === 'bag') { if (!a.bag || full('cash')) return; load(g, c, 'cash', oneBag(h)); }
  else if (k === 'gun') { if (typeof id !== 'string' || !Object.hasOwn(h.owned, id) || full(id)) return; load(g, c, id, giveGun(h, id)); }
  else if (k === 'item') { const s = h.inv[slot]; if (!s || s.i !== id || full('i:' + id)) return; if (id === 'pack' && h.inv.length > SLOTS + 1) { h.say('Empty some pockets first', 'warn'); return; } h.inv.splice(slot, 1); if (id === 'shield') a.riot = false; load(g, c, 'i:' + id, s.n); h.dirty = true; }
}
// one of the bags on his back, and what is in it
function oneBag(h) { const a = h.actor, n = a.bags || 1, v = Math.round(a.bag / n); a.bag -= v; a.bags = n - 1; if (!a.bags) a.bag = 0; h.dirty = true; return v; }
// lets go of a gun and draws the other one, if it was in his hands. Returns what a pickup of it is worth
function giveGun(h, w) { const a = h.actor, v = (h.owned[w]?.mag || 0) + 1; h.lostGun(w); if (h.drawn === w) h.drawn = null; if (a.weapon === w) { a.weapon = null; a.reloadT = 0; const next = Object.keys(h.owned)[0]; if (next) h.equip(next); } return v; }
export function removeFrom(g, p) { const i = p.from.hold.indexOf(p.item); if (i >= 0) { p.from.hold.splice(i, 1); tell(g, p.from); } }
// ---- throwing ----
export function throwPickup(g, type, v, o, vel) { const p = { id: ++g.pid, type, x: r2(o.x), y: r2(o.y), z: r2(o.z), vx: r2(vel.x), vy: r2(vel.y), vz: r2(vel.z), t: g.time, v, tile: -1, air: 6 }; g.pickups.push(p); g.all(g.pickupEvent(p)); return p; }
// thrown the way he looks. Near an open trunk he aims for the middle of it
export function hurl(a, type, v, speed) {
  const g = a.human.g, o = { x: a.x, y: a.y + (a.crouch || a.cov === 2 ? 0.95 : 1.35), z: a.z }, e = clamp(a.pitch + 0.3, -1, 1.2), c = Math.cos(e), vel = { x: Math.sin(a.yaw) * c * speed, y: Math.sin(e) * speed, z: Math.cos(a.yaw) * c * speed }; let best = 0.4;
  for (const k of g.cars.live.values()) {
    if (!k.open || !roomFor(k, type) || Math.abs(k.ro) > 0.5 || a.y > 4) continue; const t = trunkSpot(k), dx = t.x - o.x, dz = t.z - o.z, d = Math.hypot(dx, dz); if (d > 7) continue; let off = Math.abs(Math.atan2(dx, dz) - a.yaw) % 6.2832; if (off > Math.PI) off = 6.2832 - off;
    if (off < best + (d < 1.8 ? 0.35 : 0)) { best = Math.min(best, off); const s = clamp(d / 6, 0.34, 0.95); vel.x = dx / s; vel.z = dz / s; vel.y = (t.y - o.y + 0.5 * GRAV * s * s) / s; }
  }
  throwPickup(g, type, v, o, vel); g.near(a, ['sw', a.id]);
}
export function tossTick(g) {
  for (const p of [...g.pickups]) {
    if (!p.air) continue; const c = [...g.cars.live.values()].find((k) => k.open && k.hp > 0 && overTrunk(k, p)); if (c && load(g, c, p.type, p.v)) { g.takePickup(p); continue; }
    toss(p, DT, PARKED); if (p.still || (p.air -= DT) <= 0) { p.air = 0; p.vx = p.vy = p.vz = 0; p.y = p.y < 0.35 && !land.on ? 0 : land.on ? r2(groundAt(p.x, p.z, p.y)) : r2(p.y - 0.05); p.x = r2(p.x); p.z = r2(p.z); p.t = g.time; g.all(['pm', p.id, p.x, p.y, p.z]); }
  }
}
// ---- the two keys ----
export function tossKey(h, what, slot, id, drop) {
  const g = h.g, a = h.actor; if (!a || a.dead || a.car || !(a.cap === 'stand' || a.cap === 'hop') || a.roll > 0 || a.mt > 0 || a.stomp > 0 || !(a.leftOK || a.rightOK) || g.time - (h.tossAt ?? -9) < 0.3) return; h.tossAt = g.time;
  if (what === 'bag') { if (!a.bag) { h.say('You are not carrying a bag', 'warn'); return; } hurl(a, 'cash', oneBag(h), 6.5); return; }
  if (a.crate) { const box = boxOf(a); h.setDown(false); hurl(a, box, 1, 5); return; }
  if (a.weapon) { const w = a.weapon; hurl(a, w, giveGun(h, w), 7.5); return; }
  if (h.inv[slot] && h.inv[slot].i === id) drop(h, slot);
}
