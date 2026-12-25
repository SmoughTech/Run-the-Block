// Fists, feet and grabs: what they do to people. The moves themselves are in shared/fight.js.
import { DT, BTN, WEAPONS, FAC } from '../shared/config.js';
import { MOVES, GRAB_WAIT, stepFight, newFight, knows, gapAt } from '../shared/fight.js';
import { collide, roomOf, los2D } from '../shared/city.js';
import { canHurt } from './combat.js';
import { damagePart, knockdown, kill, rock, dropGun, refreshCap } from './actor.js';
import { release } from './drag.js';
import { put } from './items.js';
import { d2, r2 } from './util.js';

const up = (m) => m.cap === 'stand' || m.cap === 'hop', wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// who is in front of him and close enough
function ahead(g, a, reach, standing) {
  const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw); let m = null, r = reach; for (const q of g.actors) { if (q.car || q.held > 0 || q.stomped > 0 || !canHurt(a, q) || (standing && !up(q)) || Math.abs(q.y - a.y) > 1) continue; const dx = q.x - a.x, dz = q.z - a.z, d = Math.hypot(dx, dz); if (d < r && (dx * fx + dz * fz > d * 0.55 || d < 0.5) && los2D(a.x, a.z, q.x, q.z, 0, 0, a.y + 1.4, q.y + 1.2)) { r = d; m = q; } } return m;
}
const angry = (g, a) => { a.human?.expose(); a.crimT = 60; a.shield = 0; };
// one blow. Fists do not cut or tear: they take the fight out of somebody, and enough of them kill
export function blow(g, a, m, k) {
  const M = MOVES[k], fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), dir = { x: fx, y: 0, z: fz }, flat = !up(m), part = flat ? 'chest' : M.part, vest = m.vest > 0 && (part === 'chest' || part === 'abdomen'); const H = a.human; let n = M.dmg * (H ? 1 + H.st('punch') : 1) * (m.human ? m.human.takes() : 1) * (flat ? 0.7 : 1); if (vest) { m.vest = Math.max(0, m.vest - n); n *= 0.5; }
  angry(g, a); g.onHit(a, m); m.hitWith = M.name; if (m.dead) return; m.shock += n; m.stun = Math.max(m.stun, m.human ? 0.12 : 0.35); if (part === 'head' && M.rock > 50) m.dazed = Math.max(m.dazed, m.human ? 0.8 : 2.5);
  g.near(m, ['fh', m.id, a.id, M.n, r2(fx), r2(fz)]); a.human?.events.push(['mk']); m.blood -= n; if (m.human) m.human.dirty = true;
  if (m.blood < 6) { m.how = 'beaten to death'; kill(g, m, dir, m.how); m.how = null; return; }
  if (M.push) { m.kx += fx * M.push; m.kz += fz * M.push; } if (M.down) knockdown(m, M.down, dir); else rock(g, m, M.rock * (H ? 1 + H.st('rock') : 1) * (vest ? 0.7 : 1), dir); refreshCap(m);
}
// every command: presses into moves, and moves into blows
export function fightStep(h, b, pressed) {
  const g = h.g, a = h.actor, f = (h.fight ||= newFight()), bare = !a.weapon, can = (up(a) && a.cap === 'stand') && !a.car && !a.crate && !a.drag && !a.busy && !h.job && !(a.stomp > 0) && !(a.held > 0) && a.roll <= 0 && !(a.mt > 0) && !(a.stun > 0.3); a.fists = bare && !a.crate;
  const c = !can ? '' : (pressed & BTN.KICK) || (bare && pressed & BTN.AIM) ? 'K' : bare && pressed & BTN.FIRE && (a.leftOK || a.rightOK) ? 'P' : '', was = f.t, k = stepFight(f, DT, c, { can: can || !!f.k && up(a) && !(a.held > 0), sprint: !!(b & BTN.SPRINT && b & BTN.FWD) && a.speed > 5.2, crouch: !!a.crouch, list: h.profile.mv });
  if (!up(a)) { f.k = null; f.q = f.seq = ''; } a.act = f.k; if (k) { f.done = false; a.cov = a.pk = 0; angry(g, a); g.near(a, ['fm', a.id, MOVES[k].n]); const m = k === 'fly' ? null : ahead(g, a, MOVES[k].reach + 1.1, false); if (m) { const d = d2(a, m), gap = Math.min(1.3, d - 0.85); if (gap > 0) { const v = gap / (DT * 3.33); a.kx += (m.x - a.x) / d * v; a.kz += (m.z - a.z) / d * v; } } } // a step in to reach them
  else if (f.k === 'fly') { if (!f.done && f.t > 0.16 && f.t < 0.56) { const m = ahead(g, a, 1.55, false); if (m) { f.done = true; a.vx *= 0.15; a.vz *= 0.15; blow(g, a, m, 'fly'); } } } // it lands when he gets there
  else if (f.k && !f.done && was < MOVES[f.k].hit && f.t >= MOVES[f.k].hit) { f.done = true; const m = ahead(g, a, MOVES[f.k].reach, false); if (m) blow(g, a, m, f.k); }
}
// taking hold of somebody. Which move it is depends on where they are and which way he is moving
export function grapple(h, b) {
  const g = h.g, a = h.actor, L = h.profile.mv; if (!a || a.dead || a.cap !== 'stand' || a.car || a.crate || a.drag || a.held > 0 || a.roll > 0 || a.mt > 0 || a.busy) return null; const m = ahead(g, a, 1.75, true); if (!m) return null; if (!['disarm', 'toss', 'arm', 'neck'].some((k) => knows(L, k))) return 'Learn to grab people at a dojo'; if (a.weapon) return 'Put your gun away first, with 4'; if (!a.leftOK || !a.rightOK) return 'You need both arms for that';
  if (g.time < (h.grabT || 0)) return 'Catch your breath first'; const at = Math.atan2(m.x - a.x, m.z - a.z), behind = Math.cos(wrap(m.yaw - at)) > 0.45, side = b & (BTN.LEFT | BTN.RIGHT), want = behind ? ['neck', 'toss'] : side ? ['disarm', 'toss', 'arm'] : b & BTN.BACK ? ['toss', 'arm'] : ['arm', 'toss', 'disarm'], k = want.find((q) => knows(L, q) && (q !== 'disarm' || m.weapon) && (q !== 'arm' || m.rightOK)); if (!k) return behind ? 'You do not know anything to do from behind' : 'You do not know a grab for that';
  if (m.human && (m.t < (m.noKnock || 0) || m.human.fx.has('counter'))) { h.grabT = g.time + 1; return 'They slip out of it'; }
  h.grabT = g.time + (h.fx.has('grip') ? 3 : GRAB_WAIT); angry(g, a); g.onHit(a, m); if (m.drag) release(m); a.cov = a.pk = m.cov = m.pk = 0; m.mt = 0; m.roll = Math.min(0, m.roll || 0); m.busy = false; const T = MOVES[k].T; Object.assign(a, { held: T, vx: 0, vz: 0, kx: 0, kz: 0, hold: { m, k, t: 0, h: at, x: a.x, z: a.z, hit: false, down: false } }); m.held = T; m.vx = m.vz = m.kx = m.kz = 0; if (!m.human) m.yaw = k === 'neck' ? at : at + Math.PI; (h.fight ||= newFight()).k = null; g.near(a, ['fg', a.id, m.id, MOVES[k].n, r2(at)]); return null;
}
const free = (a) => { const H = a.hold; a.held = 0; a.hold = null; if (H && H.m.held > 0) H.m.held = 0; };
export function fightTick(g) {
  for (const a of g.actors) {
    const H = a.hold; if (!H) { if (a.held > 0) a.held = Math.max(0, a.held - DT); continue; } const { m, k } = H, M = MOVES[k], thrown = H.down; H.t += DT; a.held = Math.max(0, a.held - DT);
    if (a.dead || !up(a) || a.car || m.gone || (!thrown && !m.dead && !up(m)) || (m.dead && !H.hit)) { free(a); continue; } a.x = H.x; a.z = H.z; a.vx = a.vz = 0; if (m.dead) { if (H.t >= M.T) free(a); continue; }
    const s = Math.sin(H.h), c = Math.cos(H.h), dir = { x: s, y: 0, z: c }; if (!thrown) { const d = gapAt(k, H.t); m.x = H.x + s * d; m.z = H.z + c * d; m.vx = m.vz = m.speed = 0; m.kx = m.kz = 0; m.held = Math.max(DT, M.T - H.t); if (!m.human) m.yaw = k === 'neck' ? H.h : H.h + Math.PI; }
    if (!H.hit && H.t >= M.hit) { H.hit = true; m.hitWith = M.name; m.lastHitBy = a; m.lastHitT = g.time;
      if (k === 'neck') { a.human?.events.push(['mk']); g.near(m, ['fh', m.id, a.id, M.n, r2(s), r2(c)]); m.how = 'broken neck'; kill(g, m, dir, m.how); m.how = null; m.held = 0; continue; }
      if (k === 'disarm') { const w = m.weapon, n = w ? (m.human ? m.human.owned[w]?.mag ?? 0 : Math.max(1, m.mag || 0)) : 0, h = a.human; if (w && h && h.level >= WEAPONS[w].lvl) { if (m.human) m.human.lostGun(w); m.weapon = null; m.reloadT = 0; if (h.owned[w]) { if (WEAPONS[w].ammo) put(h.inv, WEAPONS[w].ammo, n); } else h.arm(w, { mag: Math.min(n, h.mag(w)), res: 0 }); h.equip(w, true); h.say(`You took their ${WEAPONS[w].name}`, 'good'); } else dropGun(g, m); m.stun = Math.max(m.stun, 0.8); }
      if (k === 'arm') { const p = m.parts.armRL; damagePart(g, m, 'armRL', Math.max(1, p.hp - p.max * 0.3), dir); m.leftOK && refreshCap(m); if (m.weapon) dropGun(g, m); }
      if (!m.dead) { m.blood -= M.dmg * (m.human ? m.human.takes() : 1); if (m.human) m.human.dirty = true; } g.near(m, ['fh', m.id, a.id, M.n, r2(s), r2(c)]); a.human?.events.push(['mk']); }
    if (M.down && !H.down && H.t >= (M.land || M.hit)) { H.down = true; m.held = 0; const q = { x: m.x, z: m.z, y: m.y }; collide(q, 0.36); if (los2D(H.x, H.z, q.x, q.z, 0, 0, m.y + 1.4, m.y + 1.2)) { m.x = q.x; m.z = q.z; } else { m.x = H.x; m.z = H.z; } if (m.blood < 6) { m.how = 'beaten to death'; kill(g, m, dir, m.how); m.how = null; } else { m.noKnock = 0; knockdown(m, m.human ? M.down * 1.5 : M.down, dir); m.floorDir = -1; } }
    if (H.t >= M.T) free(a);
  }
}
// ---- the dojo teaches anybody who can pay, and is cheaper for the side that holds it
export const dojoOf = (a) => { const t = a && !a.dead && !a.car && a.y < 2 ? roomOf(a.x, a.z) : null; return t && t.dojo ? t : null; };
export const lesson = (t, fac, k) => Math.round(MOVES[k].price * (t.owner === fac ? 0.75 : 1));
export function learn(h, k) {
  const t = dojoOf(h.actor); if (!t || !Object.hasOwn(MOVES, k) || knows(h.profile.mv, k)) return; const M = MOVES[k], cost = lesson(h.g.tiles[t.i], h.fac, k); if (h.level < M.lvl) { h.say(`${M.name}: unlocks at level ${M.lvl}`, 'warn'); return; } if (h.cash < cost) { h.say(`Not enough money: that is $${cost}`, 'warn'); return; }
  h.cash -= cost; (h.profile.mv ||= []).push(k); h.g.store?.touch(); h.dirty = true; h.say(`You learned the ${M.name.toLowerCase()}. It is yours for good`, 'good');
}
export { FAC };
