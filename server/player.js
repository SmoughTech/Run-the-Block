// A connected player: what they own, what they press, what they are allowed to do.
import { DT, BTN, WEAPONS, FAC, RESPAWN, SPAWN_SHIELD, AID_TIME, BANDAGE_TIME, MAX_BANDAGES, VEST_HP, PRICE, PARTS, PART_NAMES, MAX_POLICE, TEAM_GAP, rankOf, squadMax, rivalOf, clamp } from '../shared/config.js';
import { stepMove, cameraAt, eyeHeight, gunHeight, shotSpread, isSprint, canUseGun } from '../shared/move.js';
import { cast3D } from '../shared/city.js';
import { Vector3 } from 'three';
import { d2, r2 } from './util.js';
import { refreshCap, bandage, fieldAid, patchUp, kill, fit, bodyState, dropGun } from './actor.js';
import { bodiesOnRay, canHurt, fire } from './combat.js';
import { leaveSquad } from './ai.js';
import { jit } from './turf.js';
const cam = {};

export class Human {
  constructor(g, conn, name, profile, key) {
    Object.assign(this, { g, conn, name, profile, key, fac: null, actor: null, squad: [], cmds: [], ack: 0, tokens: 8, lastB: 0, cool: 0, bloom: 0, hip: 0, owned: {}, bandages: 2, act: 0, actKind: null, wait: 0, dirty: true, vote: -1, stats: { kills: 0, deaths: 0, caps: 0, aids: 0 }, known: new Map(), events: [], cash: 200, protect: 0, viewMs: 0 });
  }
  get rank() { return rankOf(this.profile.xp); }
  say(text, cls = 'dead') { this.g.feed(this, text, cls); }
  join(fac) {
    const g = this.g; if (!['A', 'B', 'P'].includes(fac) || fac === this.fac) return; const n = (f) => [...g.humans.values()].filter((h) => h !== this && h.fac === f).length;
    if (fac === 'P' ? n('P') >= MAX_POLICE : n(fac) >= n(rivalOf(fac)) + TEAM_GAP) { this.conn.json({ t: 'full', f: fac }); return; }
    if (this.actor && !this.actor.dead) kill(g, this.actor, null, 'changed sides'); this.fac = fac; this.vote = -1; this.wait = this.actor ? RESPAWN : 0; this.actor = null; this.dirty = true; this.conn.json({ t: 'side', f: fac }); g.tallyVotes(); g.worldDirty = true;
  }
  canDeploy(t) {
    if (!t || !this.fac) return false; if (t.kind === 'hq') return t.fac === this.fac; if (t.owner !== this.fac || t.lockT > 0 || t.contested) return false;
    return !this.g.actors.some((m) => fit(m) && m.fac === rivalOf(this.fac) && Math.hypot(m.x - t.capX, m.z - t.capZ) < 35);
  }
  deploy(i) {
    const g = this.g, t = g.tiles[i]; if (!this.fac || this.wait > 0 || (this.actor && !this.actor.dead)) return; if (!this.canDeploy(t)) { this.say('You cannot deploy there right now', 'warn'); return; }
    const a = this.actor = g.addActor(this.fac, jit(t, 5), 'pistol', this); a.seed = this.profile.seed; a.yaw = Math.atan2(-a.x, -a.z); a.shield = SPAWN_SHIELD; a.ready = 0.5;
    this.owned = { pistol: { mag: WEAPONS.pistol.mag, res: WEAPONS.pistol.reserve } }; this.bandages = Math.max(this.bandages, 2); this.cmds.length = 0; this.cool = 0.3; this.act = 0; this.dirty = true; this.conn.json({ t: 'go', id: a.id, yaw: r2(a.yaw) });
  }
  lostGun(type) { delete this.owned[type]; this.dirty = true; }
  equip(type) {
    const a = this.actor; if (!a || a.dead || !this.owned[type] || a.weapon === type) return; if (!a.rightOK && type !== 'pistol') { this.say('You need your right arm for that', 'warn'); return; }
    a.weapon = type; a.reloadT = 0; this.cool = 0.35; this.dirty = true;
  }
  reload() { const a = this.actor, o = a && this.owned[a.weapon]; if (!o || a.dead || a.reloadT > 0 || o.res <= 0 || o.mag >= WEAPONS[a.weapon].mag) return; a.reloadT = WEAPONS[a.weapon].reload * (a.leftOK && a.rightOK ? 1 : 1.8); this.dirty = true; }
  take() {
    const g = this.g, a = this.actor; if (!a || a.dead || !(a.cap === 'stand' || a.cap === 'hop' || a.cap === 'crawl')) return; const p = g.pickupNear(a.x, a.z, 2); if (!p) return; const W = WEAPONS[p.type], had = this.owned[p.type];
    if (!a.rightOK && p.type !== 'pistol') { this.say('You need your right arm for that', 'warn'); return; }
    g.takePickup(p); if (had) had.res = Math.min(W.reserve, had.res + W.mag); else this.owned[p.type] = { mag: W.mag, res: W.mag }; if (!had) this.equip(p.type); this.dirty = true;
  }
  shopTile() { const a = this.actor; if (!a || a.dead) return null; const t = this.g.tileOf(a); if (Math.hypot(a.x - t.capX, a.z - t.capZ) > 12) return null; if (t.kind === 'hq' && t.fac === this.fac) return t; if (t.kind === 'gun' && (!t.owner || t.owner === this.fac)) return t; return null; }
  buy(item) {
    const a = this.actor, t = this.shopTile(); if (!t) return; const W = WEAPONS[item], cost = W ? (this.owned[item] ? PRICE.ammo : W.price) : PRICE[item]; if (!cost) return;
    if (item === 'ak47' && !this.owned.ak47 && t.kind !== 'gun' && !this.g.biz.some((b) => b.kind === 'gun' && b.owner === this.fac) && this.fac !== 'P') { this.say('AKs only come from a gun store your gang holds', 'warn'); return; }
    if (this.cash < cost) { this.say(`Not enough money: that is $${cost}`, 'warn'); return; }
    if (W) { if (!a.rightOK && item !== 'pistol') { this.say('Get your arm patched up first', 'warn'); return; } const o = this.owned[item]; if (o) { if (o.res >= W.reserve && o.mag >= W.mag) return; o.res = W.reserve; o.mag = W.mag; } else { this.owned[item] = { mag: W.mag, res: W.reserve }; this.equip(item); } }
    else if (item === 'vest') { if (a.vest >= VEST_HP) return; a.vest = VEST_HP; } else if (item === 'bandage') { if (this.bandages >= MAX_BANDAGES) return; this.bandages++; } else if (item === 'patch') { if (t.kind !== 'hq') return; patchUp(this.g, a); } else return;
    this.cash -= cost; this.dirty = true;
  }
  recruit(id) {
    const g = this.g, a = this.actor, n = g.byId.get(id); if (!a || a.dead || !n || n.human || n.dead) return; if (n.boss === a) { leaveSquad(g, n, 'leaves your crew'); return; }
    if (n.fac !== this.fac || n.boss || !fit(n) || d2(n, a) > 22) return; const max = squadMax(this.rank); if (this.squad.length >= max) { this.say(`Your crew is full (${max}). Higher ranks lead more men`, 'warn'); return; }
    this.squad.push(n); n.boss = a; n.tgt = null; n.order = { type: 'follow', tile: g.tileOf(n), t: 0 }; this.dirty = true; g.near(n, ['bs', n.id, a.id]); this.say(`${FAC[n.fac].one} joins your crew (${this.squad.length}/${max})`);
  }
  release() { while (this.squad.length) leaveSquad(this.g, this.squad[0]); }
  // ---------------------------------------------------------------- tick ----
  tick() {
    const g = this.g, a = this.actor; this.tokens = Math.min(10, this.tokens + 1.05); if (this.wait > 0) this.wait = Math.max(0, this.wait - DT);
    if (!a || a.dead) { if (this.cmds.length) { this.ack = this.cmds[this.cmds.length - 1].seq; this.cmds.length = 0; } return; }
    if (a.cap === 'floored' && a.downT <= 0) { if (a.riseT > 0) a.riseT -= DT; else a.riseT = a.riseDur = 0.7; }
    if (a.riseT > 0 && a.cap === 'rising') { a.riseT -= DT; if (a.riseT <= 0) { a.onFloor = false; a.floorMode = null; } }
    let n = 0; while (this.cmds.length && this.tokens >= 1 && n++ < 4 && !a.dead) { this.tokens--; this.command(this.cmds.shift()); }
    if (!n) { a.speed *= 0.8; a.vx *= 0.8; a.vz *= 0.8; }
    a.kx *= 0.7; a.kz *= 0.7;
  }
  slow() { const a = this.actor; return (a.blood < 60 ? 0.8 : 1) * (a.w.gut || a.w.heart ? 0.6 : 1) * (a.stun > 0 ? 0.6 : 1) * (a.busy ? 0.35 : 1) * (a.w.lungs ? 0.6 : 1); }
  command(c) {
    const g = this.g, a = this.actor, b = c.b, pressed = b & ~this.lastB; this.lastB = b; this.ack = c.seq; a.yaw = c.yaw; a.pitch = c.pitch; a.crouch = !!(b & BTN.CROUCH) && a.cap === 'stand';
    const st = bodyState(a), aimDown = !!(b & BTN.AIM); if (!st.canStand) { a.floorMode = aimDown && a.weapon ? 'fire' : 'crawl'; } refreshCap(a);
    if (a.weapon && (a.cap === 'helpless' || a.cap === 'out')) dropGun(g, a);
    stepMove(a, c, { cap: a.cap, slow: this.slow(), armed: !!a.weapon }, DT); a.speed = Math.hypot(a.vx, a.vz);
    const back = (a.vx * Math.sin(a.yaw) + a.vz * Math.cos(a.yaw)) < -0.3 ? -1 : 1; a.ph += DT * back * (a.cap === 'hop' ? (a.speed > 0.3 ? 8.5 : 0) : a.cap === 'crawl' ? a.speed * 5.5 : 3 + a.speed * 2);
    // hands
    const sprint = isSprint(b) && a.speed > 4.6, W = WEAPONS[a.weapon], o = this.owned[a.weapon]; this.cool -= DT; this.hip = Math.max(0, this.hip - DT); this.bloom = Math.max(0, this.bloom - DT * 0.04);
    const rdy = sprint ? 0 : aimDown || this.hip > 0 || a.cap === 'groundfire' ? 1 : 0.5; a.ready += (rdy - a.ready) * Math.min(1, DT * 12);
    this.workHands(b);
    if (a.reloadT > 0) { a.reloadT -= DT; const T = W ? W.reload : 1; a.reloadK = clamp(1 - a.reloadT / T, 0, 1); if (a.reloadT <= 0 && o) { const n = Math.min(W.mag - o.mag, o.res); o.mag += n; o.res -= n; this.dirty = true; } } else a.reloadK = -1;
    if ((b & BTN.FIRE) && W && o && !a.busy && !sprint && canUseGun(a.cap) && a.reloadT <= 0 && this.cool <= 0 && (W.auto || (pressed & BTN.FIRE))) { if (o.mag <= 0) this.reload(); else this.shoot(c, W, o); }
    if ((b & BTN.GIVEUP) && !st.canStand) { this.act = this.actKind === 'give' ? this.act + DT / 1.5 : 0; this.actKind = 'give'; if (this.act >= 1) { this.act = 0; kill(g, a, null, 'gave up'); } }
    else if (this.actKind === 'give') { this.actKind = null; this.act = 0; }
  }
  workHands(b) {
    const g = this.g, a = this.actor, hands = a.leftOK || a.rightOK, free = hands && a.cap !== 'floored' && a.cap !== 'rising' && a.cap !== 'out' && !(b & BTN.FIRE);
    let kind = null, mate = null;
    if (free && (b & BTN.BANDAGE) && this.bandages > 0 && (a.bleed - a.internal > 0.15 || (a.w.gut && !a.w.heart))) kind = 'band';
    else if (free && (b & BTN.USE) && (a.cap === 'stand' || a.cap === 'hop')) { let bd = 2.4; for (const m of g.actors) if (m !== a && m.fac === a.fac && !m.dead && needsAid(m)) { const d = d2(m, a); if (d < bd) { bd = d; mate = m; } } if (mate) kind = 'aid'; }
    if (kind !== this.actKind && this.actKind !== 'give') { this.act = 0; this.actKind = kind; } a.busy = !!kind; if (!kind) return;
    this.act += DT / (kind === 'band' ? BANDAGE_TIME : AID_TIME);
    if (this.act >= 1) { this.act = 0; if (kind === 'band') { this.bandages--; bandage(g, a); this.dirty = true; } else { fieldAid(g, mate); this.stats.aids++; g.award(this, mate.human ? 60 : 20, mate.human ? 60 : 20, 'Patched up ' + (mate.human ? mate.human.name : 'one of yours')); if (mate.human) mate.human.say(`${this.name} patched you up`, 'good'); } }
  }
  shoot(c, W, o) {
    const g = this.g, a = this.actor; o.mag--; this.cool = W.rate; this.hip = 0.8; a.shield = 0;
    cameraAt(a.x, a.z, a.yaw, a.pitch, a.aim, eyeHeight(a.cap, a.crouch), cam); const from = new Vector3(cam.x, cam.y, cam.z), dir = new Vector3(cam.dx, cam.dy, cam.dz), ms = c.view > g.ms ? 0 : Math.max(c.view, g.ms - 400);
    // what is under the crosshair, then a real shot at it from the gun, so nobody fires through the corner he hides behind
    let t = Math.min(120, cast3D(from, dir, 150).t); const near = cam.dist + 0.3; for (const h of bodiesOnRay(g, a, from, dir, t, ms, (m) => canHurt(a, m))) if (h.t > near) { t = h.t; break; } t = Math.max(t, near + 0.5);
    const gun = new Vector3(a.x, gunHeight(a.cap, a.crouch), a.z), shot = from.addScaledVector(dir, t).sub(gun).normalize();
    const spread = shotSpread(W, a.aim, a.speed, this.bloom, a.crouch, !(a.leftOK && a.rightOK)) + (a.dazed > 0 ? 0.03 : 0); this.bloom = Math.min(0.03, this.bloom + W.bloom);
    if (fire(g, a, gun, shot, spread, 1, ms)) this.events.push(['mk']);
  }
  mine() { // private state, sent when it changes
    const a = this.actor; return { t: 'me', cash: Math.floor(this.cash), xp: this.profile.xp, guns: this.owned, gun: a ? a.weapon : null, band: this.bandages, crew: this.squad.map((n) => [n.id, n.weapon ? WEAPONS[n.weapon].id : 0, Math.round(n.blood)]), vote: this.vote,
      parts: a ? PART_NAMES.map((n) => (a.parts[n].state ? -a.parts[n].state : Math.round(100 * Math.max(0, a.parts[n].hp) / PARTS[n].hp))) : null, w: a ? Object.keys(a.w).filter((k) => a.w[k]).concat(a.pelvisBroken ? ['pelvis'] : []) : [], wanted: a ? Math.ceil(a.wantedT) : 0 };
  }
}
export const needsAid = (m) => m.w.lungs > 0 || m.internal > 0 || m.bleed > 0.5 || m.pelvisBroken || m.blood < 40 || PART_NAMES.some((n) => m.parts[n].state === 1);
