// Shooting. Bullets are resolved here and nowhere else: against the scenery,
// then against the exact pose of anyone near the line, as the shooter saw them.
import { Matrix4, Vector3 } from 'three';
import { PARTS, PART_NAMES, partIdx, ORGANS, WEAPONS, FAC, REWIND_MAX_MS, clamp } from '../shared/config.js';
import { buildSkeleton, pose } from '../shared/rig.js';
import { cast3D } from '../shared/city.js';
import { rand, pick, r2, r3, d2 } from './util.js';
import { addBleed, damagePart, organHit, knockdown, dropGun, bodyState } from './actor.js';

const rig = buildSkeleton(), _inv = new Matrix4(), _o = new Vector3(), _d = new Vector3(), STATE = ['ok', 'broken', 'gone'];
export function snapshotPose(a) { return { ms: 0, x: a.x, z: a.z, yaw: a.yaw, pitch: a.pitch, cap: a.cap, speed: a.speed, ph: a.ph, crouch: a.crouch, floorDir: a.floorDir, ready: a.ready }; }
// where somebody was at a given moment on the server clock
export function poseAt(a, ms) {
  const H = a.hist; if (!ms || !H.length || ms >= H[H.length - 1].ms) return a;
  let i = H.length - 1; while (i > 0 && H[i - 1].ms > ms) i--; if (i === 0) return H[0];
  const A = H[i - 1], B = H[i], k = clamp((ms - A.ms) / (B.ms - A.ms || 1), 0, 1), N = k < 0.5 ? A : B, dy = Math.atan2(Math.sin(B.yaw - A.yaw), Math.cos(B.yaw - A.yaw)), dp = Math.atan2(Math.sin(B.ph - A.ph), Math.cos(B.ph - A.ph));
  return { ...N, x: A.x + (B.x - A.x) * k, z: A.z + (B.z - A.z) * k, yaw: A.yaw + dy * k, ph: A.ph + dp * k };
}
export function poseRig(a, s) {
  for (const n of PART_NAMES) rig.parts[n].state = STATE[a.parts[n].state];
  pose({ x: s.x, z: s.z, yaw: s.yaw, pitch: s.pitch, cap: s.cap, speed: s.speed, ph: s.ph, t: a.t, crouch: s.crouch, floorDir: s.floorDir, gut: !!(a.w.gut || a.w.heart), dazed: a.dazed > 0, weak: a.blood < 70, lungs: a.w.lungs, legsDead: !!(a.w.spine || a.pelvisBroken), panic: a.panic,
    weapon: a.weapon, ready: s.ready, reloadK: a.reloadK, recoil: 0, pumpK: 0, leftOK: a.leftOK, rightOK: a.rightOK, clutch: null, busy: a.busy }, rig, 0.03, true);
  rig.root.updateMatrixWorld(true); return rig;
}
// all parts of one person crossed by a ray, nearest first
export function rayBody(a, s, o, d, maxT) {
  poseRig(a, s); const hits = [];
  for (const n of PART_NAMES) {
    if (a.parts[n].state === 2) continue; const sz = PARTS[n].size; _inv.copy(rig.parts[n].node.matrixWorld).invert(); _o.copy(o).applyMatrix4(_inv); _d.copy(d).transformDirection(_inv);
    let t0 = 0, t1 = maxT, ok = true;
    for (let i = 0; i < 3 && ok; i++) { const p = _o.getComponent(i), v = _d.getComponent(i), h = sz[i] / 2; if (Math.abs(v) < 1e-9) { ok = Math.abs(p) <= h; continue; } const ta = (-h - p) / v, tb = (h - p) / v; t0 = Math.max(t0, Math.min(ta, tb)); t1 = Math.min(t1, Math.max(ta, tb)); ok = t0 <= t1; }
    if (ok) hits.push({ t: t0, a, part: n, lp: _o.clone().addScaledVector(_d, t0), ld: _d.clone() });
  }
  return hits.sort((x, y) => x.t - y.t);
}
export const canHurt = (s, m) => m !== s && !m.dead && m.fac !== s.fac && m.shield <= 0;
export function bodiesOnRay(g, shooter, o, d, reach, ms, filter) {
  const dl = Math.hypot(d.x, d.z) || 1, ux = d.x / dl, uz = d.z / dl, out = [];
  for (const m of g.actors) {
    if (m === shooter || !filter(m)) continue; const s = ms ? poseAt(m, ms) : m, dx = s.x - o.x, dz = s.z - o.z, al = dx * ux + dz * uz;
    if (al < -2 || al > reach * dl + 2 || Math.abs(dx * uz - dz * ux) > 2) continue; for (const h of rayBody(m, s, o, d, reach)) out.push(h);
  }
  return out.sort((x, y) => x.t - y.t);
}
const SURF = { concrete: 1, brick: 2, metal: 3 };
function trace(g, shooter, o, d, W, k, ms) {
  const wh = cast3D(o, d, 150), reach = Math.min(150, wh.t); let pen = W.pen, flesh = false; const seen = new Set(); let t = Math.min(reach, 110), kind = wh.t < 150 ? SURF[wh.surf] : 0;
  for (const h of bodiesOnRay(g, shooter, o, d, reach, ms, (m) => (m.dead ? m.fac !== shooter.fac : canHurt(shooter, m)))) {
    if (seen.has(h.part + h.a.id)) continue; seen.add(h.part + h.a.id); flesh = true; hitPart(g, h, d, W, k, shooter); if (--pen <= 0) { t = h.t; kind = 4; break; } k *= 0.75;
  }
  const n = kind && kind < 4 ? (wh.nx ? (wh.nx > 0 ? 1 : 2) : wh.nz ? (wh.nz > 0 ? 3 : 4) : 0) : 0;
  return { flesh, end: [r2(o.x + d.x * t), r2(o.y + d.y * t), r2(o.z + d.z * t), kind, n] };
}
// fires one round (or one shell) from o toward dir
export function fire(g, shooter, o, dir, spread, k, ms) {
  const W = WEAPONS[shooter.weapon], ends = []; let flesh = false; const oldest = g.ms - REWIND_MAX_MS; if (ms && ms < oldest) ms = oldest;
  const rl = Math.hypot(dir.x, dir.z) || 1, rx = -dir.z / rl, rz = dir.x / rl, up = { x: -dir.y * dir.x / rl, y: rl, z: -dir.y * dir.z / rl };
  for (let i = 0; i < W.pellets; i++) {
    const a = rand(0, 6.283), r = Math.sqrt(Math.random()) * spread, c = Math.cos(a) * r, s = Math.sin(a) * r, d = new Vector3(dir.x + rx * c + up.x * s, dir.y + up.y * s, dir.z + rz * c + up.z * s).normalize();
    const res = trace(g, shooter, o, d, W, k, ms); flesh = flesh || res.flesh; ends.push(res.end);
  }
  g.near(shooter, ['sh', shooter.id, W.id, ends], 170); shooter.hotT = 9; shooter.crimT = 60; g.noise(shooter.x, shooter.z); return flesh;
}
export function hitPart(g, h, dir, W, k, shooter) {
  const { a, part, lp, ld } = h; let dmg = W.dmg * k; const P = PARTS[part];
  g.near(a, ['ht', a.id, partIdx[part], r3(lp.x), r3(lp.y), r3(lp.z), r2(ld.x), r2(ld.y), r2(ld.z), W.hole, r2(clamp(1 - (a.parts[part].hp - dmg) / a.parts[part].max, 0, 1)), W.pellets > 1 ? 1 : 0]);
  if (a.dead) { damagePart(g, a, part, dmg, dir); return; }
  g.onHit(shooter, a);
  const armoured = a.vest > 0 && (part === 'chest' || part === 'abdomen'); if (armoured) { a.vest = Math.max(0, a.vest - dmg); dmg *= 0.3; if (a.human) a.human.dirty = true; }
  a.stun = Math.max(a.stun, a.human ? 0.12 : 0.35); a.shock += dmg; a.kx += dir.x * W.knock * 1.6; a.kz += dir.z * W.knock * 1.6;
  if (!armoured) {
    const hit = new Set(); for (const o of ORGANS[part] || []) { const vx = o.c[0] - lp.x, vy = o.c[1] - lp.y, vz = o.c[2] - lp.z, t = vx * ld.x + vy * ld.y + vz * ld.z; if (t > -o.r && vx * vx + vy * vy + vz * vz - t * t < o.r * o.r) hit.add(o.n); }
    for (const o of hit) if (!a.dead && (!a.human || shooter.human || Math.random() < 0.5)) organHit(g, a, o, part, lp, ld, dir); // the AI gets half a player's luck
    if (a.dead) { damagePart(g, a, part, dmg, dir); return; }
    a.bleed += 0.12;
    if (part === 'abdomen' && !a.w.gut) { a.w.gut = 1; a.bleed += 0.8; } else if (part === 'head') { a.dazed = a.human ? 3 : 7; knockdown(a, rand(1.6, 3), dir); }
    else if (P.limb && P.limb.startsWith('leg') && Math.random() < 0.4) knockdown(a, rand(0.8, 1.6), dir); else if (part === 'pelvis') knockdown(a, rand(1, 2), dir);
    else if (!a.human && (part === 'armRL' || (part === 'armRU' && Math.random() < 0.35))) dropGun(g, a);
  }
  if ((part === 'chest' || part === 'abdomen') && a.shock > 55) knockdown(a, rand(1.4, 2.6), dir);
  damagePart(g, a, part, dmg, dir);
}
const AIM_AT = ['chest', 'chest', 'chest', 'abdomen', 'abdomen', 'head', 'pelvis', 'legLU', 'legRU', 'armLU'], _p = new Vector3();
export function aiShoot(g, n, t) {
  const W = WEAPONS[n.weapon], o = new Vector3(n.x + Math.sin(n.yaw) * 0.4, n.cap === 'groundfire' ? 0.4 : 1.4, n.z + Math.cos(n.yaw) * 0.4);
  let part = pick(AIM_AT); if (t.parts[part].state === 2) part = 'chest'; poseRig(t, t).parts[part].node.getWorldPosition(_p);
  const s = FAC[n.fac].spread + (n.leftOK ? 0 : 0.05) + (n.stun > 0 ? 0.06 : 0) + (100 - n.blood) * 0.0007 + (n.cap === 'hop' ? 0.04 : 0) + (n.cap === 'groundfire' ? 0.03 : 0) + (n.dazed > 0 ? 0.08 : 0) + n.speed * 0.008 + W.spread + (t.human ? 0.012 + t.speed * 0.004 : 0);
  const dir = _p.clone().sub(o).normalize(); n.pitch = Math.asin(clamp(dir.y, -1, 1)); fire(g, n, o, dir, s, t.human ? 0.6 : 1, 0);
}
export { bodyState, d2, addBleed };
