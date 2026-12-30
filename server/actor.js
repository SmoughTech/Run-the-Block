// A person: player, gang member, officer or bystander. Same body, same wounds.
import { PARTS, PART_NAMES, partIdx, WEAPONS, FAC, DT, clamp } from '../shared/config.js';
import { F } from '../shared/protocol.js';
import { newLane, collide, groundAt, land } from '../shared/city.js';
import { newMove, ROLL_T } from '../shared/move.js';
import { dressed } from './progress.js';
import { rand, pick, r2, r3 } from './util.js';
import { WAR, BLADE } from '../shared/mode.js';

const freshParts = () => Object.fromEntries(PART_NAMES.map((n) => [n, { name: n, hp: PARTS[n].hp, max: PARTS[n].hp, state: 0 }])); // 0 ok, 1 broken, 2 gone
export function makeActor(g, fac, pos, weapon, human = null) {
  const a = {
    ...newMove(pos.x, pos.z), id: g.nextId(), fac, human, yaw: rand(0, 6.28), pitch: 0, speed: 0, md: 0, car: null, seat: -1, bag: 0, guard: null, ph: rand(0, 6), t: rand(0, 10), cap: 'stand', crouch: false,
    seed: (Math.random() * 1e6) | 0, parts: freshParts(), blood: 100, bleed: 0, internal: 0, w: { lungs: 0 }, emit: [], pelvisBroken: false, dazed: 0, stun: 0, shock: 0, downT: 0, onFloor: false, floorMode: null, floorDir: 1, riseT: 0, riseDur: 1, decT: 0,
    dead: false, deadT: 0, gone: false, weapon: null, ready: 0, reloadT: 0, reloadK: -1, vest: 0, helm: 0, crate: 0, ride: null, shield: 0, busy: false, drag: null, dragger: null, hd: 0, stomp: 0, stomped: 0, victim: null, loaded: false, leftOK: true, rightOK: true, kx: 0, kz: 0, hist: [],
    hotT: 0, crimT: 0, wantedT: 0, shotFac: null, lastHitBy: null, lastHitT: -99, assists: new Map(), tgt: null, copHitT: 0,
    // AI only
    boss: null, order: null, dest: { x: pos.x, z: pos.z }, arrived: false, holdT: 0, waitT: 0, lane: newLane(), scanT: rand(0, 0.4), react: 0, seenT: 99, lastPos: null, strafe: 0, strafeT: 0, fireT: 0.4, burst: 1, mag: 0,
    hatesCops: fac !== 'P' && Math.random() < 0.22, grit: fac === 'P' ? rand(0.5, 1) : fac === 'C' ? 0 : rand(0.15, 0.95), speedK: rand(0.85, 1.12), panic: false, cowerT: 0, calmT: 0, fleeTo: null, stuckT: 0, dodgeT: 0, dodge: 1,
    // players only: who has crossed them, for the crew that follows them
    threats: new Map(), marks: new Map(),
  };
  if (weapon) { a.weapon = weapon; a.mag = WEAPONS[weapon].emag; }
  return a;
}
const okLimb = (a, l) => a.parts[l + 'U'].state === 0 && a.parts[l + 'L'].state === 0;
export function bodyState(a) {
  const noLegs = a.w.spine || a.pelvisBroken, legs = noLegs ? 0 : (okLimb(a, 'legL') ? 1 : 0) + (okLimb(a, 'legR') ? 1 : 0), arms = (a.leftOK ? 1 : 0) + (a.rightOK ? 1 : 0);
  return { legs, arms, canStand: legs > 0 && a.w.lungs === 0 && a.blood >= 40 };
}
export function refreshCap(a) {
  a.leftOK = okLimb(a, 'armL'); a.rightOK = okLimb(a, 'armR');
  if (a.dead) return (a.cap = 'dead'); if (a.blood < 15) return (a.cap = 'out');
  const b = bodyState(a);
  if (!b.canStand) return (a.cap = b.arms < 1 ? 'helpless' : (a.floorMode === 'fire' && a.weapon && (a.rightOK || a.human)) ? 'groundfire' : 'crawl');
  if (a.downT > 0) return (a.cap = 'floored');
  if (a.onFloor) return (a.cap = (a.floorMode === 'fire' && a.weapon) ? 'groundfire' : a.riseT > 0 ? 'rising' : 'floored');
  return (a.cap = b.legs === 1 ? 'hop' : (a.fac === 'C' && a.cowerT > 0) ? 'kneel' : 'stand');
}
export const fighting = (m) => !m.dead && (!!m.weapon || (!!m.fists && (m.cap === 'stand' || m.cap === 'hop'))) && m.cap !== 'out'; // a player with bare hands is still in it, for as long as he is on his feet
export const fit = (m) => fighting(m) && (m.cap === 'stand' || m.cap === 'hop');

