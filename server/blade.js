// Sword and Bow on the server: what a swing reaches, what a guard stops and what it turns, arrows in the air, the soldiers who
// fight with both, and the count of the dead that decides the war. How the weapons are timed is in shared/blade.js.
import { Vector3 } from 'three';
import { DT, BTN, WEAPONS, PARTS, partIdx, FAC, INTERMISSION, rivalOf, clamp } from '../shared/config.js';
import { PH, DIR, SWORD, BOW, STAM, DOWN, newBlade, stepBlade, stagger, lerp2, withDir, arrowStep, arrowSpeed, arrowDmg } from '../shared/blade.js';
import { cast3D, los2D, shift, collide } from '../shared/city.js';
import { canHurt, bodiesOnRay, hitPart } from './combat.js';
import { damagePart, kill } from './actor.js';
import { setOrder } from './ai.js';
import { payWar } from './progress.js';
import { rand, pick, r2 } from './util.js';

export const GOAL = 75, ARMY_N = 14; // the dead that win it, and how many each side keeps in the valley, players and all
const F2 = ['A', 'B'], up = (m) => m.cap === 'stand' || m.cap === 'hop';
// on his feet, with a hand to hold it and nothing else in it
export const able = (a) => a.cap === 'stand' && !a.car && !a.busy && !a.crate && !(a.held > 0) && !(a.stun > 0.6) && !(a.roll > 0) && !(a.mt > 0) && (a.leftOK || a.rightOK);

// ---- a new war --------------------------------------------------------------------------------------------------------
export function bladeReset(g) { g.arrows = []; g.arrowId = 0; g.score = { A: 0, B: 0 }; g.fillT = { A: 0, B: 0 }; for (const f of F2) for (let i = 0; i < ARMY_N; i++) recruit(g, f); }
function recruit(g, f) {
  const at = g.hq[f], p = { x: at.outX + rand(-7, 7), z: at.outZ + rand(-7, 7) }; collide(p, 0.6); const n = g.spawnAI(f, p, 'sword'); n.bl = newBlade(); n.archer = Math.random() < 0.34; n.pref = WEAPONS.sword.pref; n.yaw = Math.atan2(-n.x, -n.z);
  setOrder(n, 'patrol', Math.random() < 0.3 ? at : g.hq[rivalOf(f)]); return n; // most go up the valley for the other keep; some stay by their own
}
// twice a second: the dead counted, the ranks kept full, the war won
export function bladeWar(g) {
  const W = g.war; if (W.over > 0) { W.over -= 0.5; if (W.over <= 0) g.newWar(); return; }
  for (const f of F2) if (g.score[f] >= GOAL) { W.over = INTERMISSION; W.winner = f; W.how = 'kills'; g.all(['win', f, W.no, 'kills']); payWar(g, f); g.saveSoon(); return; }
  for (const f of F2) { g.fillT[f] -= 0.5; if (g.fillT[f] > 0) continue; let n = 0; for (const a of g.actors) if (a.fac === f && !a.dead && !a.gone) n++; for (const h of g.humans.values()) if (h.fac === f && !(h.actor && !h.actor.dead)) n++; /* somebody waiting to come back still has his place */ if (n < ARMY_N) { recruit(g, f); g.fillT[f] = 2.5; } }
}
export function bladeDeath(g, a) { const f = rivalOf(a.fac); if (!f || g.war.over > 0) return; g.score[f]++; g.worldDirty = true; if (g.score[f] === GOAL - 10) g.all(['fd', `${FAC[f].name} need ten more`, f]); }

