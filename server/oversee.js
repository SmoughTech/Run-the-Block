// The Lab: nobody is there but what somebody watching has put there, and nothing moves unless it is told to.
// Everything here is asked for by a page and checked here. It only answers while the lab is the game that is on.
import { WEAPONS } from '../shared/config.js';
import { ITEMS } from '../shared/items.js';
import { collide, groundAt } from '../shared/city.js';
import { HELM_HP } from '../shared/frontgame.js';
import { patchUp, kill, dropGun, fighting } from './actor.js';

const CROWD = 160, num = (v) => (Number.isFinite(v) ? v : 0), spot = (x, z) => { const p = { x: Math.max(-128, Math.min(128, num(x))), z: Math.max(-98, Math.min(98, num(z))), y: 0 }; collide(p, 0.5); return p; };
const GUNS = Object.keys(WEAPONS).filter((w) => !WEAPONS[w].no), CARS = ['jeep', 'lorry', 'track'];
export function roomReset(g) { g.room = { fight: false }; }
// who the AI shoots at here: whoever it was told to, or anybody on the other side once the two are let loose on each other
export function roomTarget(g, n, pick) { const t = n.atk; if (t && (t.dead || t.gone)) n.atk = null; return n.atk || (g.room.fight ? pick(g, n) : null); }
// told to pick something up: walk to it, and take it on getting there
export function roomThink(g, n) {
  if (!n.pick) return; const p = g.pickups.find((q) => q.id === n.pick); if (!p) { n.pick = 0; return; } n.dest = { x: p.x, z: p.z }; n.arrived = false;
  if (Math.hypot(p.x - n.x, p.z - n.z) > 1.5 || (n.cap !== 'stand' && n.cap !== 'hop')) return; n.pick = 0; n.dest = { x: n.x, z: n.z };
  if (WEAPONS[p.type]) { if (!n.rightOK) return; dropGun(g, n); g.takePickup(p); n.weapon = p.type; n.mag = WEAPONS[p.type].emag || WEAPONS[p.type].mag; n.reloadT = 0; } else g.takePickup(p);
}
const mine = (g, ids) => (Array.isArray(ids) ? ids.slice(0, 200).map((i) => g.byId.get(i)).filter((a) => a && !a.human) : []);
const stay = (n) => { n.atk = null; n.pick = 0; n.tgt = null; n.dest = { x: n.x, z: n.z }; n.arrived = false; };
export function oversee(g, h, m) {
  const say = (s) => h.say(s, 'warn');
  switch (m.a) {
    case 'eye': h.eyeP = m.on ? { x: num(m.x), z: num(m.z) } : null; break;
    case 'man': { // soldiers, in a block round where they were asked for
      const f = m.f === 'B' ? 'B' : 'A', w = GUNS.includes(m.w) && !WEAPONS[m.w].rocket ? m.w : null, n = Math.max(1, Math.min(20, m.n | 0)), side = Math.ceil(Math.sqrt(n));
      for (let i = 0; i < n; i++) { if (g.actors.length >= CROWD) { say(`The room is full at ${CROWD}`); break; } const p = spot(m.x + (i % side - (side - 1) / 2) * 1.6, m.z + (Math.floor(i / side) - (side - 1) / 2) * 1.6), a = g.spawnAI(f, p, w); a.helm = m.helm === 0 ? 0 : HELM_HP; a.yaw = num(m.yaw); a.order = { type: 'room', tile: g.hq[f], t: 0 }; a.dest = { x: p.x, z: p.z }; a.mag = w ? WEAPONS[w].emag || WEAPONS[w].mag : 0; }
      break; }
    case 'gun': if (GUNS.includes(m.w)) { const p = spot(m.x, m.z); g.addPickup(m.w, p.x, p.z, 0, -1, groundAt(p.x, p.z, 0)); } break;
    case 'item': if (Object.hasOwn(ITEMS, m.i)) { const p = spot(m.x, m.z); g.addPickup('i:' + m.i, p.x, p.z, 1, -1, groundAt(p.x, p.z, 0)); } break;
    case 'car': { if (!CARS.includes(m.k)) break; const c = g.cars.deliver(m.f === 'B' ? 'B' : 'A', m.k); if (typeof c === 'string' || !c) { say(c || 'No vehicle is free'); break; } const p = spot(m.x, m.z); c.x = p.x; c.z = p.z; c.yaw = num(m.yaw); break; }
    case 'move': { const L = mine(g, m.ids), side = Math.ceil(Math.sqrt(L.length)); L.forEach((n, i) => { stay(n); const p = spot(m.x + (i % side - (side - 1) / 2) * 1.5, m.z + (Math.floor(i / side) - (side - 1) / 2) * 1.5); n.dest = { x: p.x, z: p.z }; n.lane.hn = 0; }); break; }
    case 'hit': { const t = g.byId.get(m.id); if (!t || !fighting(t) && t.dead) break; for (const n of mine(g, m.ids)) if (n !== t) { n.pick = 0; n.atk = t; n.tgt = t; n.react = 0.2; n.scanT = 0; } break; }
    case 'take': { const L = mine(g, m.ids), P = g.pickups.filter((p) => Math.hypot(p.x - num(m.x), p.z - num(m.z)) < 4).sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z)); L.forEach((n, i) => { const p = P[Math.min(i, P.length - 1)]; if (p) { n.atk = null; n.tgt = null; n.pick = p.id; } }); if (!P.length) say('There is nothing there to pick up'); break; }
    case 'stop': for (const n of mine(g, m.ids)) stay(n); break;
    case 'del': for (const n of mine(g, m.ids)) n.gone = true; break;
    case 'kill': for (const n of mine(g, m.ids)) if (!n.dead) kill(g, n, { x: 0, y: 0, z: 1 }, 'struck down'); break;
    case 'heal': for (const n of mine(g, m.ids)) if (!n.dead) { patchUp(g, n); n.helm = HELM_HP; } break;
    case 'fight': g.room.fight = !!m.on; if (!m.on) for (const n of g.actors) if (!n.human) { n.tgt = null; } g.all(['fd', m.on ? 'The two sides are fighting' : 'Everybody holds fire', 'warn']); break;
    case 'clear': for (const a of g.actors) if (!a.human) a.gone = true; for (const p of [...g.pickups]) g.takePickup(p); for (const c of [...g.cars.live.values()]) if (!c.seats.some((a) => a && a.human)) { c.hold = []; g.cars.home(c); } break;
    case 'body': { // step into the room yourself, where the camera is
      const hq = g.hq[h.fac]; if (!h.fac || !hq) break; h.wait = 0; if (!h.actor || h.actor.dead) h.deploy(hq.i); const a = h.actor; if (!a || a.dead || a.car) break; const p = spot(m.x, m.z); a.x = p.x; a.z = p.z; a.y = groundAt(p.x, p.z, 0); a.vx = a.vz = 0; a.yaw = num(m.yaw); a.shield = 0; h.cash = Math.max(h.cash, 999); h.dirty = true; h.cmds.length = 0; h.conn.json({ t: 'go', id: a.id, yaw: a.yaw }); break; }
    case 'ghost': if (h.actor && !h.actor.dead) { h.release?.(); h.actor.gone = true; h.actor = null; h.fell = false; h.wait = 0; h.dirty = true; } break;
  }
}