export function flagsOf(a) {
  return (a.ready > 0.75 ? F.READY : a.ready > 0.35 ? F.HALF : 0) | (a.crouch ? F.CROUCH : 0) | (a.dazed > 0 ? F.DAZED : 0) | (a.w.gut || a.w.heart ? F.GUT : 0) | (a.panic ? F.PANIC : 0) | (a.w.lungs ? F.LUNGS : 0) | (a.blood < 70 ? F.WEAK : 0)
    | (a.floorDir > 0 ? F.FACEDOWN : 0) | (a.w.spine || a.pelvisBroken ? F.LEGSDEAD : 0) | (a.vest > 0 ? F.VEST : 0) | (a.busy ? F.BUSY : 0) | (a.shield > 0 ? F.SHIELD : 0) | (a.bleed > 0.6 ? F.BLEED : 0) | (a.bag ? F.CARRY : 0) | (a.drag || a.stomp > 0 ? F.DRAG : 0);
}
// everything a client needs when it first meets this person
export function describe(a, g = a.human && a.human.g) {
  if (a.human?.disg) return { i: a.id, f: 'C', s: a.seed, n: '', r: 0, p: PART_NAMES.map((n) => a.parts[n].state).join(''), e: a.emit, d: a.dead ? 1 : 0, b: 0, h: 0 };
  return { i: a.id, f: a.fac, s: a.seed, n: a.human ? a.human.name : '', r: a.human ? a.human.rank : 0, p: PART_NAMES.map((n) => a.parts[n].state).join(''), e: a.emit, d: a.dead ? 1 : 0, b: a.boss ? a.boss.id : 0, h: a.hang || 0, ...(a.human ? dressed(g, a.human.profile, a.human.fit) : null), ...(a.jail ? { u: 'j' } : a.emt ? { u: 'e' } : a.ward ? { u: 'g' } : null) }; /* u: the uniform that shows what he is */
}