// ---- the sword --------------------------------------------------------------------------------------------------------
// steel on flesh. Whoever is left with less blood than he can stand on is dead where he stands: nobody crawls away from this
function cut(g, a, m, part, dmg, v) {
  if (m.parts[part].state === 2) part = 'chest'; const P = PARTS[part], back = Math.sin(m.yaw) * v.x + Math.cos(m.yaw) * v.z > 0.35; dmg *= m.human ? m.human.takes() : 1;
  g.onHit(a, m); m.hitWith = WEAPONS.sword.name; a.human?.events.push(['mk']); a.crimT = 60;
  g.near(m, ['ht', m.id, partIdx[part], 0, 0, back ? -0.1 : 0.1, 0, 0, back ? 1 : -1, WEAPONS.sword.hole, r2(clamp(1 - (m.parts[part].hp - dmg) / m.parts[part].max, 0, 1)), 0]);
  m.stun = Math.max(m.stun, m.human ? 0.15 : 0.4); m.shock += dmg; m.kx += v.x * 3; m.kz += v.z * 3; m.bleed += 0.1 + dmg / 300; const B = m.bl; if (B && (B.ph === PH.CHARGE || B.ph === PH.DRAW || B.ph === PH.BLOCK)) { B.ph = PH.IDLE; B.t = 0; B.k = 0; } // whatever he was about to do, he is not doing it now
  m.how = 'cut down'; damagePart(g, m, part, dmg * (P.limb ? 1.5 : 1), v);
  if (!m.dead) { m.blood -= dmg * (part === 'head' || part === 'neck' ? 1.25 : P.limb ? 0.6 : 1); if (m.blood < DOWN) { m.blood = Math.max(0, m.blood); kill(g, m, v, 'cut down'); } } m.how = null; if (m.human) m.human.dirty = true;
}
// the moment a swing lands: the nearest of them in front of him and in reach, and what he has in the way of it
function strike(g, a) {
  const B = a.bl, k = B.k, dir = B.dir, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw); let m = null, r = SWORD.reach + (dir === DIR.THRUST ? 0.25 : 0);
  for (const q of g.actors) { if (q.car || !canHurt(a, q) || Math.abs((q.y || 0) - (a.y || 0)) > 1.3) continue; const dx = q.x - a.x, dz = q.z - a.z, d = Math.hypot(dx, dz); if (d < r && (d < 0.6 || dx * fx + dz * fz > d * SWORD.cone[dir]) && los2D(a.x, a.z, q.x, q.z, 0, 0, (a.y || 0) + 1.4, (q.y || 0) + 1)) { r = d; m = q; } }
  if (!m) return; const d = Math.hypot(m.x - a.x, m.z - a.z) || 1, ux = (m.x - a.x) / d, uz = (m.z - a.z) / d, v = { x: ux, y: 0, z: uz }, D = m.bl, front = -(Math.sin(m.yaw) * ux + Math.cos(m.yaw) * uz) > SWORD.back;
  if (D && D.ph === PH.BLOCK && front && up(m)) {
    if (D.t <= SWORD.parry + (m.human ? SWORD.late : 0)) { // turned aside: it is the one who struck who pays for it
      stagger(B, SWORD.parryStun); B.st = Math.max(0, B.st - SWORD.parryCost); B.sw = STAM.wait; a.kx -= ux * SWORD.parryPush; a.kz -= uz * SWORD.parryPush; a.stun = Math.max(a.stun, 0.3); g.near(m, ['bk', 2, a.id, m.id]); if (a.human) a.human.dirty = true; return;
    }
    D.st = Math.max(0, D.st - lerp2(SWORD.blockCost, k)); D.sw = STAM.wait; const p = lerp2(SWORD.blockPush, k); m.kx += ux * p; m.kz += uz * p; if (D.st <= 0) { stagger(D, SWORD.broke); g.near(m, ['bk', 3, a.id, m.id]); } else g.near(m, ['bk', 1, a.id, m.id]); return; // stopped, and he is driven back by it. With nothing left his guard is beaten down
  }
  const side = (dir === DIR.LEFT) === front ? 'R' : 'L', low = a.pitch < -0.5; let part;
  if (!up(m)) part = 'chest'; else if (dir === DIR.OVER) part = low ? 'chest' : 'head'; else if (low) part = pick(['legLU', 'legRU', 'legLL', 'legRL']);
  else if (dir === DIR.THRUST) part = a.pitch > 0.2 ? pick(['head', 'neck', 'chest']) : pick(['chest', 'chest', 'abdomen', 'abdomen', 'pelvis']); else part = pick(['chest', 'chest', 'abdomen', 'arm' + side + 'U', 'arm' + side + 'L', a.pitch > 0.14 ? 'neck' : 'chest']);
  cut(g, a, m, part, lerp2(SWORD.dmg[dir], k), v);
}

