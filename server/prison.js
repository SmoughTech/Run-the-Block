// The Complex: who can be taken in, how they get there, what they do inside, and how they get out again.
// Anybody from a gang who is on the ground and out of the fight can be stabilized and cuffed by a first responder, brought
// to the door, and given a sentence. Inside they work it off, wait it out, or go down the drain behind the shed.
import { jail as J, cars as PARKED, los2D, gates } from '../shared/city.js';
import { DT, WEAPONS, FAC } from '../shared/config.js';
import { ITEMS } from '../shared/items.js';
import { SANDBOX } from '../shared/mode.js';
import { TERM, TERM_HUMAN, WORK_T, WORK_CUT, DRAIN_T, CUFF_T, WORK, DUTIES } from '../shared/prison.js';
import { fighting, fieldAid, patchUp, dropGun, refreshCap } from './actor.js';
import { setOrder, leaveSquad } from './ai.js';
import { release } from './drag.js';
import { plan } from './drive.js';
import { job, put } from './items.js';
import { rand, d2 } from './util.js';

const DOWN = new Set(['crawl', 'helpless', 'out']), MAX_IN = 16, gang = (m) => m.fac === 'A' || m.fac === 'B';
const again = (g, m) => { for (const h of g.humans.values()) h.known.delete(m.id); }; // everybody is shown him afresh, in what he now wears
const nameOf = (m) => (m.human ? m.human.name : `One of the ${FAC[m.fac].name}`);
// one mistake in here must never stop the city: it is reported once and that step of the prison is skipped
const safe = (fn, or) => (g, ...a) => { try { return fn(g, ...a); } catch (e) { if (!g.picErr) { g.picErr = true; console.error('prison:', e); } return or; } };
export const inJail = (p, m = 0) => !!J && p.x > J.x0 - m && p.x < J.x1 + m && p.z > J.z0 - m && p.z < J.z1 + m;
// who can be taken in: one of a gang, alive, on the ground and out of the fight
// who the law wants: anybody of a gang, and a civilian player for three minutes after he started something
const crook = (m) => gang(m) || (m.fac === 'C' && !!m.human && m.perpT > 0);
export const arrestable = (m) => !!J && crook(m) && !m.dead && !m.gone && !m.cuff && !m.jail && !m.car && DOWN.has(m.cap) && !fighting(m);
const staff = (n) => n.fac === 'P' && !n.dead && !n.gone && (n.cap === 'stand' || n.cap === 'hop');
// a first responder near enough, with nothing taller than a man in the way, to see what somebody is doing
const watched = (g, a) => g.actors.some((n) => staff(n) && Math.abs(n.x - a.x) < 18 && Math.abs(n.z - a.z) < 18 && los2D(n.x, n.z, a.x, a.z, 1.4));

export function prisonReset(g) { g.pic = { t: 0.5, cell: 0, goods: 0, due: 0, payT: 30, emtT: -99, post: [] }; if (J) for (const s of J.spots) s.by = null; vans(g); }
// the ambulances are kept out on the street as real cars: one that only stands parked is drawn as an ordinary car
function vans(g) { if (J && !SANDBOX) for (const p of PARKED) if (p.amb && !g.cars.live.has(p.i)) { p.there = true; g.cars.wake(p.i); } }