// ---------------------------------------------------------------- wounds -----
export function addBleed(g, a, rate, part, lp, ld, spurt, internal) {
  a.bleed += rate; if (internal) a.internal += rate;
  const e = [partIdx[part], r3(lp.x), r3(lp.y), r3(lp.z), r2(-ld.x), r2(-ld.y), r2(-ld.z), r2(rate), spurt ? 1 : 0]; if (a.emit.length < 10) { a.emit.push(e); g.near(a, ['em', a.id, e]); }
}
export function dropGun(g, a) { if (!a.weapon || BLADE) return; /* a sword stays in the hand that held it */ g.addPickup(a.weapon, a.x, a.z, a.human && a.human.owned[a.weapon] ? a.human.owned[a.weapon].mag + 1 : 0, -1, a.y); if (a.human) a.human.lostGun(a.weapon); a.weapon = null; a.reloadT = 0; }
export const xfOf = (a) => WAR ? (a.helm > 0 && a.parts.head.state < 2 ? 2 : 0) | (a.human && a.human.inv.some((s) => s.i === 'pack') ? 4 : 0) : (a.riot ? 1 : 0) | (a.human && a.human.inv.some((s) => s.i === 'mask') ? 2 : 0) | (a.human && a.human.inv.some((s) => s.i === 'pack') ? 4 : 0) | (a.human && a.human.buff.sick ? 8 : 0);
export const rollK = (a) => (a.roll > 0 ? 1 - a.roll / ROLL_T : -1);
// Thrown through the air: a player's own movement carries him, everybody else and every body is carried here
export function launch(a, vx, vy, vz) {
  if (a.car || a.dragger || a.stomped > 0 || a.held > 0) return; a.y = land.on ? Math.max(a.y, groundAt(a.x, a.z, a.y) + 0.08) : Math.max(a.y || 0, 0.08); a.vy = vy; a.cov = a.pk = a.mt = 0; a.roll = Math.min(0, a.roll || 0); if (a.human && !a.dead) { a.vx = vx; a.vz = vz; } else { a.fl = true; a.fx = vx; a.fz = vz; }
}
export function flingTick(g) {
  for (const a of g.actors) {
    if (!a.fl) continue; if (a.car || a.dragger) { a.fl = false; a.vy = 0; continue; } const ox = a.x, oz = a.z; a.x += a.fx * DT; a.z += a.fz * DT; collide(a, 0.3); const ax = (a.x - ox) / DT, az = (a.z - oz) / DT; if (Math.hypot(ax - a.fx, az - a.fz) > 1.5) { a.fx = ax * 0.4; a.fz = az * 0.4; } // into a wall
    a.vy -= 15 * DT; a.y += a.vy * DT; const f = groundAt(a.x, a.z, a.y); if (a.y > f + 0.02 || a.vy > 0) continue; a.y = f; a.vy = a.vy < -5 ? -a.vy * 0.22 : 0; // one bounce, then he slides to a stop
    const v = Math.hypot(a.fx, a.fz), k = v > 0.3 ? Math.max(0, 1 - 10 * DT / v) : 0; a.fx *= k; a.fz *= k; if (!k && !a.vy) { a.fl = false; a.vx = a.vz = 0; if (!a.dead) a.y = f > 0.3 || land.on ? f : 0; }
  }
}
// How hard a hit rocks somebody. Blows add up for as long as they keep coming and wear off within a couple of seconds: a graze is
// nothing, a solid hit makes him stumble but leaves him his feet and his gun, and only a real beating puts him on the ground.
export function rock(g, a, n, dir) {
  if (a.dead || a.car || a.onFloor || (a.cap !== 'stand' && a.cap !== 'hop')) return; a.poise = (a.poise || 0) + n;
  const limit = (a.human ? 95 * (1 + a.human.st('poise')) : 65) * (a.speed > 4.6 ? 0.8 : 1) * (a.crouch || a.cov ? 1.35 : 1) * (a.blood < 40 ? 0.75 : 1) * (a.cap === 'hop' ? 0.75 : 1);
  if (a.poise >= limit) { const t = Math.min(2.6, 1.3 + (a.poise - limit) * 0.012); a.poise = 0; knockdown(a, t, dir); if (a.onFloor) return; a.poise = limit * 0.5; }
  if (a.poise >= limit * 0.47 && a.t > (a.stagT || 0)) { a.stagT = a.t + 0.6; a.stun = Math.max(a.stun, 0.4); if (dir) { a.kx += dir.x * 1.6; a.kz += dir.z * 1.6; } g.near(a, ['sg', a.id, r2(dir ? dir.x : 0), r2(dir ? dir.z : 0), r2(Math.min(1.4, a.poise / limit + 0.3))]); }
}
export function knockdown(a, t, dir) {
  if (a.car || a.dead || a.cap === 'crawl' || a.cap === 'helpless' || a.cap === 'out') return;
  if (a.human) { if (a.t < (a.noKnock || 0)) return; t *= 0.5; a.noKnock = a.t + t + 4; } // players are not chain-stunned
  a.cov = a.pk = 0; a.roll = Math.min(0, a.roll); a.riseT = 0; a.floorMode = 'stun'; a.decT = 0;
  if (!a.onFloor) { a.onFloor = true; a.fellT = a.t; a.poise = 0; a.floorDir = dir && dir.x * Math.sin(a.yaw) + dir.z * Math.cos(a.yaw) > 0 ? 1 : -1; }
  a.downT = Math.max(a.downT, t); a.cap = 'floored';
}
export function kill(g, a, dir, why) {
  if (a.how) why = a.how; // a blade or a bat, wherever it landed
  if (a.dead) return; if (a.car) g.cars.leave(a); a.dead = true; if (!a.fl) { const f = land.on ? groundAt(a.x, a.z, a.y) : 0; if (a.y > f + 0.05 || a.vy) { a.fl = true; a.fx = a.vx || 0; a.fz = a.vz || 0; } else a.y = f; } a.cov = a.roll = a.mt = 0; dropGun(g, a); g.dropBag(a);
  if (a.cap === 'stand' || a.cap === 'hop' || a.cap === 'kneel' || a.cap === 'rising') a.floorDir = dir && dir.x * Math.sin(a.yaw) + dir.z * Math.cos(a.yaw) > 0 ? 1 : -1;
  a.cap = 'dead'; a.tgt = null; g.near(a, ['die', a.id]); g.onDeath(a, why);
}
const tell = (g, a, text, cls) => { const s = a.lastHitBy; if (s && s.human) g.feed(s.human, text, cls); };
export function organHit(g, a, name, part, lp, ld, dir) {
  const w = a.w, key = name + part, hurt = (s) => { if (a.human) g.feed(a.human, s, 'gone'); };
  switch (name) {
    case 'brain': tell(g, a, 'Brain destroyed', 'gone'); kill(g, a, dir, 'shot through the head'); break;
    case 'cspine': tell(g, a, 'Spinal cord severed', 'gone'); kill(g, a, dir, 'shot through the neck'); break;
    case 'carotid': if (!w[key]) { w[key] = 1; addBleed(g, a, 9, part, lp, ld, true); tell(g, a, 'Carotid artery hit', 'gone'); hurt('Artery in your neck: bandage it now'); } break;
    case 'heart': if (!w.heart) { w.heart = 1; addBleed(g, a, 5, part, lp, ld, true, true); a.stun = 1.2; tell(g, a, 'Heart hit', 'gone'); hurt('Heart hit: only a teammate can save you'); } break;
    case 'lungL': case 'lungR': if (!w[name]) { w[name] = 1; w.lungs++; addBleed(g, a, a.human ? 1.6 : 3.3, part, lp, ld, false, true); if (!a.human) dropGun(g, a); tell(g, a, 'Lung punctured', 'gone'); hurt('Lung punctured: call a teammate'); } break;
    case 'aorta': if (!w.aorta) { w.aorta = 1; addBleed(g, a, 7, part, lp, ld, true, true); tell(g, a, 'Aorta hit', 'gone'); hurt('Massive internal bleeding'); } break;
    case 'liver': if (!w.liver) { w.liver = 1; w.gut = 1; addBleed(g, a, 2.2, part, lp, ld, false); tell(g, a, 'Liver hit', 'brk'); hurt('Liver hit: bandage it'); } break;
    case 'spine': if (!w.spine) { w.spine = 1; tell(g, a, 'Spine severed', 'gone'); hurt('Spine severed: your legs are gone until your base patches you up'); } break;
    case 'iliac': case 'femoral': case 'brachial': if (!w[key]) { w[key] = 1; addBleed(g, a, name === 'brachial' ? 2 : 3.8, part, lp, ld, true); tell(g, a, 'Artery hit: bleeding out', 'gone'); hurt('Artery hit: hold H to bandage'); } break;
  }
}
function setPart(g, a, name, state, dir) { a.parts[name].state = state; g.near(a, ['pt', a.id, partIdx[name], state, r2(dir.x), r2(dir.z)]); if (a.human) a.human.dirty = true; }
export function damagePart(g, a, name, dmg, dir) {
  if (a.fly) { a.fly.hp -= dmg; return; } // what hits a pilot hits his plane
  const p = a.parts[name], P = PARTS[name]; if (p.state === 2) return; p.hp -= dmg;
  const label = P.label[0].toUpperCase() + P.label.slice(1);
  if (P.limb) {
    if (p.hp <= 0) {
      setPart(g, a, name, 2, dir); const low = P.limb + 'L'; if (P.upper && a.parts[low].state !== 2) { a.parts[low].state = 2; a.parts[low].hp = 0; }
      if (a.human) g.feed(a.human, 'You lost your ' + P.label, 'gone');
      a.bleed += P.upper ? 2.4 : 1.3; tell(g, a, label + ' destroyed', 'gone'); if (P.limb === 'armR') armLost(g, a);
    } else if (p.hp <= p.max * 0.5 && p.state === 0) { setPart(g, a, name, 1, dir); tell(g, a, label + ' broken', 'brk'); if (!WAR && !P.limb.startsWith('arm')) knockdown(a, 1.4, dir); if (P.limb === 'armR') armLost(g, a); }
  } else if (name === 'head' || name === 'neck') { if (p.hp <= 0) { setPart(g, a, name, 2, dir); if (name === 'neck') a.parts.head.state = a.parts.jaw.state = 2; tell(g, a, name === 'neck' ? 'Decapitated' : 'Skull destroyed', 'gone'); kill(g, a, dir, name === 'neck' ? 'decapitated' : 'shot through the head'); } }
  else if (name === 'jaw') { if (p.hp <= 0) { setPart(g, a, name, 2, dir); a.bleed += 0.9; a.dazed = 5; a.stun = 1.5; tell(g, a, 'Jaw shot off', 'gone'); } }
  else if (name === 'pelvis' && !a.pelvisBroken && p.hp <= p.max * 0.5) { a.pelvisBroken = true; knockdown(a, 1.8, dir); tell(g, a, 'Pelvis shattered', 'brk'); }
  else if (p.hp <= 0) kill(g, a, dir, 'torn apart');
}
export function stompHead(g, a, dir) { for (const n of ['jaw', 'head']) { a.parts[n].hp = 0; if (a.parts[n].state !== 2) setPart(g, a, n, 2, dir); } tell(g, a, 'Curb stomped', 'gone'); kill(g, a, dir, 'curb stomped'); }
// Losing the right arm costs you anything but a pistol, which goes to the left hand.
function armLost(g, a) { a.leftOK = okLimb(a, 'armL'); a.rightOK = false; if (a.weapon && !(a.human && WEAPONS[a.weapon].side && a.leftOK)) dropGun(g, a); }