// ---- the bow ----------------------------------------------------------------------------------------------------------
// o: where his eye is; d: the way he is looking; k: how far it was drawn; ov: how long it was held past full draw (it shakes)
export function loose(g, a, k, o, d, ov = 0) {
  const v = arrowSpeed(k), s = BOW.sway * ov, ax = d.x + (s ? rand(-s, s) : 0), ay = d.y + (s ? rand(-s, s) : 0), az = d.z + (s ? rand(-s, s) : 0), l = Math.hypot(ax, ay, az) || 1, dx = ax / l, dy = ay / l, dz = az / l, x = o.x + dx * 0.7, z = o.z + dz * 0.7;
  const t = { id: (g.arrowId = g.arrowId % 60000 + 1), x, y: o.y + dy * 0.7 + shift(o.x, o.z, x, z), z, vx: dx * v, vy: dy * v, vz: dz * v, by: a, p: k, life: BOW.life, dead: false }; g.arrows.push(t); a.crimT = 60;
  g.near(t, ['ba', t.id, a.id, r2(t.x), r2(t.y), r2(t.z), r2(t.vx), r2(t.vy), r2(t.vz)], 400);
}
// somebody who has only just put his guard up, with the arrow coming at the front of him, knocks it away
function turned(g, m, d) {
  const D = m.bl; if (!D || !up(m) || -(Math.sin(m.yaw) * d.x + Math.cos(m.yaw) * d.z) < 0.1) return false;
  if (!m.human && D.ph === PH.IDLE && m.weapon === 'sword' && Math.random() < 0.06 + 0.14 * m.grit) { D.ph = PH.BLOCK; D.t = 0; m.blk = 0.45; } // now and then one of the soldiers does it too
  if (D.ph !== PH.BLOCK || D.t > BOW.parry + (m.human ? SWORD.late : 0)) return false; g.near(m, ['bk', 4, 0, m.id]); return true;
}
function arrowHit(g, t, h, d) {
  const m = h.a, dmg = arrowDmg(t.p), P = PARTS[h.part], B = m.bl; hitPart(g, h, d, WEAPONS.bow, dmg / WEAPONS.bow.dmg, t.by); if (m.dead) return;
  if (B && (B.ph === PH.CHARGE || B.ph === PH.DRAW)) { B.ph = PH.IDLE; B.t = 0; B.k = 0; } if (!P.limb) m.blood -= dmg * (h.part === 'head' || h.part === 'neck' ? 1.2 : 0.8); if (m.human) m.human.dirty = true; if (m.blood < DOWN) { m.blood = Math.max(0, m.blood); kill(g, m, d, 'shot with an arrow'); }
}
const _o = new Vector3(), _d = new Vector3(), _n = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
export function bladeTick(g) {
  const A = g.arrows; if (!A) return;
  for (let i = A.length - 1; i >= 0; i--) {
    const t = A[i]; t.life -= DT; if (t.life <= 0) { A.splice(i, 1); g.near(t, ['be', t.id, 0, 0, 0, 0, 0, 0, 0], 400); continue; }
    Object.assign(_n, { x: t.x, y: t.y, z: t.z, vx: t.vx, vy: t.vy, vz: t.vz }); arrowStep(_n, DT, shift); // where it will be, and the straight line there, measured from the ground it is over now
    const dx = _n.x - t.x, dy = _n.y + shift(_n.x, _n.z, t.x, t.z) - t.y, dz = _n.z - t.z, len = Math.hypot(dx, dy, dz) || 1e-6; _o.set(t.x, t.y, t.z); _d.set(dx / len, dy / len, dz / len);
    const wh = cast3D(_o, _d, len + 0.05), reach = Math.min(len, wh.t), at = (s) => { const x = t.x + _d.x * s, z = t.z + _d.z * s; return [r2(x), r2(t.y + _d.y * s + shift(t.x, t.z, x, z)), r2(z)]; };
    if (!t.dead) {
      const h = bodiesOnRay(g, t.by, _o, _d, reach, 0, (m) => canHurt(t.by, m) && !m.car)[0];
      if (h) { const [x, y, z] = at(h.t);
        if (turned(g, h.a, _d)) { // off it goes, sideways and up, with most of the speed gone and no harm left in it
          const s = pick([-1, 1]) * rand(0.6, 1), l = Math.hypot(_d.x, _d.z) || 1, nx = _d.x * 0.25 - _d.z / l * s, ny = rand(0.35, 0.9), nz = _d.z * 0.25 + _d.x / l * s, nl = Math.hypot(nx, ny, nz), v = Math.hypot(t.vx, t.vy, t.vz) * 0.42;
          Object.assign(t, { dead: true, x, y, z, vx: nx / nl * v, vy: ny / nl * v, vz: nz / nl * v }); g.near(t, ['bd', t.id, x, y, z, r2(t.vx), r2(t.vy), r2(t.vz), h.a.id], 400); continue;
        }
        A.splice(i, 1); g.near({ x, z }, ['be', t.id, 2, x, y, z, r2(_d.x), r2(_d.y), r2(_d.z)], 400); arrowHit(g, t, h, _d); continue;
      }
    }
    if (wh.t <= len) { const [x, y, z] = at(Math.max(0, wh.t - 0.12)); A.splice(i, 1); g.near({ x, z }, ['be', t.id, 1, x, y, z, r2(_d.x), r2(_d.y), r2(_d.z)], 400); continue; } // it stands in whatever stopped it
    Object.assign(t, _n);
  }
}