// ---- into custody ----
// the bleeding is stopped and the cuffs go on. A player's guns are taken and kept for the day he is let out
export function stabilize(g, m, by) {
  if (m.drag) release(m); if (m.boss) leaveSquad(g, m, 'has been arrested'); if (m.bag || m.crate) g.dropBag(m);
  const h = m.human; if (h) { h.release(); m.kit = h.owned; h.owned = {}; h.job = null; h.dirty = true; h.say(`${by && by.human ? by.human.name : 'A first responder'} has stabilized and cuffed you`, 'gone'); } else if (m.weapon) dropGun(g, m);
  m.weapon = null; fieldAid(g, m); m.cuff = true; m.cuffT = 0; m.tgt = null; m.downT = 0.6; refreshCap(m);
}
function uncuff(g, m) {
  m.cuff = false; m.downT = 0; if (m.dragger) release(m.dragger); const h = m.human;
  if (h) { if (m.kit) { h.owned = m.kit; m.kit = null; } h.dirty = true; h.say('Nobody came for you. The cuffs are off', 'good'); } else setOrder(m, 'retreat', g.hq[m.fac]); refreshCap(m);
}
// through the door: patched up, searched, and given a cell and a sentence
export function book(g, m, by) {
  if (m.dragger) release(m.dragger); if (m.car) g.cars.leave(m); m.cuff = false; m.loaded = false; patchUp(g, m);
  const P = g.pic, c = J.cells[P.cell = (P.cell + 1) % J.cells.length], T = (m.human ? TERM_HUMAN : TERM) + (m.ran ? 60 : 0);
  const at = m.human ? c : c.out; m.x = at.x + rand(-0.6, 0.6); m.z = at.z + rand(-0.6, 0.6); m.y = 0; m.vx = m.vz = m.kx = m.kz = m.speed = 0;
  m.jail = { t: T, home: { x: m.x, z: m.z }, at: null, k: 0, idle: rand(3, 9), wait: 0, run: 0, walk: 0, pry: 0, seen: 0, told: false }; m.wantedT = m.hotT = m.perpT = 0; m.ran = false; m.tgt = null; m.claim = null; m.weapon = null; again(g, m);
  if (m.human) { const h = m.human; h.cmds.length = 0; h.job = null; h.dirty = true; h.say(`You are in prison for ${T} seconds. Work shortens it`, 'gone'); }
  else { m.order = { type: 'inmate', tile: g.hq.P, t: 0 }; m.dest = { x: m.x, z: m.z }; m.guard = null; m.way = null; m.near = null; m.panic = false; }
  g.team('P', ['fd', `${nameOf(m)} has been booked into the prison`, 'P']); if (gang(m)) g.team(m.fac, ['fd', `${nameOf(m)} has been locked up`, 'gone']);
  if (by && by.human) g.award(by.human, 60, 150, 'Booked ' + (m.human ? m.human.name : 'a suspect'));
  const all = g.actors.filter((q) => q.jail && !q.dead && !q.gone); if (all.length > MAX_IN) free(g, all.reduce((a, b) => (b.jail.t < a.jail.t ? b : a)), 'served'); // full: whoever has least left to serve goes home early
}
// out again. how: 'served', and he is put outside the door with what was taken from him; anything else is an escape
export function free(g, m, how) {
  const j = m.jail; if (!j) return; if (j.at) j.at.by = null; m.jail = null; m.busy = false; again(g, m); const h = m.human, out = how === 'served';
  if (out) { m.x = J.release.x + rand(-0.8, 0.8); m.z = J.release.z + rand(-1.5, 1.5); m.vx = m.vz = m.speed = 0; } else { m.wantedT = 90; m.ran = true; g.team('P', ['fd', `${nameOf(m)} has escaped from the prison`, 'gone']); }
  if (h) {
    h.job = null; if (out) { h.owned = m.kit && Object.keys(m.kit).length ? m.kit : { pistol: { mag: h.mag('pistol') } }; h.say('You have served your time. Your guns have been given back', 'good'); } else g.award(h, 80, 0, 'Escaped from prison');
    m.kit = null; h.cmds.length = 0; h.dirty = true; return;
  }
  m.weapon = 'pistol'; m.mag = WEAPONS.pistol.emag; m.way = null; m.near = null; setOrder(m, out ? 'patrol' : 'retreat', g.hq[m.fac]);
}
// a unit of work done by an inmate. The guards on site are paid for it every half minute
function shift(g) { g.pic.goods++; g.pic.due += 4; }

// twice a second: who is waiting at the door, whose time is up, and who is over the wall
function custody(g) {
  const P = g.pic;
  for (const m of g.actors) {
    if (m.dead || m.gone) continue;
    if (m.cuff) {
      const c = m.car, by = c ? c.seats[0] : m.dragger, near = (r) => g.actors.some((n) => staff(n) && Math.abs(n.x - m.x) < r && Math.abs(n.z - m.z) < r);
      if (c ? (!by || by.fac === 'P') && Math.hypot(c.vx, c.vz) < 1.5 && d2(c, J.doorOut) < 18 : (d2(m, J.doorOut) < 3.2 || inJail(m)) && near(6)) { book(g, m, by && by.fac === 'P' ? by : null); continue; }
      m.cuffT = c || near(25) ? 0 : m.cuffT + 0.5; if (m.cuffT > 20) uncuff(g, m); continue; // left lying with no first responder anywhere near
    }
    const j = m.jail; if (!j) continue;
    if (!m.car && !inJail(m, 0.6)) { free(g, m, 'escaped'); continue; }
    j.t -= 0.5; if (j.t <= 0) { free(g, m, 'served'); continue; }
    const h = m.human; if (!h) continue; if (Number.isInteger(j.t)) h.dirty = true;
    const Z = J.zone; if (m.x > Z.x0 && m.x < Z.x1 && m.z > Z.z0 && m.z < Z.z1) { m.wantedT = Math.max(m.wantedT, 6); if (!j.told) { j.told = true; h.say('Staff only. The guards will shoot', 'warn'); } }
  }
  P.payT -= 0.5; if (P.payT > 0) return; P.payT = 30; if (P.due <= 0) return; const pay = Math.round(P.due); P.due = 0;
  for (const h of g.humans.values()) if (h.fac === 'P' && h.duty === 'guard' && h.actor && !h.actor.dead && inJail(h.actor, 8)) g.award(h, 10, pay, 'Prison labor');
}

