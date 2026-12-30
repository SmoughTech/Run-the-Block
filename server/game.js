// The simulation: one city, everyone in it, thirty steps a second.
import { gatesTick, resetGates } from './gates.js';
import { prisonReset, prisonTick, prisonDuty } from './prison.js';
import { rec, clockIn } from './progress.js';
import { hangStart, hangTick } from './hang.js';
import { dragTick } from './drag.js';
import { fightTick } from './fight.js';
import { DT, WEAPONS, FAC, CREW_MIN, rivalOf, WIN_HOLD, rankOf, rankName, BASE_R, BAG_CUT, JOB_CUT, TEAM_GOAL } from '../shared/config.js';
import { levelOf, XP_RATE, XP_SPEEDS, CLASS_JOB, LEVELS, SPLIT, clevel, cxFor } from '../shared/classes.js';
import { ownWork, profileMsg } from './progress.js';
import { tradeOf, laterTick } from './chop.js';
import { TILES, tileAt, streetPoint, homeOf, groundAt, land } from '../shared/city.js';
import { rand, d2, r2 } from './util.js';
import { makeActor, flingTick, hurtTimers, refreshCap, fighting, fit } from './actor.js';
import { snapshotPose } from './combat.js';
import { updateAI, setOrder, leaveSquad } from './ai.js';
import { trafficTick } from './traffic.js';
import { dropClaim } from './drive.js';
import { tileTick, gangCommander, policeCommander, jit, own, needToWin, setOwner } from './turf.js';

import { ITEMS, LABS, BOLT, CASH } from '../shared/items.js';
import { itemsTick, dropAll } from './items.js';
import { tossTick, removeFrom } from './trunk.js';
import { labsTick, clearLabs } from './labs.js';
import { heistReset, banked, owed } from './heist.js';
import { supplyReset } from './supply.js';
import { partyTick, endTrade, leave, mates } from './party.js';
import { Cars } from './cars.js';
import { Casino } from './casino.js';
import { WAR, SANDBOX, BLADE } from '../shared/mode.js';
import { bladeReset, bladeTick, bladeWar, bladeDeath, GOAL } from './blade.js';
import { roomReset } from './oversee.js';
import { START_VALOR, VALOR_K, WIN_HOLD_F, CRATES } from '../shared/frontgame.js';
import { planesReset, planesTick } from './planes.js';
import { frontReset, frontTick, director as army, shellTick, held, needF, saveFront, restoreFront, storeWire } from './front.js';

