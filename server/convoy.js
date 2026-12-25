// What a gang's AI crew does with vehicles: buys one out of the gang's money when there is a use for it, sends a crew
// out in it, and fetches the takings home by the vanload. Anybody in the gang can use one of these, and any thief can take it.
import { MODELS, shapeOf, ownLabel, KIND } from '../shared/car.js';
import { FAC } from '../shared/config.js';
import { bigs, load } from './trunk.js';
import { d2 } from './util.js';
import { setOrder } from './ai.js';
import { fit } from './actor.js';
import { yardOf } from './drive.js';
export const RESERVE = 300, RIDE = 130, MUSTER = 75; // what it keeps back for guns; how far off a job is worth driving to; how near home a man is to be called to the garage
export const fleet = (g, f) => [...g.cars.live.values()].filter((c) => c.gang === f && c.hp > 0);
const idle = (g, c) => !c.trip && !c.seats.some(Boolean) && !g.cars.claims.has(c.i);
const atHome = (f, c) => yardOf(c)?.fac === f;
// one that is standing at home, or a new one. Null if it cannot be had
function vehicle(g, f, mod) {
  const F = fleet(g, f), old = F.find((c) => c.mod === mod && idle(g, c) && !c.hold.length && atHome(f, c) && c.hp > shapeOf(c).hp * 0.4 && c.ty.every((t) => !t)); if (old) return old;
  if (F.some((c) => c.mod === mod) || g.gang[f].money < MODELS[mod].price + RESERVE) return null;
  const c = g.cars.deliver(f, mod); if (typeof c === 'string') return null; c.gang = f; g.gang[f].money -= MODELS[mod].price; g.worldDirty = true; g.cars.name(c, ownLabel('The ' + FAC[f].name[0] + FAC[f].name.slice(1).toLowerCase(), mod)); g.team(f, ['fd', `The crew bought a ${mod === 'muscle' ? 'muscle car' : KIND[mod].toLowerCase()}`, f]); return c;
}
function crewUp(g, c, L) { L.sort((a, b) => d2(a, c) - d2(b, c)).forEach((n, i) => { g.cars.claims.get(n.board?.i) === n && g.cars.claims.delete(n.board.i); n.board = { i: c.i, t: 0, lift: i > 0 }; n.holdT = 0; }); g.cars.claims.set(c.i, L[0]); }
// a job across town: load up and go. Returns whether they are on their way
export function driveOut(g, f, free, target, size) {
  const hq = g.hq[f]; if (Math.hypot(target.capX - hq.capX, target.capZ - hq.capZ) < RIDE) return false;
  const near = free.filter((n) => d2(n, hq.yard ||= { x: hq.outX, z: hq.outZ }) < MUSTER && !n.board && !n.car && !n.tgt); if (near.length < 2) return false;
  const many = near.length >= 5 && size >= 3, c = vehicle(g, f, many ? 'truck' : 'muscle') || vehicle(g, f, many ? 'muscle' : 'truck'); if (!c) return false;
  const L = near.sort((a, b) => d2(a, c) - d2(b, c)).slice(0, Math.min(shapeOf(c).SEATS.length, Math.max(size, 3))); for (const n of L) { free.splice(free.indexOf(n), 1); setOrder(n, 'capture', target); } crewUp(g, c, L); return true;
}
const waiting = (g, f) => g.pickups.filter((p) => p.type === 'cash' && p.tile >= 0 && g.tiles[p.tile].owner === f && g.tiles[p.tile].lockT <= 0 && !g.tiles[p.tile].contested);
// three bags or more out there: two men and the van
export function vanOut(g, f, free) {
  const hq = g.hq[f], B = waiting(g, f).filter((p) => Math.hypot(p.x - hq.capX, p.z - hq.capZ) > RIDE); if (B.length < 3 || g.actors.some((n) => n.fac === f && n.van)) return false;
  const near = free.filter((n) => d2(n, { x: hq.outX, z: hq.outZ }) < MUSTER && !n.board && !n.car && !n.tgt); if (near.length < 2) return false; const c = vehicle(g, f, 'van'); if (!c) return false;
  const L = near.sort((a, b) => d2(a, c) - d2(b, c)).slice(0, 2), t = g.tiles[B.sort((a, b) => d2(a, hq) - d2(b, hq))[0].tile]; for (const n of L) { free.splice(free.indexOf(n), 1); setOrder(n, 'collect', t); n.van = c; } crewUp(g, c, L); return true;
}
const mine = (g, n) => { const c = n.van; if (c && c.hp > 0 && g.cars.live.get(c.i) === c && !(c.seats[0] && c.seats[0].fac !== n.fac) && d2(n, c) < 130) return c; n.van = null; return null; };
export const vanOf = (g, n) => (n.van ? mine(g, n) : null);
// where the van's back doors are, for a man standing with a bag
const doors = (c) => { const b = c.hl + 0.75; return { x: c.x - Math.sin(c.yaw) * b, z: c.z - Math.cos(c.yaw) * b }; };
// what is next for a man who works the van
export function vanNext(g, n) {
  const c = vanOf(g, n), hq = g.hq[n.fac]; if (!c) { setOrder(n, n.bag ? 'deliver' : 'patrol', hq); return; }
  if (n.bag) { setOrder(n, 'stow', n.order.tile); n.dest = doors(c); return; }
  const pals = g.actors.filter((m) => m !== n && m.van === c && !m.dead), room = bigs(c) + pals.filter((m) => m.bag).length < 4, next = room && waiting(g, n.fac).filter((p) => !pals.some((m) => m.order.type === 'collect' && m.order.tile.i === p.tile && g.pickups.filter((q) => q.type === 'cash' && q.tile === p.tile).length < 2) && Math.hypot(p.x - c.x, p.z - c.z) < 330).sort((a, b) => d2(a, c) - d2(b, c))[0];
  const busy = pals.find((m) => m.bag || m.order.type === 'stow' || (m.order.type === 'collect' && !next && g.pickups.some((q) => q.type === 'cash' && q.tile === m.order.tile.i))); if (next && !busy) for (const m of [n, ...pals]) setOrder(m, 'collect', g.tiles[next.tile]); else if (busy) { setOrder(n, 'collect', busy.order.tile); n.dest = doors(c); n.wait = 1; } else for (const m of [n, ...pals]) setOrder(m, 'deliver', hq);
}
export function stow(g, n) { const c = vanOf(g, n); if (c && n.bag) { const v = n.bag; if (load(g, c, 'cash', v)) n.bag = n.bags = 0; else n.van = null; } vanNext(g, n); }
// twice a second: whatever is in the back of a gang's own vehicle when one of theirs brings it home goes in the safe
export function fleetTick(g, s) {
  for (const f of ['A', 'B']) for (const c of fleet(g, f)) {
    if (idle(g, c)) { c.lone = (c.lone || 0) + s; if (c.lone > 45 && !c.used) g.cars.home(c); } else c.lone = 0; // nobody came for it
    const D = c.seats[0] || c.last; if (!c.hold.some((q) => q.type === 'cash') || !atHome(f, c) || Math.hypot(c.vx, c.vz) > 1.5 || !D || D.fac !== f || D.human) continue;
    const v = c.hold.reduce((m, q) => m + (q.type === 'cash' ? q.v : 0), 0); c.hold = c.hold.filter((q) => q.type !== 'cash'); g.cars.told(c); g.bank(f, v); g.team(f, ['fd', `The van brought home $${v}`, f]);
    for (const n of g.actors) if (n.van === c) { n.van = null; if (fit(n)) setOrder(n, 'patrol', g.hq[f]); }
  }
}

