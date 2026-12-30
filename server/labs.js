// Drug facilities: one to a business, on its second floor. Bring supplies up, wait, carry the product down and sell it.
// Rivals can rob them, shots can wreck them, and the police close them.
import { LABS, LAB_SUP, DEAL_CUT, ITEMS } from '../shared/items.js';
import { FAC, BASE_R } from '../shared/config.js';
import { labSpot, roomOf, homeOf } from '../shared/city.js';
import { rec } from './progress.js';
import { mates } from './party.js';
import { count, put, takeOut, boom } from './items.js';

export const nearLab = (g, a) => { const rm = roomOf(a.x, a.z), t = rm && rm.tall && rm.kind === 'biz' && g.tiles[rm.i]; if (!t) return null; const p = labSpot(t); return Math.abs(a.y - p.y) < 1 && Math.hypot(a.x - p.x, a.z - p.z) < 2.6 ? t : null; };
export function clearLabs(g) { for (const t of g.tiles) t.lab = null; }
export function setUp(h, k) {
  const g = h.g, a = h.actor, L = Object.hasOwn(LABS, k) && LABS[k]; if (!L || !a || a.dead || a.car) return; const t = nearLab(g, a), no = (s) => h.say(s, 'warn');
  if (!t || t.lab) return; if (t.owner !== h.fac) return no('Your gang has to own the business first'); if (t.lockT > 0) return no('The police have this place shut');
  if (h.level < L.lvl) return no(`${L.name}: unlocks at level ${L.lvl}`); if (L.fx && !h.fx.has(L.fx)) return no(L.fx === 'cook' ? 'Only a Cook can set that up: a Chemist of level 10' : 'Only a Chemist can set that up'); if (h.cash < L.cost) return no(`Not enough money: that is $${L.cost}`);
  h.cash -= L.cost; h.dirty = true; t.lab = { k, sup: 0, out: 0, prog: 0, hp: 500, smell: 0, dbl: h.fx.has('double') ? 2 : 1, spd: 1 + h.st('lab') }; g.worldDirty = true; g.team(h.fac, ['fd', `${h.name} set up a ${L.name.toLowerCase()} over the ${t.name}`, 'good']); g.award(h, 40, 0, 'Facility set up'); g.saveSoon();
}
// E beside one: supplies in first, then whatever is ready out. True if there was something to do here
export function useLab(h) {
  const g = h.g, a = h.actor, t = nearLab(g, a), b = t && t.lab; if (!b) return false; const L = LABS[b.k]; g.worldDirty = true;
  if (h.fac === 'P') { t.lab = null; g.award(h, 120, 150 + b.out * Math.round(ITEMS[L.out].sell / 4), `${L.name} closed down`, true); if (t.owner) g.team(t.owner, ['fd', `Police closed the ${L.name.toLowerCase()} over the ${t.name}`, 'gone']); g.saveSoon(); return true; }
  const mine = t.owner === h.fac, sup = mine && a.crate; if (sup) { if (b.sup >= LAB_SUP) { h.say('There is no room for more supplies', 'warn'); return true; } h.setDown(false); b.sup++; g.award(h, 10, 0, 'Supplies delivered'); return true; }
  if (b.out < 1) { h.say(b.sup ? 'Nothing is ready yet' : 'It needs supplies. Any shop at your base sells them', 'warn'); return true; }
  const had = b.out, left = put(h.inv, L.out, had), n = had - left; if (!n) { h.say('Your pockets are full', 'warn'); return true; } b.out = left; h.dirty = true; h.say(`${ITEMS[L.out].name} x${n}. Sell it at your base`, 'good');
  if (!mine) { g.award(h, 40, 0, 'Facility robbed'); h.expose(); if (t.owner) g.team(t.owner, ['fd', `Somebody robbed the ${L.name.toLowerCase()} over the ${t.name}`, 'gone']); } return true;
}
// everything you carry that sells, at your own base. The gang takes its share and a party splits the rest; at the precinct it is a bounty
export function deal(h) {
  const g = h.g, a = h.actor, hq = g.hq[h.fac]; if (!a || a.dead || !hq || (Math.hypot(a.x - hq.capX, a.z - hq.capZ) > BASE_R && homeOf(a.x, a.z, a.y)?.i !== hq.i)) return;
  let v = 0; for (const s of [...h.inv]) { const I = ITEMS[s.i]; if (!I.sell) continue; v += I.sell * s.n; h.inv.splice(h.inv.indexOf(s), 1); } if (!v) { h.say('You have nothing to sell', 'warn'); return; } h.dirty = true;
  if (h.fac === 'P') { g.award(h, 30, Math.round(v / 2), 'Drugs handed in'); return; }
  const gang = Math.round(v * DEAL_CUT), P = mates(h).filter((m) => m === h || (m.actor && !m.actor.dead)), each = Math.floor((v - gang) / P.length); g.bank(h.fac, gang); rec(g, h).money += v; g.award(h, Math.min(80, 10 + (v >> 4)), v - gang - each * (P.length - 1), `Sold $${v}`); for (const m of P) if (m !== h) g.award(m, 10, each, `${h.name} sold $${v}`); h.events.push(['tm', gang]);
}
export function labHit(g, p, r, dmg, by) {
  for (const t of g.tiles) {
    const b = t.lab; if (!b) continue; const s = labSpot(t); if (Math.hypot(s.x - p.x, s.y + 1.1 - p.y, s.z - p.z) > r) continue; b.hp -= dmg; if (b.hp > 0) continue;
    const L = LABS[b.k]; t.lab = null; g.worldDirty = true; g.all(['fd', `The ${L.name.toLowerCase()} over the ${t.name} has been destroyed`, 'warn']); if (by?.human && by.fac !== t.owner) g.award(by.human, 60, 60, 'Facility destroyed', true); if (b.k === 'amph') boom(g, { x: s.x, y: s.y + 1, z: s.z }, by, 7, 1.2, 'Lab explosion'); g.saveSoon();
  }
}
const SMELL = { grow: 0.12, press: 0.25, amph: 0.3 };
export function labsTick(g) { // twice a second
  for (const t of g.biz) {
    const b = t.lab; if (!b) continue; const L = LABS[b.k]; if (t.lockT > 0) { t.lab = null; g.worldDirty = true; if (t.owner) g.team(t.owner, ['fd', `Police closed the ${L.name.toLowerCase()} over the ${t.name}`, 'gone']); continue; }
    if (!t.owner || b.sup < 1 || b.out >= L.cap) continue; b.prog += 0.5 / L.T * (b.spd || 1); b.smell += SMELL[b.k]; if (b.prog >= 1) { b.prog = 0; b.sup--; b.out = Math.min(L.cap, b.out + L.n * b.dbl); g.team(t.owner, ['fd', `${ITEMS[L.out].name} ready over the ${t.name}: ${b.out}`, 'good']); } g.worldDirty = true;
    if (b.smell >= 100) { b.smell = 0; t.heat = Math.max(t.heat, 14); g.team('P', ['fd', b.k === 'grow' ? `Somebody reported the smell from the ${t.name}` : `Somebody reported the noise from the ${t.name}`, 'warn']); g.team(t.owner, ['fd', `The neighbors called the police on the ${t.name}`, 'warn']); }
  }
}