export class Game {
  constructor(store) {
    this.store = store; this.xpSpeed = XP_SPEEDS.includes(store?.settings?.xp) ? store.settings.xp : 1; this.recs = new Map(); this.things = []; this.zones = []; this.time = 0; this.tickN = 0; this.id = 0; this.actors = []; this.byId = new Map(); this.humans = new Map(); this.pickups = []; this.pid = 0; this.events = []; this.shotT = -99; this.shotX = this.shotZ = 0; this.focus = { A: -1, B: -1, P: -1 }; this.worldDirty = true;
    this.tiles = TILES.map((t) => ({ ...t })); this.hq = {}; for (const t of this.tiles) if (t.kind === 'hq') this.hq[t.fac] = t; this.biz = this.tiles.filter((t) => t.kind !== 'hq');
    this.cars = new Cars(this); this.war = { no: 1, leader: null, hold: 0, over: 0, winner: null, started: Date.now(), last: null }; this.reset(); this.casino = new Casino(this, store?.war?.pot); if (store && store.war) this.restore(store.war);
  }
  get ms() { return Math.round(this.time * 1000); }
  nextId() { do { this.id = (this.id % 65000) + 1; } while (this.byId.has(this.id)); return this.id; }
  // ---- who hears about what ----
  near(p, e, r = 0) { this.events.push({ x: p.x, z: p.z, id: r ? 0 : p.id || 0, r: r || 200, e }); }
  all(e) { for (const h of this.humans.values()) h.events.push(e); }
  team(f, e) { for (const h of this.humans.values()) if (h.fac === f) h.events.push(e); }
  feed(h, text, cls) { h.events.push(['fd', text, cls]); }
  // `team` marks pay that is split with the gang. An officer keeps all of theirs
  // 'as is' is for XP that has already been through the rate. What is left of a point is kept for the next award
  award(h, xp, cash, why, team, asIs, job) {
    if (WAR) { cash = cash > 0 ? Math.max(1, Math.round(cash * VALOR_K)) : 0; team = false; }
    const big = xp > 20; if (!asIs) { const v = xp * XP_RATE * this.xpSpeed + (h.xpRest || 0); xp = Math.trunc(v + 1e-9); h.xpRest = v - xp; }
    const r = h.rank, G = this.gang[h.fac]; let theirs = 0; if (team && cash > 0 && G) { theirs = cash - Math.round(cash * JOB_CUT); cash -= theirs; this.bank(h.fac, theirs); }
    if (xp > 0 && h.fac && !(this.war?.over > 0)) rec(this, h).x += xp; h.profile.xp = Math.max(0, h.profile.xp + xp); if (xp > 0 && h.cls.c && h.profile.o === h.cls.c) this.train(h, xp * (ownWork(h.cls.c, why) || (job && job.includes(h.cls.c)) ? CLASS_JOB : 1)); h.cash = Math.max(0, h.cash + cash); h.dirty = true; h.events.push(['aw', why, xp, cash, theirs, big ? 1 : 0]); this.store?.touch(); if (h.rank > r) this.all(['fd', `${h.name} is now ${rankName(h.fac, h.rank)}`, 'good']);
  }
  // the class he is wearing learns from what he does
  train(h, xp) {
    const c = h.cls.c, q = (h.profile.cl[c] ||= { x: 0, p: -1 }), was = clevel(q.x); q.x = Math.min(cxFor(LEVELS), q.x + xp); const l = clevel(q.x); if (l <= was) return;
    h.dress(); h.events.push(['lv', c, l]); h.conn.json(profileMsg(h.profile, this)); if (l === LEVELS || l === SPLIT) h.again();
  }
  bank(f, v) { const G = this.gang[f]; G.money += v; this.worldDirty = true; for (const s of [0.5, 0.75, 0.9]) if (G.money >= TEAM_GOAL * s && (G.told || 0) < s) { G.told = s; this.all(['fd', `${FAC[f].name} have ${s * 100}% of the $${TEAM_GOAL.toLocaleString('en-US')} that wins the war`, f]); } }
  tileOf(a) { return this.tiles[tileAt(a.x, a.z)]; }
  // ---- people ----
  addActor(fac, pos, weapon, human) { const a = makeActor(this, fac, pos, weapon, human); a.order = { type: 'hold', tile: this.hq[fac] || this.tiles[0], t: 0 }; this.actors.push(a); this.byId.set(a.id, a); return a; }
  spawnAI(fac, pos, weapon) { return this.addActor(fac, pos, weapon, null); }
  addPickup(type, x, z, v = 0, tile = -1, y = 0) { const p = { id: ++this.pid, type, y: y > 0.3 || land.on ? r2(groundAt(x, z, y + 0.1)) : 0, x: r2(x), z: r2(z), t: this.time, v, tile }; this.pickups.push(p); this.all(this.pickupEvent(p)); const guns = this.pickups.filter((k) => k.type !== 'cash'); if (guns.length > 90) this.takePickup(guns[0]); }
  codeOf(type) { return type === 'cash' ? CASH : type === 'i:bolt' ? BOLT : type[1] === ':' ? ITEMS[type.slice(2)].n : WEAPONS[type].id; }
  pickupEvent(p) { const e = ['pk', p.id, this.codeOf(p.type), r2(p.x), r2(p.z), p.v, p.tile, r2(p.y)]; if (p.air) e.push(r2(p.vx), r2(p.vy), r2(p.vz)); return e; }
  // ---- cash: a bag brought home is split between whoever carried it and the gang; the AI carries for the gang alone
  takeBag(a, p) {
    const h = a.human, t = this.tiles[p.tile]; if (h && a.fac !== 'P' && a.bag && (a.bags || 1) >= h.bagLimit()) { h.say('You can only carry one bag. Take it to your headquarters first', 'warn'); return; } this.takePickup(p);
    if (a.fac === 'P') { if (h) this.award(h, 20, Math.round(p.v * BAG_CUT), 'Dirty money seized'); return; }
    a.bag += p.v; a.bags = (a.bags || 0) + 1; if (h) { h.dirty = true; h.say(`You are carrying $${a.bag}. Get it to your headquarters`, 'warn'); if (this.time - (h.bagXp || -99) > 1) { h.bagXp = this.time; } }
    if (t && t.owner && t.owner !== a.fac) { this.team(t.owner, ['fd', `The takings from the ${t.name} have been stolen`, 'gone']); if (h) this.award(h, 25, 0, 'Takings stolen'); }
  }
  dropBag(a) { if (a.crate) { const box = 'i:' + CRATES[a.crate].item; a.crate = 0; this.addPickup(box, a.x, a.z, 1, -1, a.y); if (a.human) a.human.dirty = true; } if (a.bag) { this.addPickup('cash', a.x, a.z, a.bag, -1, a.y); a.bag = a.bags = 0; if (a.human) a.human.dirty = true; } }
  bankBag(a) {
    const hq = this.hq[a.fac]; if (a.bag && a.fac === 'C' && a.human) { a.human.cash += a.bag; a.bag = a.bags = 0; a.human.dirty = true; return; } /* a civilian has no gang to bank it with: what he picks up is his */ if (!a.bag || a.fac === 'P' || !hq || (Math.hypot(a.x - hq.capX, a.z - hq.capZ) > BASE_R && homeOf(a.x, a.z, a.y)?.i !== hq.i)) return; const v = a.bag, cut = a.human ? Math.round(v * a.human.cutOf()) : 0; a.bag = a.bags = 0; this.bank(a.fac, v - cut); banked(this, a.fac, v);
    if (a.human) { const h = a.human; h.stats.runs = (h.stats.runs || 0) + 1; rec(this, h).money += v; const P = mates(h).filter((m) => m === h || (m.actor && !m.actor.dead)), each = Math.floor(cut / P.length); this.award(h, 40 + Math.min(60, v >> 4), cut - each * (P.length - 1), `Delivered $${v}`); for (const m of P) if (m !== h) this.award(m, 15, each, `${h.name} delivered $${v}`); h.events.push(['tm', v - cut]); }
  }
  takePickup(p) { if (p.from) { removeFrom(this, p); return; } const i = this.pickups.indexOf(p); if (i >= 0) this.pickups.splice(i, 1); this.all(['pg', p.id]); }
  pickupNear(x, z, r, type, y = 0) { let b = null; for (const p of this.pickups) { if (Math.abs(p.y - y) > 1.6) continue; if (type === 'cash' ? p.type !== 'cash' : type === 'gun' ? !WEAPONS[p.type]?.burst : type === 'loot' && p.type === 'cash') continue; /* gun: one the AI knows how to use */ const d = Math.hypot(p.x - x, p.z - z); if (d < r) { r = d; b = p; } } return b; }
  noise(x, z) {
    this.shotT = this.time; this.shotX = x; this.shotZ = z; const t = this.tiles[tileAt(x, z)]; if (t.kind !== 'hq') t.heat = Math.min(40, t.heat + 0.7);
    for (const n of this.actors) { if (n.dead || n.human) continue; const d = Math.hypot(n.x - x, n.z - z); if (d > 60) continue; if (n.fac === 'C') { if (d < 45) { if (!n.panic) { n.panic = true; n.fleeTo = null; if (Math.random() < 0.4) n.cowerT = rand(1.5, 5); } n.calmT = rand(14, 22); } } else if (d < 40 && n.tgt && n.react > 0.4) n.react = rand(0.05, 0.4); }
  }
  onHit(s, a) {
    s.shotFac = a.fac; a.lastHitBy = s; a.lastHitT = this.time; if (s.fac === 'P') a.copHitT = 5;
    if (s.human) { if (s.human.fx.has('markhit') && a.fac !== s.fac && a.fac !== 'C') a.spotT = this.time + 6; a.assists.set(s.human, this.time); s.marks.set(a, this.time + 8); if (a.fac === 'C' && s.fac !== 'P') { if (s.wantedT <= 0) this.feed(s.human, 'You shot a civilian. The police want you', 'gone'); s.wantedT = 60; } }
    if (a.human) { a.threats.set(s, this.time + 12); a.human.events.push(['ow', r2(Math.atan2(s.x - a.x, s.z - a.z))]); }
  }
  onDeath(a, why) {
    const k = a.lastHitBy && this.time - a.lastHitT < 40 && why !== 'changed sides' ? a.lastHitBy : null, t = this.tileOf(a); if (t.kind !== 'hq') t.heat = Math.min(40, t.heat + (a.fac === 'C' ? 4 : 2)); if (a.boss) leaveSquad(this, a, 'from your crew is dead');
    if (BLADE && why !== 'changed sides') bladeDeath(this, a);
    const kh = k && k.human, bad = a.fac === 'C' || (kh && kh.fac === 'P' && a.crimT <= 0 && a.wantedT <= 0);
    if (kh) { if (bad) this.award(kh, -40, -100, a.fac === 'C' ? 'Civilian killed' : 'Unlawful killing'); else { kh.stats.kills++; rec(this, kh).kills++; this.award(kh, a.human ? 60 : 25, a.human ? 75 : 25, 'Killed ' + (a.human ? a.human.name : FAC[a.fac].one), true, false, tradeOf(k, a)); const o = kh.owned[k.weapon]; if (kh.fx.has('feed') && o && !WEAPONS[k.weapon].melee && !WEAPONS[k.weapon].rocket) o.mag = Math.min(kh.mag(k.weapon), o.mag + 10); if (kh.fx.has('flow') && tradeOf(k, a).includes('enforcer') && !k.dead) k.blood = Math.min(100, k.blood + 25); } }
    else if (k && k.boss?.human && !bad) this.award(k.boss.human, a.human ? 40 : 20, 0, 'Your crew took one down');
    if (!bad) for (const [h, at] of a.assists) if (h !== kh && this.time - at < 30 && h.fac !== a.fac) this.award(h, 15, 15, 'Assist', true); a.assists.clear();
    if (a.human) { const h = a.human; h.stats.deaths++; h.release(); h.fell = true; h.wait = 6; h.disg = false; h.job = null; h.buff = {}; a.riot = false; endTrade(h, 'Trade over'); dropAll(this, h, a); if (WAR) h.cash = Math.floor(h.cash * 0.8); else { const v = Math.floor(h.cash); if (v > 0) this.addPickup('cash', a.x, a.z, v, -1, a.y); h.cash = 0; } /* in the city, all the money he had on him lies where he fell */ h.dirty = true; h.act = 0; h.actKind = null; h.conn.json({ t: 'dead', by: k ? (kh ? kh.name : FAC[k.fac].one) : null, f: k ? k.fac : null, why }); }
    if (a.human || kh) this.all(['kl', kh ? kh.name : k ? FAC[k.fac].one : '', k ? k.fac : '', a.human ? a.human.name : FAC[a.fac].one, a.fac, why === 'curb stomped' ? 'Curb stomp' : k && a.hitWith ? a.hitWith : k && k.weapon ? WEAPONS[k.weapon].name : why]);
  }
  removeHuman(h) { endTrade(h, `${h.name} left`); leave(h); if (!WAR) h.keep(); else if (h.actor && !h.actor.dead) dropAll(this, h, h.actor); /* in the city, whoever leaves takes what he has with him */ this.casino.gone(h); h.release(); if (h.actor) { if (h.actor.car) this.cars.leave(h.actor); this.dropBag(h.actor); h.actor.gone = true; } this.humans.delete(h.key); this.tallyVotes(); this.worldDirty = true; }
  tallyVotes() { for (const f of ['A', 'B', 'P']) { const c = new Map(); for (const h of this.humans.values()) if (h.fac === f && h.vote >= 0) c.set(h.vote, (c.get(h.vote) || 0) + 1); let best = -1, n = 0; for (const [t, k] of c) if (k > n) { n = k; best = t; } if (best !== this.focus[f]) { this.focus[f] = best; if (best >= 0) this.team(f, ['fd', `Target called: the ${this.tiles[best].name}`, 'warn']); } } }
  // ---- wars ----
  reset() {
    for (const t of this.things) this.all(['tx', t.id]); this.things = []; this.zones = []; clearLabs(this);
    this.cars.reset(); resetGates(this); for (const a of this.actors) a.gone = true; this.actors.length = 0; this.byId.clear(); for (const p of [...this.pickups]) this.takePickup(p); this.gang = { A: { money: 150, last: -99, lastBuy: -99, taken: 0 }, B: { money: 150, last: -99, lastBuy: -99, taken: 0 } }; this.lastCop = -99; this.tileT = 0; this.cmdT = 1; this.civT = 0; this.wageT = 60;
    if (BLADE) { frontReset(this); this.planes = []; this.bombs = []; this.planeT = 0; bladeReset(this); return; } /* nothing flies or drives in the valley */
    if (WAR) { frontReset(this); planesReset(this); if (SANDBOX) roomReset(this); return; }
    for (const t of this.biz) { Object.assign(t, { prog: 0, lockT: 0, heat: 0, calmT: 0, called: false, warned: false, contested: false, present: null, men: null, safe: 0, bagT: rand(20, 60) }); setOwner(this, t, null); } if (!WAR) { heistReset(this); supplyReset(this); } for (const f of ['A', 'B', 'P']) Object.assign(this.hq[f], { owner: f, lockT: 0, heat: 0, prog: 0 });
    for (const f of ['A', 'B']) for (let i = 0; i < CREW_MIN; i++) setOrder(this.spawnAI(f, jit(this.hq[f], 6), 'pistol'), 'patrol', this.hq[f]); for (let i = 0; i < 6; i++) setOrder(this.spawnAI('P', jit(this.hq.P, 6), i < 5 ? 'pistol' : 'shotgun'), 'patrol', this.hq.P); this.hangAt = { A: 0, B: 0 }; hangStart(this); prisonReset(this);
  }
  newWar() { const w = this.war; for (const h of this.humans.values()) { h.release(); h.actor = null; h.wait = 0; h.fell = false; h.cash = WAR ? START_VALOR : 200; h.up = {}; h.chop = {}; h.inv = []; h.buff = {}; h.disg = false; h.job = null; endTrade(h); h.vote = -1; h.stats = { kills: 0, deaths: 0, caps: 0, aids: 0 }; h.dirty = true; h.conn.json({ t: 'war', no: w.no + 1 }); } this.recs.clear(); this.reset(); this.casino.clear(); this.tallyVotes(); this.war = { no: w.no + 1, leader: null, hold: 0, over: 0, winner: null, started: Date.now(), last: w.winner }; this.saveSoon(); }
  restore(s) { try { Object.assign(this.war, { no: s.no, started: s.started, last: s.last, leader: s.lead || null, hold: +s.hold || 0 }); s.owners.forEach((f, i) => { const t = this.tiles[i]; if (t && t.kind !== 'hq' && (f === 'A' || f === 'B')) t.owner = f; }); for (const t of this.tiles) if (t.bank) t.owner = t.bank; /* a bank is never anybody else's */ if (WAR) restoreFront(this, s.front); (s.labs || []).forEach((b, i) => { const t = this.tiles[i]; if (b && LABS[b.k] && t?.tall && t.owner) t.lab = b; }); for (const f of ['A', 'B']) this.gang[f].money = s.money[f] || 150; for (const [k, r] of s.recs || []) this.recs.set(k, r); } catch { /* an unreadable save just means a fresh war */ } }
  // a war that has just been won is saved as the next one, so a restart cannot bring it back or pay it twice
  save() { if (!WAR) for (const h of this.humans.values()) h.keep(); if (this.war.over > 0) return { no: this.war.no + 1, started: Date.now(), last: this.war.winner, owners: [], money: {}, recs: [] }; return { ...(WAR ? { front: saveFront(this) } : null), lead: this.war.leader, hold: this.war.hold, no: this.war.no, started: this.war.started, last: this.war.last, owners: this.tiles.map((t) => t.owner), labs: this.tiles.map((t) => t.lab || 0), money: { A: Math.floor(this.gang.A.money + owed(this, 'A')), B: Math.floor(this.gang.B.money + owed(this, 'B')) }, pot: Math.floor(this.casino.pot), recs: [...this.recs] }; }
  saveSoon() { this.store?.touch(); }
  // ---- one step ----
  step() {
    this.time += DT; this.tickN++; const A = this.actors; for (const h of this.humans.values()) h.tick();
    for (const a of A) { hurtTimers(this, a, DT); if (!a.human) updateAI(this, a, DT); else refreshCap(a); }
    for (let i = 0; i < A.length; i++) { const a = A[i]; if (a.dead || a.car || a.y > 0.5 || a.cap === 'crawl') continue; for (let k = i + 1; k < A.length; k++) { const b = A[k], dx = b.x - a.x, dz = b.z - a.z; if (dx > 0.7 || dx < -0.7 || dz > 0.7 || dz < -0.7 || b.dead || b.car || b.y > 0.5 || (!a.human && !b.human && (a.slip > this.time || b.slip > this.time))) continue; const d = Math.hypot(dx, dz); if (d < 0.7 && d > 0.001) { const s = (0.7 - d) / d * 0.5; if (!a.human) { a.x -= dx * s; a.z -= dz * s; } if (!b.human) { b.x += dx * s; b.z += dz * s; } } } }
    this.cars.tick(); gatesTick(this, DT); dragTick(this); if (!WAR) prisonTick(this); fightTick(this); flingTick(this); if (BLADE) bladeTick(this); else if (WAR) { shellTick(this); planesTick(this, DT); } itemsTick(this); tossTick(this); if (this.tickN % 15 === 0) { partyTick(this); labsTick(this); } this.casino.tick(); this.director();
    for (let i = A.length - 1; i >= 0; i--) { const a = A[i]; if (a.gone) { dropClaim(this, a); if (a.car) { const c = a.car; this.cars.leave(a); if (a.fac === 'C') c.idle = 1e3; } if (a.bag || a.crate) this.dropBag(a); if (a.boss) leaveSquad(this, a); A.splice(i, 1); this.byId.delete(a.id); continue; } const s = snapshotPose(a); s.ms = this.ms; a.hist.push(s); if (a.hist.length > 18) a.hist.shift(); }
  }
  director() {
    this.tileT -= DT; this.cmdT -= DT; this.civT -= DT; this.wageT -= DT; if (this.tileT <= 0) { this.tileT += 0.5; if (!(this.war.over > 0)) clockIn(this, 0.5); if (SANDBOX) { /* nothing is taken or won in the lab */ } else if (BLADE) bladeWar(this); else if (WAR) frontTick(this); else tileTick(this); laterTick(this); this.worldDirty = true; } if (this.war.over > 0) return;
    if (this.cmdT <= 0) {
      this.cmdT = 2; if (SANDBOX || BLADE) { /* nobody is in command */ } else if (WAR) { army(this, 'A'); army(this, 'B'); } else { gangCommander(this, 'A'); gangCommander(this, 'B'); policeCommander(this); prisonDuty(this); } for (const h of this.humans.values()) { const a = h.actor; if (a) for (const m of [a.threats, a.marks]) for (const [k, t] of m) if (t < this.time || k.dead) m.delete(k); if (h.squad.length) h.dirty = true; }
      let dead = this.actors.filter((n) => n.dead); for (const n of dead) if (n.deadT > 45 || (dead.length > 40 && n.deadT > 15)) n.gone = true; for (const p of [...this.pickups]) if (p.tile < 0 && this.time - p.t > (p.type === 'cash' ? 240 : 120)) this.takePickup(p);
    }
    if (this.wageT <= 0) { this.wageT = 60; for (const h of this.humans.values()) if (h.actor && !h.actor.dead) this.award(h, 5, Math.round((h.fac === 'P' ? 60 : 20 + own(this, h.fac) * (WAR ? 3 : 5)) * (1 + h.st('wage'))), WAR ? 'For holding on' : 'Wages'); }
    if (this.civT <= 0 && !WAR) { // bystanders live near players: about a dozen each, sixty in all
      this.civT = 0.5; trafficTick(this); const P = [...this.humans.values()].filter((h) => h.actor && !h.actor.dead).map((h) => h.actor), civ = this.actors.filter((n) => n.fac === 'C' && !n.human && !n.dead && !n.hang && !(n.car && n.car.trip)); hangTick(this); for (const n of civ) if (!P.some((p) => d2(p, n) < 200)) n.gone = true;
      if (P.length && civ.length < 60) { const p = P[(Math.random() * P.length) | 0]; if (civ.filter((n) => d2(n, p) < 150).length < 14) { const s = streetPoint(p.x, p.z, 45, 140); if (!P.some((q) => d2(q, s) < 40)) this.spawnAI('C', s, null); } }
    }
  }
  world() {
    const cnt = (f) => this.actors.reduce((c, n) => c + (n.fac === f && fighting(n) ? 1 : 0), 0), inc = (f) => this.biz.reduce((c, t) => c + (t.owner === f && t.lockT <= 0 ? t.income : 0), 0);
    return { t: 'w', tiles: this.tiles.map((t) => [t.owner || 0, Math.floor(t.prog || 0), t.progFac || 0, Math.ceil((t.bank ? t.vaultT : t.lockT) || 0), /* for a bank: how long until its vault can be opened again */ t.heat >= 6 ? 1 : 0, t.contested ? 1 : 0, WAR ? storeWire(this, t) : t.lab ? [t.lab.k, t.lab.sup, t.lab.out, Math.round(t.lab.prog * 100)] : 0]), g: Object.fromEntries(['A', 'B'].map((f) => [f, { m: Math.floor(this.gang[f].money), i: inc(f), n: cnt(f), h: own(this, f) }])), p: cnt('P'), war: { no: this.war.no, lead: this.war.leader, left: Math.ceil((WAR ? WIN_HOLD_F : WIN_HOLD) - this.war.hold), over: Math.ceil(this.war.over), win: this.war.winner, how: this.war.how || 0, need: WAR ? needF(this) : needToWin(this), last: this.war.last }, focus: this.focus, want: this.want || '', pot: Math.floor(this.casino.pot), ...(BLADE ? { sc: [this.score.A, this.score.B, GOAL] } : null) };
  }
  roster() { return { t: 'ro', p: [...this.humans.values()].map((h) => [h.name, h.fac, h.rank, h.stats.kills, h.stats.deaths, h.stats.caps, h.stats.aids, h.conn.ping | 0, levelOf(h.profile.xp), h.fit]) }; }
  mapFor(f) { const u = []; for (const n of this.actors) { if (n.dead) continue; const aid = f === 'P' && !WAR && !n.car && !n.jail && !n.cuff && (n.cap === 'crawl' || n.cap === 'helpless' || n.cap === 'out'); /* 3: somebody an EMT is wanted for */ if (n.fac === 'C' && !aid) continue; const mine = n.fac === f; if (!mine && !aid && !n.bag && !(n.spotT > this.time) && (n.hotT <= 0 || (n.human && (n.human.fx.has('ghost') || n.human.disg)))) continue; /* whoever has the money is known to everyone */ u.push([Math.round(n.x), Math.round(n.z), n.fac, n.human ? 1 : 0, mine && n.human && !bodyOK(n) ? 1 : n.bag ? 2 : aid ? 3 : 0]); } return { t: 'mp', u }; }
}
const bodyOK = (a) => fit(a) || a.cap === 'stand' || a.cap === 'hop';
export { rivalOf, rankOf };