// a prison guard at one of the gates opens it for half a minute, or shuts it again. Nobody else can
export const gateUse = safe((h) => { const g = h.g, a = h.actor; if (!J || h.duty !== 'guard' || !g.gateT) return false; const q = gates.find((k) => k.jail && d2(a, k) < 2.6); if (!q) return false; g.gateT[q.i] = q.open ? 0 : 30; return true; }, false);
// ---- inside: what a player can do with E. False when there was nothing of the prison's to do where he stands ----
export const prisonUse = safe((h) => {
  const g = h.g, a = h.actor, j = a.jail; if (!J || !j || a.cap !== 'stand') return false; if (h.job) return true;
  if (d2(a, J.drain) < 1.6) {
    if (watched(g, a)) { h.say('A guard is watching', 'warn'); return true; }
    job(h, 'Prying up the drain cover', DRAIN_T, () => { if (!a.jail || a.dead) return; a.x = J.drainOut.x; a.z = J.drainOut.z; a.vx = a.vz = 0; free(g, a, 'escaped'); }, () => !!a.jail && !watched(g, a)); return true;
  }
  const s = J.spots.find((q) => d2(a, q) < 1.5); if (!s) return false; if (j.wait > g.time) { h.say('Get your breath back first', 'warn'); return true; }
  job(h, WORK[s.k][1], WORK_T, () => { const k = a.jail; if (!k || a.dead) return; k.t = Math.max(1, Math.ceil(k.t) - WORK_CUT); k.wait = g.time + 2; h.cash += 3; h.dirty = true; shift(g); h.say(`${WORK_CUT} seconds off your sentence`, 'good'); }, () => !!a.jail); return true;
}, true);
// ---- inside: what everybody else does. Returns where to walk to, or null to stay put ----
export const inmate = safe((g, n, dt) => {
  const j = n.jail;
  if (j.run) { // making a break for it: round the back of the shed and down the drain, if nobody is looking
    const p = j.run === 1 ? J.run : J.drain; if (d2(n, p) > 1.5) { if ((j.walk += dt) > 45) { j.run = 0; j.idle = 5; } return p; }
    if (j.run === 1) { j.run = 2; j.walk = 0; return J.drain; }
    if (watched(g, n)) { n.busy = false; j.pry = 0; if ((j.seen += dt) > 8) { j.run = 0; j.idle = 4; } return null; }
    n.busy = true; if ((j.pry += dt) > 6) { n.busy = false; n.x = J.drainOut.x; n.z = J.drainOut.z; free(g, n, 'escaped'); } return null;
  }
  if (j.at) { // a shift at one of the work places
    const s = j.at; if (d2(n, s) > 1.5) { if ((j.walk += dt) > 45) { s.by = null; j.at = null; j.idle = 3; } return s; }
    n.busy = true; if ((j.k -= dt) > 0) return null; n.busy = false; s.by = null; j.at = null; j.idle = rand(6, 16); j.t = Math.max(1, j.t - WORK_CUT); shift(g);
    const c = J.cells[(n.id + ((Math.random() * 3) | 0)) % J.cells.length].out; j.home = Math.random() < 0.5 ? { x: c.x, z: c.z } : { x: n.x, z: n.z }; if (Math.random() < 0.05) { j.run = 1; j.walk = j.pry = j.seen = 0; } return null;
  }
  if ((j.idle -= dt) > 0) return d2(n, j.home) > 1.5 ? j.home : null;
  const open = J.spots.filter((s) => !s.by || s.by.dead || s.by.gone || !s.by.jail || s.by.jail.at !== s); if (!open.length) { j.idle = 5; return null; }
  const s = open[(Math.random() * open.length) | 0]; s.by = n; j.at = s; j.k = rand(14, 24); j.walk = 0; return s;
}, null);