// ---- a player's hands, once for every command -------------------------------------------------------------------------
// eye: gives { o, d }, where he is looking from and which way, when an arrow goes
export function bladeStep(h, b, eye) {
  const g = h.g, a = h.actor, B = (a.bl ||= newBlade()), ev = stepBlade(B, DT, b, a.weapon, able(a));
  if (ev === 'swing' || ev === 'loose') { a.shield = 0; h.expose(); } if (ev === 'hit') strike(g, a); else if (ev === 'loose') { // it leaves his bow, not the camera behind him, for whatever the middle of his screen is on
    const E = eye(), T = clamp(cast3D(_o.set(E.o.x, E.o.y, E.o.z), _d.set(E.d.x, E.d.y, E.d.z), 160).t, 8, 160), px = E.o.x + E.d.x * T, pz = E.o.z + E.d.z * T, py = E.o.y + E.d.y * T + shift(E.o.x, E.o.z, a.x, a.z), oy = (a.y || 0) + (a.crouch ? 1.15 : 1.5), l = Math.hypot(px - a.x, py - oy, pz - a.z) || 1;
    loose(g, a, B.rel, { x: a.x, y: oy, z: a.z }, { x: (px - a.x) / l, y: (py - oy) / l, z: (pz - a.z) / l }, B.ov);
  }
}

