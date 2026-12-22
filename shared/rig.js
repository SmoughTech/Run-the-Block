// One skeleton, two users. The client drives it with springs and hangs meshes
// on it; the server snaps it to the same pose when a bullet comes near, and
// tests the bullet against the body parts.
import { Group, Object3D, Vector3, Quaternion, Euler, Matrix4 } from 'three';
import { PARTS, WEAPONS, clamp } from './config.js';
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), ZERO = V(), DOWN = V(0, -1, 0);
const A_UP = 0.3, A_LO = 0.31;

export function buildSkeleton() {
  const root = new Group(), body = new Group(); root.add(body);
  const rig = { root, body, parts: {}, j: {}, limbs: {}, ikUsed: { L: false, R: false }, pitch: { p: 0, v: 0 }, height: { p: 0.9, v: 0 }, lean: { p: 0, v: 0 }, holder: new Group() };
  const joint = (name, parent, x, y, z) => { const g = new Group(); g.position.set(x, y, z); parent.add(g); rig.j[name] = { g, p: V(), v: V(), t: V(), k: 180, c: 22, kink: V(), mode: 's', sm: 0 }; return g; };
  const part = (name, parent, y, z = 0) => { const node = new Object3D(); node.position.set(0, y, z); parent.add(node); return (rig.parts[name] = { name, node, state: 'ok', limb: PARTS[name].limb, upper: PARTS[name].upper }); };
  part('pelvis', body, 0.05);
  const spine = joint('spine', body, 0, 0.13, 0); part('abdomen', spine, 0.09);
  const chest = joint('chest', spine, 0, 0.18, 0); part('chest', chest, 0.16); chest.add(rig.holder);
  const neck = joint('neck', chest, 0, 0.32, 0); part('neck', neck, 0.03); part('head', neck, 0.215); part('jaw', neck, 0.088, 0.028);
  for (const [s, sx] of [['L', 1], ['R', -1]]) {
    const sh = joint('sh' + s, chest, sx * 0.24, 0.27, 0), up = part('arm' + s + 'U', sh, -0.15);
    const el = joint('el' + s, sh, 0, -0.3, 0), lo = part('arm' + s + 'L', el, -0.17);
    rig.limbs['arm' + s] = { upper: up, lower: lo, j1: rig.j['sh' + s], j2: rig.j['el' + s], side: sx };
    const hip = joint('hip' + s, body, sx * 0.095, 0, 0), th = part('leg' + s + 'U', hip, -0.225);
    const kn = joint('kn' + s, hip, 0, -0.45, 0), shn = part('leg' + s + 'L', kn, -0.225, 0.005);
    rig.limbs['leg' + s] = { upper: th, lower: shn, j1: rig.j['hip' + s], j2: rig.j['kn' + s], side: sx };
  }
  return rig;
}
export const limbOK = (l) => l.upper.state === 'ok' && l.lower.state === 'ok';

