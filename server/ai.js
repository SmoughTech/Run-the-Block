// What everyone who is not a player does with their day.
import { nextPlace } from './hang.js';
import { WEAPONS, FAC, angDiff, clamp } from '../shared/config.js';
import { streetPoint, los2D, cast3D, collide, HEX_R, spot, roomSpot, roomOf, ROOM } from '../shared/city.js';
import { going, footing, noClimb } from '../shared/move.js';
import { phaseStep } from '../shared/rig.js';
import { BASE_R } from '../shared/config.js';
import { rand, pick, d2 } from './util.js';
import { fighting, fit, bodyState, refreshCap, dropGun } from './actor.js';
import { aiShoot } from './combat.js';
import { smoked } from './items.js';
import { walk, headway, mind } from './path.js';
import { stow, vanNext, vanOf } from './convoy.js';
import { WAR, SANDBOX, BLADE } from '../shared/mode.js';
import { aiBlade } from './blade.js';
import { roomTarget, roomThink } from './oversee.js';
import { inmate } from './prison.js';
import { arrive, driving } from './front.js';
import { mount, drive as drives, off } from './roads.js';
const SEE = WAR ? 72 : 38;
import { board, dropClaim, driveAI, riding as onTrip } from './drive.js';

const live = (map, m, t) => { const e = map.get(m); return e !== undefined && e > t; };
const jitter = (x, z, r) => { const p = { x: x + rand(-r, r), z: z + rand(-r, r) }; collide(p, 0.6); return p; };
export function setOrder(n, type, tile) { n.order = { type, tile, t: 0 }; n.arrived = false; n.lane.hn = 0; n.dest = tile.kind === 'hq' || type === 'patrol' ? jitter(tile.outX, tile.outZ, type === 'patrol' ? 9 : 5.5) : type === 'collect' ? spot(tile, ...ROOM.DROP) : roomSpot(tile); if (type === 'retreat') { n.tgt = null; n.lastPos = null; } }
export function leaveSquad(g, n, why) {
  const b = n.boss; if (!b) return; n.boss = null; const s = b.human && b.human.squad, i = s ? s.indexOf(n) : -1; if (i >= 0) s.splice(i, 1);
  if (b.human) { b.human.dirty = true; if (why) g.feed(b.human, FAC[n.fac].one + ' ' + why, 'dead'); } if (!n.dead) setOrder(n, 'patrol', g.hq[n.fac]); g.near(n, ['bs', n.id, 0]);
}
// Nobody is out looking for a fight. Rivals shoot over something contested,
// police shoot at whoever has just fired, and a crew backs its boss.
export { roomOf, BASE_R };
export function willShoot(g, n, m, d) {
  if (m.fac === n.fac || (m.fac === 'C' && !(m.human && (m.hotT > 0 || m.wantedT > 0 || m === n.lastHitBy))) /* a civilian is left alone, until one of the players among them starts something */ || !fighting(m) || m.shield > 0 || m.human?.disg) return false;
  if (m.emt && !m.weapon && !(m.hotT > 0)) return false; // nobody goes for an EMT who carries no gun and has hurt nobody
  if (WAR) return true;
  const B = n.boss; if (B && (live(B.threats, m, g.time) || live(B.marks, m, g.time) || m.tgt === B)) return true;
  if (m === n.lastHitBy) return true;
  if (n.fac === 'P') return m.hotT > 0 || m.wantedT > 0 || (!!m.tgt && m.tgt.fac === 'P');
  if (m.fac === 'P') return n.hatesCops || n.copHitT > 0 || (m.tgt === n && d < 10) || (m.human && m.shotFac === n.fac && m.hotT > 0);
  if (m.hotT > 0 && m.shotFac === n.fac && d < 45) return true;
  const O = n.order; if ((O.type === 'capture' || O.type === 'defend') && Math.hypot(m.x - O.tile.capX, m.z - O.tile.capZ) < 32) return true;
  if (B) { const tp = g.tileOf(B); if (tp.progFac === n.fac && Math.hypot(m.x - tp.capX, m.z - tp.capZ) < 32) return true; }
  const tm = g.tileOf(m); return tm.owner === n.fac && Math.hypot(m.x - tm.capX, m.z - tm.capZ) < 45;
}
// somebody who has climbed on top of something: look up at him
const _so = { x: 0, y: 1.5, z: 0 }, _sd = { x: 0, y: 0, z: 0 };
function seesUp(n, m, d) { const h = m.y + 1.3 - 1.5, l = Math.hypot(d, h) || 1; _so.x = n.x; _so.z = n.z; _sd.x = (m.x - n.x) / l; _sd.y = h / l; _sd.z = (m.z - n.z) / l; return cast3D(_so, _sd, l).t >= l - 0.4; }
function pickTarget(g, n) {
  let best = null, bd = 1e9;
  for (const m of g.actors) {
    const dx = m.x - n.x, dz = m.z - n.z; if (m === n || m.fac === n.fac || dx > SEE || dx < -SEE || dz > SEE || dz < -SEE) continue; const d = Math.hypot(dx, dz); if (d > SEE || !willShoot(g, n, m, d)) continue; const lh = m.car || n.car ? 1.5 : 0;
    const sc = d * (m === n.tgt ? 0.7 : 1) * (m === n.lastHitBy ? 0.6 : 1); if (sc < bd && !(g.zones.length && smoked(g, n, m)) && (!WAR && m.y > 0.5 && !m.car ? seesUp(n, m, d) : los2D(n.x, n.z, m.x, m.z, lh, 0, n.y + (n.car ? 1.7 : 1.5), m.y + (m.car ? 1.4 : m.cap !== 'stand' ? 0.35 : m.crouch ? 0.95 : 1.35)))) { bd = sc; best = m; }
  }
  return best;
}
function shouldRetreat(g, n) {
  if (WAR) return n.blood < 40;
  if (n.blood < 55 || n.order.tile.lockT > 0) return true; let cops = 0, allies = 0, foes = 0;
  for (const m of g.actors) { if (!fit(m)) continue; const d = d2(m, n); if (d > 26) continue; if (m.fac === 'P') { if (d < 24 && (m.human ? m.hotT > 0 : m.order.type === 'respond' || m.order.type === 'secure' || (m.tgt && m.tgt.fac === n.fac))) cops++; } else if (m.fac === n.fac) { if (d < 20) allies++; } else if (m.fac !== 'C') foes++; }
  return (cops >= 2 && !n.hatesCops) || cops >= 4 || (foes >= 3 && foes > allies * 2);
}
function allyInLine(g, n, t, d) {
  const ux = (t.x - n.x) / d, uz = (t.z - n.z) / d;
  for (const m of g.actors) { if (m === n || m.fac !== n.fac || m.dead) continue; const dx = m.x - n.x, dz = m.z - n.z, tt = dx * ux + dz * uz; if (tt > 0.4 && tt < d && Math.abs(dx * uz - dz * ux) < 0.55) return true; } return false;
}
// Down but able to act: fight from the ground, get up, or stay flat.
function decideOnFloor(n) {
  const b = bodyState(n), t = n.tgt, threat = t ? d2(t, n) : Infinity, armed = !!n.weapon && n.rightOK && n.fac !== 'C', dazed = n.dazed > 0, hurt = (100 - n.blood) * 0.006 + (n.w.gut ? 0.2 : 0) + (dazed ? 0.35 : 0);
  const f = armed && t ? 0.45 + (threat < 16 ? 0.3 : 0.1) + n.grit * 0.25 - (dazed ? 0.5 : 0) - (n.leftOK ? 0 : 0.1) : -1;
  if (!b.canStand) { n.floorMode = f > 0.3 ? 'fire' : 'crawl'; return; }
  const up = 0.45 + n.grit * 0.4 + (t ? 0 : 0.6) - (threat < 8 ? 0.6 : threat < 16 ? 0.3 : 0) - (b.legs === 1 ? 0.25 : 0) - hurt + (armed ? 0 : 0.5);
  if (up >= f && up > 0.2) { n.floorMode = 'rise'; n.riseT = n.riseDur = 1 + (b.legs === 1 ? 0.8 : 0) + (100 - n.blood) * 0.01 + (n.w.gut ? 0.6 : 0); } else n.floorMode = f > 0.2 ? 'fire' : 'stay';
}
const _w = { x: 0, z: 0 };
export function updateAI(g, n, dt) {
  if (n.dead) return; if (n.cuff) { n.speed = 0; n.busy = false; refreshCap(n); return; } /* in cuffs: he lies where he is put */ if (n.held > 0) { refreshCap(n); return; } n.order.t += dt;
  if (n.downT <= 0) { if (n.riseT > 0) { n.riseT -= dt; if (n.riseT <= 0) { n.onFloor = false; n.floorMode = null; } } else if (n.onFloor || !bodyState(n).canStand) { n.decT -= dt; if (n.decT <= 0) { n.decT = rand(0.6, 1.1); decideOnFloor(n); } } }
  const cap = refreshCap(n); if (n.weapon && (cap === 'helpless' || cap === 'out' || (cap === 'crawl' && (n.w.lungs > 0 || n.blood < 25 || !n.rightOK)))) dropGun(g, n);
  const upright = cap === 'stand' || cap === 'hop', ground = cap === 'groundfire', riding = !!n.car, canScan = !!n.weapon && cap !== 'out' && cap !== 'helpless' && n.downT <= 0, canShoot = !!n.weapon && !n.crate && (upright || ground), canAct = !riding && (upright || cap === 'crawl');
  let lift = null, to = null; const go = (p) => { const q = lift && (p === n.dest || p === n.guard) ? lift : p; to = q; return walk(g, n, q, _w); }, O = n.order, home = { x: g.hq[n.fac === 'C' ? 'P' : n.fac].capX, z: g.hq[n.fac === 'C' ? 'P' : n.fac].capZ };
  if (n.boss && n.boss.car && !riding && upright && d2(n, n.boss.car) < 4) { const c = n.boss.car, s = c.seats.findIndex((p, i) => i && !p); if (s > 0 && Math.hypot(c.vx, c.vz) < 6) { g.cars.sit(n, c, s); return; } }
  if (riding && n.loaded && !(n.car.burn > 0)) { n.yaw = n.car.yaw; n.loadT = n.car.seats[0] ? 1.5 : n.loadT - dt; if (n.loadT <= 0 && Math.hypot(n.car.vx, n.car.vz) < 3) g.cars.leave(n); return; } // a casualty: stays put until whoever is driving gets out
  if (riding && (n.car.burn > 0 || (Math.abs(n.car.ro) > 0.6 && !n.car.rv)) && Math.hypot(n.car.vx, n.car.vz) < 7) { n.car.trip = null; g.cars.leave(n); return; }
  if (WAR && riding && !(n.boss && n.boss.car === n.car)) { const c = n.car; if (!driving(c)) { if (Math.hypot(c.vx, c.vz) < 5) { g.cars.leave(n); return; } } else if (n.seat === 0) { drives(g, n, dt); if (!n.car) return; } }
  else if (riding && !(n.boss && n.boss.car === n.car)) { const c = n.car; if (!onTrip(c)) { if (c.trip) { c.trip = null; if (c.police) c.fl &= ~2; } if (Math.hypot(c.vx, c.vz) < 6) { g.cars.leave(n); return; } } else if (n.seat === 0) { driveAI(g, n, dt); if (!n.car) return; } }
  if (WAR) { if (n.ride) { if (upright && !riding) { lift = mount(g, n, dt); if (lift === true) return; } else off(n); } if (n.crate && (n.tgt || !upright || !n.leftOK || !n.rightOK)) g.dropBag(n); }
  else if (!riding && upright && !n.panic && !n.hang && !(n.boss && n.boss.car && d2(n, n.boss.car) < 40) && !n.drag && !n.jail) { lift = board(g, n, dt); if (lift === true) return; } else if (n.board) dropClaim(g, n);
  let want = null, face = null, ready = 0, top = 3.4, t = null, td = 0;
  if (n.jail) { if (canAct && upright) { const p = inmate(g, n, dt); if (p) { want = go(p); top = n.jail && n.jail.run ? 4.6 : 1.7; } else if (n.jail && n.jail.at) face = n.jail.at.yaw; } } // serving time: the prison says where he goes
  else if (n.fac === 'C') {
    if (n.panic) { n.calmT -= dt; if (n.calmT <= 0 && n.bleed < 0.3) { n.panic = false; n.fleeTo = null; n.dest = null; } }
    if (canAct) {
      if (n.panic || n.bleed > 0.3 || !upright) {
        if (!n.fleeTo) { const ax = n.x - g.shotX, az = n.z - g.shotZ, l = Math.hypot(ax, az) || 1; n.fleeTo = streetPoint(n.x + ax / l * 110, n.z + az / l * 110, 0, 30); }
        want = go(n.fleeTo); top = 3.6 * n.speedK; if (!want) { n.fleeTo = null; if (g.time - g.shotT > 6) n.cowerT = rand(2, 5); }
      } else if (n.hang) { if (!n.dest || (n.stay -= dt) <= 0) nextPlace(g, n); want = n.dest && go(n.dest); top = 1.3; if (!want && n.dest) face = n.dest.yaw + Math.sin(n.t * 0.6 + n.seed) * 0.35; }
      else { n.waitT -= dt; if (!n.dest) { const drive = Math.random() < 0.4; n.dest = streetPoint(n.x, n.z, drive ? 170 : 30, drive ? 420 : 120); } if (n.waitT <= 0) { want = go(n.dest); top = 1.3; if (!want) { n.waitT = rand(2, 8); n.dest = null; } } }
    }
  } else {
    n.scanT -= dt;
    if (n.scanT <= 0 && canScan) {
      n.scanT = rand(0.25, 0.45);
      if (n.boss) { if (n.blood < 45) leaveSquad(g, n, 'is hurt and falls back'); else if (n.boss.dead || n.boss.gone) leaveSquad(g, n); } else if (n.fac !== 'P' && (O.type === 'capture' || O.type === 'defend') && shouldRetreat(g, n)) setOrder(n, 'retreat', g.hq[n.fac]);
      const nt = SANDBOX ? roomTarget(g, n, pickTarget) : pickTarget(g, n); // first sight of a rival is a standoff, not a shot
      if (nt !== n.tgt) { n.tgt = nt; if (nt) n.react = (n.boss || (g.time - g.shotT < 3 && Math.hypot(g.shotX - n.x, g.shotZ - n.z) < 40)) ? rand(0.25, 0.7) : WAR ? rand(0.5, 1.5) : rand(1, 3.4) * (d2(nt, n) < 8 ? 0.35 : 1); }
    }
    t = n.tgt; if (t && (!canScan || (!fighting(t) && !(SANDBOX && t === n.atk && !t.dead)))) t = n.tgt = null; /* in the lab an order to shoot somebody holds until he is dead, armed or not */
    if (canAct) {
      const hurt = !SANDBOX && ((!n.weapon && !n.emt) || cap === 'crawl'); /* an EMT never carried a gun */ if (SANDBOX) roomThink(g, n); if (hurt) n.guard = null; if (n.bag) g.bankBag(n); if (hurt && n.boss) leaveSquad(g, n, 'is out of the fight and falls back');
      if (hurt && n.crate) g.dropBag(n); if (hurt && n.order.type !== 'retreat' && n.order.type !== 'hold') setOrder(n, 'retreat', g.hq[n.fac]);
      if (hurt && n.order.type === 'retreat' && d2(n, home) < 8) setOrder(n, 'hold', g.hq[n.fac]);
      if (hurt) { want = go(home); top = 4.2; if (!n.weapon && upright && n.rightOK && n.blood > 55 && !n.w.gut) { const p = g.pickupNear(n.x, n.z, 1.3, 'gun'); if (p) { g.takePickup(p); n.weapon = p.type; n.mag = WEAPONS[p.type].emag; } } }
      else if (t && n.order.type !== 'retreat' && !(n.order.type === 'deliver' && d2(t, n) > 9)) {
        const dx = t.x - n.x, dz = t.z - n.z; td = Math.hypot(dx, dz) || 1; face = Math.atan2(dx, dz); ready = 1; n.react -= dt; n.seenT = 0; n.lastPos = { x: t.x, z: t.z };
        const pref = n.pref || WEAPONS[n.weapon].pref; n.strafeT -= dt; if (n.strafeT <= 0) { n.strafeT = rand(1, 2.6); n.strafe = pick([-1, 0, 0, 1]); }
        const set = (x, z, s) => { _w.x = x; _w.z = z; want = _w; top = s; };
        if (n.guard && d2(n, n.guard) > 5) { want = go(n.guard); top = 3; face = null; } else if (n.guard) { if (n.strafe) set(dz / td * n.strafe, -dx / td * n.strafe, 1); } else if (n.boss && d2(n, n.boss) > 28) { want = go(n.boss); top = 4.6; face = null; } else if (n.react > 0) { if (td > pref) set(dx / td, dz / td, 1.1); } else if (td > pref) set(dx / td, dz / td, BLADE ? (td > 6 ? 4.8 : 3) : 2.6); else if (td < pref * 0.35) set(-dx / td, -dz / td, 1.8); else if (n.strafe) set(dz / td * n.strafe, -dx / td * n.strafe, 1.5);
      } else if (n.boss) {
        const B = n.boss, i = B.human.squad.indexOf(n), a = B.yaw + Math.PI + (i % 2 ? 1 : -1) * (0.55 + (i >> 1) * 0.4), r = 2.6 + (i >> 1) * 1.5; n.dest = { x: B.x + Math.sin(a) * r, z: B.z + Math.cos(a) * r }; const dd = d2(n, n.dest);
        if (B.car) n.dest = { x: B.car.x, z: B.car.z };
        if (dd > 1.5) { want = go(n.dest); top = dd > 16 ? 6.8 : dd > 4.5 ? 5 : 2.4; } else face = n.yaw + angDiff(B.yaw, n.yaw) * Math.min(1, dt * 4); ready = B.ready > 0.75 ? 0.9 : 0.25;
      } else {
        if (t) { td = d2(t, n) || 1; ready = 1; n.react -= dt; } n.seenT += dt;
        if (n.lastPos && n.seenT < 5 && (O.type === 'capture' || O.type === 'defend' || O.type === 'respond') && Math.hypot(n.lastPos.x - O.tile.capX, n.lastPos.z - O.tile.capZ) < 40) { want = go(n.lastPos); ready = 0.5; top = 2.8; if (!want) n.lastPos = null; }
        else {
          const T = n.order.type; if (n.guard) n.dest = n.guard; want = go(n.dest); top = (T === 'retreat' || T === 'defend') ? 4.6 : T === 'arrest' ? (n.drag ? 2.6 : 5.2) : T === 'respond' ? 5.4 : T === 'capture' ? 4.6 : T === 'collect' || T === 'deliver' || T === 'stow' ? 5.4 : T === 'haul' ? 3.4 : T === 'room' ? 4.6 : WAR && T !== 'guard' ? (d2(n, n.dest) > 30 ? 4.8 : T === 'work' || T === 'gunner' ? 2.4 : 1.6) : T === 'guard' ? 3 : 1.6; if (!t) ready = (T === 'defend' || T === 'respond') ? 0.4 : 0.08;
          if (!want) {
            if (!n.arrived) { n.arrived = true; n.waitT = rand(5, 12); if (T === 'retreat') { setOrder(n, 'hold', g.hq[n.fac]); n.holdT = rand(8, 15); n.arrived = true; } }
            if (n.order.type === 'patrol') { n.waitT -= dt; if (n.waitT <= 0) { const o = n.order.tile, beat = WAR ? [o] : n.fac !== 'P' ? g.tiles.filter((k) => k.owner === n.fac && d2(k, o) < HEX_R * 2.9) : g.hq.P.near.map((i) => g.tiles[i]).concat(g.hq.P); setOrder(n, 'patrol', pick(beat) || g.hq[n.fac]); } }
            if (WAR && T === 'haul') arrive(g, n); else if (T === 'stow') stow(g, n); else if (T === 'collect' && n.van) { const p = g.pickupNear(n.x, n.z, 2.6, 'cash'); if (p) g.takeBag(n, p); if (p || (n.order.t > 4 && (n.waitT -= dt) < 2)) vanNext(g, n); } else if (T === 'collect') { const p = g.pickupNear(n.x, n.z, 2.6, 'cash'); if (p) g.takeBag(n, p); if (n.bag) setOrder(n, 'deliver', g.hq[n.fac]); else setOrder(n, 'patrol', O.tile); } else if (T === 'deliver' && !n.bag && !(n.van && vanOf(g, n)?.hold.length && !n.arrived)) setOrder(n, 'patrol', g.hq[n.fac]);
            if (!t && n.guard) face = n.guard.yaw + Math.sin(n.t * 0.5 + n.seed) * 0.6; else if (!t) face = n.yaw + Math.sin(n.t * 0.7 + n.seed) * dt * 0.9;
          }
        }
      }
    }
  }
  if (riding && !t) n.yaw = n.car.yaw;
  if ((ground || riding) && t) { td = d2(t, n) || 1; face = Math.atan2(t.x - n.x, t.z - n.z); ready = 1; n.react -= dt; n.seenT = 0; }
  n.ready += (ready - n.ready) * Math.min(1, dt * 7); if (!t) n.pitch *= 1 - Math.min(1, dt * 4);
  if (n.reloadT > 0) { n.reloadT -= dt; n.reloadK = clamp(1 - n.reloadT / 2.3, 0, 1); } else n.reloadK = -1;
  if (!riding && upright) for (const c of g.cars.live.values()) if (c.burn > 0 && d2(n, c) < 12) { const l = d2(n, c) || 1; _w.x = (n.x - c.x) / l; _w.z = (n.z - c.z) / l; want = _w; top = 6; face = null; break; } // run for it
  // ---- legs
  if (want && n.dodgeT > 0) { n.dodgeT -= dt; const x = want.x; _w.x = want.z * n.dodge + x * 0.2; _w.z = -x * n.dodge + want.z * 0.2; want = _w; }
  if (want && to && cap === 'stand' && face === null) { headway(g, n, to, top, dt); if (n.dodgeT <= 0) mind(g, n, want); } else if (n.mark) n.mark.t = 0;
  const weak = n.blood < 70 ? 0.7 : 1, stunK = n.stun > 0 ? 0.35 : 1; let v = 0; if (WAR && want) top *= going(n.x, n.z, want.x, want.z);
  if (want) v = cap === 'crawl' ? 0.9 * (0.4 + 0.6 * Math.abs(Math.sin(n.ph))) * weak * (n.w.lungs ? 0.4 : 1) : cap === 'hop' ? 2.9 * Math.max(0, Math.sin(n.ph)) * weak : (n.w.gut || n.w.heart ? Math.min(top, 1.4) : top) * weak * stunK;
  n.speed = cap === 'stand' ? n.speed + (v - n.speed) * Math.min(1, dt * 6) : v; n.ph += dt * (cap === 'hop' ? (want ? 8.5 * weak : 0) : cap === 'crawl' ? (want ? 4.6 * weak : 0) : 0) + (cap === 'stand' && !riding ? phaseStep(n.speed, dt) : 0);
  const strafing = face !== null && want; if (want && face === null) face = Math.atan2(want.x, want.z); if (n.dazed > 0 && want) face += Math.sin(n.t * 1.9) * 0.7;
  let dy = 0; if (face !== null && cap !== 'floored' && cap !== 'out') { dy = angDiff(face, n.yaw); const turn = cap === 'stand' ? 7 : cap === 'hop' ? 3.2 : 2; n.yaw += clamp(dy, -turn * dt, turn * dt); }
  const ox = n.x, oz = n.z; if (riding) { n.speed = 0; } else if (strafing) { n.x += want.x * n.speed * dt; n.z += want.z * n.speed * dt; } else if (want) { const al = Math.max(0, Math.cos(dy)); n.x += Math.sin(n.yaw) * n.speed * al * dt; n.z += Math.cos(n.yaw) * n.speed * al * dt; }
  if (!riding) { n.x += n.kx * dt; n.z += n.kz * dt; const f = Math.max(0, 1 - dt * 7); n.kx *= f; n.kz *= f; collide(n, 0.36); if (WAR && Math.abs(n.y || 0) < 0.3) noClimb(n, ox, oz); if (WAR && !n.fl) { footing(n, Math.hypot(n.x - ox, n.z - oz), want ? n.speed : 0, dt); } n.vx = (n.x - ox) / dt; n.vz = (n.z - oz) / dt; if (n.speed > 0.2 && Math.hypot(n.vx, n.vz) > 0.3) n.md = Math.atan2(n.vx, n.vz) - n.yaw; }
  if (want && v > 1 && Math.abs(dy) < 0.5 && n.dodgeT <= 0) { n.stuckT = Math.hypot(n.x - ox, n.z - oz) < v * dt * 0.25 ? n.stuckT + dt : 0; if (n.stuckT > 0.6) { n.stuckT = 0; n.dodgeT = 0.8; n.dodge = pick([-1, 1]); } }
  if (WAR) n.crouch = cap === 'stand' && n.speed < 0.4 && !n.crate && (n.reloadT > 0 || (n.guard && !t));
  // ---- trigger
  if (BLADE) { if (!riding) aiBlade(g, n, t && !t.dead && n.order.type !== 'retreat' ? t : null, td || 99, dt); return; }
  if (canShoot && !(riding && n.seat === 0) && t && n.react <= 0 && n.reloadT <= 0 && n.ready > 0.85 && n.stun <= 0 && Math.abs(angDiff(Math.atan2(t.x - n.x, t.z - n.z), n.yaw)) < 0.35) {
    n.fireT -= dt; if (n.fireT > 0) return; const W = WEAPONS[n.weapon]; if (allyInLine(g, n, t, td || 1)) { n.fireT = 0.25; return; }
    aiShoot(g, n, t); n.burst--; n.mag--; if (n.mag <= 0) { n.mag = W.emag; n.reloadT = 2.3; n.burst = 0; }
    if (n.burst > 0) n.fireT = W.rate + 0.03; else { n.fireT = rand(W.gap[0], W.gap[1]); n.burst = Math.round(rand(W.burst[0], W.burst[1])); }
  }
}
