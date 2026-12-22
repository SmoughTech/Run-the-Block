// A connected player: what they own, what they press, what they are allowed to do.
import { grab } from './drag.js';
import { RESPAWN_COST, DT, BTN, SPEED, WEAPONS, FAC, RESPAWN, SPAWN_SHIELD, AID_TIME, BANDAGE_TIME, MAX_BANDAGES, VEST_HP, PRICE, PARTS, PART_NAMES, MAX_POLICE, TEAM_GAP, rankOf, SQUAD_MAX, RECRUIT_COST, rivalOf, clamp, BASE_R, UPGRADES, magOf } from '../shared/config.js';
import { CAR_EYE, CAR_FAR, stepMove, cameraAt, eyeHeight, gunHeight, shotSpread, isSprint, canUseGun, blindMode, blindTop, blindGun, BLIND_SPREAD, bloomAfter, bloomRest } from '../shared/move.js';
import { collide, roomOf, roomSpot } from '../shared/city.js';
import { phaseStep } from '../shared/rig.js';
import { Vector3 } from 'three';
import { d2, r2 } from './util.js';
import { refreshCap, bandage, fieldAid, patchUp, kill, fit, bodyState, dropGun } from './actor.js';
import { fire, sight, seatMuzzle } from './combat.js';
import { leaveSquad } from './ai.js';
import { jit } from './turf.js';
const cam = {};

