// Shooting. Bullets are resolved here and nowhere else: against the scenery,
// then against the exact pose of anyone near the line, as the shooter saw them.
import '../client/husk.js'; // the shapes of the burnt-out cars
import { Matrix4, Vector3 } from 'three';
import { dropAt, PARTS, PART_NAMES, partIdx, ORGANS, WEAPONS, FAC, REWIND_MAX_MS, clamp } from '../shared/config.js';
import { buildSkeleton, pose } from '../shared/rig.js';
import { overNow, STOMP_T, gunHeight } from '../shared/move.js';
import { land, shift, cast3D, cars as PARKED, tall, labSpot, faceOf } from '../shared/city.js';
import { labHit } from './labs.js';
import { HELM_HP } from '../shared/frontgame.js';
import { WAR } from '../shared/mode.js';
import { seatGun, shapeOf } from '../shared/carshape.js';
import { rand, pick, r2, r3, d2 } from './util.js';
import { addBleed, damagePart, organHit, knockdown, kill, rock, dropGun, bodyState, rollK } from './actor.js';

const rig = buildSkeleton(), _inv = new Matrix4(), _o = new Vector3(), _d = new Vector3(), STATE = ['ok', 'broken', 'gone'];
export function snapshotPose(a) { const going = a.cap === 'floored' && a.t - a.fellT < 0.3 && !a.vy, s = { ms: 0, x: a.x, z: a.z, yaw: a.yaw, pitch: a.pitch, cap: going ? 'stand' : a.cap, speed: a.speed, ph: a.ph, crouch: going || a.crouch, /* on his way down he is still there to be hit */ floorDir: a.floorDir, ready: a.ready, y: a.y, md: a.md, cov: a.cov, ca: a.ca, ch: a.blind && a.top || a.ch, blind: a.blind, sd: a.sd, rollK: rollK(a), x3: !!a.dragger || a.stomp > 0 || a.stomped > 0, hd: a.hd, dragging: !!a.drag, stompK: a.stomp > 0 ? 1 - a.stomp / STOMP_T : -1, mk: a.mt > 0 ? a.mk : 0, mant: -1, air: a.vy !== 0, seat: a.seat, mod: a.car ? a.car.mod : 'car', carYaw: a.car ? a.car.yaw : 0 }; if (s.mk) { overNow(a, s); s.ch = a.mh; } return s; }
// where somebody was at a given moment on the server clock
export function poseAt(a, ms) {
  const H = a.hist; if (!ms || !H.length || ms >= H[H.length - 1].ms) return snapshotPose(a);
  let i = H.length - 1; while (i > 0 && H[i - 1].ms > ms) i--; if (i === 0) return H[0];
  const A = H[i - 1], B = H[i], k = clamp((ms - A.ms) / (B.ms - A.ms || 1), 0, 1), N = k < 0.5 ? A : B, dy = Math.atan2(Math.sin(B.yaw - A.yaw), Math.cos(B.yaw - A.yaw)), dp = Math.atan2(Math.sin(B.ph - A.ph), Math.cos(B.ph - A.ph));
  return { ...N, y: A.y + (B.y - A.y) * k, x: A.x + (B.x - A.x) * k, z: A.z + (B.z - A.z) * k, yaw: A.yaw + dy * k, ph: A.ph + dp * k };
}
export function poseRig(a, s) {
  if (s === a) s = snapshotPose(a);
  for (const n of PART_NAMES) rig.parts[n].state = STATE[a.parts[n].state];
  pose({ y: s.y, md: s.md, cov: s.cov, ca: s.ca, ch: s.ch, blind: s.blind, tps: !!a.human, sd: s.sd, rollK: s.rollK, x3: s.x3, hd: s.hd, dragging: s.dragging, stompK: s.stompK, mk: s.mk, mant: s.mant, na: s.na, fa: s.fa, g0: s.g0, air: s.air, seat: s.seat, mod: s.mod, carYaw: s.carYaw, x: s.x, z: s.z, yaw: s.yaw, pitch: s.pitch, cap: s.cap, speed: s.speed, ph: s.ph, t: a.t, crouch: s.crouch, floorDir: s.floorDir, gut: !!(a.w.gut || a.w.heart), dazed: a.dazed > 0, weak: a.blood < 70, lungs: a.w.lungs, legsDead: !!(a.w.spine || a.pelvisBroken), panic: a.panic,
    weapon: a.weapon, ready: s.ready, reloadK: a.reloadK, recoil: 0, pumpK: 0, leftOK: a.leftOK, rightOK: a.rightOK, clutch: null, busy: a.busy }, rig, 0.03, true);
  rig.root.updateMatrixWorld(true); return rig;
}
// all parts of one person crossed by a ray, nearest first
export function rayBody(a, s, o, d, maxT) {
  poseRig(a, s); const hits = [];
  for (const n of PART_NAMES) {
    if (a.parts[n].state === 2) continue; const { size: sz, at } = PARTS[n]; _inv.copy(rig.parts[n].node.matrixWorld).invert(); _o.copy(o).applyMatrix4(_inv); _d.copy(d).transformDirection(_inv);
    let t0 = 0, t1 = maxT, ok = true;
    for (let i = 0; i < 3 && ok; i++) { const p = _o.getComponent(i) - at[i], v = _d.getComponent(i), h = sz[i] / 2; if (Math.abs(v) < 1e-9) { ok = Math.abs(p) <= h; continue; } const ta = (-h - p) / v, tb = (h - p) / v; t0 = Math.max(t0, Math.min(ta, tb)); t1 = Math.min(t1, Math.max(ta, tb)); ok = t0 <= t1; }
    if (ok) hits.push({ t: t0, a, part: n, lp: _o.clone().addScaledVector(_d, t0), ld: _d.clone() });
  }
  return hits.sort((x, y) => x.t - y.t);
}
export const canHurt = (s, m) => m !== s && !m.dead && m.fac !== s.fac && m.shield <= 0;
export function bodiesOnRay(g, shooter, o, d, reach, ms, filter) {
  const dl = Math.hypot(d.x, d.z) || 1, ux = d.x / dl, uz = d.z / dl, out = [];
  for (const m of g.actors) {
    if (m === shooter || !filter(m) || (m.car && m.car === shooter.car)) continue; const s = ms ? poseAt(m, ms) : m, dx = s.x - o.x, dz = s.z - o.z, al = dx * ux + dz * uz;
    if (al < -2 || al > reach * dl + 2 || Math.abs(dx * uz - dz * ux) > 2) continue; const from = land.on ? { x: o.x, y: o.y + shift(o.x, o.z, s.x, s.z), z: o.z } : o; for (const h of rayBody(m, s, from, d, reach)) out.push(h);
  }
  return out.sort((x, y) => x.t - y.t);
}
// cars as the shooter saw them, like the people in them
export const carAt = (c, ms) => { const H = c.hist; if (!ms || !H || !H.length || ms >= H[H.length - 1].ms) return c; let i = H.length - 1; while (i > 0 && H[i - 1].ms > ms) i--; if (i === 0) return H[0]; const A = H[i - 1], B = H[i], k = clamp((ms - A.ms) / (B.ms - A.ms || 1), 0, 1); return { x: A.x + (B.x - A.x) * k, z: A.z + (B.z - A.z) * k, yaw: A.yaw + Math.atan2(Math.sin(B.yaw - A.yaw), Math.cos(B.yaw - A.yaw)) * k, ro: A.ro }; };
const carsAt = (ms) => (c) => carAt(c, ms), mark = { n: 0 };
// How far a bullet can get. Every gun shoots through glass and a rifle through the bodywork too, but only into the car: nothing comes out of the far side.
const limit = (wh, W) => (!wh.shell || (wh.shell.glass && wh.car && wh.car.seats[0]?.human?.fx.has('armor')) ? wh.t : wh.shell.glass || (W.pierce && wh.shell.soft) ? wh.shell.end : wh.t), aboard = (a, wh) => !!a.car && a.car === wh.car;
// the first thing a line meets: what somebody is aiming at
export function sight(g, shooter, o, d, W, ms, from) { const wh = cast3D(o, d, 150, shooter.car, carsAt(ms)), far = Math.min(120, limit(wh, W)); for (const h of bodiesOnRay(g, shooter, o, d, far, ms, (m) => canHurt(shooter, m))) if (h.t > from && (h.t <= wh.t || aboard(h.a, wh))) return h.t; return Math.min(120, wh.t); }
const SURF = { concrete: 1, brick: 2, metal: 3 };
function trace(g, shooter, o, d, W, k, ms, far = Math.min(W.range || 110, 150), st = { pen: W.pen, seen: new Set(), k }) {
  const wh = cast3D(o, d, Math.max(far, 0.1), shooter.car, carsAt(ms)), reach = wh.t < far ? limit(wh, W) : far; let { pen, seen } = st, flesh = false; k = st.k; let t = Math.min(reach, far), kind = wh.shell ? 5 : wh.t < far ? SURF[wh.surf] : 0; const S = wh.shell; let through = !(S && !S.glass);
  for (const h of bodiesOnRay(g, shooter, o, d, reach, ms, (m) => (m.dead ? m.fac !== shooter.fac : canHurt(shooter, m)))) {
    if (h.t > wh.t && !aboard(h.a, wh)) continue; if (!through && h.t > wh.t) { through = true; k *= 0.7; } if (seen.has(h.part + h.a.id)) continue; seen.add(h.part + h.a.id); flesh = true; hitPart(g, h, d, W, k, shooter); if (--pen <= 0) { t = h.t; kind = 4; break; } k *= 0.75;
  }
  if (S && t > wh.t - 0.01) { if (S.wheel >= 0) { const c = wh.car || g.cars.wake(wh.ci); if (c) g.cars.shoot(c, S.wheel, W.dmg * k); } else if (wh.car && (wh.car.scuff = true) && !S.glass) g.cars.hurt(wh.car, W.dmg * k * 0.5, shooter); if (mark.n++ < 4) { const c = wh.car ? carsAt(ms)(wh.car) : PARKED[wh.ci], s = Math.sin(c.yaw), q = Math.cos(c.yaw), x = o.x + d.x * wh.t - c.x, z = o.z + d.z * wh.t - c.z; g.near(shooter, ['vh', wh.ci, S.wheel >= 0 ? 2 : S.glass ? 1 : 0, r2(x * q - z * s), r2(o.y + d.y * wh.t + shift(o.x, o.z, c.x, c.z)), r2(x * s + z * q), r2(S.n[0]), r2(S.n[1]), r2(S.n[2])], 120); } }
  const n = kind && kind < 4 ? faceOf(wh) : 0;
  st.pen = pen; st.k = k; return { flesh, stop: t < far - 1e-4 || pen <= 0, end: [r2(o.x + d.x * t), r2(o.y + d.y * t + shift(o.x, o.z, o.x + d.x * t, o.z + d.z * t)), r2(o.z + d.z * t), kind, n] };
}
// a bullet that falls as it goes: a string of short straight lines, each a little steeper than the last. It leaves pointing up just enough to meet the line of sight again at the distance the sights are set for
const _q = new Vector3(), _w = new Vector3();
function arc(g, shooter, o, d, W, k, ms) {
  const st = { pen: W.pen, seen: new Set(), k }, STEP = 20; let flesh = false, res = null; const X = (s, out) => { out.x = o.x + d.x * s; out.z = o.z + d.z * s; out.y = o.y + d.y * s - dropAt(W, s) + shift(o.x, o.z, out.x, out.z); return out; }; _q.copy(o);
  for (let s = 0; s < W.range; s += STEP) {
    const e = Math.min(W.range, s + STEP); X(e, _w); const y = _w.y + shift(_w.x, _w.z, _q.x, _q.z), v = new Vector3(_w.x - _q.x, y - _q.y, _w.z - _q.z), l = v.length(); v.multiplyScalar(1 / l);
    res = trace(g, shooter, _q, v, W, k, ms, l, st); flesh = flesh || res.flesh; if (res.stop) break; _q.copy(_w);
  }
  res.flesh = flesh; return res;
}
// one round from a gun that is not in anybody's hands (a plane's): where it ended
export function strafe(g, shooter, o, d, W) { mark.n = 0; return arc(g, shooter, o, d, W, 1, 0).end; }
// fires one round (or one shell) from o toward dir
export function fire(g, shooter, o, dir, spread, k, ms) {
  mark.n = 0;
  const W = WEAPONS[shooter.weapon], ends = []; let flesh = false; const oldest = g.ms - REWIND_MAX_MS; if (ms && ms < oldest) ms = oldest;
  const rl = Math.hypot(dir.x, dir.z) || 1, rx = -dir.z / rl, rz = dir.x / rl, up = { x: -dir.y * dir.x / rl, y: rl, z: -dir.y * dir.z / rl };
  for (let i = 0; i < W.pellets; i++) {
    const a = rand(0, 6.283), r = Math.sqrt(Math.random()) * spread, c = Math.cos(a) * r, s = Math.sin(a) * r, d = new Vector3(dir.x + rx * c + up.x * s, dir.y + up.y * s, dir.z + rz * c + up.z * s).normalize();
    const res = (W.v ? arc : trace)(g, shooter, o, d, W, k, ms); flesh = flesh || res.flesh; ends.push(res.end);
    for (const t of tall) { const b = g.tiles[t.i].lab; if (!b) continue; const s = labSpot(t), e = res.end, X = e[0] - o.x, Y = e[1] - o.y, Z = e[2] - o.z, q = clamp(((s.x - o.x) * X + (s.y + 1.1 - o.y) * Y + (s.z - o.z) * Z) / (X * X + Y * Y + Z * Z || 1), 0, 1); labHit(g, { x: o.x + X * q, y: o.y + Y * q, z: o.z + Z * q }, 0.7, W.dmg * k, shooter); }
  }
  g.near(shooter, ['sh', shooter.id, W.id, ends], 170); shooter.crimT = 60; if (!W.quiet) { shooter.hotT = 9; g.noise(shooter.x, shooter.z); } if (W.bolt) { const e = ends[0]; g.addPickup('i:bolt', e[0] - dir.x * 0.3, e[2] - dir.z * 0.3, 1); } return flesh;
}
const ROCK = { chest: 1, abdomen: 1.1, pelvis: 1.4, head: 2, neck: 1.2, jaw: 1.2 };
export function hitPart(g, h, dir, W, k, shooter) {
  const { a, part, lp, ld } = h; let dmg = W.dmg * k * (a.human && !a.dead ? a.human.takes() : a.boss?.human?.fx.has('drill') ? 0.8 : 1) * (shooter?.human?.fx.has('far') && Math.hypot(shooter.x - a.x, shooter.z - a.z) > 40 ? 1.2 : 1);
  if (a.riot && !a.dead && a.cap === 'stand' && !WEAPONS[a.weapon]?.long && dir.x * Math.sin(a.yaw) + dir.z * Math.cos(a.yaw) < -0.45 && part !== 'legLL' && part !== 'legRL') { g.near(a, ['rs', a.id]); return; } // it lands on the shield
  if (!a.dead) a.hitWith = W.name; const P = PARTS[part];
  g.near(a, ['ht', a.id, partIdx[part], r3(lp.x), r3(lp.y), r3(lp.z), r2(ld.x), r2(ld.y), r2(ld.z), W.hole, r2(clamp(1 - (a.parts[part].hp - dmg) / a.parts[part].max, 0, 1)), W.pellets > 1 ? 1 : 0]);
  if (a.dead) { damagePart(g, a, part, dmg, dir); return; }
  g.onHit(shooter, a);
  // A helmet covers the skull and nothing below it. What it stops depends on the state it is in, and every hit makes that worse
  if (a.helm > 0 && part === 'head' && lp.y > (ld.z < -0.5 ? 0.035 : 0)) { const k2 = a.helm / HELM_HP, stop = 0.35 + 0.6 * k2; a.helm = Math.max(0, a.helm - dmg * 0.7); g.near(a, ['hm', a.id, a.helm > 0 ? 1 : 0]); if (a.human) a.human.dirty = true; if (Math.random() < stop) { a.dazed = Math.max(a.dazed, a.human ? 0.8 : 2); a.stun = Math.max(a.stun, 0.3); if (!WAR) rock(g, a, dmg * 0.8, dir); return; } dmg *= 1 - 0.5 * k2; }
  const armoured = a.vest > 0 && (part === 'chest' || part === 'abdomen'); if (armoured) { a.vest = Math.max(0, a.vest - dmg); dmg *= 0.3; if (a.human) a.human.dirty = true; }
  if (W.taser) { knockdown(a, 1, dir); a.onFloor = true; a.downT = a.human ? 3.2 : 6; a.stun = 1; if (a.human) a.human.dirty = true; g.near(a, ['zp', a.id]); return; }
  a.stun = Math.max(a.stun, a.human ? 0.12 : 0.35); a.shock += dmg; a.kx += dir.x * W.knock * 1.6; a.kz += dir.z * W.knock * 1.6;
  if (!armoured) {
    const hit = new Set(); for (const o of ORGANS[part] || []) { const vx = o.c[0] - lp.x, vy = o.c[1] - lp.y, vz = o.c[2] - lp.z, t = vx * ld.x + vy * ld.y + vz * ld.z; if (t > -o.r && vx * vx + vy * vy + vz * vz - t * t < o.r * o.r) hit.add(o.n); }
    for (const o of hit) if (!a.dead && (WAR || !a.human || shooter.human || Math.random() < 0.5)) organHit(g, a, o, part, lp, ld, dir); // the AI gets half a player's luck
    if (a.dead) { damagePart(g, a, part, dmg, dir); return; }
    a.bleed += 0.12;
    if (part === 'abdomen' && !a.w.gut) { a.w.gut = 1; a.bleed += 0.8; } else if (part === 'head') { a.dazed = Math.max(a.dazed, a.human ? 1.6 : 5); }
    else if (!a.human && (part === 'armRL' || (part === 'armRU' && Math.random() < 0.35))) dropGun(g, a);
  }
  damagePart(g, a, part, dmg, dir);
  /* in the war nobody is shot off his feet to get up again: a hit in an arm or a leg costs blood instead, and enough of them kill */
  if (WAR && !W.melee) { if (P.limb && !a.dead) { a.blood -= dmg * 0.55; if (a.human) a.human.dirty = true; if (a.blood <= 0) { a.blood = 0; kill(g, a, dir, 'shot'); } } return; }
  rock(g, a, dmg * (W.melee && !W.stab ? 1.25 * Math.max(0.8, ROCK[part] || 1) : (W.stab ? 0.7 : 1) * (P.limb ? (P.limb.startsWith('leg') ? 1.3 : 0.35) : ROCK[part] || 1)), dir);
}
const _g = {}; export function seatMuzzle(a) { const M = shapeOf(a.car); if (M.SEATS[a.seat][6]) return new Vector3(a.x, M.BED + gunHeight('stand', true, { y: 0, roll: 0, cov: 0, aim: 1 }), a.z); seatGun(a.seat, a.yaw - a.car.yaw, WEAPONS[a.weapon].long, _g, M); const s = Math.sin(a.car.yaw), c = Math.cos(a.car.yaw); return new Vector3(a.x + _g.x * c + _g.z * s, _g.y, a.z - _g.x * s + _g.z * c); }
const AIM_AT = ['chest', 'chest', 'chest', 'abdomen', 'abdomen', 'head', 'pelvis', 'legLU', 'legRU', 'armLU'], _p = new Vector3();
export function aiShoot(g, n, t) {
  const W = WEAPONS[n.weapon], o = n.car ? seatMuzzle(n) : new Vector3(n.x + Math.sin(n.yaw) * 0.4, (n.cap === 'groundfire' ? 0.4 : 1.4) + (n.y || 0), n.z + Math.cos(n.yaw) * 0.4);
  let part = pick(t.car ? ['head', 'chest', 'chest'] : AIM_AT); if (t.parts[part].state === 2) part = 'chest'; poseRig(t, t).parts[part].node.getWorldPosition(_p);
  const s = FAC[n.fac].spread + (n.leftOK ? 0 : 0.05) + (n.stun > 0 ? 0.06 : 0) + (100 - n.blood) * 0.0007 + (n.cap === 'hop' ? 0.04 : 0) + (n.cap === 'groundfire' ? 0.03 : 0) + (n.dazed > 0 ? 0.08 : 0) + n.speed * 0.008 + (W.ais ?? W.spread) + (t.human ? (WAR ? 0.004 + t.speed * 0.003 : 0.012 + t.speed * 0.004) : 0);
  _p.y += shift(_p.x, _p.z, o.x, o.z); const dir = _p.clone().sub(o); dir.y += dropAt(W, dir.length()); dir.normalize(); n.pitch = Math.asin(clamp(dir.y, -1, 1)); fire(g, n, o, dir, s, t.human ? (WAR ? 0.85 : 0.6) : 1, 0);
}
export { bodyState, d2, addBleed };