const _e = new Euler(), _q0 = new Quaternion(), _d = V(), _pp = V(), _u1 = V(), _u2 = V(), _E = V(), _qs = new Quaternion(), _qsi = new Quaternion(), _qel = new Quaternion();
function setJointQ(j, q, mode, dt, snap) {
  if (snap) { j.g.quaternion.copy(q); return; }
  if (j.mode !== mode) { j.mode = mode; j.sm = 0.22; }
  if (j.sm > 0) { j.sm -= dt; j.g.quaternion.slerp(q, Math.min(1, dt * 16)); } else j.g.quaternion.copy(q);
}
export function armIK(rig, s, T, pole, dt, snap) { // two-bone IK; T and pole are in the chest's space
  const js = rig.j['sh' + s], je = rig.j['el' + s], S = js.g.position;
  _d.subVectors(T, S); let len = _d.length(); if (len < 1e-4) { _d.set(0, -1, 0); len = 1e-4; }
  _d.multiplyScalar(1 / len); len = clamp(len, 0.1, A_UP + A_LO - 0.004);
  const cosA = clamp((A_UP * A_UP + len * len - A_LO * A_LO) / (2 * A_UP * len), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
  _pp.copy(pole).addScaledVector(_d, -pole.dot(_d)); if (_pp.lengthSq() < 1e-6) _pp.set(0, 0, -1); _pp.normalize();
  _u1.copy(_d).multiplyScalar(cosA).addScaledVector(_pp, sinA); _E.copy(S).addScaledVector(_u1, A_UP);
  _u2.copy(S).addScaledVector(_d, len).sub(_E).normalize();
  _qs.setFromUnitVectors(DOWN, _u1); _u2.applyQuaternion(_qsi.copy(_qs).invert()); _qel.setFromUnitVectors(DOWN, _u2);
  setJointQ(js, _qs, 'i', dt, snap); setJointQ(je, _qel, 'i', dt, snap); rig.ikUsed[s] = true;
}

// anchor points in gun space (origin = top of the pistol grip, +z = muzzle)
export const GUN = {
  pistol:  { grip: V(0, -0.04, -0.012), fore: V(0.03, -0.055, -0.004), mag: V(0, -0.11, -0.02), muzzle: V(0, 0.035, 0.17) },
  smg:     { grip: V(0, -0.04, -0.012), fore: V(0, -0.02, 0.16), mag: V(0, -0.15, 0.0), muzzle: V(0, 0.035, 0.28) },
  ak47:    { grip: V(0, -0.045, -0.02), fore: V(0, 0, 0.33), mag: V(0, -0.15, 0.14), butt: V(0, 0.02, -0.34), muzzle: V(0, 0.05, 0.66) },
  shotgun: { grip: V(0, -0.04, -0.03), fore: V(0, -0.02, 0.36), mag: V(0, -0.03, 0.1), butt: V(0, 0.01, -0.36), muzzle: V(0, 0.045, 0.77) },
};
const _qc = new Quaternion(), _qi = new Quaternion(), _dl = V(), _upl = V(), _t1 = V(), _t2 = V(), _m4 = new Matrix4();
const POLE_R = V(-0.55, -0.8, -0.15), POLE_L = V(0.55, -0.8, -0.05), LOW = V(0.2, -0.78, 0.58), RELOAD_DIR = V(0.28, 0.2, 0.94), BELT = V(0.14, -0.12, 0.12);
function holdGun(a, rig, dt, snap) {
  const W = WEAPONS[a.weapon], G = GUN[a.weapon], H = rig.holder;
  rig.root.updateMatrixWorld(true); rig.j.chest.g.getWorldQuaternion(_qc); _qi.copy(_qc).invert();
  const cp = Math.cos(a.pitch); _dl.set(Math.sin(a.yaw) * cp, Math.sin(a.pitch), Math.cos(a.yaw) * cp).applyQuaternion(_qi); _upl.set(0, 1, 0).applyQuaternion(_qi);
  const rdy = a.ready, rk = a.reloadK, env = rk >= 0 ? Math.min(1, 5 * Math.min(rk, 1 - rk)) : 0;
  _dl.lerp(LOW, 1 - rdy); if (env > 0) _dl.lerp(RELOAD_DIR, 0.8 * env); _dl.y += a.recoil * 0.5; _dl.normalize();
  _m4.lookAt(_dl, ZERO, _upl); H.quaternion.setFromRotationMatrix(_m4);
  if (W.long) H.position.copy(G.butt).applyQuaternion(H.quaternion).multiplyScalar(-1).add(_t1.set(-0.19, 0.28 - 0.12 * (1 - rdy), 0.07)).addScaledVector(_dl, -a.recoil * 0.06);
  else if (a.leftOK && a.rightOK) H.position.set(-0.03, 0.31, 0.06).addScaledVector(_dl, 0.47 - a.recoil * 0.06 - 0.14 * (1 - rdy));
  else H.position.set(a.rightOK ? -0.2 : 0.2, 0.29, 0.03).addScaledVector(_dl, 0.5 - a.recoil * 0.06 - 0.14 * (1 - rdy));
  _t1.copy(G.grip).applyQuaternion(H.quaternion).add(H.position);
  if (a.rightOK) armIK(rig, 'R', _t1, POLE_R, dt, snap); else if (a.leftOK) { armIK(rig, 'L', _t1, POLE_L, dt, snap); return; }
  const pump = a.pumpK > 0 ? Math.sin(Math.PI * a.pumpK) * 0.1 : 0;
  if (a.leftOK) {
    _t1.copy(G.fore); _t1.z -= pump; _t1.applyQuaternion(H.quaternion).add(H.position);
    if (rk >= 0) {
      _t2.copy(G.mag).applyQuaternion(H.quaternion).add(H.position);
      if (rk < 0.3) _t1.lerp(_t2, rk / 0.3); else if (rk < 0.5) _t1.copy(_t2).lerp(BELT, (rk - 0.3) / 0.2); else if (rk < 0.7) _t1.copy(BELT).lerp(_t2, (rk - 0.5) / 0.2); else _t1.lerpVectors(_t2, _t1, (rk - 0.7) / 0.3);
    }
    armIK(rig, 'L', _t1, POLE_L, dt, snap);
  }
}

// a: x, z, yaw, pitch, cap, speed, ph, t, crouch, floorDir, gut, dazed, weak, lungs, legsDead, panic,
//    weapon, ready, reloadK, recoil, pumpK, leftOK, rightOK, clutch (point in chest space or null), busy
export function pose(a, rig, dt, snap = false) {
  const j = rig.j, L = rig.limbs, cap = a.cap; let pitchT = 0, heightT = 0.9, leanT = 0;
  for (const k in j) { j[k].t.set(0, 0, 0); j[k].k = 180; j[k].c = 22; } rig.ikUsed.L = rig.ikUsed.R = false;
  if (cap === 'stand') {
    const A = clamp(a.speed / 4.8, 0, 1.15);
    for (const [s, o] of [['L', 0], ['R', Math.PI]]) {
      const p = a.ph + o; j['hip' + s].t.x = -Math.sin(p) * 0.92 * A; j['kn' + s].t.x = Math.max(0, Math.cos(p)) * 1.45 * A + 0.08;
      j['sh' + s].t.x = Math.sin(p) * 0.9 * A; j['sh' + s].t.z = (s === 'L' ? 1 : -1) * 0.07; j['el' + s].t.x = -1.1 * A - 0.15;
    }
    j.spine.t.x = 0.09 * A; j.chest.t.x = 0.09 * A; j.chest.t.y = Math.sin(a.ph) * 0.1 * A;
    heightT = 0.9 - 0.05 * A + Math.abs(Math.sin(a.ph)) * 0.055 * A;
    if (A < 0.1) { j.chest.t.x += Math.sin(a.t * 1.7) * 0.012; j.spine.t.y += Math.sin(a.t * 0.6) * 0.03; }
    if (a.crouch) {
      heightT = 0.56 + Math.abs(Math.sin(a.ph)) * 0.03 * A;
      j.hipL.t.x = -1.28 - Math.sin(a.ph) * 0.45 * A; j.knL.t.x = 1.55; j.hipR.t.x = -0.5 + Math.sin(a.ph) * 0.45 * A; j.knR.t.x = 1.75; j.spine.t.x = 0.24; j.chest.t.x = 0.12; j.neck.t.x = -0.22;
    }
    if (a.gut) { j.spine.t.x += 0.42; j.chest.t.x += 0.3; j.neck.t.x -= 0.3; heightT -= 0.05; j.knL.t.x += 0.25; j.knR.t.x += 0.25; j.hipL.t.x -= 0.2; j.hipR.t.x -= 0.2; }
    if (a.dazed) { leanT = Math.sin(a.t * 2.3) * 0.16; j.spine.t.z = Math.sin(a.t * 1.7) * 0.15; j.neck.t.z = Math.sin(a.t * 2.9) * 0.3; j.neck.t.x += 0.25; }
    if (a.weak) { j.neck.t.x += 0.2; leanT += Math.sin(a.t * 1.3) * 0.06; }
    if (a.panic && A > 0.5) { j.shL.t.z = 0.5; j.shR.t.z = -0.5; j.neck.t.y = Math.sin(a.t * 2.2) * 0.6; }
    if (a.weapon) { j.spine.t.x -= a.pitch * 0.2; j.neck.t.x -= a.pitch * 0.4; if (WEAPONS[a.weapon].long) { j.spine.t.y -= 0.2; j.chest.t.y -= 0.28; j.neck.t.y += 0.42; j.neck.t.z -= 0.1 * a.ready; } }
  } else if (cap === 'kneel') {
    heightT = 0.47; j.knL.t.x = j.knR.t.x = 1.62; j.hipL.t.x = j.hipR.t.x = -0.2; j.spine.t.x = 0.58 + Math.sin(a.t * 33) * 0.015; j.chest.t.x = 0.4; j.neck.t.x = 0.6;
  } else if (cap === 'hop') {
    const good = limbOK(L.legL) ? 'L' : 'R', gs = good === 'L' ? 1 : -1, s = Math.sin(a.ph), mv = clamp(a.speed, 0, 1), air = Math.max(0, s) * mv, cr = Math.max(0, -s) * mv;
    j['hip' + good].t.x = -0.15 - cr * 0.55 + air * 0.25; j['kn' + good].t.x = 0.25 + cr * 0.95; j['hip' + good].t.z = -gs * 0.12;
    heightT = 0.9 - cr * 0.16 + air * 0.2; leanT = -gs * 0.1; j.spine.t.x = 0.18; j.chest.t.x = 0.12; j.spine.t.z = gs * 0.12; j.shL.t.z = 1 + s * 0.35; j.shR.t.z = -1 - s * 0.35; j.elL.t.x = j.elR.t.x = -0.4; j.neck.t.x = -0.2;
  } else if (cap === 'floored') {
    pitchT = a.floorDir * Math.PI / 2; heightT = 0.13; for (const k in j) { j[k].k = 60; j[k].c = 8; }
    j.shL.t.z = 0.7; j.shR.t.z = -0.7; j.elL.t.x = j.elR.t.x = -0.9; j.hipL.t.x = -0.5 * a.floorDir; j.knL.t.x = 0.9; j.spine.t.z = Math.sin(a.t * 4) * 0.2; j.neck.t.x = -0.3 * a.floorDir;
  } else if (cap === 'groundfire') {
    heightT = 0.13; pitchT = a.floorDir * Math.PI / 2;
    if (a.floorDir > 0) { j.spine.t.x = -0.3; j.chest.t.x = -0.35; j.neck.t.x = -0.55; j.hipL.t.z = 0.2; j.hipR.t.z = -0.2; }
    else { j.spine.t.x = 0.55; j.chest.t.x = 0.5; j.neck.t.x = 0.25; j.hipL.t.x = -0.75; j.knL.t.x = 1.3; j.hipR.t.x = -0.35; j.knR.t.x = 0.6; }
  } else if (cap === 'rising') {
    heightT = 0.55; j.hipL.t.x = -1.1; j.knL.t.x = 1.7; j.hipR.t.x = 0.1; j.knR.t.x = 1.4; j.spine.t.x = 0.45; j.chest.t.x = 0.2; j.shL.t.x = -0.6; j.elL.t.x = -0.6; leanT = Math.sin(a.t * 9) * 0.05;
  } else if (cap === 'crawl') {
    pitchT = Math.PI / 2; heightT = 0.13;
    for (const [s, sx, o] of [['L', 1, 0], ['R', -1, Math.PI]]) {
      if (!limbOK(L['arm' + s]) || (s === 'R' && a.weapon)) continue;
      const c = a.ph + o, drag = 0.5 - 0.5 * Math.cos(c); j['sh' + s].t.z = sx * (2.75 - drag * 1.55); j['el' + s].t.z = sx * drag * 1.5; j['sh' + s].k = j['el' + s].k = 120; leanT += sx * Math.max(0, Math.sin(c)) * 0.14;
    }
    j.spine.t.z = -leanT * 1.2; j.spine.t.x = -0.12; j.chest.t.x = -0.08; j.neck.t.x = -0.5; j.neck.t.z = Math.sin(a.ph) * 0.15; if (a.lungs) j.chest.t.x += Math.sin(a.t * 11) * 0.07;
  } else if (cap === 'helpless') {
    pitchT = Math.PI / 2; heightT = 0.13; j.spine.t.z = Math.sin(a.t * 5.5) * 0.3; j.spine.t.x = -0.1 + Math.sin(a.t * 3.1) * 0.12; j.neck.t.x = -0.5; j.neck.t.z = Math.cos(a.t * 5.5) * 0.4;
  } else { // unconscious or dead
    pitchT = a.floorDir * Math.PI / 2; heightT = 0.13; j.neck.t.z = 0.5; for (const k in j) { j[k].k = 30; j[k].c = 5; } if (cap === 'out') j.chest.t.x = Math.sin(a.t * 2.2) * 0.035;
  }
  const lying = cap === 'dead' || cap === 'out';
  for (const k in L) {
    const l = L[k]; if (!lying && limbOK(l) && !(a.legsDead && k.startsWith('leg') && cap !== 'floored')) continue;
    const sh = snap || lying ? 0 : (0.25 + a.speed * 0.5) * dt * 14;
    l.j1.k = 26; l.j1.c = lying ? 6 : 3.2; l.j2.k = 34; l.j2.c = lying ? 6 : 3.6;
    l.j1.t.set(l.j1.kink.x, 0, l.j1.kink.z + (lying ? l.side * 0.25 : 0)); l.j2.t.set(l.j2.kink.x, 0, l.j2.kink.z);
    l.j1.v.x += Math.sin(a.t * 9 + l.side) * sh; l.j1.v.z += Math.cos(a.t * 7 + l.side * 2) * sh * 0.6; l.j2.v.x += Math.cos(a.t * 11 + l.side) * sh * 0.8;
  }
  // settle the joints
  for (const k in j) {
    const o = j[k];
    if (snap) o.p.copy(o.t); else for (const ax of ['x', 'y', 'z']) { o.v[ax] += (o.k * (o.t[ax] - o.p[ax]) - o.c * o.v[ax]) * dt; o.p[ax] += o.v[ax] * dt; }
    if (snap || (k !== 'shL' && k !== 'shR' && k !== 'elL' && k !== 'elR')) o.g.rotation.set(o.p.x, o.p.y, o.p.z);
  }
  const spr = (o, t, k, c) => { if (snap) { o.p = t; return; } o.v += (k * (t - o.p) - c * o.v) * dt; o.p += o.v * dt; };
  spr(rig.pitch, pitchT, 70, 10); spr(rig.height, heightT, 120, 14); spr(rig.lean, leanT, 90, 12); rig.height.p = Math.max(0.11, rig.height.p);
  rig.body.position.y = rig.height.p; rig.body.rotation.set(rig.pitch.p, 0, rig.lean.p);
  rig.root.position.set(a.x, 0, a.z); rig.root.rotation.y = a.yaw;
  if (cap === 'kneel') { if (a.leftOK) armIK(rig, 'L', _t1.set(0.09, 0.5, -0.1), _t2.set(1, 0.15, -0.35), dt, snap); if (a.rightOK) armIK(rig, 'R', _t1.set(-0.09, 0.5, -0.1), _t2.set(-1, 0.15, -0.35), dt, snap); }
  else if (a.busy && !lying) { // working on a wound, his own or somebody else's
    const w = Math.sin(a.t * 9) * 0.05; if (a.leftOK) armIK(rig, 'L', _t1.set(0.08 + w, 0.02, 0.3), POLE_L, dt, snap); if (a.rightOK) armIK(rig, 'R', _t1.set(-0.08 + w, 0.0, 0.3), POLE_R, dt, snap);
  } else if (a.weapon && !lying) holdGun(a, rig, dt, snap);
  else if (a.clutch && cap === 'stand') { const s = a.leftOK ? 'L' : a.rightOK ? 'R' : null; if (s && a.clutch.distanceTo(j['sh' + s].g.position) < 0.6) armIK(rig, s, a.clutch, _t2.set(s === 'L' ? 0.7 : -0.7, -0.6, -0.3), dt, snap); }
  if (!snap) for (const s of ['L', 'R']) if (!rig.ikUsed[s]) for (const k of ['sh' + s, 'el' + s]) setJointQ(j[k], _q0.setFromEuler(_e.set(j[k].p.x, j[k].p.y, j[k].p.z)), 's', dt, false);
}
