// A connected player: what they own, what they press, what they are allowed to do.
import { grab } from './drag.js';
import { fightStep, grapple, learn } from './fight.js';
import { moveSlow } from '../shared/fight.js';
import { change, profileMsg, rec } from './progress.js';
import { levelOf, perksOf, worn, upgrade, classOf } from '../shared/classes.js';
import { sellCar, pickPocket } from './chop.js';
import { los2D } from '../shared/city.js';
import { RESPAWN_COST, DT, BTN, SPEED, WEAPONS, FAC, RESPAWN, SPAWN_SHIELD, AID_TIME, BANDAGE_TIME, MAX_BANDAGES, VEST_HP, PRICE, BAG_CUT, PARTS, PART_NAMES, MAX_POLICE, TEAM_GAP, rankOf, SQUAD_MAX, RECRUIT_COST, rivalOf, clamp, BASE_R, UPGRADES, magOf } from '../shared/config.js';
import { seatView } from '../shared/car.js';
import { ducked, tucked, stepMove, cameraAt, eyeHeight, gunHeight, shotSpread, isSprint, canUseGun, blindMode, blindTop, blindGun, BLIND_SPREAD, bloomAfter, bloomRest } from '../shared/move.js';
import { cars as PARKED, garageAt, atPost, collide, homeOf, roomOf, roomSpot } from '../shared/city.js';
import { phaseStep } from '../shared/rig.js';
import { Vector3 } from 'three';
import { MODELS, shapeOf, fixCost, ownLabel } from '../shared/car.js';
import { load, lid, bigs } from './trunk.js';
import { d2, r2 } from './util.js';
import { refreshCap, bandage, fieldAid, patchUp, kill, fit, bodyState, dropGun, knockdown, damagePart } from './actor.js';
import { fire, sight, seatMuzzle } from './combat.js';
import { leaveSquad } from './ai.js';
import { arrestable, stabilize, prisonUse, dutyKit, gateUse } from './prison.js';
import { DUTIES } from '../shared/prison.js';
import { ITEMS } from '../shared/items.js';
import { put, takeOut, count, shown, jobTick, buffs, melee, rocket, disarm } from './items.js';
import { leave } from './party.js';
import { deal, setUp, useLab, nearLab } from './labs.js';
import { jit } from './turf.js';
import { WAR, BLADE, THIRD, SANDBOX } from '../shared/mode.js';
import { bladeStep } from './blade.js';
import { newBlade, bladeSlow } from '../shared/blade.js';
import { usePlane } from './planes.js';
import { CRATES, CRATE_OF, START_VALOR, HELM_HP } from '../shared/frontgame.js';
import { deliver, takeStock } from './supply.js';
import { buyFront, deposit, canStart, startAt, storeAt } from './front.js';
const cam = THIRD ? { third: true } : {}; // Sword and Bow is played from over the shoulder