export function bandage(g, a) { // stops outside bleeding; what is bleeding inside needs someone else's hands
  a.bleed = a.internal; a.w.gut = a.w.heart ? a.w.gut : 0; for (const k of Object.keys(a.w)) if (/carotid|iliac|femoral|brachial|liver/.test(k)) delete a.w[k];
  a.emit = a.internal > 0 ? a.emit.filter((e) => PART_NAMES[e[0]] === 'chest' || PART_NAMES[e[0]] === 'abdomen') : []; g.near(a, ['bn', a.id, a.emit]);
}
export function fieldAid(g, a) { // a teammate's treatment: everything but a severed spine or a missing limb
  const spine = a.w.spine; a.w = { lungs: 0 }; if (spine) a.w.spine = 1; a.internal = a.bleed = 0; a.emit = []; a.pelvisBroken = false; a.blood = Math.max(a.blood, 60); a.dazed = 0;
  for (const n of PART_NAMES) { const p = a.parts[n]; if (p.state === 1) p.state = 0; if (p.state === 0) p.hp = Math.max(p.hp, p.max * 0.6); }
  a.onFloor = false; a.floorMode = null; a.downT = 0; g.near(a, ['hl', a.id, describe(a).p]); if (a.human) a.human.dirty = true;
}
export function patchUp(g, a) { a.parts = freshParts(); a.w = { lungs: 0 }; a.internal = a.bleed = 0; a.emit = []; a.pelvisBroken = false; a.blood = 100; a.dazed = a.stun = a.downT = 0; a.onFloor = false; a.floorMode = null; g.near(a, ['hl', a.id, describe(a).p]); if (a.human) a.human.dirty = true; }
export function hurtTimers(g, a, dt) {
  a.t += dt; for (const k of ['stun', 'dazed', 'downT', 'cowerT', 'hotT', 'copHitT', 'holdT', 'crimT', 'wantedT', 'shield']) if (a[k] > 0) a[k] = Math.max(0, a[k] - dt);
  a.shock = Math.max(0, a.shock - dt * 60); if (a.poise > 0) a.poise = Math.max(0, a.poise - dt * 40);
  if (a.dead) { a.deadT += dt; return; }
  if (a.bleed - a.internal < 0.5 && a.bleed > a.internal) a.bleed = Math.max(a.internal, a.bleed - dt * 0.05); // small wounds clot
  a.blood -= a.bleed * dt * (a.human ? 0.8 : WAR ? 2 : 1); if (a.bleed < 0.15) a.blood = Math.min(100, a.blood + dt * (a.human ? 1.6 : 0.4));
  if (a.blood <= 0) { a.blood = 0; kill(g, a, null, 'bled out'); }
}
export { clamp, pick, FAC };