export class Human {
  constructor(g, conn, name, profile, key) {
    Object.assign(this, { g, conn, name, profile, key, fac: null, actor: null, squad: [], cmds: [], ack: 0, tokens: 8, lastB: 0, cool: 0, bloom: 0, hip: 0, owned: {}, bandages: 2, act: 0, actKind: null, wait: 0, dirty: true, vote: -1, stats: { kills: 0, deaths: 0, caps: 0, aids: 0 }, known: new Map(), events: [], up: {}, cash: 200, protect: 0, viewMs: 0 });
  }
  get rank() { return rankOf(this.profile.xp); }
  say(text, cls = 'dead') { this.g.feed(this, text, cls); }
  join(fac) {
    const g = this.g; if (!['A', 'B', 'P'].includes(fac) || fac === this.fac) return; const n = (f) => [...g.humans.values()].filter((h) => h !== this && h.fac === f).length;
    if (fac === 'P' ? n('P') >= MAX_POLICE : n(fac) >= n(rivalOf(fac)) + TEAM_GAP) { this.conn.json({ t: 'full', f: fac }); return; }
    if (this.actor && !this.actor.dead) kill(g, this.actor, null, 'changed sides'); g.casino.gone(this); this.fell = false; this.fac = fac; this.vote = -1; this.wait = this.actor ? RESPAWN : 0; this.actor = null; this.dirty = true; this.conn.json({ t: 'side', f: fac }); g.tallyVotes(); g.worldDirty = true;
  }
  canDeploy(t) {
    if (!t || !this.fac) return false; if (t.kind === 'hq') return t.fac === this.fac; if (t.owner !== this.fac || t.lockT > 0 || t.contested) return false;
    return !this.g.actors.some((m) => fit(m) && m.fac === rivalOf(this.fac) && Math.hypot(m.x - t.capX, m.z - t.capZ) < 35);
  }
  deploy(i) {
    const g = this.g, t = g.tiles[i]; if (!this.fac || this.wait > 0 || (this.actor && !this.actor.dead)) return; if (!this.canDeploy(t)) { this.say('You cannot deploy there right now', 'warn'); return; }
    if (this.fell) { this.fell = false; const G = g.gang[this.fac], v = G ? Math.min(RESPAWN_COST, Math.floor(G.money)) : 0; if (v > 0) { G.money -= v; g.worldDirty = true; this.say(`Your return cost the ${FAC[this.fac].name} $${v}`); } } // a broke gang pays what it has, and nobody is ever locked out
    const a = this.actor = g.addActor(this.fac, t.kind === 'hq' ? jit(t, 5) : roomSpot(t, true), 'pistol', this); a.seed = this.profile.seed; a.yaw = Math.atan2(-a.x, -a.z); a.shield = SPAWN_SHIELD; a.ready = 0.5;
    this.owned = { pistol: { mag: this.mag('pistol'), res: WEAPONS.pistol.reserve } }; this.bandages = Math.max(this.bandages, 2); this.cmds.length = 0; this.cool = 0.3; this.act = 0; this.dirty = true; this.conn.json({ t: 'go', id: a.id, yaw: r2(a.yaw) });
  }
  mag(w) { return magOf(w, this.up); }
  lostGun(type) { delete this.owned[type]; this.dirty = true; }
  equip(type) {
    const a = this.actor; if (!a || a.dead || !this.owned[type] || a.weapon === type) return; if (!a.rightOK && type !== 'pistol') { this.say('You need your right arm for that', 'warn'); return; }
    a.weapon = type; a.reloadT = 0; this.cool = 0.35; this.dirty = true;
  }
  reload() { const a = this.actor, o = a && this.owned[a.weapon]; if (!o || a.dead || a.reloadT > 0 || o.res <= 0 || o.mag >= this.mag(a.weapon)) return; a.reloadT = this.reloadTime(a.weapon); this.dirty = true; }
  reloadTime(w) { const a = this.actor; return WEAPONS[w].reload * (a.leftOK && a.rightOK && !a.drag ? 1 : 1.8) * (this.up.hands ? 0.67 : 1); }
  grab() { const a = this.actor; if (!a || a.dead || a.car || this.g.time - (this.grabAt || -9) < 0.3) return; this.grabAt = this.g.time; const why = grab(this.g, a); if (why) this.say(why, 'warn'); }
  car() { const a = this.actor; if (!a || a.dead || this.g.time - (this.carAt || -9) < 0.5) return; this.carAt = this.g.time; if (!a.car && a.bag && a.fac === 'P') return; const why = this.g.cars.use(a); if (why) this.say(why, 'warn'); }
  take() {
    const g = this.g, a = this.actor; if (!a || a.dead || a.car || !(a.cap === 'stand' || a.cap === 'hop' || a.cap === 'crawl')) return; const p = g.pickupNear(a.x, a.z, 2.2, 'cash') || g.pickupNear(a.x, a.z, 2, 'gun'); if (!p) return; if (p.type === 'cash') { g.takeBag(a, p); return; } const W = WEAPONS[p.type], had = this.owned[p.type];
    if (!a.rightOK && p.type !== 'pistol') { this.say('You need your right arm for that', 'warn'); return; }
    g.takePickup(p); if (had) had.res = Math.min(W.reserve, had.res + W.mag); else this.owned[p.type] = { mag: W.mag, res: W.mag }; if (!had) this.equip(p.type); this.dirty = true;
  }
  shopTile() { const a = this.actor; if (!a || a.dead) return null; const t = this.g.tileOf(a); if (t.kind === 'hq' ? Math.hypot(a.x - t.capX, a.z - t.capZ) > BASE_R && !roomOf(a.x, a.z) : !roomOf(a.x, a.z)) return null; if (t.kind === 'hq' && t.fac === this.fac) return t; if (t.kind === 'gun' && (!t.owner || t.owner === this.fac)) return t; return null; }
  buy(item) {
    const a = this.actor, t = this.shopTile(); if (!t) return; if (Object.hasOwn(UPGRADES, item)) { const U = UPGRADES[item]; if (this.up[item]) return; if (this.cash < U.price) { this.say(`Not enough money: that is $${U.price}`, 'warn'); return; } this.cash -= U.price; this.up[item] = 1; this.dirty = true; this.say(`${U.name}: yours until the war ends`, 'good'); return; }
    const W = Object.hasOwn(WEAPONS, item) ? WEAPONS[item] : null, cost = W ? (this.owned[item] ? PRICE.ammo : W.price) : PRICE[item]; if (!cost) return;
    if (item === 'ak47' && !this.owned.ak47 && t.kind !== 'gun' && !this.g.biz.some((b) => b.kind === 'gun' && b.owner === this.fac) && this.fac !== 'P') { this.say('AKs only come from a gun store your gang holds', 'warn'); return; }
    if (this.cash < cost) { this.say(`Not enough money: that is $${cost}`, 'warn'); return; }
    if (W) { if (!a.rightOK && item !== 'pistol') { this.say('Get your arm patched up first', 'warn'); return; } const o = this.owned[item]; if (o) { if (o.res >= W.reserve && o.mag >= this.mag(item)) return; o.res = W.reserve; o.mag = this.mag(item); } else { this.owned[item] = { mag: this.mag(item), res: W.reserve }; this.equip(item); } }
    else if (item === 'vest') { if (a.vest >= VEST_HP) return; a.vest = VEST_HP; } else if (item === 'bandage') { if (this.bandages >= MAX_BANDAGES) return; this.bandages++; } else if (item === 'patch') { if (t.kind !== 'hq') return; patchUp(this.g, a); } else return;
    this.cash -= cost; this.dirty = true;
  }
  recruit(id) {
    const g = this.g, a = this.actor, n = g.byId.get(id); if (!a || a.dead || !n || n.human || n.dead) return; if (n.boss === a) { leaveSquad(g, n, 'leaves your crew'); return; }
    if (n.fac !== this.fac || n.boss || !fit(n) || d2(n, a) > 22) return; const cost = RECRUIT_COST[this.fac]; if (this.squad.length >= SQUAD_MAX) { this.say('You can only have one recruit. Dismiss yours first', 'warn'); return; }
    if (this.cash < cost) { this.say(`Not enough money: a recruit costs $${cost}`, 'warn'); return; } this.cash -= cost;
    this.squad.push(n); n.boss = a; n.tgt = null; n.order = { type: 'follow', tile: g.tileOf(n), t: 0 }; this.dirty = true; g.near(n, ['bs', n.id, a.id]); this.say(`${FAC[n.fac].one} joins you${cost ? ` for $${cost}` : ''}`);
  }
  release() { while (this.squad.length) leaveSquad(this.g, this.squad[0]); }
  // ---------------------------------------------------------------- tick ----
  tick() {
    const g = this.g, a = this.actor; this.tokens = Math.min(10, this.tokens + 1.05); if (this.wait > 0) this.wait = Math.max(0, this.wait - DT);
    if (!a || a.dead) { if (this.cmds.length) { this.ack = this.cmds[this.cmds.length - 1].seq; this.cmds.length = 0; } return; }
    if (a.cap === 'floored' && a.downT <= 0) { if (a.riseT > 0) a.riseT -= DT; else a.riseT = a.riseDur = 0.7; }
    if (a.riseT > 0 && a.cap === 'rising') { a.riseT -= DT; if (a.riseT <= 0) { a.onFloor = false; a.floorMode = null; } }
    let n = 0; while (this.cmds.length && this.tokens >= 1 && n++ < 4 && !a.dead) { this.tokens--; this.command(this.cmds.shift()); }
    if (!n && !a.car) { a.speed *= 0.8; a.vx *= 0.8; a.vz *= 0.8; if (a.y > 0 || a.vy || a.mt > 0) stepMove(a, { b: a.pb, yaw: a.yaw }, this.body(), DT); }
    if (a.bag && !a.dead) g.bankBag(a);
    a.kx *= 0.7; a.kz *= 0.7;
  }
  body() { const a = this.actor; return { cap: a.cap, slow: this.slow(), armed: !!a.weapon, busy: a.busy || !!a.drag || a.stomp > 0 }; }
  slow() { const a = this.actor; if (a.dragger || a.stomp > 0 || a.stomped > 0) return 0; return Math.round(100 * (this.up.shoes ? 1.08 : 1) * (a.bag ? 0.93 : 1) * (a.drag ? 0.48 : 1) * (a.blood < 60 ? 0.8 : 1) * (a.w.gut || a.w.heart ? 0.6 : 1) * (a.stun > 0 ? 0.6 : 1) * (a.busy ? 0.35 : 1) * (a.w.lungs ? 0.6 : 1)) / 100; }
  command(c) {
    const g = this.g, a = this.actor, b = c.b, pressed = b & ~this.lastB; this.lastB = b; this.ack = c.seq; a.yaw = c.yaw; a.pitch = c.pitch; a.crouch = !!(b & BTN.CROUCH) && a.cap === 'stand' && !a.car;
    const st = bodyState(a), aimDown = !!(b & BTN.AIM); if (!st.canStand) { a.floorMode = aimDown && a.weapon ? 'fire' : 'crawl'; } refreshCap(a);
    if (a.weapon && (a.cap === 'helpless' || a.cap === 'out')) dropGun(g, a);
    if (a.car && !a.loaded && a.cap !== 'stand' && a.cap !== 'hop') g.cars.leave(a);
    if (a.car) { a.pb = b; if (a.seat === 0) g.cars.drive(a.car, b); if (a.car) g.cars.place(a); a.aim += ((aimDown && this.canDriveBy() ? 1 : 0) - a.aim) * Math.min(1, DT * 11); }
    else { stepMove(a, c, this.body(), DT); a.x += a.kx * DT; a.z += a.kz * DT; if (Math.abs(a.kx) + Math.abs(a.kz) > 1) collide(a, 0.38); a.speed = Math.hypot(a.vx, a.vz); if (a.speed > 0.2) a.md = Math.atan2(a.vx, a.vz) - a.yaw; if (a.roll > 0) a.md = a.ra - a.yaw; if (a.mt > 0) a.md = Math.atan2(a.tx - a.ox, a.tz - a.oz) - a.yaw; }
    a.ph += a.cap === 'hop' ? (a.speed > 0.3 ? 8.5 : 0) * DT : a.cap === 'crawl' ? a.speed * 5.5 * DT : phaseStep(a.speed, DT);
    // hands
    const sprint = isSprint(b) && a.speed > SPEED.run + 0.4 && !a.cov, W = WEAPONS[a.weapon], o = this.owned[a.weapon]; this.cool -= DT; this.hip = Math.max(0, this.hip - DT); this.bloom = bloomRest(this.bloom, DT);
    const mode = aimDown ? 0 : blindMode(a, a.yaw); if (mode) { this.hip = 0; if ((b & BTN.FIRE) && mode > 0) this.blindT = 0.5; } this.blindT = Math.max(0, (this.blindT || 0) - DT); a.blind = mode > 0 && this.blindT > 0; if (a.blind) a.top = blindTop(a);
    const rdy = a.car ? (this.canDriveBy() && (aimDown || this.hip > 0) ? 1 : 0) : (sprint && this.hip <= 0) || a.roll > 0 || a.mt > 0 ? 0 : a.cov && !aimDown && !(this.hip > 0) ? 0.5 : 1; a.ready += (rdy - a.ready) * Math.min(1, DT * 12);
    this.workHands(b);
    if (a.reloadT > 0) { a.reloadT -= DT; const T = W ? this.reloadTime(a.weapon) : 1; a.reloadK = clamp(1 - a.reloadT / T, 0, 1); if (a.reloadT <= 0 && o) { const n = Math.min(this.mag(a.weapon) - o.mag, o.res); o.mag += n; o.res -= n; this.dirty = true; } } else a.reloadK = -1;
    if ((b & BTN.FIRE) && W && o && !a.busy && !(a.stomp > 0) && !sprint && mode >= 0 && this.canDriveBy() && canUseGun(a.cap, a) && a.reloadT <= 0 && this.cool <= 0 && (W.auto || (pressed & BTN.FIRE))) { if (o.mag <= 0) this.reload(); else this.shoot(c, W, o); }
    if ((b & BTN.GIVEUP) && !st.canStand) { this.act = this.actKind === 'give' ? this.act + DT / 1.5 : 0; this.actKind = 'give'; if (this.act >= 1) { this.act = 0; kill(g, a, null, 'gave up'); } }
    else if (this.actKind === 'give') { this.actKind = null; this.act = 0; }
  }
  workHands(b) {
    const g = this.g, a = this.actor, hands = a.leftOK || a.rightOK, free = hands && !a.drag && !(a.stomp > 0) && !a.car && a.roll <= 0 && !(a.mt > 0) && !a.vy && a.cap !== 'floored' && a.cap !== 'rising' && a.cap !== 'out' && !(b & BTN.FIRE);
    let kind = null, mate = null;
    if (free && (b & BTN.BANDAGE) && this.bandages > 0 && (a.bleed - a.internal > 0.15 || (a.w.gut && !a.w.heart))) kind = 'band';
    else if (free && (b & BTN.USE) && (a.cap === 'stand' || a.cap === 'hop')) { let bd = 2.4; for (const m of g.actors) if (m !== a && m.fac === a.fac && !m.dead && needsAid(m)) { const d = d2(m, a); if (d < bd) { bd = d; mate = m; } } if (mate) kind = 'aid'; }
    if (kind !== this.actKind && this.actKind !== 'give') { this.act = 0; this.actKind = kind; } a.busy = !!kind; if (!kind) return;
    this.act += DT / (kind === 'band' ? BANDAGE_TIME : AID_TIME) * (this.up.medic ? 2 : 1);
    if (this.act >= 1) { this.act = 0; if (kind === 'band') { this.bandages--; bandage(g, a); this.dirty = true; } else { fieldAid(g, mate); this.stats.aids++; g.award(this, mate.human ? 60 : 20, mate.human ? 60 : 20, 'Patched up ' + (mate.human ? mate.human.name : 'one of yours'), true); if (mate.human) mate.human.say(`${this.name} patched you up`, 'good'); } }
  }
  oneHand() { const a = this.actor; return !(a.leftOK && a.rightOK) || !!a.drag; }
  shoot(c, W, o) {
    const g = this.g, a = this.actor; o.mag--; this.cool = W.rate; this.hip = 0.8; a.shield = 0;
    if (a.car) cameraAt(a.car.x, a.car.z, a.yaw, a.pitch, a.aim, CAR_EYE, cam, 0.02, CAR_FAR); else cameraAt(a.x, a.z, a.yaw, a.pitch, a.aim, eyeHeight(a.cap, a.crouch, a), cam, a.sh); const from = new Vector3(cam.x, cam.y, cam.z), dir = new Vector3(cam.dx, cam.dy, cam.dz), ms = c.view > g.ms ? 0 : Math.max(c.view, g.ms - 400);
    if (a.blind) { this.shootBlind(W, dir); return; }
    // what is under the crosshair, then a real shot at it from the gun, so nobody fires through the corner he hides behind
    const near = cam.dist + 0.3, t = Math.max(sight(g, a, from, dir, W, ms, near), near + 0.9);
    const gun = a.car ? seatMuzzle(a) : new Vector3(a.x, gunHeight(a.cap, a.crouch, a), a.z), shot = from.addScaledVector(dir, t).sub(gun).normalize();
    const spread = shotSpread(W, a.aim, a.speed, this.bloom, a.crouch, this.oneHand(), a, this.up.grip) + (a.dazed > 0 ? 0.03 : 0) + (a.car ? 0.006 + Math.hypot(a.vx, a.vz) * 0.0012 : 0); this.bloom = bloomAfter(this.bloom, W, this.oneHand());
    if (fire(g, a, gun, shot, spread, 1, ms)) this.events.push(['mk']);
  }
  // the gun held out over the top or round the end, with nobody looking down it: every shot wanders off its own way
  shootBlind(W, dir) {
    const g = this.g, a = this.actor, p = blindGun(a.cov, a.top, a.ca, a.sd, {}), w = (this.wild ||= { x: 0, y: 0 }), r = () => Math.random() * 2 - 1; w.x = w.x * 0.55 + r() * 0.11; w.y = w.y * 0.55 + r() * 0.07; const l = Math.hypot(dir.x, dir.z) || 1;
    const d = new Vector3(dir.x - dir.z / l * w.x, dir.y + w.y, dir.z + dir.x / l * w.x).normalize(); if (fire(g, a, new Vector3(a.x + p.x, a.y + p.y, a.z + p.z), d, W.spread + BLIND_SPREAD, 1, 0)) this.events.push(['mk']);
  }
  canDriveBy() { const a = this.actor; return !a.car || a.seat > 0 || !WEAPONS[a.weapon]?.long; } // at the wheel you have one hand for a gun
  mine() { // private state, sent when it changes
    const a = this.actor; return { t: 'me', cash: Math.floor(this.cash), xp: this.profile.xp, guns: this.owned, up: Object.keys(this.up), gun: a ? a.weapon : null, band: this.bandages, crew: this.squad.map((n) => [n.id, n.weapon ? WEAPONS[n.weapon].id : 0, Math.round(n.blood)]), vote: this.vote,
      parts: a ? PART_NAMES.map((n) => (a.parts[n].state ? -a.parts[n].state : Math.round(100 * Math.max(0, a.parts[n].hp) / PARTS[n].hp))) : null, w: a ? Object.keys(a.w).filter((k) => a.w[k]).concat(a.pelvisBroken ? ['pelvis'] : []) : [], wanted: a ? Math.ceil(a.wantedT) : 0 };
  }
}
export const needsAid = (m) => m.w.lungs > 0 || m.internal > 0 || m.bleed > 0.5 || m.pelvisBroken || m.blood < 40 || PART_NAMES.some((n) => m.parts[n].state === 1);