// ---- the ones who go and get them ----
// what somebody needs from a first responder: 'cuff', 'haul' to the door, 'heal' where he lies, or nothing
const need = (m) => (m.dead || m.gone ? null : m.jail ? (DOWN.has(m.cap) ? 'heal' : null) : m.cuff ? (m.car && m.car.seats[0] ? null : 'haul') : crook(m) ? (arrestable(m) ? 'cuff' : null) : !m.car && DOWN.has(m.cap) ? 'heal' : null);
const idle = (n) => !n.human && staff(n) && !n.car && !n.boss && !n.guard && !n.tgt && (n.order.type === 'patrol' || n.order.type === 'hold');
const back = (g, n) => { if (n.emt) { n.order = { type: 'hold', tile: g.hq.P, t: 0 }; n.arrived = false; n.dest = { x: J.release.x + rand(-1, 1), z: J.release.z + rand(-2, 2) }; } else setOrder(n, 'patrol', g.hq.P); };
// every two seconds: the EMTs go to anybody; an officer only to somebody of a gang who is down close by
function dispatch(g) {
  const busy = new Set(); let cops = 0; for (const n of g.actors) if (!n.human && !n.dead && !n.gone && n.order && n.order.type === 'arrest') { busy.add(n.order.m); if (!n.emt) cops++; }
  const pool = g.actors.filter(idle); if (!pool.length) return; let k = 0;
  for (const m of g.actors) {
    if (busy.has(m)) continue; const w = need(m); if (!w) continue; let best = null, bd = 1e9;
    for (const n of pool) { if (n.order.type === 'arrest') continue; const d = d2(n, m); if (!n.emt && (w === 'heal' || d > 70 || cops >= 3)) continue; const sc = n.emt && w !== 'heal' ? d + 60 : d; if (sc < bd) { bd = sc; best = n; } }
    if (!best) continue; if (!best.emt) cops++; best.order = { type: 'arrest', tile: g.hq.P, t: 0, m, k: 0, near: 0, car: null, carT: 0, noCar: false }; best.arrived = false; best.lane.hn = 0; best.dest = { x: m.x, z: m.z }; m.claim = best; if (++k >= 3) break;
  }
}
// the nearest car of theirs that stands still with nobody at the wheel and a seat free
function ride(g, n) {
  let best = null, park = null, bd = 45; for (const c of g.cars.live.values()) { if (!c.police || !PARKED[c.i].amb !== !n.emt || c.hp <= 0 || c.trip || c.seats[0] || Math.hypot(c.vx, c.vz) > 0.5 || ![1, 2, 3].some((k) => c.seats[k] === null)) continue; const d = d2(c, n); if (d < bd) { bd = d; best = c; } }
  for (const p of PARKED) { if (!p.police || p.amb || !p.there || p.box.off) continue; const d = d2(p, n); if (d < bd) { bd = d; park = p; } }
  return park ? g.cars.wake(park.i) : best;
}
function driveTo(g, n, c, p) {
  const way = plan(c, p.x, p.z, 'P'); if (!way) return false; g.cars.sit(n, c, 0); n.dest = { x: p.x, z: p.z };
  c.trip = { ...way, by: n, gx: p.x, gz: p.z, k: 0, t: 0, w0: 0, wait: 0, stuck: 0, back: 0, tries: 0, shift: 0, block: 0, pass: null }; return true;
}
const hold = (g, n, m) => { n.drag = m; m.dragger = n; n.cov = n.pk = 0; m.kx = m.kz = 0; m.hd = Math.atan2(m.x - n.x, m.z - n.z); g.near(n, ['gr', n.id]); };
// every step, for each of them on such a job
function respond(g, n) {
  const O = n.order, m = O.m, done = () => { if (n.drag) release(n); n.busy = false; if (m.claim === n) m.claim = null; back(g, n); };
  if (m.dead || m.gone || O.t > 300) return done(); if (n.car) return; // on the road: whoever is driving has it
  if (!staff(n) || n.tgt) { if (n.drag) release(n); n.busy = false; O.k = 0; return; } // knocked down, or in a fight: that comes first
  if (m.jail && !DOWN.has(m.cap)) return done();
  if (!m.cuff) { // get to him, and a few seconds of work
    const heal = !crook(m) || !!m.jail; if (heal ? !DOWN.has(m.cap) || m.car : !arrestable(m)) return done();
    n.dest.x = m.x; n.dest.z = m.z; if (d2(n, m) > 1.9) { n.busy = false; O.k = 0; return; }
    n.busy = true; if ((O.k += DT) < CUFF_T) return; n.busy = false; O.k = 0;
    if (heal) { fieldAid(g, m); if (m.human) m.human.say('A first responder patched you up', 'good'); return done(); }
    stabilize(g, m, n); return;
  }
  if (m.car) { // he is in a car already: drive it to the door, or take him out again
    const c = m.car; if (c.seats[0]) return; n.dest.x = c.x; n.dest.z = c.z; if (g.cars.near(n) !== c.i) return;
    if (!driveTo(g, n, c, J.doorOut)) { g.cars.leave(m); O.noCar = true; } return;
  }
  const far = d2(m, J.doorOut); if (far < 20) { O.near += DT; if ((far < 3.2 || O.near > 12) && d2(n, m) < 6) { book(g, m, n); return done(); } }
  if (n.drag !== m) { if (n.drag) release(n); if (m.dragger && m.dragger !== n) return done(); /* somebody else has him */ n.dest.x = m.x; n.dest.z = m.z; if (d2(n, m) < 1.9) hold(g, n, m); return; }
  if (far > 70 && !O.noCar) { // too far to drag him: into the nearest car of theirs
    if (O.carT < g.time) { O.carT = g.time + 3; O.car = ride(g, n); } const c = O.car;
    if (c && c.hp > 0 && !c.seats[0]) {
      n.dest.x = c.x; n.dest.z = c.z; if (g.cars.near(n) !== c.i) return; const s = [1, 2, 3].find((k) => c.seats[k] === null); if (s === undefined) { O.car = null; return; }
      release(n); m.loaded = true; g.cars.sit(m, c, s); if (!driveTo(g, n, c, J.doorOut)) { g.cars.leave(m); O.noCar = true; } return;
    }
  }
  n.dest.x = J.doorOut.x; n.dest.z = J.doorOut.z;
}
// four guards who never leave their posts inside the walls, and two EMTs who wait by the ambulances
function wardens(g) {
  const P = g.pic; J.posts.forEach((p, i) => {
    if (g.actors.some((m) => m.guard === p && !m.dead && !m.gone)) { P.post[i] = g.time; return; } if (g.time - (P.post[i] ?? -99) < 25) return; P.post[i] = g.time;
    const m = g.spawnAI('P', { x: p.x, z: p.z }, 'shotgun'); m.yaw = p.yaw; m.guard = p; m.ward = true; m.order = { type: 'guard', tile: g.hq.P, t: 0 }; m.dest = { x: p.x, z: p.z }; m.grit = 0.95;
  });
}
function crew(g) {
  const P = g.pic; if (g.time - P.emtT < 20 || g.actors.filter((a) => a.emt && !a.human && !a.dead && !a.gone).length >= 2) return; P.emtT = g.time;
  const a = g.spawnAI('P', { x: J.release.x + rand(-1, 1), z: J.release.z + rand(-2, 2) }, null); a.emt = true; a.grit = 1; a.dest = { x: a.x, z: a.z };
}
// every step
export const prisonTick = safe((g) => {
  const P = g.pic; if (!J || !P) return;
  for (const n of g.actors) { if (n.dead) continue; if (n.cuff) n.downT = Math.max(n.downT, 0.5); if (n.human && n.fac === 'C') n.perpT = n.hotT > 0 || n.wantedT > 0 ? 180 : Math.max(0, (n.perpT || 0) - DT); if (n.human || !n.order) continue; if (n.order.type === 'arrest') respond(g, n); else if (n.drag && n.drag.cuff) release(n); }
  if ((P.t -= DT) <= 0) { P.t += 0.5; custody(g); }
});
// every two seconds, with the other commanders
export const prisonDuty = safe((g) => { if (!J || !g.pic || SANDBOX) return; vans(g); wardens(g); crew(g); dispatch(g); });

// ---- what a first responder starts a shift with ----
export function dutyKit(h) {
  const a = h.actor, d = Object.hasOwn(DUTIES, h.duty) ? h.duty : 'cop'; if (d === 'emt') { h.bandages = Math.max(h.bandages, 6); h.owned = {}; a.weapon = null; a.emt = true; if (!J) return; const c = [...h.g.cars.live.values()].find((k) => PARKED[k.i].amb && !k.seats[0] && !k.trip && k.hp > 0 && d2(k, PARKED[k.i]) < 6); if (c) h.g.cars.sit(a, c, 0); else { a.x = J.release.x + rand(-1, 1); a.z = J.release.z + rand(-2, 2); } return; } if (d !== 'guard' || !J) return;
  a.ward = true; const W = WEAPONS.shotgun; h.owned.shotgun = { mag: h.mag('shotgun') }; if (W.ammo && ITEMS[W.ammo]) put(h.inv, W.ammo, 18);
  a.x = J.staff.x + rand(-0.8, 0.8); a.z = J.staff.z + rand(-0.8, 0.8); a.yaw = J.staffYaw;
}