// ---- the soldiers -----------------------------------------------------------------------------------------------------
// One who is not an archer goes for them with the sword, and shoots on the way in. An archer keeps off and shoots, until they are on top of him.
// t: who he is fighting, or nobody; td: how far off they are
export function aiBlade(g, n, t, td, dt) {
  const B = (n.bl ||= newBlade()), can = able(n); let b = 0; n.bt = (n.bt || 0) - dt; n.swT = (n.swT || 0) - dt;
  if (t && B.ph === PH.IDLE && n.swT <= 0) { const want = n.archer ? (td < 5 ? 'sword' : td > 9 ? 'bow' : n.weapon) : td < 15 ? 'sword' : td > 20 ? 'bow' : n.weapon; if (want !== n.weapon) { n.weapon = want; n.swT = 0.6; n.bt = Math.max(n.bt, 0.5); } }
  n.pref = n.archer && n.weapon === 'bow' ? 26 : WEAPONS.sword.pref;
  if (t && can && n.react <= 0 && n.swT <= 0) {
    const T = t.bl, tph = T ? T.ph : 0, close = td < 3.4, key = t.id * 8 + tph, facing = Math.abs(Math.atan2(Math.sin(Math.atan2(t.x - n.x, t.z - n.z) - n.yaw), Math.cos(Math.atan2(t.x - n.x, t.z - n.z) - n.yaw))) < 0.5;
    if (n.weapon === 'sword') {
      if (key !== n.sawK) { n.sawK = key; if (close && tph === PH.CHARGE && B.st > 25 && Math.random() < 0.25 + 0.35 * n.grit) n.blk = rand(0.5, 1.3); else if (close && tph === PH.SWING && Math.random() < 0.12) n.blk = 0.45; } // he sees it coming, sometimes
      if (n.blk > 0 && B.ph !== PH.SWING) { n.blk -= dt; n.chg = 0; b |= BTN.AIM; }
      else if (td < SWORD.reach + 0.35 && facing) { if (B.ph === PH.IDLE && n.bt <= 0 && B.st > 20) { n.chg = rand(0.2, 1); n.adir = (Math.random() * 4) | 0; n.bt = n.chg + rand(0.35, 1.1); } }
      if (n.chg > 0 && !(b & BTN.AIM)) { n.chg -= dt; b |= BTN.FIRE; }
    } else if (facing) {
      if (B.ph === PH.IDLE && n.bt <= 0 && B.nk <= 0) { n.chg = BOW.draw + rand(0.1, 1.3); n.bt = n.chg + rand(0.7, 1.8); } if (n.chg > 0) { n.chg -= dt; b |= BTN.FIRE; }
    }
  } else { n.chg = 0; n.blk = 0; }
  const ev = stepBlade(B, dt, withDir(b, n.adir || 0), n.weapon, can);
  if (ev === 'swing' || ev === 'loose') n.shield = 0; if (ev === 'hit') strike(g, n); else if (ev === 'loose' && t && !t.dead) aiLoose(g, n, t, B.rel);
}
// an arrow sent where they will be when it gets there, and high enough to fall on them
function aiLoose(g, n, t, k) {
  const v = arrowSpeed(k), ox = n.x + Math.sin(n.yaw) * 0.3, oz = n.z + Math.cos(n.yaw) * 0.3, oy = (n.y || 0) + 1.5, T0 = (Math.hypot(t.x - ox, t.z - oz) || 1) / v, lead = t.human ? 0.6 : 0.9, tx = t.x + (t.vx || 0) * T0 * lead, tz = t.z + (t.vz || 0) * T0 * lead;
  const ty = (t.y || 0) + (t.crouch ? 0.9 : 1.25) + shift(tx, tz, ox, oz), dx = tx - ox, dz = tz - oz, T = (Math.hypot(dx, dz) || 1) / v * 1.03, s = 0.02 + (t.human ? 0.03 : 0.02) + n.speed * 0.01 + (1 - n.grit) * 0.02;
  const d = new Vector3(dx / T + rand(-s, s) * v, (ty - oy) / T + BOW.g * T / 2 + rand(-s, s) * v * 0.6, dz / T + rand(-s, s) * v).normalize(); n.pitch = Math.asin(clamp(d.y, -1, 1)); loose(g, n, k, { x: ox, y: oy, z: oz }, d, 0);
}