export class Human {
  constructor(g, conn, name, profile, key) {
    Object.assign(this, { g, conn, name, profile, key, fac: null, actor: null, squad: [], cmds: [], ack: 0, tokens: 8, lastB: 0, cool: 0, bloom: 0, hip: 0, owned: {}, bandages: 2, act: 0, actKind: null, wait: 0, dirty: true, vote: -1, stats: { kills: 0, deaths: 0, caps: 0, aids: 0 }, known: new Map(), events: [], up: {}, cash: WAR ? START_VALOR : Number.isFinite(profile.cash) ? Math.max(0, profile.cash) : 200, protect: 0, viewMs: 0, inv: !WAR && Array.isArray(profile.inv) ? profile.inv : [], buff: {}, party: null, trade: null, asked: null, job: null, disg: false, heavy: false, fit: '', fx: new Set(), pk: {}, cls: { c: '', l: 0, p: -1 }, chop: {} }); upgrade(profile);
  }
  // ---- what the outfit they have on lets them do
  dress() { const w = this.cls = worn(this.profile), P = perksOf(w.c, w.l, w.p); this.fit = w.fit; this.fx = P.fx; this.pk = P.st; this.dirty = true; }
  st(k) { return this.pk[k] || 0; }
  bagLimit() { return this.fx.has('threebags') ? 3 : this.fx.has('twobags') ? 2 : 1; }
  cutOf() { return Math.round((BAG_CUT + this.st('cut')) * 100) / 100; }
  maxBand() { return MAX_BANDAGES + this.st('band'); }
  character(m) { // unlock something, change clothes or looks
    const a = this.actor; if (!change(this.profile, m)) return; this.g.store?.touch(); this.conn.json(profileMsg(this.profile, this.g)); if (!a || a.dead || (m.t === 'cp' && this.profile.o !== m.i)) return;
    if (this.shopTile()?.kind !== 'hq' || a.car) { this.say('You change when you are next at your base or come back', 'dead'); return; } this.dress(); for (const h of this.g.humans.values()) h.known.delete(a.id); // everyone meets them again
  }
  get rank() { return rankOf(this.profile.xp); }
  // what they carry is written into what is kept of them, so it is still theirs after they leave or the server restarts
  keep() { if (WAR) return; const p = this.profile, a = this.actor; p.cash = Math.floor(this.cash); p.inv = this.inv; if (this.fac) p.fac = this.fac; if (a && !a.dead && !a.jail && !a.cuff) p.guns = this.owned; else if (a) p.guns = null; }
  // what a first responder is on duty as: it counts from the next time they deploy
  setDuty(d) { if (typeof d !== 'string' || !Object.hasOwn(DUTIES, d) || d === this.duty) return; this.duty = d; this.profile.duty = d; this.dirty = true; if (this.fac === 'P' && this.actor && !this.actor.dead) this.say(`You go on duty as ${DUTIES[d]} the next time you deploy`); }
  inCustody() { const a = this.actor; if (!a || a.dead || !(a.cuff || a.jail)) return false; this.say('Not while you are in custody', 'warn'); return true; }
  say(text, cls = 'dead') { this.g.feed(this, text, cls); }
  // the city: back as what they were when they left, or as a civilian
  arrive() { const p = this.profile; this.fac = ['A', 'B', 'P'].includes(p.fac) ? p.fac : 'C'; if (typeof p.duty === 'string') this.duty = p.duty; this.conn.json({ t: 'side', f: this.fac }); this.g.worldDirty = true; }
  // joining or leaving a gang or the first responders without dying for it. To join you go to their base; anybody can walk away from anywhere
  enlist(fac) {
    const g = this.g, a = this.actor; if (WAR || !['A', 'B', 'P', 'C'].includes(fac) || fac === this.fac || !a || a.dead || a.car || this.inCustody()) return;
    if (fac !== 'C') { const t = g.hq[fac]; if (!t || Math.hypot(a.x - t.outX, a.z - t.outZ) > 14) { this.say(`Go to the base of the ${FAC[fac].name} to join them`, 'warn'); return; } if (fac === 'P' && (a.wantedT > 0 || a.hotT > 0)) { this.say('Not while you are wanted', 'warn'); return; } if (fac === 'P' && [...g.humans.values()].filter((h) => h.fac === 'P').length >= MAX_POLICE) { this.conn.json({ t: 'full', f: fac }); return; } }
    const was = this.fac; leave(this); this.release(); a.fac = this.fac = fac; a.emt = a.ward = false; this.profile.fac = fac; this.vote = -1; this.dirty = true; this.again(); this.conn.json({ t: 'fac', f: fac }); g.tallyVotes(); g.worldDirty = true; g.all(g.roster());
    g.all(['fd', fac === 'C' ? `${this.name} left the ${FAC[was].name}` : `${this.name} joined the ${FAC[fac].name}`, fac === 'C' ? 'dead' : fac]);
  }
  join(fac) {
    if (!WAR && this.actor && !this.actor.dead) { this.enlist(fac); return; } const g = this.g; if (!(WAR ? ['A', 'B'] : ['A', 'B', 'P', 'C']).includes(fac) || fac === this.fac || this.inCustody()) return; const n = (f) => [...g.humans.values()].filter((h) => h !== this && h.fac === f).length;
    if (fac === 'P' ? n('P') >= MAX_POLICE : WAR && !SANDBOX && n(fac) >= n(rivalOf(fac)) + TEAM_GAP) { this.conn.json({ t: 'full', f: fac }); return; }
    if (this.actor && !this.actor.dead) kill(g, this.actor, null, 'changed sides'); leave(this); g.casino.gone(this); this.fell = false; this.fac = fac; if (!WAR) this.profile.fac = fac; this.vote = -1; this.wait = this.actor ? RESPAWN : 0; this.actor = null; this.dirty = true; this.conn.json({ t: 'side', f: fac }); g.tallyVotes(); g.worldDirty = true;
  }
  canDeploy(t) {
    if (!WAR && this.fac === 'C') return true; if (!t || !this.fac) return false; if (WAR) return canStart(this.g, this.fac, t); if (t.kind === 'hq') return t.fac === this.fac; if (t.owner !== this.fac || t.lockT > 0 || t.contested) return false;
    return !this.g.actors.some((m) => fit(m) && m.fac === rivalOf(this.fac) && Math.hypot(m.x - t.capX, m.z - t.capZ) < 35);
  }
  giveUp() { const a = this.actor; if (a && !a.dead && !this.inCustody()) kill(this.g, a, null, 'gave up'); } // Respawn in the menu: dead like any other death, with the same wait and the same loss
  deploy(i) {
    const g = this.g, civ = !WAR && this.fac === 'C', open = civ ? g.biz.filter((q) => !(q.lockT > 0) && !q.contested) : null, t = civ ? (open.length ? open : g.biz)[Math.floor(Math.random() * (open.length || g.biz.length))] : g.tiles[i]; /* a civilian starts on the street outside some shop */ if (!this.fac || this.wait > 0 || (this.actor && !this.actor.dead)) return; if (!this.canDeploy(t)) { this.say('You cannot deploy there right now', 'warn'); return; }
    if (WAR) { this.fell = false; startAt(g, t); }
    if (this.fell) { this.fell = false; const G = g.gang[this.fac], v = G ? Math.min(RESPAWN_COST, Math.floor(G.money)) : 0; if (v > 0) { G.money -= v; g.worldDirty = true; this.say(`Your return cost the ${FAC[this.fac].name} $${v}`); } } // a broke gang pays what it has, and nobody is ever locked out
    const a = this.actor = g.addActor(this.fac, t.kind === 'hq' || civ ? jit(t, 5) : roomSpot(t, true), 'pistol', this); a.seed = this.profile.seed; this.buff = {}; this.job = null; this.disg = this.heavy = false; this.dress(); a.yaw = Math.atan2(-a.x, -a.z); a.shield = SPAWN_SHIELD; if (WAR && !THIRD) a.helm = HELM_HP; a.ready = 0.5;
    if (BLADE) { a.weapon = 'sword'; a.bl = newBlade(); this.owned = { sword: { mag: 1 }, bow: { mag: 1 } }; } /* a sword and a bow, and nothing else is to be had */ else { const G = this.profile.guns, mine = G && typeof G === 'object' ? Object.fromEntries(Object.entries(G).filter(([k, o]) => WEAPONS[k] && k !== 'sword' && k !== 'bow' && o && typeof o === 'object')) : null; this.profile.guns = null; /* the guns they left with, once */ this.owned = mine && Object.keys(mine).length ? mine : civ ? {} : { pistol: { mag: this.mag('pistol') } }; /* a civilian has no gun but one he came by */ if (!this.owned[a.weapon]) a.weapon = null; put(this.inv, 'a9', Math.max(0, 36 - count(this, 'a9'))); } this.bandages = Math.max(this.bandages, 2); if (!WAR && this.fac === 'P') dutyKit(this); this.cmds.length = 0; this.cool = 0.3; this.act = 0; this.dirty = true; this.conn.json({ t: 'go', id: a.id, yaw: r2(a.yaw) });
  }
  get level() { return levelOf(this.profile.xp); }
  locked(w) { const l = WEAPONS[w]?.lvl || 1; if (this.level >= l) return false; this.say(`${WEAPONS[w].name}: ${WAR ? 'from rank' : 'unlocks at level'} ${l}`, 'warn'); return true; }
  // one floor is a jarring landing, two hurts, and the roof breaks legs
  land(v) { v *= 1 - this.st('land'); const g = this.g, a = this.actor, d = { x: 0, y: -1, z: 0 }; g.near(a, ['bump', a.id, r2(v)], 40); a.hitWith = 'A long fall'; if (v > 3) knockdown(a, 1.5, null); for (const p of ['legLL', 'legRL']) if (!a.dead) damagePart(g, a, p, v * 11, d); this.dirty = true; }
  takes() { const B = this.buff; return (B.downers ? 0.75 : 1) * (B.mix ? 0.65 : 1) * (1 - this.st('tough')) * (this.fx.has('cover') && (this.actKind === 'aid' || this.actor?.drag) ? 0.75 : 1); } // the share of any hit that gets through what they are on
  again() { for (const h of this.g.humans.values()) h.known.delete(this.actor.id); }
  expose() { if (this.disg) { this.disg = false; this.again(); this.say('Your disguise is gone', 'warn'); } if (this.actor.hotT < 1) this.actor.crimT = 60; }
  // a new gun takes the place of the one worn the same way, which goes on the ground with what is loaded in it
  arm(w, o) { const g = this.g, a = this.actor, W = WEAPONS[w]; for (const k of Object.keys(this.owned)) if (k !== w && WEAPONS[k].slot === W.slot) { g.addPickup(k, a.x, a.z, this.owned[k].mag + 1, -1, a.y); delete this.owned[k]; if (a.weapon === k) a.weapon = null; } this.owned[w] = o; if (a.weapon !== w) { a.weapon = null; this.equip(w); } this.dirty = true; }
  mag(w) { return magOf(w, this.up); }
  res(w) { const W = WEAPONS[w]; return !W ? 0 : W.ammo ? count(this, W.ammo) : this.owned[w]?.res || 0; } // rounds left for it
  fitsIn(id, n) { return !put(this.inv.map((s) => ({ ...s })), id, n); }
  // ---- a box of supplies takes both arms: guns are put away until it is down again
  lift(kind = 1) { const a = this.actor; if (!a || a.dead || a.car || a.crate) return false; if (!a.leftOK || !a.rightOK || a.cap !== 'stand' || a.drag) { this.say('You need both hands for a box', 'warn'); return false; } this.drawn = a.weapon; a.weapon = null; a.reloadT = 0; a.crate = kind; a.crateFrom = -1; this.dirty = true; return true; }
  setDown(ground = true) { const a = this.actor; if (!a?.crate) return; const box = 'i:' + CRATES[a.crate].item; a.crate = 0; this.dirty = true; if (ground) this.g.addPickup(box, a.x + Math.sin(a.yaw) * 0.5, a.z + Math.cos(a.yaw) * 0.5, 1, -1, a.y); const w = this.drawn; this.drawn = null; if (!a.weapon && w && this.owned[w]) this.equip(w); }
  stow() { // into the facility, into the trunk, or down on the ground
    if (WAR && deposit(this)) return;
    const g = this.g, a = this.actor, t = nearLab(g, a); if (t?.lab && t.owner === this.fac) { useLab(this); return; } if (!WAR && deliver(this)) return;
    const c = g.cars.trunk(a); if (c) { lid(g, c, true); if (!load(g, c, 'i:' + CRATES[a.crate].item, 1)) { this.say('That trunk is full', 'warn'); return; } this.setDown(false); this.say(`In the trunk: ${bigs(c)} of ${shapeOf(c).big}`, 'good'); return; } this.setDown();
  }
  lostGun(type) { delete this.owned[type]; this.dirty = true; }
  // bare hands: whatever he holds goes away
  holster() { const a = this.actor; if (!a || a.dead || a.car || !a.weapon) return; a.weapon = null; a.reloadT = 0; a.reloadK = -1; this.cool = 0.2; this.dirty = true; }
  equip(type, now = false) {
    const a = this.actor; if (a?.held > 0 && !now) return; if (!a || a.dead || !this.owned[type] || a.weapon === type) return; if (a.crate) { this.drawn = null; this.setDown(); } if (!a.rightOK && !WEAPONS[type].side) { this.say('You need your right arm for that', 'warn'); return; }
    a.weapon = type; a.reloadT = 0; this.cool = 0.35; this.dirty = true;
  }
  reload() { const a = this.actor, o = a && this.owned[a.weapon]; if (!o || a.dead || a.reloadT > 0 || this.res(a.weapon) <= 0 || o.mag >= this.mag(a.weapon)) return; a.reloadT = this.reloadTime(a.weapon); this.dirty = true; }
  reloadTime(w) { const a = this.actor; return WEAPONS[w].reload * (a.leftOK && a.rightOK && !a.drag ? 1 : 1.8) * (this.up.hands ? 0.67 : 1) * (1 - this.st('reload')); }
  grab() { const a = this.actor; if (a?.crate) { this.setDown(); return; } if (!a || a.dead || a.car || this.g.time - (this.grabAt || -9) < 0.3) return; this.grabAt = this.g.time; const had = !!a.drag, why = grab(this.g, a) || (!had && !a.drag ? grapple(this, this.lastB) : null); if (why) this.say(why, 'warn'); }
  car() { const a = this.actor; if (!a || a.dead || a.crate || a.cuff || this.g.time - (this.carAt || -9) < 0.5) return; this.carAt = this.g.time; if (WAR && usePlane(this)) return; if (!a.car && a.bag && a.fac === 'P') return; const why = this.g.cars.use(a); if (why) this.say(why, 'warn'); }
  take() {
    const g = this.g, a = this.actor; if (!a || a.dead || a.car || !(a.cap === 'stand' || a.cap === 'hop' || a.cap === 'crawl')) return; if (a.crate) { this.stow(); return; } if (a.jail && prisonUse(this)) return; if (a.fac === 'P' && !WAR && gateUse(this)) return; const p = g.pickupNear(a.x, a.z, 2.2, 'cash', a.y) || g.pickupNear(a.x, a.z, 2, 'loot', a.y); if (disarm(this)) return; if (!p) { if (!useLab(this) && !(!WAR && takeStock(this))) pickPocket(this); return; } this.collect(p);
  }
  // take one thing, off the ground or out of a trunk
  collect(p) {
    const g = this.g, a = this.actor; if (CRATE_OF[p.type]) { if (this.lift(CRATE_OF[p.type])) g.takePickup(p); return; } if (p.type === 'i:bolt') { const o = this.owned.crossbow; if (!o) { this.say('You need a crossbow for that', 'dead'); return; } if (put(this.inv, 'abolt', 1)) { this.say('Your pockets are full', 'warn'); return; } g.takePickup(p); this.dirty = true; return; } if (p.type[1] === ':') { const id = p.type.slice(2), left = put(this.inv, id, p.v); if (left === p.v) { this.say('Your pockets are full', 'warn'); return; } g.takePickup(p); if (left && p.from) load(g, p.from, p.type, left); else if (left) g.addPickup(p.type, p.x, p.z, left, -1, p.y); this.say(`${ITEMS[ITEMS[id].looks || id].name}${p.v - left > 1 ? ` x${p.v - left}` : ''}`, 'good'); this.dirty = true; return; } if (p.type === 'cash') { g.takeBag(a, p); return; } if (this.locked(p.type)) return; const W = WEAPONS[p.type], had = this.owned[p.type];
    if (!a.rightOK && !W.side) { this.say('You need your right arm for that', 'warn'); return; }
    const n = p.v ? p.v - 1 : W.mag; if (had) { // the same gun again: only the rounds in it are any use
      if (W.melee || W.rocket) { this.say('You already have one', 'warn'); return; } if (n && put(this.inv, W.ammo, n) === n) { this.say('Your pockets are full', 'warn'); return; } g.takePickup(p); this.dirty = true; return; }
    g.takePickup(p); this.arm(p.type, { mag: n, res: 0 }); if (!p.v && W.ammo) put(this.inv, W.ammo, Math.min(W.mag, 30)); this.dirty = true;
  }
  shopTile() { const a = this.actor; if (!a || a.dead) return null; if (WAR) return storeAt(this.g, a); const t = this.g.tileOf(a); if (t.kind === 'gun') return t.owner === this.fac && atPost(t, a.x, a.z) ? t : null; return t.kind === 'hq' && t.fac === this.fac && (Math.hypot(a.x - t.capX, a.z - t.capZ) <= BASE_R || homeOf(a.x, a.z, a.y)) ? t : null; }
  // the garage he stands in: his own base's, or one of those in the city
  bay() { const a = this.actor, b = a && !a.dead && a.y < 2 ? garageAt(a.x, a.z) : null; return b && (!b.home || b.t.fac === this.fac) ? b : null; }
  carBuy(item) {
    const g = this.g, a = this.actor, B = this.bay(), poor = (n) => { if (this.cash >= n) return false; this.say(`Not enough money: that is $${n}`, 'warn'); return true; }; if (!B) return;
    if (item.startsWith('c:buy:')) { const mod = item.slice(6), price = Object.hasOwn(MODELS, mod) && MODELS[mod].price; if (!price || !B.home || this.fac === 'P' || poor(price)) return; if (!this.fitsIn('key1', 1)) { this.say('You need a free pocket for the key', 'warn'); return; } const c = g.cars.deliver(this.fac, mod); if (typeof c === 'string') { this.say(c, 'warn'); return; } const k = PARKED[c.i].key; this.cash -= price; put(this.inv, k, 1); this.dirty = true; const label = ownLabel(this.name, mod); g.cars.name(c, label, this.key); this.say(`${label} is in the garage. You have the key`, 'good'); return; }
    if (item === 'c:sell') { sellCar(this, B); return; }
    if (item === 'c:fix') {
      const c = a.car || [...g.cars.live.values()].filter((q) => d2(q, a) < 7 && garageAt(q.x, q.z)?.t === B.t).sort((p, q) => d2(p, a) - d2(q, a))[0]; if (!c) { this.say('Bring the car into the garage', 'warn'); return; } if (c.blown || c.hp <= 0 || Math.abs(c.ro) > 0.6) { this.say('Nothing can save that one', 'warn'); return; } if (Math.hypot(c.vx, c.vz) > 1) { this.say('Stop the car first', 'warn'); return; }
      const n = B.home && this.fac === 'P' ? 0 : fixCost(c); if (!fixCost(c) && !c.dents.length && !c.scuff) { this.say('There is nothing wrong with it'); return; } if (poor(n)) return; this.cash -= n; this.dirty = true; g.cars.mend(c); this.say(n ? `Good as new, for $${n}` : 'Good as new', 'good');
    }
  }
  buy(item) {
    if (BLADE) return; // nothing is sold in the valley
    if (WAR) { buyFront(this, item); return; }
    if (item.startsWith('c:')) { this.carBuy(item); return; }
    if (item.startsWith('mv:')) { learn(this, item.slice(3)); return; }
    if (item === 'sell') { deal(this); return; } if (item.startsWith('lab:')) { setUp(this, item.slice(4)); return; }
    const a = this.actor, wares = item.startsWith('i:') && Object.hasOwn(ITEMS, item.slice(2)) ? ITEMS[item.slice(2)] : null, garage = wares?.group === 'Car', t = garage || (item === 'i:tools' && this.bay()) ? this.bay() : this.shopTile(); if (!t) return; if (Object.hasOwn(UPGRADES, item)) { const U = UPGRADES[item]; if (this.up[item]) return; if (this.cash < U.price) { this.say(`Not enough money: that is $${U.price}`, 'warn'); return; } this.cash -= U.price; this.up[item] = 1; this.dirty = true; this.say(`${U.name}: yours until the war ends`, 'good'); return; }
    if (item.startsWith('i:')) { const id = item.slice(2), I = Object.hasOwn(ITEMS, id) && ITEMS[id]; if (!I || !I.price) return; if (this.level < I.lvl) { this.say(`${I.name}: unlocks at level ${I.lvl}`, 'warn'); return; } if (this.cash < I.price) { this.say(`Not enough money: that is $${I.price}`, 'warn'); return; } if (I.keep && count(this, id)) return; if (id === 'supplies') { if (a.crate) this.say('Your arms are full. Put that one in a car first', 'warn'); else if (this.lift()) this.cash -= I.price; return; } if (!this.fitsIn(id, I.pack || 1)) { this.say('Your pockets are full', 'warn'); return; } put(this.inv, id, I.pack || 1); this.cash -= I.price; this.dirty = true; return; }
    const W = Object.hasOwn(WEAPONS, item) ? WEAPONS[item] : null, cost = W ? W.price : Object.hasOwn(PRICE, item) && PRICE[item]; if (W?.ammo && this.owned[item]) { this.buy('i:' + W.ammo); return; } if (!cost || (W && this.locked(item))) return;
    if (item === 'ak47' && !this.owned.ak47 && t.kind !== 'gun' && !this.g.biz.some((b) => b.kind === 'gun' && b.owner === this.fac) && this.fac !== 'P') { this.say('Your gang has to hold an outpost before you can buy an AK', 'warn'); return; }
    if (this.cash < cost) { this.say(`Not enough money: that is $${cost}`, 'warn'); return; }
    if (W) { if (!a.rightOK && !W.side) { this.say('Get your arm patched up first', 'warn'); return; } const o = this.owned[item]; if (o && W.melee) return; if (o && W.rocket) { if (o.res + o.mag >= (this.fx.has('tubes') ? 2 : 1) || this.cash < W.price) return; o.res++; this.cash -= W.price; this.dirty = true; return; } this.arm(item, { mag: this.mag(item), res: 0 }); if (W.ammo) put(this.inv, W.ammo, ITEMS[W.ammo].pack); }
    else if (item === 'vest') { if (a.vest >= VEST_HP) return; a.vest = VEST_HP; this.heavy = false; } else if (item === 'bandage') { if (this.bandages >= this.maxBand()) return; this.bandages++; } else if (item === 'patch') { if (t.kind !== 'hq') return; patchUp(this.g, a); } else return;
    this.cash -= cost; this.dirty = true;
  }
  hireCost() { return Math.max(0, Math.round(RECRUIT_COST[this.fac] * (1 - this.st('hire')))); }
  recruit(id) {
    const g = this.g, a = this.actor, n = g.byId.get(id); if (!a || a.dead || !n || n.human || n.dead) return; if (n.boss === a) { leaveSquad(g, n, 'leaves your crew'); return; }
    if (n.fac !== this.fac || n.boss || !fit(n) || d2(n, a) > 22) return; const cost = this.hireCost(), max = SQUAD_MAX + this.st('crew'); if (this.squad.length >= max) { this.say(max > 1 ? `You can lead ${max} people. Dismiss one first` : 'You can only have one recruit. Dismiss yours first', 'warn'); return; }
    if (this.cash < cost) { this.say(WAR ? `That takes ${cost} valor` : `Not enough money: a recruit costs $${cost}`, 'warn'); return; } this.cash -= cost;
    this.squad.push(n); if (this.fx.has('armed') && n.weapon === 'pistol') { n.weapon = 'smg'; n.mag = WEAPONS.smg.emag; } n.boss = a; n.tgt = null; n.order = { type: 'follow', tile: g.tileOf(n), t: 0 }; this.dirty = true; g.near(n, ['bs', n.id, a.id]); this.say(`${FAC[n.fac].one} joins you${cost ? (WAR ? ` for ${cost} valor` : ` for $${cost}`) : ''}`);
  }
  release() { while (this.squad.length) leaveSquad(this.g, this.squad[0]); }
  // ---------------------------------------------------------------- tick ----
  tick() {
    const g = this.g, a = this.actor; this.tokens = Math.min(10, this.tokens + 1.05); if (this.wait > 0) this.wait = Math.max(0, this.wait - DT);
    if (!a || a.dead) { if (this.cmds.length) { this.ack = this.cmds[this.cmds.length - 1].seq; this.cmds.length = 0; } return; }
    if (a.onFloor && a.downT <= 0 && a.floorMode !== 'crawl' && bodyState(a).canStand) { const f = !!(this.lastB & BTN.AIM) && !!a.weapon; if (f && !(a.riseT > 0)) a.floorMode = 'fire'; else if (!f && a.floorMode === 'fire') a.floorMode = 'stun'; refreshCap(a); } // flat on his back he can still shoot; letting go of aim, he gets up
    if (a.cap === 'floored' && a.downT <= 0) { if (a.riseT > 0) a.riseT -= DT; else a.riseT = a.riseDur = 0.7; }
    if (a.riseT > 0 && a.cap === 'rising') { a.riseT -= DT; if (a.riseT <= 0) { a.onFloor = false; a.floorMode = null; } }
    if (a.crate && (a.cap !== 'stand' || !a.leftOK || !a.rightOK)) this.setDown();
    let n = 0; while (this.cmds.length && this.tokens >= 1 && n++ < 4 && !a.dead) { this.tokens--; this.command(this.cmds.shift()); }
    if (!n && !a.car && !a.fly) { a.speed *= 0.8; a.vx *= 0.8; a.vz *= 0.8; if (a.y > 0 || a.vy || a.mt > 0) stepMove(a, { b: a.pb, yaw: a.yaw }, this.body(), DT); }
    if (a.bag && !a.dead) g.bankBag(a); if (!a.dead && g.tickN % 8 === 0) { this.powers(); buffs(this); } if (this.job) jobTick(this);
    a.kx *= 0.7; a.kz *= 0.7;
  }
  // what works by itself, four times a second
  powers() {
    const g = this.g, a = this.actor; if (this.fx.has('aura')) for (const m of g.actors) if (m.fac === a.fac && !m.dead && d2(m, a) < 9) { m.bleed = Math.max(m.internal, m.bleed - 0.35); if (m.bleed < 0.3) m.blood = Math.min(100, m.blood + 0.6); }
    if (this.fx.has('spot') && a.aim > 0.5) { const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw); for (const m of g.actors) { if (m.fac === a.fac || m.fac === 'C' || m.dead) continue; const dx = m.x - a.x, dz = m.z - a.z, d = Math.hypot(dx, dz); if (d < 90 && dx * fx + dz * fz > d * 0.985 && !m.human?.fx.has('slip') && los2D(a.x, a.z, m.x, m.z, 0, 0, a.y + 1.5, m.y + 1)) m.spotT = g.time + 8; } }
  }
  body() { const a = this.actor; return { cap: a.cap, slow: this.slow(), armed: !!a.weapon, busy: a.busy || !!a.drag || !!a.crate || a.stomp > 0 }; }
  slow() { const a = this.actor; if (a.dragger || a.stomp > 0 || a.stomped > 0 || a.held > 0) return 0; return Math.round(100 * (a.act === 'fly' && this.fight?.done ? 0.1 : moveSlow(a.act)) * (this.up.shoes ? 1.08 : 1) * (1 + this.st('speed')) * (WEAPONS[a.weapon]?.slow || 1) * (BLADE ? bladeSlow(a.bl) : 1) * (this.heavy && a.vest > 0 && !this.fx.has('stride') ? 0.93 : 1) * (a.riot && !this.fx.has('stride') ? 0.85 : 1) * (this.buff.amph ? 1.18 : this.buff.crash ? 0.8 : 1) * (this.buff.mix ? 1.12 : 1) * (this.buff.weed ? 0.96 : 1) * (a.bag && !this.fx.has('haul') ? 0.93 : 1) * (a.crate ? 0.8 : 1) * (a.drag && !this.fx.has('rush') ? 0.48 : 1) * (a.blood < 60 && !this.buff.pain ? 0.8 : 1) * ((a.w.gut || a.w.heart) && !this.buff.pain ? 0.6 : 1) * (a.stun > 0 ? 0.6 : 1) * (a.busy ? 0.35 : 1) * (a.w.lungs ? 0.6 : 1)) / 100; }
  command(c) {
    const g = this.g, a = this.actor, b = c.b, pressed = b & ~this.lastB; this.lastB = b; this.ack = c.seq; a.yaw = c.yaw; a.pitch = c.pitch; if (a.fly) { a.fly.in = { b, yaw: c.yaw, pitch: c.pitch }; return; } /* his plane has the rest */ if (a.car) a.crouch = false;
    const st = bodyState(a), aimDown = !!(b & BTN.AIM); if (!st.canStand) { a.floorMode = aimDown && a.weapon ? 'fire' : 'crawl'; } refreshCap(a);
    if (a.weapon && (a.cap === 'helpless' || a.cap === 'out')) dropGun(g, a);
    if (a.car && !a.loaded && a.cap !== 'stand' && a.cap !== 'hop') g.cars.leave(a);
    if (a.car) { a.pb = b; if (a.seat === 0) g.cars.drive(a.car, b); if (a.car) g.cars.place(a); a.aim += ((aimDown && this.canDriveBy() ? 1 : 0) - a.aim) * Math.min(1, DT * 11); }
    else { const fell = -a.vy; stepMove(a, c, this.body(), DT); a.crouch = ducked(a, b, a.cap); if (fell > 10 && !a.vy && !a.mt && a.shield <= 0) this.land(fell - 10); if (a.dead) return; a.x += a.kx * DT; a.z += a.kz * DT; if (Math.abs(a.kx) + Math.abs(a.kz) > 1) collide(a, 0.38); a.speed = Math.hypot(a.vx, a.vz); if (a.speed > 0.2) a.md = Math.atan2(a.vx, a.vz) - a.yaw; if (a.roll > 0) a.md = a.ra - a.yaw; if (a.mt > 0) a.md = Math.atan2(a.tx - a.ox, a.tz - a.oz) - a.yaw; }
    a.ph += a.cap === 'hop' ? (a.speed > 0.3 ? 8.5 : 0) * DT : a.cap === 'crawl' ? a.speed * 5.5 * DT : phaseStep(a.speed, DT);
    fightStep(this, b, pressed); // fists and feet
    // hands
    const sprint = isSprint(b) && a.speed > SPEED.run + 0.4 && !a.cov, W = WEAPONS[a.weapon], o = this.owned[a.weapon]; this.cool -= DT; this.hip = Math.max(0, this.hip - DT); this.bloom = bloomRest(this.bloom, DT * (1 + this.st('rest')));
    const mode = aimDown ? 0 : blindMode(a, a.yaw); if (mode) { this.hip = 0; if ((b & BTN.FIRE) && mode > 0) this.blindT = 0.5; } this.blindT = Math.max(0, (this.blindT || 0) - DT); a.blind = mode > 0 && this.blindT > 0; if (a.blind) a.top = blindTop(a);
    const rdy = a.car ? (this.canDriveBy() && (aimDown || this.hip > 0) ? 1 : 0) : (sprint && this.hip <= 0) || a.roll > 0 || a.mt > 0 ? 0 : tucked(a) && !aimDown && !(this.hip > 0) ? 0.5 : 1; a.ready += (rdy - a.ready) * Math.min(1, DT * 12);
    if (!this.job) this.workHands(b);
    if (a.reloadT > 0) { a.reloadT -= DT; const T = W ? this.reloadTime(a.weapon) : 1; a.reloadK = clamp(1 - a.reloadT / T, 0, 1); if (a.reloadT <= 0 && o) { const n = Math.min(this.mag(a.weapon) - o.mag, this.res(a.weapon)); o.mag += n; if (W.ammo) takeOut(this, W.ammo, n); else o.res -= n; this.dirty = true; } } else a.reloadK = -1;
    if (BLADE) { if (!a.act && !this.job) bladeStep(this, b, () => { cameraAt(a.x, a.z, a.yaw, a.pitch, a.aim, eyeHeight(a.cap, a.crouch, a), cam, a.sh, undefined, a.y); return { o: { x: cam.x, y: cam.y, z: cam.z }, d: { x: cam.dx, y: cam.dy, z: cam.dz } }; }); }
    else if ((b & BTN.FIRE) && W && o && !a.act && !(a.held > 0) && !a.busy && !this.job && !(a.stomp > 0) && (!sprint || W.melee) && (mode === 0 || (mode > 0 && !W.rocket) || W.melee) && this.canDriveBy() && canUseGun(a.cap, a) && a.reloadT <= 0 && this.cool <= 0 && (W.auto || (pressed & BTN.FIRE))) { if (W.melee) { this.cool = W.rate; a.shield = 0; melee(this, W); } else if (o.mag <= 0) this.reload(); else this.shoot(c, W, o); }
    if ((b & BTN.GIVEUP) && !st.canStand) { this.act = this.actKind === 'give' ? this.act + DT / 1.5 : 0; this.actKind = 'give'; if (this.act >= 1) { this.act = 0; kill(g, a, null, 'gave up'); } }
    else if (this.actKind === 'give') { this.actKind = null; this.act = 0; }
  }
  workHands(b) {
    const g = this.g, a = this.actor, hands = a.leftOK || a.rightOK, free = hands && !a.crate && !a.drag && !(a.stomp > 0) && !a.car && a.roll <= 0 && !(a.mt > 0) && !a.vy && a.cap !== 'floored' && a.cap !== 'rising' && a.cap !== 'out' && !(b & BTN.FIRE);
    let kind = null, mate = null;
    if (free && (b & BTN.BANDAGE) && this.bandages > 0 && (a.bleed - a.internal > 0.15 || (a.w.gut && !a.w.heart))) kind = 'band';
    else if (free && (b & BTN.USE) && (a.cap === 'stand' || a.cap === 'hop')) { let bd = 2.4; for (const m of g.actors) if (m !== a && (m.fac === a.fac ? (m.dead ? this.canRevive(m) : needsAid(m) || (this.fx.has('limbs') && maimed(m))) : a.fac === 'P' && (this.duty === 'emt' ? !m.dead && !m.car && !m.cuff && !m.jail && needsAid(m) : arrestable(m) || (m.fac === 'C' && !m.dead && !m.car && !m.cuff && !m.jail && needsAid(m))))) { const d = d2(m, a); if (d < bd) { bd = d; mate = m; } } if (mate) kind = a.fac === 'P' && this.duty !== 'emt' && mate.fac !== 'P' && arrestable(mate) ? 'cuff' : 'aid'; }
    if (kind !== this.actKind && this.actKind !== 'give') { this.act = 0; this.actKind = kind; } a.busy = !!kind; if (!kind) return;
    this.act += DT / (kind === 'band' ? BANDAGE_TIME : AID_TIME) * (kind === 'aid' && this.fx.has('rush') ? 4.5 : Math.max(this.up.medic ? 2 : 1, 1 + this.st(kind === 'aid' ? 'aidT' : 'bandT'))) * (this.fac === 'P' && this.duty === 'emt' && kind !== 'band' ? 2 : 1);
    if (this.act >= 1) { this.act = 0; if (kind === 'band') { this.bandages--; bandage(g, a); this.dirty = true; } else if (kind === 'cuff') { if (arrestable(mate)) { stabilize(g, mate, a); g.award(this, 30, 40, 'Stabilized ' + (mate.human ? mate.human.name : 'a suspect')); } } else { if (mate.dead) this.revive(mate); else if (this.fx.has('limbs') || (this.fac === 'P' && this.duty === 'emt')) { const b = mate.blood; patchUp(g, mate); mate.blood = Math.max(b, 70); } else fieldAid(g, mate); if (this.fx.has('boost') && !mate.dead) mate.blood = Math.min(100, mate.blood + 20); this.stats.aids++; rec(g, this).aids++; g.award(this, mate.human ? 60 : 20, mate.human ? 60 : 20, 'Patched up ' + (mate.human ? mate.human.name : mate.fac === 'C' ? 'a bystander' : mate.fac === a.fac ? 'one of yours' : 'a casualty'), true); if (mate.human) mate.human.say(`${this.name} patched you up`, 'good'); } }
  }
  canRevive(m) { return this.fx.has('revive') && m.human && m.human.actor === m && m.human.fell && m.deadT < 25; }
  revive(m) { // back on his feet where he fell, with whatever he still has
    const g = this.g, h = m.human; m.dead = false; m.deadT = 0; patchUp(g, m); m.blood = 60; m.shield = 1; m.cap = 'stand'; h.fell = false; h.wait = 0; const sd = Object.keys(h.owned).find((w) => WEAPONS[w].side); if (!sd) { h.owned.pistol = { mag: h.mag('pistol') }; put(h.inv, 'a9', 24); } m.weapon = sd || 'pistol'; h.cmds.length = 0; h.dirty = true; h.conn.json({ t: 'go', id: m.id, yaw: r2(m.yaw) });
  }
  oneHand() { const a = this.actor; return !(a.leftOK && a.rightOK) || !!a.drag; }
  shoot(c, W, o) {
    const g = this.g, a = this.actor; this.expose(); o.mag--; this.cool = W.rate; this.hip = 0.8; a.shield = 0;
    if (a.car) seatView(a.car, a.seat, a.yaw, a.pitch, a.aim, cam); else cameraAt(a.x, a.z, a.yaw, a.pitch, a.aim, eyeHeight(a.cap, a.crouch, a), cam, a.sh, undefined, a.y); const from = new Vector3(cam.x, cam.y, cam.z), dir = new Vector3(cam.dx, cam.dy, cam.dz), ms = c.view > g.ms ? 0 : Math.max(c.view, g.ms - 400);
    if (a.blind) { this.shootBlind(W, dir); return; }
    if (WAR && !W.rocket) { // down the line of sight, from the eye: it lands where the sights point, less what it falls on the way
      const spread = shotSpread(W, a.aim, a.speed, this.bloom, a.crouch, this.oneHand(), a, this.up.grip) * (1 - this.st('steady')) + (a.dazed > 0 ? 0.03 : 0) + (a.car ? 0.006 + Math.hypot(a.vx, a.vz) * 0.0012 : 0); this.bloom = bloomAfter(this.bloom, W, this.oneHand()); if (fire(g, a, from, dir.normalize(), spread, 1, ms)) this.events.push(['mk']); return;
    }
    // what is under the crosshair, then a real shot at it from the gun, so nobody fires through the corner he hides behind
    const near = cam.dist + 0.3, t = Math.max(sight(g, a, from, dir, W, ms, near), near + 0.9);
    const gun = a.car ? seatMuzzle(a) : new Vector3(a.x, gunHeight(a.cap, a.crouch, a), a.z), shot = from.addScaledVector(dir, t).sub(gun).normalize();
    const spread = shotSpread(W, a.aim, a.speed, this.bloom, a.crouch, this.oneHand(), a, this.up.grip) * (1 - this.st('steady')) * (this.buff.weed ? 0.65 : 1) + (a.dazed > 0 ? 0.03 : 0) + (a.car ? 0.006 + Math.hypot(a.vx, a.vz) * 0.0012 : 0); this.bloom = bloomAfter(this.bloom, W, this.oneHand());
    if (W.rocket) { rocket(g, a, gun, shot); if (o.mag + o.res <= 0) { delete this.owned[a.weapon]; a.weapon = Object.keys(this.owned)[0] || null; } this.dirty = true; return; }
    if (fire(g, a, gun, shot, spread, 1, ms)) this.events.push(['mk']);
  }
  // the gun held out over the top or round the end, with nobody looking down it: every shot wanders off its own way
  shootBlind(W, dir) {
    const g = this.g, a = this.actor, p = blindGun(a.cov, a.top, a.ca, a.sd, {}, a.crouch), w = (this.wild ||= { x: 0, y: 0 }), r = () => Math.random() * 2 - 1; w.x = w.x * 0.55 + r() * 0.11; w.y = w.y * 0.55 + r() * 0.07; const l = Math.hypot(dir.x, dir.z) || 1;
    const d = new Vector3(dir.x - dir.z / l * w.x, dir.y + w.y, dir.z + dir.x / l * w.x).normalize(); if (fire(g, a, new Vector3(a.x + p.x, a.y + p.y, a.z + p.z), d, W.spread + BLIND_SPREAD, 1, 0)) this.events.push(['mk']);
  }
  canDriveBy() { const a = this.actor; const W = WEAPONS[a.weapon]; return !a.car || (!W?.melee && !W?.rocket && (a.seat > 0 || !W?.long || this.fx.has('heavy'))); } // at the wheel you have one hand for a gun
  mine() { // private state, sent when it changes
    const a = this.actor; return { t: 'me', cash: Math.floor(this.cash), xp: this.profile.xp, mv: this.profile.mv || [], o: this.fit, c: [this.cls.c, this.cls.l, this.cls.p, this.cls.c ? classOf(this.profile, this.cls.c).x : 0], crewmax: SQUAD_MAX + this.st('crew'), hire: this.hireCost(), maxb: this.maxBand(), inv: shown(this), job: this.job?.label || '', riot: a?.riot ? 1 : 0, disg: this.disg ? 1 : 0, buff: Object.entries(this.buff).map(([k, t]) => [k, Math.max(0, Math.round((t - this.g.time) * 10) / 10)]), guns: Object.fromEntries(Object.entries(this.owned).map(([k, o]) => [k, { mag: o.mag, res: this.res(k) }])), crate: a?.crate || 0, helm: a ? Math.round(100 * (a.helm || 0) / HELM_HP) : 0, up: Object.keys(this.up), gun: a ? a.weapon : null, band: this.bandages, crew: this.squad.map((n) => [n.id, n.weapon ? WEAPONS[n.weapon].id : 0, Math.round(n.blood)]), vote: this.vote,
      parts: a ? PART_NAMES.map((n) => (a.parts[n].state ? -a.parts[n].state : Math.round(100 * Math.max(0, a.parts[n].hp) / PARTS[n].hp))) : null, w: a ? Object.keys(a.w).filter((k) => a.w[k]).concat(a.pelvisBroken ? ['pelvis'] : []) : [], wanted: a ? Math.ceil(a.wantedT) : 0, jail: a && a.jail ? Math.ceil(a.jail.t) : 0, cuff: a && a.cuff ? 1 : 0 };
  }
}
export const needsAid = (m) => m.w.lungs > 0 || m.internal > 0 || m.bleed > 0.5 || m.pelvisBroken || m.blood < 40 || PART_NAMES.some((n) => m.parts[n].state === 1);
const maimed = (m) => m.w.spine || PART_NAMES.some((n) => m.parts[n].state > 0);
