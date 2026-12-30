// One skeleton, two users. The client drives it with springs and hangs meshes
// on it; the server snaps it to the same pose when a bullet comes near, and
// tests the bullet against the body parts.
import { paved } from './city.js';
import { WAR } from './mode.js';
import { Group, Object3D, Vector3, Quaternion, Euler, Matrix4 } from 'three';
import { PARTS, WEAPONS, clamp } from './config.js';
import { SWORD as BLADE_T } from './blade.js';
import { MOVES, GUARD, stanceAt } from './fight.js';
import { MODELS, seatGun, rollH, PIVOT } from './carshape.js';
import { blindGun, eyeHeight, HAND, STOMP_T, STOMP_HIT } from './move.js';
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), ZERO = V(), DOWN = V(0, -1, 0);
const A_UP = 0.3, A_LO = 0.33, A_WR = 0.264; // shoulder to elbow; elbow to the middle of the palm, or to the wrist
export const THIGH = 0.45, SHIN = 0.435, ANKLE = 0.075, BALL = 0.135, BALL_Y = -0.055, TOE = 0.105; // the ball of the foot, ahead of the ankle and below it, and how far the toes go on from there

export function buildSkeleton() {
  const root = new Group(), body = new Group(); root.add(body);
  const rig = { root, body, parts: {}, j: {}, limbs: {}, ikUsed: { L: false, R: false }, pitch: { p: 0, v: 0 }, height: { p: 0.9, v: 0 }, lean: { p: 0, v: 0 }, twist: { p: 0, v: 0 }, back: { p: 0, v: 0 }, holder: new Group(), task: '', foot: {}, toe: {}, gait: null, acc: { x: 0, z: 0 } };
  const joint = (name, parent, x, y, z) => { const g = new Group(); g.position.set(x, y, z); parent.add(g); rig.j[name] = { g, p: V(), v: V(), t: V(), k: 180, c: 22, kink: V(), mode: 's', sm: 0 }; return g; };
  const part = (name, parent, y, z = 0) => { const node = new Object3D(); node.position.set(0, y, z); parent.add(node); return (rig.parts[name] = { name, node, state: 'ok', limb: PARTS[name].limb, upper: PARTS[name].upper }); };
  part('pelvis', body, 0.05);
  const spine = joint('spine', body, 0, 0.13, 0); part('abdomen', spine, 0.09);
  const chest = joint('chest', spine, 0, 0.18, 0); part('chest', chest, 0.16); chest.add(rig.holder);
  const neck = joint('neck', chest, 0, 0.32, 0); part('neck', neck, 0.03); part('head', neck, 0.215); part('jaw', neck, 0.088, 0.028);
  for (const [s, sx] of [['L', 1], ['R', -1]]) {
    const sh = joint('sh' + s, chest, sx * 0.205, 0.27, 0), up = part('arm' + s + 'U', sh, -0.15);
    const el = joint('el' + s, sh, 0, -0.3, 0), lo = part('arm' + s + 'L', el, -0.17);
    rig.limbs['arm' + s] = { upper: up, lower: lo, j1: rig.j['sh' + s], j2: rig.j['el' + s], side: sx };
    const hip = joint('hip' + s, body, sx * 0.095, 0.06, 0), th = part('leg' + s + 'U', hip, -0.225);
    const kn = joint('kn' + s, hip, 0, -0.45, 0), shn = part('leg' + s + 'L', kn, -0.255, 0.005), ank = new Group(); ank.position.set(0, -SHIN, 0); kn.add(ank); rig.foot[s] = ank; const toe = new Group(); toe.position.set(0, BALL_Y, BALL); ank.add(toe); rig.toe[s] = toe;
    rig.limbs['leg' + s] = { upper: th, lower: shn, j1: rig.j['hip' + s], j2: rig.j['kn' + s], side: sx };
  }
  return rig;
}
// Hands, on the client only: a wrist, three fingers that move together, a trigger finger and a thumb. Joints are measured from the wrist of a left hand hanging down.
const JH = [[0, -0.102, -0.01], [-0.012, -0.137, -0.005], [-0.005, -0.1056, 0.0266], [-0.0126, -0.1308, 0.0303], [-0.003, -0.0387, 0.025], [-0.0252, -0.0497, 0.045]], TIPS = [[-0.049, -0.174, -0.0095], [-0.047, -0.166, 0.0346], [-0.059, -0.098, 0.072]];
export const HANDS = 14; // bones that they add to a skeleton
export function giveHands(rig) {
  rig.hand = {}; const list = [];
  for (const [s, sx] of [['L', 1], ['R', -1]]) {
    const w = new Group(), H = (rig.hand[s] = { w, b: [], ax: [], c: [...CURL.rest], to: CURL.rest, held: false, tuck: 0 /* past a half, his fist is closed: see client/fists.js */ }), at = (q) => V(q[0] * sx, q[1], q[2]); w.position.y = -A_WR; rig.j['el' + s].g.add(w); list.push(w);
    for (let i = 0; i < 6; i++) { const g = new Group(), a = at(JH[i]), up = i % 2 ? H.b[i - 1] : w; g.position.copy(a); if (i % 2) g.position.sub(at(JH[i - 1])); up.add(g); H.b.push(g); list.push(g); const d = at(i % 2 ? TIPS[i >> 1] : JH[i + 1]).sub(a).normalize(); H.ax.push(d.cross(V(-sx, 0, i > 3 ? -0.5 : 0)).normalize()); }
  }
  return list;
}
const CURL = { rest: [0.45, 0.65, 0.38, 0.55, 0.15, 0.25], fist: [1.25, 1.5, 1.2, 1.45, 0.35, 0.7], punch: [1.38, 2.3, 1.38, 2.3, 0, 0], loose: [0.85, 1.15, 0.75, 1.05, 0.2, 0.4], grip: [1.1, 1.45, 0.3, 0.7, 0.25, 0.45], fore: [0.7, 1.0, 0.6, 0.9, 0.0, 0.2], cup: [1.0, 1.35, 0.98, 1.3, 0.0, 0.2], flat: [0.05, 0.1, 0.05, 0.1, 0, 0] };
// how a hand lies on something: which way its fingers and its palm point
const lay = (s, u, p) => { const U = u.clone().normalize(), P = p.clone().addScaledVector(U, -p.dot(U)).normalize(), X = P.clone().multiplyScalar(s === 'L' ? -1 : 1), Y = U.clone().negate(); return { U, P, q: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(X, Y, X.clone().cross(Y))) }; };
const ON = { grip: lay('R', V(0.05, -0.22, 0.97), V(1, 0, 0)), gripL: lay('L', V(-0.05, -0.22, 0.97), V(-1, 0, 0)), fore: lay('L', V(-0.62, 0.05, 0.78), V(-0.1, 1, 0)), cup: lay('L', V(-0.16, -0.3, 0.94), V(-1, 0.05, -0.16)) };
export const limbOK = (l) => l.upper.state === 'ok' && l.lower.state === 'ok';

const _e = new Euler(), _q0 = new Quaternion(), _d = V(), _pp = V(), _u1 = V(), _u2 = V(), _E = V(), _qs = new Quaternion(), _qsi = new Quaternion(), _qel = new Quaternion();
function setJointQ(j, q, mode, dt, snap) {
  if (snap) { j.g.quaternion.copy(q); return; }
  if (j.mode !== mode) { j.mode = mode; j.sm = 0.22; }
  if (j.sm > 0) { j.sm -= dt; j.g.quaternion.slerp(q, Math.min(1, dt * 16)); } else j.g.quaternion.copy(q);
}
const _qw = new Quaternion(), _qid = new Quaternion();
export function armIK(rig, s, T, pole, dt, snap, Q = null, curl = null) { // two-bone IK; T and pole are in the chest's space. Q: how the hand is turned, and then T is where the wrist goes
  const LO = Q ? A_WR : A_LO, HD = rig.hand && rig.hand[s]; if (HD && curl) HD.to = CURL[curl];
  const js = rig.j['sh' + s], je = rig.j['el' + s], S = js.g.position;
  _d.subVectors(T, S); let len = _d.length(); if (len < 1e-4) { _d.set(0, -1, 0); len = 1e-4; }
  _d.multiplyScalar(1 / len); len = clamp(len, 0.1, A_UP + LO - 0.004);
  const cosA = clamp((A_UP * A_UP + len * len - LO * LO) / (2 * A_UP * len), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
  _pp.copy(pole).addScaledVector(_d, -pole.dot(_d)); if (_pp.lengthSq() < 1e-6) _pp.set(0, 0, -1); _pp.normalize();
  _u1.copy(_d).multiplyScalar(cosA).addScaledVector(_pp, sinA); _E.copy(S).addScaledVector(_u1, A_UP);
  _u2.copy(S).addScaledVector(_d, len).sub(_E).normalize();
  _qs.setFromUnitVectors(DOWN, _u1); _u2.applyQuaternion(_qsi.copy(_qs).invert()); _qel.setFromUnitVectors(DOWN, _u2);
  setJointQ(js, _qs, 'i', dt, snap); setJointQ(je, _qel, 'i', dt, snap); rig.ikUsed[s] = true;
  if (HD && Q) { // the wrist makes up the difference, as far as a wrist goes
    _qw.copy(js.g.quaternion).multiply(je.g.quaternion).invert().multiply(Q); const an = 2 * Math.acos(Math.min(1, Math.abs(_qw.w))); if (an > 1.75) _qw.slerp(_qid, 1 - 1.75 / an); HD.w.quaternion.slerp(_qw, snap ? 1 : Math.min(1, dt * 26)); HD.held = true;
  }
}

// anchor points in gun space (origin = top of the pistol grip, +z = muzzle)
export const GUN = {
  pistol:  { grip: V(0, -0.04, -0.012), fore: V(0.032, -0.044, 0.004), mag: V(0, -0.11, -0.02), muzzle: V(0, 0.035, 0.17) },
  smg:     { grip: V(0, -0.04, -0.012), fore: V(0, -0.02, 0.16), mag: V(0, -0.15, 0.0), muzzle: V(0, 0.035, 0.28) },
  ak47:    { grip: V(0, -0.045, -0.02), fore: V(0, 0, 0.33), mag: V(0, -0.15, 0.14), butt: V(0, 0.02, -0.34), muzzle: V(0, 0.05, 0.66) },
  revolver: { grip: V(0, -0.04, -0.012), fore: V(0.032, -0.044, 0.004), mag: V(0, 0.0, 0.03), muzzle: V(0, 0.045, 0.2) }, silenced: { grip: V(0, -0.04, -0.012), fore: V(0.032, -0.044, 0.004), mag: V(0, -0.11, -0.02), muzzle: V(0, 0.042, 0.33) }, taser: { grip: V(0, -0.04, -0.012), fore: V(0.032, -0.044, 0.004), mag: V(0, 0, 0.1), muzzle: V(0, 0.035, 0.15) },
  mpistol: { grip: V(0, -0.04, -0.012), fore: V(0.032, -0.044, 0.004), mag: V(0, -0.17, -0.045), muzzle: V(0, 0.0455, 0.165) }, sawed: { grip: V(0, -0.04, -0.03), fore: V(0, -0.005, 0.17), mag: V(0, 0.03, 0.05), muzzle: V(0, 0.04, 0.4) }, hunting: { grip: V(0, -0.04, -0.03), fore: V(0, -0.02, 0.33), mag: V(0, -0.05, 0.1), butt: V(0, 0.0, -0.36), muzzle: V(0, 0.045, 0.86) },
  lmg: { grip: V(0, -0.045, -0.02), fore: V(0, -0.02, 0.3), mag: V(0.03, -0.12, 0.13), butt: V(0, 0.01, -0.34), muzzle: V(0, 0.05, 0.74) }, crossbow: { grip: V(0, -0.04, -0.03), fore: V(0, -0.02, 0.26), mag: V(0, 0.05, 0.3), butt: V(0, 0.0, -0.34), muzzle: V(0, 0.055, 0.5) }, bazooka: { grip: V(0, -0.07, 0.06), fore: V(0, -0.07, 0.26), mag: V(0, 0, -0.4), butt: V(0, -0.09, -0.02), muzzle: V(0, 0.04, 0.62) },
  sword: { grip: V(0, 0, -0.02), fore: V(0, 0, -0.14), muzzle: V(0, 0, 0.98) }, bow: { grip: V(0, 0, 0), fore: V(0, 0.02, 0.02), mag: V(0, 0, 0), butt: V(0, 0, -0.1), muzzle: V(0.012, 0, 0.2) },
  bat: { grip: V(0, 0, 0), muzzle: V(0, 0, 0.7) }, knife: { grip: V(0, 0, 0), muzzle: V(0, 0, 0.24) }, crowbar: { grip: V(0, 0, 0), muzzle: V(0, 0, 0.6) },
  shotgun: { grip: V(0, -0.04, -0.03), fore: V(0, -0.02, 0.36), mag: V(0, -0.03, 0.1), butt: V(0, 0.01, -0.36), muzzle: V(0, 0.045, 0.77) },
};
if (WAR) Object.assign(GUN.smg, { mag: V(0, -0.15, 0.127), fore: V(0, -0.012, 0.2) }); // at the front its magazine is ahead of the trigger
const _hq = new Quaternion(), _hw = V();
// put a hand on the gun at a point in the gun's space
function gunHand(rig, s, at, L, pole, dt, snap, curl, out = 0.028, along = 0.078) { const H = rig.holder; _hw.copy(at).addScaledVector(L.U, -along).addScaledVector(L.P, -out).applyQuaternion(H.quaternion).add(H.position); armIK(rig, s, _hw, pole, dt, snap, _hq.copy(H.quaternion).multiply(L.q), curl); }
const _qc = new Quaternion(), _qi = new Quaternion(), _dl = V(), _upl = V(), _t1 = V(), _t2 = V(), _m4 = new Matrix4();
const SILL_R = V(-0.4, 0.8, -0.5), SILL_L = V(0.4, 0.8, -0.5), OVER_R = V(-0.9, 0.1, 0.3), OVER_L = V(0.9, 0.1, 0.3), POLE_R = V(-0.55, -0.8, -0.15), POLE_L = V(0.55, -0.8, -0.05), LOW = V(0.08, -0.6, 0.78), LOW2 = V(0.6, -0.6, 0.5), POLE_HANG = V(-1, 0.05, 0.12), UPRIGHT = V(0.12, 0.95, 0.22), RELOAD_DIR = V(0.28, 0.2, 0.94), BELT = V(0.14, -0.12, 0.12);
// Where he is aiming, in the world. The client works out the very point under the crosshair (a.aimAt); without it, a point some way down the same line of sight.
const _aim = V(), _hp = V(), _hold = V(), _bl = {};
function aimPoint(a) {
  if (a.aimAt) return _aim.copy(a.aimAt); const cp = Math.cos(a.pitch), s = Math.sin(a.yaw), c = Math.cos(a.yaw), r = a.tps && !WAR && !(a.seat >= 0) ? 0.72 : 0, y = !a.tps ? 1.4 : a.seat >= 0 ? MODELS[a.mod || 'car'].eye : a.kneels ? MODELS[a.mod].eye - a.y : eyeHeight(a.cap, a.crouch, { y: 0, roll: 0, cov: a.cov, aim: 1 });
  return _aim.set(a.x - c * r + s * cp * 14, (a.y || 0) + y + Math.sin(a.pitch) * 14, a.z + s * r + c * cp * 14);
}
// ---- his own gun, as he sees it: placed by where he looks and not by his shoulders. Across, up and back from his eye; his arms then reach for it.
// a.fp: where the eye is, how it is turned (q), aim, D (how far off the thing under the crosshair is), wall (something right in front of him), lx and ly (it trails behind a turn)
const _fp = V(), _fd = V(), _fu = V(), _fq = new Quaternion(), _fm = new Matrix4();
function fpGun(a, rig, W, G, env, one) {
  const f = a.fp, H = rig.holder, L = W.long, k = W.melee ? 0 : f.aim, low = (1 - a.ready) * (1 - env), sd = one === 'L' ? -1 : 1, sy = a.sy ?? G.muzzle.y + 0.04, rec = a.recoil, tube = a.weapon === 'bazooka', go = smooth(0.15, 4, a.speed) * (1 - 0.88 * k), sn = Math.sin(a.ph), run = running(a.speed) * low;
  if (W.melee) { const q = a.swingK >= 0 ? a.swingK : -1, hit = q < 0 ? 0 : smooth(0.12, 0.4, q) * (1 - smooth(0.55, 1, q)), back = q < 0 ? 0 : smooth(0, 0.12, q) * (1 - smooth(0.12, 0.3, q)); _fp.set(0.2 - 0.17 * hit, -0.22 + 0.08 * hit, -0.36 + 0.08 * back - 0.28 * hit); _fd.set(-0.25 * (1 - hit), 0.35 * (1 - hit) + 0.04, -1); }
  else {
    if (tube) _fp.set(0.2, -0.1, -0.1).lerp(_fu.set(a.sx || 0, -sy, -0.12), k); else if (L) _fp.set(0.115, -0.165, -0.3).lerp(_fu.set(0, -sy, -0.29), k); else _fp.set(0.1, -0.15, -0.42).lerp(_fu.set(0, -sy, -0.44), k);
    _fd.set(0, 0, -Math.max(1.5, f.D)).sub(_fu.set(_fp.x, _fp.y + G.muzzle.y, _fp.z)).normalize().lerp(_fu.set(0, 0, -1), k);
    if (low > 0) { _fd.lerp(!W.side ? _fu.set(-0.66, 0.2, -0.72) : _fu.set(-0.12, -0.72, -0.68), low * 0.85); _fp.add(!W.side ? _fu.set(0.0, -0.05, -0.14).multiplyScalar(low) : _fu.set(0, -0.1, 0.06).multiplyScalar(low)); }
    if (env > 0) { _fd.lerp(_fu.set(-0.3, 0.42, -0.86), 0.75 * env); _fp.y -= 0.03 * env; }
    if (f.wall > 0) { _fd.lerp(_fu.set(-0.3, 0.86, -0.42), 0.8 * f.wall); _fp.add(_fu.set(0, -0.07, 0.16).multiplyScalar(f.wall)); }
    _fp.z += rec * (L ? 0.13 : 0.16); _fd.y += rec * (0.1 + 0.16 * (1 - k)); if (one && L) _fd.x += rec * 0.4;
  }
  _fp.x = _fp.x * sd + f.lx * (1 - 0.6 * k) + sn * (0.009 + 0.018 * run) * go; _fd.x *= sd; _fp.y += f.ly * (1 - 0.6 * k) - Math.abs(Math.cos(a.ph)) * (0.009 + 0.012 * run) * go + Math.sin(a.t * 1.7) * 0.0025 * (1 - k);
  _fm.lookAt(_fd.normalize(), ZERO, _fu.set(0.3 * env - 0.05 * (1 - k), 1, 0)); _fq.setFromRotationMatrix(_fm);
  H.position.copy(rig.j.chest.g.worldToLocal(_fp.applyQuaternion(f.q).add(_fu.set(f.x, f.y, f.z)))); H.quaternion.copy(_qi).multiply(f.q).multiply(_fq); rig.tuck = 0;
}
// ---- a sword and a bow. a.bs says what he is doing with it: { ph, dir, k, t, w } as in blade.js, t the seconds he has been at it and w how far
// he has got it back (0 to 1, eased). Each pose is where the hands are, the way the blade points and the way its edge faces, in the chest's
// space (x to his left, y up, z in front). His own view of it is the same poses pulled in to where he can see them.
const K3 = (p, d, e) => ({ p: V(...p), d: V(...d).normalize(), e: V(...e).normalize() });
const SW = {
  guard: K3([-0.1, 0.02, 0.3], [0.18, 0.8, 0.55], [0, -0.4, 1]), block: K3([-0.04, 0.3, 0.36], [0.72, 0.62, 0.3], [0, -0.3, 1]), hurt: K3([-0.26, -0.12, 0.24], [-0.5, 0.1, 0.85], [0, 1, 0]),
  back: [K3([0.22, 0.36, 0.1], [0.55, 0.62, -0.55], [-1, 0, 0.2]), K3([-0.26, 0.36, 0.1], [-0.55, 0.62, -0.55], [1, 0, 0.2]), K3([-0.04, 0.52, 0.08], [0, 0.55, -0.83], [0, 0.83, 0.55]), K3([-0.26, 0.2, -0.02], [0.12, 0.02, 1], [0, 1, 0])],
  mid: [K3([0.2, 0.22, 0.36], [0.8, 0.15, 0.58], [-1, 0, 0.3]), K3([-0.22, 0.22, 0.36], [-0.8, 0.15, 0.58], [1, 0, 0.3]), K3([-0.03, 0.42, 0.36], [0, 0.92, 0.38], [0, -0.38, 0.92]), K3([-0.16, 0.18, 0.3], [0.06, 0, 1], [0, 1, 0])],
  end: [K3([-0.18, 0.05, 0.42], [-0.8, -0.12, 0.58], [-1, 0, -0.3]), K3([0.16, 0.05, 0.42], [0.8, -0.12, 0.58], [1, 0, -0.3]), K3([-0.03, -0.06, 0.48], [0, -0.42, 0.9], [0, -0.9, -0.42]), K3([-0.06, 0.16, 0.62], [0.02, -0.02, 1], [0, 1, 0])],
};
const BOWP = { low: K3([0.2, -0.02, 0.3], [0.35, -0.25, 0.9], [-0.5, 1, 0]), lowFp: K3([-0.22, -0.3, -0.5], [-0.3, -0.15, -1], [-0.6, 1, 0]), upFp: K3([-0.06, -0.1, -0.62], [0.02, 0.02, -1], [0.22, 1, 0]) };
const _bp = V(), _bd = V(), _be = V(), _bq = new Quaternion(), mixK = (A, B, k) => { _bp.lerpVectors(A.p, B.p, k); _bd.lerpVectors(A.d, B.d, k); _be.lerpVectors(A.e, B.e, k); };
const IDLE_BS = { ph: 0, dir: 1, k: 0, t: 0, w: 0 };
function holdBlade(a, rig, W, G, dt, snap) {
  const H = rig.holder, s = a.bs || IDLE_BS, f = a.fp, T = BLADE_T; let quick = 16;
  if (W.bow) {
    const w = s.ph === 6 ? Math.max(s.w || 0, 0.001) : s.w || 0;
    if (f) mixK(BOWP.lowFp, BOWP.upFp, smooth(0, 1, w)); else { _bp.copy(_aim).sub(_t1.set(0.1, 0.28, 0)).normalize(); _bd.copy(_bp); _bp.multiplyScalar(0.5).add(_t1.set(0.14, 0.26, 0.02)); _be.set(0.2, 1, 0); const k = smooth(0, 1, w); _bp.lerpVectors(BOWP.low.p, _t1.copy(_bp), k); _bd.lerpVectors(BOWP.low.d, _t1.copy(_bd), k); _be.lerpVectors(BOWP.low.e, _t1.set(0.2, 1, 0), k); }
  } else {
    const d = s.dir & 3;
    if (s.ph === 1) { mixK(SW.guard, SW.back[d], smooth(0, 1, s.w || 0)); _bp.addScaledVector(_bd, -0.05 * s.k); } // drawn back, and further back the longer it is held
    else if (s.ph === 2) { const q = clamp(s.t / T.swing, 0, 1); if (q < 0.5) mixK(SW.back[d], SW.mid[d], smooth(0, 0.5, q)); else mixK(SW.mid[d], SW.end[d], smooth(0.5, 1, q)); quick = 60; }
    else if (s.ph === 3) mixK(SW.end[d], SW.guard, smooth(0, 1, s.t / T.recover));
    else if (s.ph === 4) { mixK(SW.block, SW.block, 0); _bp.z += 0.09 * (1 - smooth(0, T.parry, s.t)); quick = 30; } // a guard just put up is pushed out to meet what is coming
    else if (s.ph === 5) mixK(SW.hurt, SW.hurt, 0); else mixK(SW.guard, SW.guard, 0);
    if (f) { _bp.set(-_bp.x * 0.9, _bp.y * 0.6 - 0.22, -(_bp.z * 0.8 + 0.2)); _bd.set(-_bd.x, _bd.y, -_bd.z); _be.set(-_be.x, _be.y, -_be.z); } // as he sees it: turned round, and drawn in to where it stays in sight
    if (!a.rightOK && !f) _bp.x *= -1;
  }
  // it does not jump from one to the next: it is carried there
  const B = (rig.blade ||= { p: V().copy(_bp), d: V().copy(_bd), e: V().copy(_be), fp: !!f }), e = snap || B.fp !== !!f ? 1 : Math.min(1, dt * quick); B.fp = !!f; B.p.lerp(_bp, e); B.d.lerp(_bd, e).normalize(); B.e.lerp(_be, e);
  if (f) { const go = smooth(0.15, 4, a.speed); _fp.copy(B.p); _fp.x += f.lx + Math.sin(a.ph) * 0.012 * go; _fp.y += f.ly - Math.abs(Math.cos(a.ph)) * 0.012 * go; _fm.lookAt(_fd.copy(B.d), ZERO, B.e); _fq.setFromRotationMatrix(_fm); H.position.copy(rig.j.chest.g.worldToLocal(_fp.applyQuaternion(f.q).add(_fu.set(f.x, f.y, f.z)))); H.quaternion.copy(_qi).multiply(f.q).multiply(_fq); }
  else { _m4.lookAt(B.d, ZERO, B.e); H.quaternion.setFromRotationMatrix(_m4); H.position.copy(B.p); }
  rig.tuck = 0;
  // a fist round it, turned the way the forearm comes in. The sword's handle lies along it; the bow's stands up
  const hand = (k, at) => { const F = _t1.copy(H.position).sub(rig.j['sh' + k].g.position).applyQuaternion(_bq.copy(H.quaternion).invert()); let P; if (W.bow) { F.y = 0; if (F.lengthSq() < 0.01) F.set(0, 0, -1); P = k === 'L' ? V(F.z, 0, -F.x) : V(-F.z, 0, F.x); } else { F.z = 0; if (F.lengthSq() < 0.01) F.set(0, -1, 0); P = k === 'L' ? V(F.y, -F.x, 0) : V(-F.y, F.x, 0); } gunHand(rig, k, at, lay(k, F, P), k === 'L' ? POLE_L : POLE_R, dt, snap, 'fist'); };
  if (W.bow) { if (a.leftOK) hand('L', G.grip); const w = s.ph === 6 ? 1 : 0; if (a.rightOK && (w || (s.w || 0) > 0.05)) gunHand(rig, 'R', _t2.set(0.012, 0, -(BOW_BRACE + BOW_PULL * (s.ph === 6 ? s.k : 0))), ON.grip, POLE_R, dt, snap, 'fist'); } // the right hand is on the string only while it is being drawn
  else if (a.rightOK) { hand('R', G.grip); if (a.leftOK) hand('L', G.fore); } else if (a.leftOK) hand('L', G.grip);
}
export const BOW_BRACE = 0.15, BOW_PULL = 0.52; // how far behind the grip the string is at rest, and how much further at full draw
const TUCK = V(0.2, -0.9, 0.3), TUCK_LONG = V(0.78, 0.5, 0.2), _h0 = V(), _hq0 = new Quaternion();
const HANG = V(-0.02, -0.97, 0.2), ACROSS = V(0.55, -0.72, 0.42), ACROSS_LOW = V(0.7, 0.04, 0.72), SIDE = V(-0.29, -0.31, 0.13), PORT = V(0.62, 0.5, 0.52), CHESTUP = V(0.1, 0.62, 0.78), POLE_RUN = V(-0.45, -0.25, -0.9), CRAWL_AIM = V(0.12, 1, -0.03), OUT = V(0, 0, -1);
export const running = (v) => smooth(2.3, 4, v);
// gunUp: 1 pointing up, -1 hanging down, a sidearm by his thigh and a long gun across the front of him
// at: a place to hold the gun (in the root's space) when it is not at the shoulder; one: the only hand on it
function holdGun(a, rig, dt, snap, gunUp = 0, at = null, one = null) {
  const W = WEAPONS[a.weapon], G = GUN[a.weapon], H = rig.holder;
  rig.root.updateMatrixWorld(true); rig.j.chest.g.getWorldQuaternion(_qc); _qi.copy(_qc).invert();
  _upl.set(0, 1, 0).applyQuaternion(_qi); rig.j.chest.g.worldToLocal(aimPoint(a)); if (at) rig.j.chest.g.worldToLocal(rig.root.localToWorld(_hold.copy(at)));
  const rdy = at ? 1 : a.ready, rk = a.reloadK, env = rk >= 0 ? Math.min(1, 5 * Math.min(rk, 1 - rk)) : 0, down = gunUp < 0 && !at ? -gunUp * (1 - env) : 0, thigh = down > 0 && !W.long && a.rightOK;
  const rk2 = a.fp || at || one || gunUp || a.cap !== 'stand' || a.crouch || a.seat >= 0 || W.melee ? 0 : running(a.speed) * (1 - smooth(0.15, 0.45, a.ready)) * (1 - env), sw = -Math.sin(a.ph), pump1 = W.side && a.rightOK ? rk2 : 0; // at a run a long gun is carried across the chest and a sidearm swings with its arm
  _h0.copy(H.position); _hq0.copy(H.quaternion);
  // out of a roll the gun comes up from his chest, and the hands with it, instead of jumping to where it is going
  const ease = () => { if (snap || !(rig.tuck > 0)) { rig.tuck = 0; return; } rig.tuck -= dt / 0.24; if (rig.tuck <= 0) return; const e = Math.min(1, dt * (12 + 50 * (1 - rig.tuck))); H.position.lerpVectors(_h0, _t1.copy(H.position), e); _hq.copy(H.quaternion); H.quaternion.copy(_hq0).slerp(_hq, e); };
  if (a.cap === 'stand' && a.rollK >= 0 && !at) { // head over heels with it hugged to his chest
    rig.tuck = 1; const e = snap ? 1 : Math.min(1, dt * 20), s = one || (a.rightOK ? 'R' : a.leftOK ? 'L' : null); if (!s) return; const L = !!(W.long || W.melee);
    const out = smooth(0, 0.12, a.rollK) * (1 - smooth(0.3, 0.42, a.rollK)); // in the air it is out ahead of him
    _dl.copy(L ? TUCK_LONG : TUCK).lerp(L ? _t1.set(0.5, 0.75, 0.3) : _t1.set(0, 1, 0.12), out).normalize(); _m4.lookAt(_dl, ZERO, (L ? _t2.set(0, 0.6, 0.8) : _t2.set(0, 0.35, 0.93)).lerp(_t1.set(0, 0, -1), L ? 0 : out)); H.quaternion.slerp(_hq.setFromRotationMatrix(_m4), e); H.position.lerp((L ? _t1.set(-0.17, 0.0, 0.25) : _t1.set(s === 'R' ? -0.05 : 0.05, 0.1, 0.25)).lerp(L ? _t2.set(-0.17, 0.3, 0.3) : _t2.set(s === 'R' ? -0.08 : 0.08, 0.7, 0.2), out), e);
    gunHand(rig, s, G.grip, s === 'R' ? ON.grip : ON.gripL, s === 'R' ? POLE_R : POLE_L, dt, snap, W.melee ? 'fist' : 'grip');
    if (s === 'R' && !one && a.leftOK && !W.melee) { const c = !W.long && G.fore.x > 0.02; _t1.copy(G.fore); if (!c) _t1.z = Math.min(_t1.z, 0.24); gunHand(rig, 'L', _t1, c ? ON.cup : ON.fore, POLE_L, dt, snap, c ? 'cup' : 'fore', c ? 0.016 : 0.018, 0.072); } return;
  }
  const place = () => { // the gun for the way it is pointing now
    _m4.lookAt(_dl, ZERO, _upl); H.quaternion.setFromRotationMatrix(_m4);
    if (at) H.position.copy(_hold).addScaledVector(_dl, -a.recoil * 0.08);
    else if (W.long) H.position.copy(G.butt).applyQuaternion(H.quaternion).multiplyScalar(-1).add(a.weapon === 'bazooka' ? _t1.set(-0.19, 0.28 - 0.12 * (1 - rdy), 0.07) : _t1.set(-0.17 + 0.035 * rdy, 0.2 + 0.165 * rdy, 0.09)).addScaledVector(_dl, -a.recoil * 0.06);
    else if (a.leftOK && a.rightOK && !one) H.position.set(-0.03, 0.07 + 0.37 * rdy, 0.05).addScaledVector(_dl, 0.28 + 0.19 * rdy - a.recoil * 0.07); // both arms out and the sights in front of his eye; or down in front of his belt
    else H.position.set(a.rightOK ? -0.13 : 0.13, 0.08 + 0.35 * rdy, 0.04).addScaledVector(_dl, 0.3 + 0.2 * rdy - a.recoil * 0.07);
    if (rk2 && W.long) H.position.addScaledVector(_t1.set(-0.03, -0.2 + 0.015 * Math.cos(a.ph * 2), 0.05 + 0.02 * sw), rk2); if (pump1) H.position.lerp(_t1.set(-0.25 + 0.07 * Math.max(0, sw), 0.0 + 0.1 * sw, 0.17 + 0.22 * sw), pump1);
    if (thigh) H.position.lerp(SIDE, down); if (gunUp > 0) H.position.lerp(rig.knees ? _t1.set(-0.02, 0.1, 0.34) : _t1.set(-0.05, 0.13, 0.27), gunUp);
  };
  if (a.cap === 'crawl') { // dragged along in his fist
    const s = a.rightOK ? 'R' : a.leftOK ? 'L' : null; if (!s) return; crawlHand(a, s, H.position); H.position.z -= 0.035; _m4.lookAt(CRAWL_AIM, ZERO, OUT); H.quaternion.setFromRotationMatrix(_m4); gunHand(rig, s, G.grip, s === 'R' ? ON.grip : ON.gripL, _t2.set(s === 'R' ? -1 : 1, -0.5, -0.25), dt, snap, W.melee ? 'fist' : 'grip'); return;
  }
  if (W.blade || W.bow) { holdBlade(a, rig, W, G, dt, snap); return; }
  if (W.melee) { // held upright by the right hip; a swing goes back over the shoulder and then down across him
    const k = a.swingK >= 0 ? a.swingK : -1, back = k < 0 ? 0 : smooth(0, 0.3, k) * (1 - smooth(0.3, 0.55, k)), hit = k < 0 ? 0 : smooth(0.3, 0.55, k) * (1 - smooth(0.62, 1, k)); _dl.set(0.12, 0.86, 0.5); if (W.stab) { _dl.set(0.1, 0.15, 1); } _dl.lerp(_t1.set(-0.25, 0.75, -0.6), W.stab ? 0 : back).lerp(_t1.set(0.55, -0.35, 0.75), W.stab ? 0 : hit).normalize();
    _m4.lookAt(_dl, ZERO, Math.abs(_dl.y) > 0.9 ? _t2.set(0, 0, 1) : _upl); H.quaternion.setFromRotationMatrix(_m4); H.position.set(-0.24 + hit * 0.3, -0.02 + back * 0.36 + hit * 0.06, 0.3 - back * 0.2 + hit * (W.stab ? 0.36 : 0.16)); const s = a.rightOK ? 'R' : 'L'; if (!a.rightOK) H.position.x *= -1; if (a.fp) fpGun(a, rig, W, G, env, a.rightOK ? null : 'L'); else ease(); if (one ? a[one === 'L' ? 'leftOK' : 'rightOK'] : a.rightOK || a.leftOK) { // a fist round the handle, turned the way the forearm comes in
      const k = one || s, F = _t1.copy(H.position).sub(rig.j['sh' + k].g.position).applyQuaternion(_qw.copy(H.quaternion).invert()); F.z = 0; if (F.lengthSq() < 0.01) F.set(0, -1, 0); const L = lay(k, F, k === 'L' ? V(F.y, -F.x, 0) : V(-F.y, F.x, 0)); gunHand(rig, k, G.grip, L, k === 'L' ? POLE_L : POLE_R, dt, snap, 'fist');
    } return;
  }
  // turn the barrel, not just the gun, onto the target: the line out of the muzzle has to pass through it
  if (a.fp) fpGun(a, rig, W, G, env, one || (a.rightOK ? null : 'L')); else {
  _dl.copy(_aim).sub(_hp.set(-0.1, 0.3, 0.1)).normalize(); for (let i = 0; i < 4; i++) { place(); _hp.set(0, G.muzzle.y, 0).applyQuaternion(H.quaternion).add(H.position); _dl.copy(_aim).sub(_hp).normalize(); }
  _dl.lerp(W.long ? LOW2 : LOW, 1 - rdy); if (rk2 && !W.side) _dl.lerp(PORT, rk2); if (pump1) _dl.lerp(_t1.set(0.16, -0.12 + 0.4 * sw, 0.95), pump1); if (gunUp > 0) _dl.lerp(rig.knees ? _t1.set(0.34 * rig.knees, -0.42, 0.84) : CHESTUP, gunUp); else if (down) _dl.lerp(thigh || !W.long ? HANG : a.crouch ? (rig.knees ? _t1.set(0.62, -0.52, 0.6) : ACROSS_LOW) : ACROSS, down); if (env > 0) _dl.lerp(RELOAD_DIR, 0.8 * env); _dl.y += a.recoil * (a.blind ? 0.9 : one && W.long && !at ? 1.5 : 0.5); if (one && W.long && !at) _dl.x -= a.recoil * 0.5; if (a.speed > 1 && rdy < 0.6 && !gunUp && !rk2) { _dl.x += Math.sin(a.ph) * 0.1; _dl.y += Math.cos(a.ph * 2) * 0.05; } _dl.normalize(); place(); ease(); }
  if (!a.fp && !at && !one && !W.side && !W.melee && rk < 0 && a.leftOK && a.rightOK && !(thigh && down > 0.5)) { // a gun for two hands is held where both of them reach it
    const far = A_UP + A_WR + 0.02; _t1.copy(G.fore); if (rdy < 0.5) for (let i = 0; i < 6 && _t1.z > 0.16 && _t2.copy(_t1).applyQuaternion(H.quaternion).add(H.position).distanceTo(rig.j.shL.g.position) > far; i++) _t1.z -= 0.03;
    _t2.copy(_t1).applyQuaternion(H.quaternion).add(H.position).sub(rig.j.shL.g.position); const l = _t2.length(); if (l > far) H.position.addScaledVector(_t2, (far - l) / l * (1 - rdy)); // and once he aims, where it points comes first
  }
  const cup = !W.long && G.fore && G.fore.x > 0.02, hG = 'grip';
  const PR = a.seat >= 0 ? SILL_R : a.blind ? OVER_R : pump1 > 0.5 ? POLE_RUN : thigh && down > 0.4 ? POLE_HANG : POLE_R, PL = a.seat >= 0 ? SILL_L : a.blind ? OVER_L : POLE_L; if (one && a[one === 'L' ? 'leftOK' : 'rightOK']) { gunHand(rig, one, G.grip, one === 'L' ? ON.gripL : ON.grip, one === 'L' ? PL : PR, dt, snap, hG); if (one === 'R') return; if (!at || !W.long) return; }
  else if (a.rightOK) gunHand(rig, 'R', G.grip, ON.grip, PR, dt, snap, hG); else if (a.leftOK) { gunHand(rig, 'L', G.grip, ON.gripL, PL, dt, snap, hG); return; }
  const pump = a.pumpK > 0 ? Math.sin(Math.PI * a.pumpK) * 0.1 : 0;
  if (a.leftOK && !(thigh && down > 0.5) && pump1 < 0.5) {
    _t1.copy(G.fore); _t1.z -= pump; if (at) _t1.z *= 0.72;
    if (rk >= 0) {
      _t2.copy(G.mag); _hp.copy(BELT).sub(H.position).applyQuaternion(_qw.copy(H.quaternion).invert());
      if (rk < 0.3) _t1.lerp(_t2, rk / 0.3); else if (rk < 0.5) _t1.copy(_t2).lerp(_hp, (rk - 0.3) / 0.2); else if (rk < 0.7) _t1.copy(_hp).lerp(_t2, (rk - 0.5) / 0.2); else _t1.lerpVectors(_t2, _t1, (rk - 0.7) / 0.3);
    }
    const post = a.weapon === 'bazooka'; if (rk < 0 && (a.fp || (!at && rdy < 0.5))) for (let i = 0; i < 8 && _t1.z > 0.1 && _t2.copy(_t1).applyQuaternion(H.quaternion).add(H.position).distanceTo(rig.j.shL.g.position) > A_UP + A_WR + 0.03; i++) _t1.z -= 0.03; gunHand(rig, 'L', _t1, post ? ON.gripL : cup ? ON.cup : ON.fore, PL, dt, snap, rk >= 0 ? 'cup' : post ? 'fist' : cup ? 'cup' : 'fore', post ? 0.028 : cup ? 0.016 : 0.018, 0.072);
  }
}
// dragging himself along: one hand reaches out ahead, takes hold and pulls him up to it while the other goes forward. Lying still, both are out in front of him.
function crawlHand(a, s, out) {
  let p = (a.ph / (Math.PI * 2) + (s === 'L' ? 0 : 0.5)) % 1; if (p < 0) p += 1; const go = smooth(0.05, 0.35, a.speed), sx = s === 'L' ? 1 : -1, pull = p < 0.5, k = pull ? p * 2 : smooth(0, 1, (p - 0.5) * 2), reach = pull ? 0.46 - 0.54 * k : -0.08 + 0.54 * k, up = pull ? 0 : Math.sin(Math.PI * k) * 0.07;
  return out.set(sx * (0.2 + (0.09 - reach * 0.1) * go), 0.27 + 0.3 + (reach - 0.3) * go, 0.17 - up * go);
}

// ---- walking and running -----------------------------------------------------
// One clock, driven by distance covered, runs both legs. A foot on the ground travels
// backward exactly as fast as the body goes forward, so it never slides; then it peels off
// the toe, swings through and drops on the heel. (The stride is worked out as in Sunder.)
export const strideOf = (v) => 0.85 + 0.45 * v;
const smooth = (a, b, x) => { const f = clamp((x - a) / (b - a), 0, 1); return f * f * (3 - 2 * f); };
export const phaseStep = (v, dt) => (v > 0.08 ? Math.PI * 2 * v / strideOf(v) * dt : 0);
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _hip = V(), _T = V(), _kn = V(), _pole = V(), _qh = new Quaternion(), _qk = new Quaternion(), _qb = new Quaternion(), _qf = new Quaternion(), _qt = new Quaternion(), _X = V(1, 0, 0), _Y = V(0, 1, 0);
// two-bone leg. T: ankle, in the root's space. pitch: the foot's own tilt; toe: which way it points
function legIK(rig, s, T, toe, pitch, bend) {
  const jh = rig.j['hip' + s], jk = rig.j['kn' + s], B = rig.body, sx = s === 'L' ? 1 : -1; _qb.copy(B.quaternion).invert();
  _hip.copy(jh.g.position); _T.copy(T).sub(B.position).applyQuaternion(_qb).sub(_hip); let len = _T.length(); _T.multiplyScalar(1 / (len || 1)); len = clamp(len, 0.2, THIGH + SHIN - 0.003);
  const cosA = clamp((THIGH * THIGH + len * len - SHIN * SHIN) / (2 * THIGH * len), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
  _pole.set(Math.sin(toe) + sx * bend, 0.12, Math.cos(toe)).applyQuaternion(_qb); _pole.addScaledVector(_T, -_pole.dot(_T)).normalize();
  _kn.copy(_T).multiplyScalar(cosA).addScaledVector(_pole, sinA); _u2.copy(_T).multiplyScalar(len).addScaledVector(_kn, -THIGH).normalize();
  // turn the thigh so the knee's hinge faces the pole, then hang the shin off it
  _qh.setFromUnitVectors(DOWN, _kn); _pp.set(0, 0, 1).applyQuaternion(_qh); _d.copy(_pole).addScaledVector(_kn, -_pole.dot(_kn)).normalize(); _qt.setFromAxisAngle(_kn, Math.atan2(_t1.crossVectors(_pp, _d).dot(_kn), _pp.dot(_d))); _qh.premultiply(_qt);
  _u2.applyQuaternion(_qt.copy(_qh).invert()); _qk.setFromUnitVectors(DOWN, _u2); jh.g.quaternion.copy(_qh); jk.g.quaternion.copy(_qk); for (const j of [jh, jk]) { j.p.set(j.g.rotation.x, j.g.rotation.y, j.g.rotation.z); j.v.set(0, 0, 0); }
  _qf.setFromAxisAngle(_Y, toe).multiply(_qt.setFromAxisAngle(_X, pitch)); rig.foot[s].quaternion.copy(B.quaternion).multiply(_qh).multiply(_qk).invert().multiply(_qf);
}
const FT = { L: V(), R: V() }, FP = { L: 0, R: 0 }, FY = { L: 0.14, R: -0.14 };
function gaitFeet(a, dir, run, power, low = 0) { // where both ankles are at this moment of the stride
  const dx = Math.sin(dir), dz = Math.cos(dir), back = dz < -0.3, fast = smooth(4.5, 7.5, a.speed) * run, st = strideOf(a.speed), half = Math.min(0.27, (low ? 0.36 : 0.42 + 0.06 * run) / st), off = (back ? 1 : -1) * (0.03 + 0.08 * run) * (1 - low);
  for (const [s, o, sx] of [['L', 0, 1], ['R', 0.5, -1]]) {
    let p = (a.ph / (Math.PI * 2) + o) % 1; if (p < 0) p += 1; // 0: he stands over this foot. Then it leaves the ground at `half`, and comes down again at 1 - half
    const w = clamp((p - half) / (1 - 2 * half), 0, 1), t = (st * (smooth(half, 1 - half, p) - p) + off * (1 - 0.5 * Math.sin(Math.PI * w))) * power, on = p <= half ? p / half : p >= 1 - half ? (p - 1) / half : 0; // on: -1 to 1 while it is down
    const kick = smooth(0, 0.36, w) * (1 - smooth(0.36, 0.95, w)), lift = (0.05 + 0.03 * low + (0.17 + 0.17 * fast) * run) * (back ? 0.6 : 1);
    // the foot itself: down on the heel, flat, up on to the toes; behind him the sole turns up, and it levels out on the way forward
    let f = w > 0 ? (0.8 + 0.1 * run) * (1 - smooth(0, 0.7, w)) + (0.35 + 0.75 * fast) * run * kick - (0.3 - 0.2 * run) * smooth(0.6, 0.95, w) : on >= 0 ? (0.8 + 0.1 * run) * smooth(0.25, 1, on) : -(0.3 - 0.2 * run) * smooth(-0.62, -1, on); f *= (back ? 0.45 : 1 - 0.45 * low) * power;
    const toe = Math.max(0, Math.sin(f)) * (1 - 0.6 * smooth(0.1, 0.5, w)), heel = Math.max(0, -Math.sin(f)); let x = sx * (0.095 - 0.045 * run + 0.045 * low) + t * dx; if (Math.abs(dx) > 0.3) x = sx * Math.max(0.045, sx * x * 1) + (sx * x < 0.045 ? t * dx * 0.25 : 0); // sideways steps do not cross through the other leg
    FT[s].set(x, ANKLE + power * lift * kick + 0.135 * toe + 0.05 * heel, t * dz + 0.01 + (back ? 0 : 0.05 * toe)); FP[s] = f;
  }
}
// ---- standing still, on the client: feet stay where they were put. When the body has
// turned or drifted too far from them they step after it, one at a time.
function plantedFeet(a, rig, yaw, dt, wide, stag = 0) {
  const G = rig.gait, c = Math.cos(yaw), s = Math.sin(yaw); let worst = null, far = 0;
  for (const k of ['L', 'R']) {
    const f = G[k], sx = k === 'L' ? 1 : -1, hx = sx * wide, hz = k === 'L' ? 0.05 + 0.09 * stag : -0.05 - 0.09 * stag; f.hx = a.x + hx * c + hz * s; f.hz = a.z - hx * s + hz * c; f.hy = yaw + sx * 0.16;
    if (f.t < 1) continue; const e = Math.hypot(f.hx - f.x, f.hz - f.z) / 0.11 + Math.abs(wrapA(f.hy - f.yaw)) / 0.42; if (e > 1 && e > far) { far = e; worst = f; }
  }
  const quick = 1 + Math.min(1.2, far * 0.25); if (worst && G.L.t >= 1 && G.R.t >= 1) { worst.t = 0; worst.x0 = worst.x; worst.z0 = worst.z; worst.y0 = worst.yaw; worst.k = quick; }
  for (const k of ['L', 'R']) {
    const f = G[k]; let up = 0; if (f.t < 1) { f.t = Math.min(1, f.t + dt * 4.6 * f.k); const e = smooth(0, 1, f.t); f.x = f.x0 + (f.hx - f.x0) * e; f.z = f.z0 + (f.hz - f.z0) * e; f.yaw = f.y0 + wrapA(f.hy - f.y0) * e; up = Math.sin(Math.PI * f.t); if (f.t >= 1) { rig.height.v -= 0.14; G.tap = true; } }
    const dx = f.x - a.x, dz = f.z - a.z; f.y += (0 - f.y) * Math.min(1, dt * 14); FT[k].set(dx * c - dz * s, ANKLE + up * 0.075 + f.y, dx * s + dz * c); FP[k] = up * 0.35; FY[k] = wrapA(f.yaw - yaw);
  }
  return (G.L.t < 1 ? -1 : 0) + (G.R.t < 1 ? 1 : 0); // which foot carries the weight
}
const WALL_BACK = 0.27; // from the middle of him, where move.js keeps him, back to where his shoulder blades touch
const LEGS = (rig) => limbOK(rig.limbs.legL) && limbOK(rig.limbs.legR);

const _st = [], _fs = V(), POLE_F = { L: V(0.55, -0.8, -0.15), R: V(-0.55, -0.8, -0.15) };
// a hand to a point measured from between his feet
function fistTo(rig, s, x, y, z, dt, snap, curl) {
  rig.root.updateMatrixWorld(true); _fs.set(x, y, z); rig.j.chest.g.worldToLocal(rig.root.localToWorld(_fs)); if (curl !== 'fist' || !rig.hand) { armIK(rig, s, _fs, POLE_F[s], dt, snap, null, curl); return; }
  // knuckles straight on from the forearm. The palms face each other in the guard, and turn down as the arm goes out
  const S0 = rig.j['sh' + s].g.position; _fa.subVectors(_fs, S0); const l = clamp(_fa.length(), 0.1, A_UP + A_LO - 0.004); _fa.normalize(); _fb.copy(POLE_F[s]).addScaledVector(_fa, -POLE_F[s].dot(_fa)).normalize(); const c = clamp((A_UP * A_UP + l * l - A_LO * A_LO) / (2 * A_UP * l), -1, 1);
  _fc.copy(S0).addScaledVector(_fa, A_UP * c).addScaledVector(_fb, A_UP * Math.sqrt(1 - c * c)); _fb.copy(S0).addScaledVector(_fa, l).sub(_fc).normalize(); const out = smooth(0.3, 0.48, l), L = lay(s, _fb, _fc.set((s === 'L' ? -1 : 1) * (1 - 0.8 * out), -0.25 - 0.9 * out, 0)); _fs.addScaledVector(L.U, A_WR - A_LO); armIK(rig, s, _fs, POLE_F[s], dt, snap, L.q, 'punch');
}
const _fa = V(), _fb = V(), _fc = V();
const _hold2 = V(), _qh2 = new Quaternion(), _pp2 = V(), task = (rig, t) => { if (rig.task !== t) { rig.task = t; for (const k of ['shL', 'shR', 'elL', 'elR']) rig.j[k].sm = 0.22; } }; // changing what the hands are doing takes a moment
// a: x, y, z, yaw, pitch, cap, speed, ph, t, crouch, floorDir, gut, dazed, weak, lungs, legsDead, panic, weapon, ready, reloadK, recoil, pumpK,
//    leftOK, rightOK, clutch (point in chest space or null), busy; md (heading from yaw), cov, ca, sd, rollK (0..1 or -1), air, seat (-1 on foot), carYaw, wheel (steering), tilt (sway of the car), ch (height of the cover), blind, aimAt, tps (a player: aims over his shoulder)
// where his hips are on the way in, in the car's own terms, and which way he faces
export function boardAt(E, out) { const S = MODELS[E.mod].SEATS[E.seat], w = smooth(S[6] ? 0.2 : 0.3, 0.84, E.k), t = S[6] ? 1 : smooth(0.1, 0.44, E.k), face = -E.side * Math.PI / 2; out.u = E.du + (S[0] - E.du) * w; out.v = E.dv + (S[1] - E.dv) * smooth(0.05, 0.8, E.k); out.yaw = S[6] ? face + (S[7] - face) * w : face * (1 - t); return out; }
const _bo = {};
export function pose(a, rig, dt, snap = false) {
  const VM = MODELS[a.mod || 'car'], RS = a.seat >= 0 ? VM.SEATS[a.seat] || VM.SEATS[0] : null, kneel = !!RS && !!RS[6] && !!a.weapon && a.ready > 0.3 && a.cap === 'stand';
  if (kneel) { const lift = (a.tilt && a.tilt.up) || 0; const u = -RS[0] * 0.42; a = Object.assign(Object.create(a), { x: a.x + Math.cos(a.carYaw) * u, z: a.z - Math.sin(a.carYaw) * u, seat: -1, kneels: 1, crouch: true, speed: 0, y: VM.BED + lift, cov: 0, mk: 0, mant: -1, rollK: -1, air: false, x3: false }); } // riding in the open he gets down on his haunches to shoot, any way he likes
  const j = rig.j, L = rig.limbs, cap = a.cap; let turnT = 0, backT = 0, pitchT = 0, heightT = 0.9, leanT = 0, yaw = a.yaw, feet = false, shiftX = 0, gunUp = 0, bend = 0.12;
  for (const k in j) { j[k].t.set(0, 0, 0); j[k].k = 180; j[k].c = 22; } rig.ikUsed.L = rig.ikUsed.R = false; if (rig.hand) for (const s of ['L', 'R']) { rig.hand[s].to = CURL.rest; rig.hand[s].held = false; } for (const s of ['L', 'R']) FY[s] = s === 'L' ? 0.14 : -0.14;
  const G = kneel ? null : rig.gait, rolling = cap === 'stand' && a.rollK >= 0, over = cap === 'stand' && a.mk > 0, stamp = cap === 'stand' && a.x3 && a.stompK >= 0, drag = cap === 'stand' && a.dragging && !stamp, sitting = a.seat >= 0;
  if (a.ent) { // getting into a car, or out of it: k goes from 0, beside the door, to 1, in the seat
    const E = a.ent, k = E.k, M = MODELS[E.mod], S = M.SEATS[E.seat], bed = S[6], o = E.side, psi = boardAt(E, _bo).yaw, up = (u, v, w, x) => smooth(u, v, k) * (1 - smooth(w, x, k)), c = Math.cos(psi), s = Math.sin(psi); yaw = a.carYaw + psi; feet = LEGS(rig); bend = 0.35;
    heightT = 0.89 + (S[4] - 0.89) * smooth(bed ? 0.5 : 0.28, bed ? 0.86 : 0.74, k) + (bed ? 0.6 * up(0.14, 0.46, 0.54, 0.92) : 0); const duck = bed ? 0.6 * up(0.15, 0.45, 0.6, 0.95) : up(0.2, 0.42, 0.48, 0.74); pitchT = S[2] * smooth(0.7, 1, k) + (bed ? 0.35 : 0.06) * duck; j.spine.t.x = 0.3 * duck; j.chest.t.x = 0.24 * duck; j.neck.t.x = 0.25 * duck; leanT = bed ? 0 : 0.3 * o * duck; j.shL.t.z = 0.12; j.shR.t.z = -0.12; for (const n in j) j[n].k = 260;
    const first = o > 0 ? 'R' : 'L'; for (const [q, sx] of [['L', 1], ['R', -1]]) { // the near leg goes in first and the other follows once he is sitting
      const f = q === first ? smooth(0.26, 0.6, k) : smooth(0.56, 0.94, k), cs = Math.cos(S[7]), sn = Math.sin(S[7]), gu = E.du + sx * 0.12 * c, gv = E.dv - sx * 0.12 * s, tu = S[0] + sx * 0.12 * cs + S[3] * sn, tv = S[1] - sx * 0.12 * sn + S[3] * cs, du = gu + (tu - gu) * f - _bo.u, dv = gv + (tv - gv) * f - _bo.v;
      FT[q].set(du * c - dv * s, ANKLE + (S[5] - ANKLE) * f + (bed ? 0.95 : 0.2) * Math.sin(Math.PI * f), du * s + dv * c); FY[q] = sx * 0.12; FP[q] = 0.5 * Math.sin(Math.PI * f); }
  } else if (sitting) {
    yaw = a.carYaw + RS[7]; const S = RS, side = Math.sign(S[0]), rel = wrapA(a.yaw - yaw), up = a.weapon ? clamp(a.ready, 0, 1) : 0, out = rel * side > -0.35 || rel * side < -2.9; heightT = S[4]; pitchT = S[2];
    // knees up in front, feet on the floor of the car; the body turns to a window to shoot out of it
    const tw = clamp(rel * side < -2.9 ? -rel : rel, -1.75, 1.75) * (up * (a.seat ? 1 : 0.7) + (1 - up) * (a.seat ? 0.25 : 0)); j.spine.t.y = tw * 0.32; j.chest.t.y = tw * 0.5; j.neck.t.y = clamp(rel - tw * 0.82, -1, 1) * (a.seat ? 1 : 0.8); j.neck.t.x = -S[2] * 0.8 - a.pitch * 0.3; if (out) leanT = -side * 0.13 * up;
    for (const [s, sx] of [['L', 1], ['R', -1]]) { FT[s].set(sx * (a.seat > 1 ? 0.15 : 0.12), S[5], S[3] + (a.seat === 0 && s === 'L' ? -0.08 : 0)); FY[s] = sx * 0.12; FP[s] = a.seat > 1 ? 0 : -0.35; } bend = 0.25; feet = LEGS(rig);
  } else if (rolling) { // off his feet and out flat, down on his hands, over the shoulder and up again
    const k = a.rollK, fly = smooth(0, 0.14, k) * (1 - smooth(0.32, 0.44, k)), tuck = smooth(0.34, 0.5, k) * (1 - smooth(0.76, 0.98, k)); yaw = a.yaw + wrapA(a.md) * smooth(0, 0.12, k); pitchT = 1.5 * smooth(0, 0.24, k) + (Math.PI * 2 - 1.5) * smooth(0.3, 0.9, k); heightT = 0.86 + 0.2 * Math.sin(Math.PI * clamp(k / 0.36, 0, 1)) - 0.52 * smooth(0.2, 0.46, k) + 0.52 * smooth(0.72, 1, k);
    j.hipL.t.x = -2.05 * tuck + 0.12 * fly; j.hipR.t.x = -1.8 * tuck - 0.25 * fly; j.knL.t.x = 2.1 * tuck + 0.12; j.knR.t.x = 1.9 * tuck + 0.5 * fly + 0.1; j.spine.t.x = 0.75 * tuck - 0.12 * fly; j.chest.t.x = 0.5 * tuck - 0.1 * fly; j.neck.t.x = 0.6 * tuck - 0.6 * fly; j.shL.t.x = j.shR.t.x = -1.1 * tuck - 2.75 * fly; j.elL.t.x = j.elR.t.x = -1.5 * tuck - 0.25 * fly; leanT = 0.25 * tuck; for (const n in j) j[n].k = 260;
  } else if (a.x3 && cap !== 'stand') { // held by the collar, on his back with his shoulders off the ground; or face down with his mouth on the kerb
    yaw = a.hd; heightT = 0.13; const down = a.floorDir > 0, limp = cap === 'dead' || cap === 'out'; pitchT = down ? Math.PI / 2 : -Math.PI / 2; for (const n in j) { j[n].k = limp ? 60 : 120; j[n].c = 14; }
    if (down) { j.neck.t.x = -0.35; j.chest.t.x = -0.12; j.shL.t.z = 1.5; j.shR.t.z = -1.5; j.elL.t.z = 1.1; j.elR.t.z = -1.1; if (!limp) j.spine.t.z = Math.sin(a.t * 7) * 0.1; }
    else { j.spine.t.x = 0.34; j.chest.t.x = 0.3; j.neck.t.x = limp ? -0.45 : 0.3; j.neck.t.z = limp ? 0.5 : 0; const w = limp ? 0 : Math.sin(a.t * 3.4) * 0.22; j.hipL.t.x = limp ? 0 : -0.45 - w; j.knL.t.x = limp ? 0.05 : 0.8 + w; j.hipR.t.x = limp ? 0 : -0.2 + w; j.knR.t.x = limp ? 0.05 : 0.4 - w; j.shL.t.z = limp ? 1.1 : 0.5; j.shR.t.z = limp ? -1.1 : -0.5; }
  } else if (stamp) { // the kerb
    const k = a.stompK, H = STOMP_HIT / STOMP_T, up = smooth(0.12, H - 0.2, k) * (1 - smooth(H - 0.07, H, k)), hit = smooth(H - 0.07, H, k) * (1 - smooth(H + 0.16, 0.98, k)); yaw = a.hd; for (const n in j) { j[n].k = 420; j[n].c = 30; }
    heightT = 0.89 + 0.02 * up - 0.13 * hit; pitchT = -0.12 * up + 0.16 * hit; leanT = 0.1 * up; j.hipR.t.x = -1.85 * up - 0.72 * hit; j.knR.t.x = 1.75 * up + 0.3 * hit; j.hipL.t.x = -0.42 * hit; j.knL.t.x = 0.12 * up + 0.8 * hit; j.spine.t.x = 0.12 * up + 0.4 * hit; j.neck.t.x = 0.3; j.shL.t.z = 0.35 + 0.75 * up; j.shR.t.z = -0.35 - 0.75 * up; j.elL.t.x = j.elR.t.x = -0.7;
  } else if (over) { // getting over something: a vault, a climb, or a slide across a car
    // his hips follow the path in move.js. The feet and hands go to the thing itself: `na` and `fa` are how far ahead of his hips its two edges are, `top` how high it is from where his feet would be
    const k = a.mant, n = a.na ?? 0.4, f = a.fa ?? n + 0.9, y0 = (a.g0 || 0) - (a.y || 0), top = (a.ch || 1.1) - (a.y || 0), hump = (u, v, w, x) => smooth(u, v, k) * (1 - smooth(w, x, k)); yaw = a.yaw + a.md; heightT = 0.88; for (const n in j) j[n].k = 300; feet = LEGS(rig);
    const foot = (s, x, z, up = 0.1) => { const c = smooth(n - 0.36, n - 0.1, z) * (1 - smooth(f + 0.1, f + 0.38, z)); FT[s].set(x, (y0 + ANKLE) * (1 - c) + (top + up) * c, z); }; // on the ground on either side of it, and over the top in between
    if (a.mk === 1) { // left hand down on top of it, both legs past on the right of that hand, one after the other
      const w = hump(0.05, 0.35, 0.66, 0.95); pitchT = 0.34 * w; leanT = -0.36 * w; j.spine.t.x = 0.1 + 0.12 * w; j.neck.t.x = -0.42 * w; j.neck.t.z = 0.2 * w; bend = 0.15 + 0.5 * w;
      foot('R', -0.1 - 0.2 * w, 0.42 * hump(0, 0.34, 0.6, 0.96) + 0.04, 0.09); foot('L', 0.1 - 0.24 * w, -0.34 * hump(0, 0.24, 0.7, 0.98), 0.12); FP.R = -0.3 * w; FP.L = 0.7 * w; FY.L = FY.R = -0.25 * w;
    } else if (a.mk === 3) { // seated, leaning back on the left hand, one leg out straight and the other bent; the legs go down first on the far side
      const w = hump(0, 0.2, 0.74, 0.97), l = hump(0.8, 0.93, 0.95, 1); pitchT = -0.36 * w + 0.12 * l; heightT -= 0.05 * l; j.spine.t.x = 0.16 * w + 0.14 * l; j.chest.t.x = 0.12 * w; j.neck.t.x = 0.14 * w; j.spine.t.y = 0.14 * w; bend = 0.12 + 0.1 * w;
      foot('R', -0.13, 0.8 * w + 0.03, 0.09); foot('L', 0.13, 0.5 * w - 0.03, 0.09); FP.R = -0.9 * w; FP.L = -0.25 * w;
    } else { // hands on the edge, feet against the wall; pull, press, a foot on top, up
      const on = smooth(0.1, 0.24, k), press = hump(0.42, 0.6, 0.76, 1), w = [smooth(0.5, 0.66, k), smooth(0.56, 0.72, k), smooth(0.68, 0.84, k), smooth(0.74, 0.92, k)], grip = 0.2 + 0.1 * Math.sin(k * 26); pitchT = 0.1 * on * (1 - w[1]) + 0.42 * press; heightT -= 0.09 * hump(0, 0.08, 0.1, 0.2); j.spine.t.x = 0.3 * press; j.chest.t.x = 0.14 * press; j.neck.t.x = -0.4 * on * (1 - smooth(0.4, 0.6, k)) - 0.3 * press; bend = 0.2 + 0.2 * press;
      const put = (s, x, u, v, z) => { const g = (y0 + ANKLE) * (1 - on) + Math.max(y0 + ANKLE, grip * (s === 'L' ? 1 : 0.6)) * on; FT[s].set(x, g + (top + ANKLE + 0.12 * Math.sin(Math.PI * v) - g) * u, (n - 0.13) * on * (1 - v) + (n + z) * v); FP[s] = 0.75 * on * (1 - v); }; put('R', -0.13, w[0], w[1], 0.26); put('L', 0.12, w[2], w[3], 0.5);
    }
    if (G && !snap) { const c = Math.cos(yaw), s = Math.sin(yaw); G.yaw = yaw; G.turn = false; G.blend = 1; for (const q of ['L', 'R']) { const T = FT[q], e = G[q]; e.x = a.x + T.x * c + T.z * s; e.z = a.z - T.x * s + T.z * c; e.y = 0; e.yaw = yaw + FY[q]; e.t = 1; } } // he walks on from wherever his feet came down
  } else if (cap === 'stand') {
    const v = a.speed, run = a.crouch || a.crate || a.cov === 1 ? 0 : (a.cov ? 0.75 * smooth(1.4, 2.8, v) : running(v)), fast = run * smooth(4.5, 7.5, v), go = smooth(0.15, 1.3, v), S = Math.sin(a.ph), C2 = Math.cos(a.ph * 2), hide = (a.cov === 1 || (a.cov === 2 && a.crouch)) && (a.ready < 0.8 || a.blind), squat = hide && a.cov === 1 && a.crouch && !a.blind, low = squat || (hide && a.cov === 2); rig.knees = 0; // squat: down on his heels against a full wall
    // hips turn part of the way toward where he is going; the chest stays on what he is looking at
    let dir = wrapA(a.md); const back = Math.abs(dir) > 1.75, off = go * clamp(back ? wrapA(dir - Math.PI) : dir, -1, 1) * 0.62; let want = a.yaw + off; const flush = hide && a.cov === 1 && !a.blind && !squat; if (hide) want = a.ca + a.sd * (a.blind ? 0.75 : flush ? 0.04 + 0.5 * go : 0.18 + 1.07 * go); // sd: 1 is to the right of somebody facing the cover, and he looks the way he is going
    const brace = a.weapon && !hide && !drag && !WEAPONS[a.weapon].melee ? a.ready * (1 - go) : 0; if (brace && WEAPONS[a.weapon].long) want -= 0.34 * brace; /* side on to it, the left foot leading */ if (snap || !G) yaw = want;
    else {
      const d = wrapA(want - G.yaw); if (go > 0.3 || a.cov || a.air) { G.yaw += d * Math.min(1, dt * (a.cov ? 9 : 11)); G.turn = false; } // moving: the body follows at once
      else { if (Math.abs(d) > 0.62) G.turn = true; if (G.turn) { const r = clamp(d * 6.5, -7.5, 7.5) * dt; G.yaw += Math.abs(r) > Math.abs(d) ? d : r; if (Math.abs(d) < 0.06) G.turn = false; } const e = wrapA(a.yaw - G.yaw); if (Math.abs(e) > 1.25) G.yaw = a.yaw - Math.sign(e) * 1.25; }
      yaw = G.yaw;
    }
    dir = a.yaw + a.md - yaw; const tw = flush ? -wrapA(yaw - a.ca) * 0.9 : hide ? clamp(wrapA(a.yaw - yaw), -0.9, 0.9) * 0.4 : wrapA(a.yaw - yaw); feet = LEGS(rig) && !a.air;
    const free = 1 - 0.8 * a.ready * (a.weapon ? 1 : 0); turnT = S * (0.07 + 0.07 * run) * go * free; j.spine.t.y = tw * 0.42 - turnT; j.chest.t.y = tw * 0.46; j.neck.t.y = tw * 0.12;
    for (const [s, sg] of [['L', 1], ['R', -1]]) { const f = S * sg, A = j['sh' + s].t, amp = (0.36 + 0.16 * run + 0.3 * fast) * go; A.x = -f * amp + (0.06 + 0.16 * run) * go; A.y = -sg * 0.32 * run * Math.max(0, f); A.z = sg * (0.07 + 0.06 * run); j['el' + s].t.x = -0.16 - (0.12 + 1.2 * run) * go - Math.max(0, f) * (0.28 - 0.05 * run) * go; if (rig.hand && run > 0.4) rig.hand[s].to = CURL.loose; }
    const fwd = back ? -0.4 : 1; j.spine.t.x = 0.02 + (0.02 + 0.07 * run + 0.06 * fast) * go * fwd; j.chest.t.x = 0.02 + (0.05 * run + 0.05 * fast) * go; j.chest.t.y += -S * (0.05 + 0.1 * run) * go * free; j.neck.t.x = -(0.09 * run + 0.1 * fast) * go; j.neck.t.y += S * 0.06 * go * free; pitchT = (0.03 * run + 0.05 * fast) * go * fwd; leanT = -S * 0.022 * go;
    heightT = 0.888 + go * (-0.043 + 0.016 * C2 + run * (-0.04 - 0.052 * C2));
    if (go < 0.1) { j.chest.t.x += Math.sin(a.t * 1.7) * 0.014; j.spine.t.y += Math.sin(a.t * 0.6) * 0.03; heightT += Math.sin(a.t * 1.7) * 0.003; }
    if (a.crouch && a.cov !== 2) { heightT = 0.57 + C2 * 0.012 * go - (a.fp ? 0.1 : 0); j.spine.t.x += a.fp ? 0.1 : 0.34; j.chest.t.x += a.fp ? 0 : 0.14; j.neck.t.x -= 0.36; bend = 0.3; }
    const load = a.flags & 16384 ? 0.14 : 0, look = wrapA(a.yaw - yaw); // a bag on his back keeps him off the wall
    if (low) { // sitting on his heels with his back against it; on the move, bent double and no higher
      const d = squat ? 0 : clamp((1.3 - (a.ch || 1.05)) / 0.44, 0, 1.15), m = go, tuck = 0.24 * clamp((d - 0.05) * 3, 0, 1) * (1 - m); heightT = (0.23 - 0.1 * d) * (1 - m) + (0.46 - 0.13 * d) * m + (a.blind && a.ch > 1.4 ? 0.16 : 0) + (squat ? 0.09 - 0.04 * m : 0) + C2 * 0.012 * go; pitchT = (-0.2 + 0.05 * d) * (1 - m) + (0.26 + 0.12 * d) * m; j.spine.t.x = 1.1 * tuck + (0.1 + 0.3 * d) * (1 - m) + (0.52 + 0.3 * d) * m; j.chest.t.x = (0.1 + 0.3 * d) * (1 - m) + (0.36 + 0.3 * d) * m; j.neck.t.x = 1.3 * tuck + (0.04 + 0.1 * d) * (1 - m) - (0.7 + 0.2 * d) * m; j.neck.t.y += squat ? a.sd * 0.85 * (1 - m) : clamp(look, -0.8, 0.8) * 0.55; rig.knees = squat ? a.sd : 0;
      gunUp = a.blind ? 0 : a.weapon && WEAPONS[a.weapon].long ? -1 : 1; bend = squat ? 0.34 - 0.2 * (1 - m) : 0.34; backT = a.blind ? 0 : (-0.25 + load + 0.012 + 0.04 * (1 - smooth(0.1, 0.42, d))) * (1 - m) - 0.02 * m;
    } else if (hide) { // flat against a wall with the gun down, watching the corner; on the move he goes along it sideways on
      j.neck.t.y += clamp(a.sd * (0.95 - 0.1 * go), -1.05, 1.05); gunUp = a.blind ? 0 : smooth(0.55, 0.8, a.ready) - 1; if (!a.crouch) { heightT = 0.855 - 0.035 * go + 0.01 * C2 * go; j.spine.t.x = -0.03; j.chest.t.x = 0.0; j.neck.t.x = -0.02; pitchT = 0.0; leanT = 0; } backT = a.blind ? 0 : -WALL_BACK + load; turnT = 0; j.spine.t.y = tw * 0.5; j.chest.t.y = tw * 0.5;
      if (!a.crouch && a.weapon && !WEAPONS[a.weapon].long) { j.shL.t.set(0.02 + 0.05 * S * go, 0, 0.3); j.elL.t.x = -0.12; if (rig.hand) rig.hand.L.to = CURL.flat; } // his shoulders, his seat and the flat of his free hand are all on the wall
    }
    else if (a.cov === 1) leanT += a.sd * 0.2 * smooth(0.8, 1, a.ready); // leaning out past the corner to aim
    const sight = a.weapon && !hide && !drag && !WEAPONS[a.weapon].long && !WEAPONS[a.weapon].melee ? a.ready * (a.crouch ? 0.5 : 1) : 0; // behind a sidearm: weight forward, shoulders up behind the gun, head down to the sights
    if (sight) { const pair = a.leftOK && a.rightOK ? 1 : 0; j.spine.t.x += 0.1 * sight; j.chest.t.x += 0.07 * sight; j.neck.t.x += 0.02 * sight; j.neck.t.z += 0.05 * sight; heightT -= 0.035 * sight * (1 - run); const tq = (a.rightOK ? 1 : -1) * (pair ? 0.1 : 0.5) * sight; j.spine.t.y += tq * 0.5; j.chest.t.y += tq * 0.5; j.neck.t.y -= tq; bend += 0.06 * sight; if (!pair && a.leftOK && a.rightOK === false) j.shR.t.z -= 0.05; }
    if (a.air) { j.hipL.t.x = -0.95; j.knL.t.x = 1.25; j.hipR.t.x = -0.2; j.knR.t.x = 0.75; j.shL.t.z = 0.6; j.shR.t.z = -0.6; j.spine.t.x += 0.12; }
    if (!snap) { // weight: he leans into a start, back against a stop, and round corners
      pitchT += clamp(rig.acc.z * 0.016, -0.17, 0.17); leanT += clamp(-rig.acc.x * 0.016, -0.17, 0.17); if (G) shiftX = G.shift || 0;
    }
    if (drag) { heightT -= 0.09; j.spine.t.x += 0.24; j.chest.t.x += 0.06; j.neck.t.x -= 0.24; leanT -= 0.17; bend = 0.3; } // bent to the weight on his left
    if (a.gut) { j.spine.t.x += 0.42; j.chest.t.x += 0.3; j.neck.t.x -= 0.3; heightT -= 0.06; }
    if (a.dazed) { leanT += Math.sin(a.t * 2.3) * 0.16; j.spine.t.z = Math.sin(a.t * 1.7) * 0.15; j.neck.t.z = Math.sin(a.t * 2.9) * 0.3; j.neck.t.x += 0.25; }
    if (a.weak) { j.neck.t.x += 0.2; leanT += Math.sin(a.t * 1.3) * 0.06; }
    if (a.panic && go > 0.5) { j.shL.t.z = 0.5; j.shR.t.z = -0.5; j.neck.t.y = Math.sin(a.t * 2.2) * 0.6; }
    if (a.weapon && !hide) { j.spine.t.x -= (a.fp ? Math.max(0, a.pitch) : a.pitch) * 0.2; j.neck.t.x -= a.pitch * 0.4; if (WEAPONS[a.weapon].long) { const w = 0.35 + 0.65 * a.ready, q = a.weapon === 'bazooka' ? 0.3 * a.ready : a.ready; j.spine.t.y -= 0.2 * w; j.chest.t.y -= 0.28 * w; j.neck.t.y += 0.42 * w; j.neck.t.z += 0.2 * q; j.neck.t.x += 0.14 * q; j.spine.t.x += 0.1 * q; j.chest.t.x += 0.06 * q; heightT -= 0.04 * q * (1 - run); bend += 0.06 * q; } /* the stock in his shoulder, his cheek down on it, and his weight into the gun */ }
    // ---- feet
    if (feet) {
      if (snap || !G) { gaitFeet(a, dir, run, go, a.crouch || a.cov ? 1 : 0); if (go < 0.05) { FT.L.set(0.12, ANKLE, 0.05); FT.R.set(-0.12, ANKLE, -0.05); } }
      else if (go > 0.3) {
        gaitFeet(a, dir, run, Math.min(1, 0.35 + go), a.crouch || a.cov ? 1 : 0); const c = Math.cos(yaw), s = Math.sin(yaw); G.blend = Math.min(1, G.blend + dt * 7);
        for (const k of ['L', 'R']) { // out of a standstill the feet leave from where they stood
          const f = G[k], T = FT[k]; if (G.blend < 1) { const dx = f.x - a.x, dz = f.z - a.z; _t1.set(dx * c - dz * s, ANKLE, dx * s + dz * c); if (_t1.distanceTo(T) < 1.2) T.lerpVectors(_t1, T, smooth(0, 1, G.blend)); }
          if (G.blend >= 1) { f.x = a.x + T.x * c + T.z * s; f.z = a.z - T.x * s + T.z * c; } f.y = Math.max(0, T.y - ANKLE); f.yaw = yaw + FY[k]; f.t = 1;
        }
        G.shift = (G.shift || 0) * (1 - Math.min(1, dt * 8));
      } else { G.blend = 0; const w = plantedFeet(a, rig, yaw, dt, low ? 0.17 : a.crouch ? 0.15 : 0.12 + 0.045 * brace, brace); G.shift = (G.shift || 0) + (w * 0.045 - (G.shift || 0)) * Math.min(1, dt * 9); if (w) heightT -= 0.014; leanT -= (G.shift || 0) * 0.5; }
      if (squat && go < 0.3) { const f = a.sd > 0 ? 'L' : 'R', b = f === 'L' ? 'R' : 'L', q = 1 - go / 0.3; FT[f].z += 0.2 * q; FT[b].z -= 0.03 * q; FT[b].y += 0.05 * q; FP[b] = 0.5 * q; } // the foot nearer the corner out in front, the other up on its toes under him
    } else if (G && !snap) { const c = Math.cos(yaw), s = Math.sin(yaw); for (const [k, sx] of [['L', 0.12], ['R', -0.12]]) { const f = G[k]; f.x = a.x + sx * c; f.z = a.z - sx * s; f.y = 0; f.yaw = yaw; f.t = 1; } }
  } else if (cap === 'kneel') {
    heightT = 0.47; j.knL.t.x = j.knR.t.x = 1.62; j.hipL.t.x = j.hipR.t.x = -0.2; j.spine.t.x = 0.58 + Math.sin(a.t * 33) * 0.015; j.chest.t.x = 0.4; j.neck.t.x = 0.6;
  } else if (cap === 'hop') {
    const good = limbOK(L.legL) ? 'L' : 'R', gs = good === 'L' ? 1 : -1, s = Math.sin(a.ph), mv = clamp(a.speed, 0, 1), air = Math.max(0, s) * mv, cr = Math.max(0, -s) * mv;
    j['hip' + good].t.x = -0.15 - cr * 0.55 + air * 0.25; j['kn' + good].t.x = 0.25 + cr * 0.95; j['hip' + good].t.z = -gs * 0.12;
    heightT = 0.9 - cr * 0.16 + air * 0.2; leanT = -gs * 0.1; j.spine.t.x = 0.18; j.chest.t.x = 0.12; j.spine.t.z = gs * 0.12; j.shL.t.z = 0.42 + s * 0.2 * mv; j.shR.t.z = -0.42 - s * 0.2 * mv; j.elL.t.x = j.elR.t.x = -0.65; j.neck.t.x = -0.2;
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
    const go = smooth(0.05, 0.35, a.speed), S = Math.sin(a.ph); pitchT = Math.PI / 2; heightT = 0.15 + 0.012 * Math.abs(S) * go; // up on his forearms; he moves only when he is getting somewhere
    for (const [s, sx, o] of [['L', 1, 0.5], ['R', -1, 0]]) { let p = (a.ph / (Math.PI * 2) + o) % 1; if (p < 0) p += 1; const k = go * (p < 0.5 ? 1 - smooth(0, 0.5, p) : smooth(0.55, 1, p)); j['hip' + s].t.z = sx * (0.14 + 0.85 * k); j['hip' + s].t.x = -0.1 * k; j['kn' + s].t.z = -sx * (0.1 + 1.45 * k); j['hip' + s].k = j['kn' + s].k = 120; } // the knee on the other side comes up and pushes
    leanT = S * 0.13 * go; j.spine.t.z = -S * 0.16 * go; j.chest.t.z = S * 0.05 * go; j.spine.t.x = -0.2; j.chest.t.x = -0.24; j.neck.t.x = -0.55; j.neck.t.z = S * 0.05 * go;
  } else if (cap === 'helpless') {
    pitchT = Math.PI / 2; heightT = 0.13; j.spine.t.x = -0.1; j.chest.t.x = -0.08 + Math.sin(a.t * 2) * 0.02; j.neck.t.x = -0.35; j.neck.t.z = 0.25;
  } else { // unconscious or dead
    pitchT = a.floorDir * Math.PI / 2; heightT = 0.13; j.neck.t.z = 0.5; for (const k in j) { j[k].k = 30; j[k].c = 5; } if (cap === 'out') j.chest.t.x = Math.sin(a.t * 2.2) * 0.035;
  }
  const lying = cap === 'dead' || cap === 'out';
  // thrown through the air: he turns over, arms and legs trailing, until he lands
  const tum = !sitting && !!a.air && (a.y || 0) > 0.12 && ['floored', 'dead', 'out', 'crawl', 'helpless', 'groundfire'].includes(cap); if (tum) { for (const k in j) { j[k].k = 9; j[k].c = 1.6; } heightT = 0.5; const w = a.t * 7; j.shL.t.z = 1.5 + Math.sin(w) * 0.5; j.shR.t.z = -1.5 + Math.cos(w) * 0.5; j.hipL.t.x = -0.7 + Math.sin(w * 0.8) * 0.7; j.hipR.t.x = -0.2 - Math.cos(w * 0.7) * 0.7; j.knL.t.x = 1; j.knR.t.x = 0.6; j.spine.t.x = 0.25; }
  for (const k in L) {
    const l = L[k]; if (k === 'armR' && a.fdone && a.fk === 'arm' && cap === 'stand') { l.j1.k = l.j2.k = 420; l.j1.c = l.j2.c = 34; continue; } /* somebody has hold of it */ if (!lying && limbOK(l) && !(a.legsDead && k.startsWith('leg') && cap !== 'floored')) continue;
    const sh = snap || lying ? 0 : Math.min(1.2, a.speed * 0.3) * dt * 14, flat = lying || pitchT > 1 ? 0 : 1; // a broken limb hangs from him, limp, and swings only when he moves
    l.j1.k = 26; l.j1.c = lying ? 6 : 3.2; l.j2.k = 34; l.j2.c = lying ? 6 : 3.6;
    l.j1.t.set(l.j1.kink.x * flat, 0, l.j1.kink.z + (lying ? l.side * 0.25 : 0)); l.j2.t.set(l.j2.kink.x * (k.startsWith('leg') ? flat : 1), 0, l.j2.kink.z);
    l.j1.v.x += Math.sin(a.t * 9 + l.side) * sh; l.j1.v.z += Math.cos(a.t * 7 + l.side * 2) * sh * 0.6; l.j2.v.x += Math.cos(a.t * 11 + l.side) * sh * 0.8;
  }
  // ---- hand to hand: the stance of the move he is in is laid over what the rest of him is doing
  const move = a.fk && cap === 'stand' && !sitting && !rolling && !over ? stanceAt(a.fk, a.fT, _st, a.fdone) : null, guard = !move && a.guardT > 0 && cap === 'stand' && !a.weapon && !sitting && !rolling && !over && !a.crate && !a.cov && !drag && !stamp && a.speed < 5.6, F = move || (guard ? GUARD : null);
  rig.fw = F ? Math.min(1, (rig.fw || 0) + dt * 14) : 0; const fw = snap && F ? 1 : rig.fw, lunge = move && !MOVES[a.fk].grab && !/K/.test(MOVES[a.fk].how) && !/low|run/.test(MOVES[a.fk].how) && a.speed > 0.7;
  if (F) {
    const mix = (u, v, w = fw) => u + (v - u) * w, legs = !!move && !lunge && LEGS(rig); for (const n of ['spine', 'chest', 'neck']) { j[n].k = 480; j[n].c = 38; }
    const calm = move ? 1 : 1 - 0.6 * smooth(0.2, 3, a.speed); j.spine.t.x = mix(j.spine.t.x, F[4]); j.spine.t.y = mix(j.spine.t.y, F[5], fw * calm); j.chest.t.x = mix(j.chest.t.x, F[6]); j.chest.t.y = mix(j.chest.t.y, F[7], fw * calm); j.neck.t.x = mix(j.neck.t.x, F[8]); j.neck.t.y = mix(j.neck.t.y, F[9], fw * calm); if (move) { j.spine.t.z = j.chest.t.z = 0; }
    if (legs) {
      heightT = mix(heightT, F[0]); pitchT = F[1]; leanT = mix(leanT, F[2]); turnT = 0; shiftX = 0; backT = 0; bend = 0.2; yaw = (a.fh === null || a.fh === undefined ? a.yaw : a.fh + (a.fdone && a.fk !== 'neck' ? Math.PI : 0)) + F[3];
      ['L', 'R'].forEach((s, i) => { const q = 10 + i * 5; if (feet) { FT[s].set(mix(FT[s].x, F[q]), mix(FT[s].y, F[q + 1]), mix(FT[s].z, F[q + 2])); FP[s] = mix(FP[s], F[q + 3]); FY[s] = mix(FY[s], F[q + 4]); } else { FT[s].set(F[q], F[q + 1], F[q + 2]); FP[s] = F[q + 3]; FY[s] = F[q + 4]; } }); feet = true;
      if (G && !snap) { const c = Math.cos(yaw), s = Math.sin(yaw); G.yaw = yaw; G.turn = false; G.blend = 1; for (const q of ['L', 'R']) { const T = FT[q], e = G[q]; e.x = a.x + T.x * c + T.z * s; e.z = a.z - T.x * s + T.z * c; e.y = 0; e.yaw = yaw + FY[q]; e.t = 1; } }
    } else { heightT -= 0.03 * fw; if (move) { yaw += F[3]; pitchT += F[1] * 0.6; } }
  }
  // settle the joints
  for (const k in j) {
    const o = j[k];
    if (snap) o.p.copy(o.t); else for (const ax of ['x', 'y', 'z']) { o.v[ax] += (o.k * (o.t[ax] - o.p[ax]) - o.c * o.v[ax]) * dt; o.p[ax] += o.v[ax] * dt; }
    if (snap || (k !== 'shL' && k !== 'shR' && k !== 'elL' && k !== 'elR')) o.g.rotation.set(o.p.x, o.p.y, o.p.z);
  }
  const spr = (o, t, k, c) => { if (snap) { o.p = t; return; } o.v += (k * (t - o.p) - c * o.v) * dt; o.p += o.v * dt; };
  if (rolling) { rig.pitch.p = pitchT; rig.pitch.v = 0; } else if (tum && !snap) { rig.pitch.v += ((a.floorDir || 1) * (rig.spin || 6) - rig.pitch.v) * Math.min(1, dt * 6); rig.pitch.p += rig.pitch.v * dt; rig.tum = 1; } else if ((over || move) && !snap) { rig.pitch.p += (pitchT - rig.pitch.p) * Math.min(1, dt * 22); rig.pitch.v = 0; } else { if (rig.tum) { rig.tum = 0; rig.pitch.p = wrapA(rig.pitch.p); } if (rig.pitch.p > Math.PI * 1.2) rig.pitch.p -= Math.PI * 2; spr(rig.pitch, pitchT, 70, 10); }
  spr(rig.height, heightT, over || move || a.ent ? 900 : 170, over || move || a.ent ? 60 : 17); spr(rig.lean, leanT, move ? 600 : over ? 300 : 90, move ? 45 : over ? 32 : 12); spr(rig.twist, turnT, 260, 28); spr(rig.back, backT, 120, 20); rig.height.p = Math.max(0.11, rig.height.p);
  rig.body.position.set(shiftX, rig.height.p, rig.back.p); if (a.fp && (cap === 'stand' || cap === 'hop')) { rig.body.position.y += 0.24 * smooth(0.25, 1, a.pitch); rig.body.position.z -= (sitting ? 0.1 : a.crouch ? 0.16 : 0.06) + (sitting ? 0.06 : 0.26) * smooth(0.2, 0.9, -a.pitch); } /* looking down he sees his front and his boots, not into his own collar; looking up, his arms still reach */ rig.body.rotation.set(rig.pitch.p, rig.twist.p, rig.lean.p);
  const up = sitting ? (a.tilt && a.tilt.up) || 0 : paved(a.x, a.z) * Math.max(0, 1 - (a.y || 0) / 0.5); rig.lift = up; rig.root.position.set(a.x, (a.y || 0) + up, a.z); rig.root.rotation.set(0, yaw, 0);
  if (feet && !sitting && (a.y || 0) < 0.05) for (const s of ['L', 'R']) { const c = Math.cos(yaw), n = Math.sin(yaw), T = FT[s]; T.y += paved(a.x + T.x * c + T.z * n, a.z - T.x * n + T.z * c) - up; } // one foot on the kerb, one in the road
  if (feet) for (const s of ['L', 'R']) { const f = FP[s], n = Math.sin(f), c = Math.cos(f), T = FT[s], g = !sitting && (a.y || 0) < 0.05 ? paved(a.x + T.x * Math.cos(yaw) + T.z * Math.sin(yaw), a.z - T.x * Math.sin(yaw) + T.z * Math.cos(yaw)) - up : 0; if (!sitting) T.y = Math.max(T.y, g + ANKLE * c + (n > 0 ? BALL * n : -0.075 * n)); /* no part of the sole goes into the ground */ const over = T.y - g - ANKLE * c - BALL * n; rig.toe[s].rotation.x = n > 0 ? -Math.max(0, f - Math.asin(clamp(over / TOE, 0, 1))) : 0; } else for (const s of ['L', 'R']) rig.toe[s].rotation.x = 0; // and the toes bend where they would
  if (sitting && a.tilt) { const S = RS; _qf.setFromEuler(_e.set(a.tilt.dip, 0, -a.tilt.roll)); _qt.setFromAxisAngle(_Y, a.carYaw); _t1.set(S[0], 0, S[1]).applyQuaternion(_qf); _t1.x -= S[0]; _t1.z -= S[1]; rig.root.position.add(_t1.applyQuaternion(_qt)); rig.root.quaternion.copy(_qt).multiply(_qf); if (S[7]) rig.root.quaternion.multiply(_qt.setFromAxisAngle(_Y, S[7])); const T = a.tilt; if (T.ro || T.hop) { _qf.setFromAxisAngle(_t1.set(Math.sin(a.carYaw), 0, Math.cos(a.carYaw)), T.ro); rig.root.position.x -= T.x; rig.root.position.z -= T.z; rig.root.position.y -= PIVOT; rig.root.position.applyQuaternion(_qf); rig.root.position.x += T.x; rig.root.position.z += T.z; rig.root.position.y += rollH(T.ro, VM) + (T.hop || 0); rig.root.quaternion.premultiply(_qf); } } /* sway with the car */ if (G && !(cap === 'stand' && !sitting && !rolling)) G.yaw = yaw;
  if (feet) for (const s of ['L', 'R']) legIK(rig, s, FT[s], FY[s], FP[s], bend); else for (const s of ['L', 'R']) rig.foot[s].rotation.set(cap === 'stand' ? 0.3 : lying || pitchT > 1 ? 0.9 : 0, 0, 0);
  if (a.ent) { const E = a.ent, M = MODELS[E.mod], S = M.SEATS[E.seat], bed = S[6], c = Math.cos(yaw - a.carYaw), s = Math.sin(yaw - a.carYaw), grab = (q, u, y, v) => { if (!a[q === 'L' ? 'leftOK' : 'rightOK']) return; const x = u - _bo.u, z = v - _bo.v; _t1.set(x * c - z * s, y, x * s + z * c); rig.root.updateMatrixWorld(true); rig.j.chest.g.worldToLocal(rig.root.localToWorld(_t1)); armIK(rig, q, _t1, _t2.set(q === 'L' ? 0.7 : -0.7, -0.7, -0.3), dt, snap, null, 'grip'); }; boardAt(E, _bo); task(rig, 'board');
    if (bed) { if (E.k > 0.06 && E.k < 0.62) { grab('L', E.side * (M.hw - 0.05), M.BED + 0.42, S[1] - E.side * 0.24); grab('R', E.side * (M.hw - 0.05), M.BED + 0.42, S[1] + E.side * 0.24); } } // both hands on the side of the bed
    else { const q = E.side > 0 ? 'L' : 'R', n = q === 'L' ? 'R' : 'L'; if (E.k < 0.3) grab(E.side > 0 ? 'R' : 'L', E.side * (M.hw + 0.02), M.BELT - 0.14, S[1] - 0.12); else if (E.k < 0.8) { grab(q, E.side * (M.hw - 0.12), M.BELT + 0.04, S[1] + 0.5); if (!E.seat && E.k > 0.5) grab(n, M.WHEEL.x, M.WHEEL.y + 0.1, M.WHEEL.z - 0.05); } } // the handle, then the top of the door, and the wheel to pull himself round
  }
  else if (cap === 'kneel') { if (a.leftOK) armIK(rig, 'L', _t1.set(0.09, 0.5, -0.1), _t2.set(1, 0.15, -0.35), dt, snap); if (a.rightOK) armIK(rig, 'R', _t1.set(-0.09, 0.5, -0.1), _t2.set(-1, 0.15, -0.35), dt, snap); }
  else if (over) {
    task(rig, 'over' + a.mk); const n = a.na ?? 0.4, f = a.fa ?? n + 0.9, top = (a.ch || 1.1) - (a.y || 0), k = a.mant; rig.root.updateMatrixWorld(true); rig.j.chest.g.getWorldQuaternion(_qc).invert().multiply(rig.root.getWorldQuaternion(_qh2));
    const palm = (s, x, z, U, y = top) => { if (!a[s === 'L' ? 'leftOK' : 'rightOK']) return; const L = lay(s, U, DOWN); _t1.set(x, y + 0.03, z).addScaledVector(L.U, -0.078); rig.j.chest.g.worldToLocal(rig.root.localToWorld(_t1)); armIK(rig, s, _t1, _t2.set(s === 'L' ? 0.8 : -0.8, -0.1, -0.7), dt, snap, _hq.copy(_qc).multiply(L.q), 'flat'); };
    if (a.mk === 2) { if (k < 0.76) { palm('L', 0.25, n + 0.09, _pp2.set(-0.25, 0, 1)); palm('R', -0.25, n + 0.09, _pp2.set(0.25, 0, 1)); } }
    else {
      if (a.mk === 1 ? k > 0.06 && k < 0.7 : k > 0.05 && k < 0.8) a.mk === 1 ? palm('L', 0.3, Math.min(n + 0.18, (n + f) / 2), _pp2.set(0.5, 0, 1)) : palm('L', 0.34, clamp(-0.26, n + 0.12, Math.max(n + 0.12, f - 0.1)), _pp2.set(1, 0, -0.35));
      if (a.weapon && a.rightOK) holdGun(a, rig, dt, snap, 0, WEAPONS[a.weapon].long ? _hold2.set(-0.34, 1.12, 0.12) : _hold2.set(-0.3, 1.3, 0.3), 'R'); // what he carries stays in the other hand
    }
  }
  else if (F && (!a.weapon || a.fdone)) { // fists up, or wherever the move puts them
    task(rig, move ? 'hit' : 'guard'); const lh = [F[20], F[21], F[22]], rh = [F[23], F[24], F[25]], bob = (move ? 0 : Math.sin(a.t * 3.1) * 0.012) - (a.fp ? 0.13 : 0), out = a.fp ? 0.14 : 0, grip = move && MOVES[a.fk].grab;
    if (a.weapon && a.rightOK) { _hold2.set(rh[0], rh[1], rh[2]); holdGun(a, rig, dt, snap, 0, _hold2, 'R'); } else if (a.rightOK || (a.fdone && a.fk === 'arm' && L.armR.lower.state !== 'gone' && L.armR.upper.state !== 'gone')) /* broken, and still in his grip */ fistTo(rig, 'R', rh[0], rh[1] + (a.fp ? 0.32 : 0) + bob, rh[2] + out, dt, snap, a.fdone ? 'loose' : grip ? 'grip' : 'fist'); if (a.leftOK) fistTo(rig, 'L', lh[0], lh[1] + (a.fp ? 0.32 : 0) + bob, lh[2] + out, dt, snap, a.fdone ? 'loose' : grip ? 'grip' : 'fist');
  }
  else if (a.busy && !lying) { // working on a wound, his own or somebody else's
    const w = Math.sin(a.t * 9) * 0.05; if (a.leftOK) armIK(rig, 'L', _t1.set(0.08 + w, 0.02, 0.3), POLE_L, dt, snap); if (a.rightOK) armIK(rig, 'R', _t1.set(-0.08 + w, 0.0, 0.3), POLE_R, dt, snap);
  } else if (sitting) {
    const S = RS, WHEEL = VM.WHEEL, side = S[0] > 0 ? 'L' : 'R', gun = a.weapon && a.ready > 0.35, W = gun && WEAPONS[a.weapon], two = W && W.long; task(rig, gun ? 'gun' : 'sit');
    if (gun) { seatGun(a.seat, wrapA(a.yaw - yaw), two, _hold, VM); holdGun(a, rig, dt, snap, 0, _hold2.copy(_hold), two ? null : side); }
    if (a.seat === 0) { // hands on the rim: they go round with it as far as arms can, then let it slip through
      const turn = -(a.wheel || 0) * WHEEL.turns, go = 1.05 * Math.tanh(turn / 1.05); rig.root.updateMatrixWorld(true);
      for (const [s, sx] of [['L', 1], ['R', -1]]) { if (!a[s === 'L' ? 'leftOK' : 'rightOK'] || (gun && s === side)) continue; const th = (sx > 0 ? 0.25 : Math.PI - 0.25) + go, u = Math.cos(th) * WHEEL.r, v = Math.sin(th) * WHEEL.r; _t1.set(WHEEL.x - S[0] + u, WHEEL.y + v * Math.cos(WHEEL.tilt), WHEEL.z - S[1] + v * Math.sin(WHEEL.tilt) - 0.05); rig.j.chest.g.worldToLocal(rig.root.localToWorld(_t1)); armIK(rig, s, _t1, _t2.set(sx * 0.5, -0.9, -0.1), dt, snap, null, 'loose'); }
    } else for (const [s, sx] of [['L', 1], ['R', -1]]) if (a[s === 'L' ? 'leftOK' : 'rightOK'] && !(gun && (two || s === side))) { _t1.set(sx * 0.12, S[4] + 0.17, 0.26); rig.root.updateMatrixWorld(true); rig.j.chest.g.worldToLocal(rig.root.localToWorld(_t1)); armIK(rig, s, _t1, _t2.set(sx * 0.6, -0.8, -0.3), dt, snap); } // hands on the knees
  } else if (a.crate && cap === 'stand' && !rolling && !over) { // a box against his chest, a hand under each side
    task(rig, 'crate'); for (const [s, sx] of [['L', 1], ['R', -1]]) if (a[s === 'L' ? 'leftOK' : 'rightOK']) armIK(rig, s, _t1.set(sx * 0.2, a.fp ? 0.09 : -0.05, a.fp ? 0.42 : 0.34), _t2.set(sx * 0.8, -0.7, -0.35), dt, snap, null, 'flat');
  } else if (a.weapon && !lying && !rolling && !over && !stamp && a.blind) { // held out over the top, or round the end, and nobody looking
    task(rig, 'blind'); const p = blindGun(a.cov, a.ch || 1.05, a.ca, a.sd, _bl, a.crouch), c = Math.cos(yaw), s = Math.sin(yaw); _hold2.set(p.x * c - p.z * s, p.y - 0.03, p.x * s + p.z * c); holdGun(a, rig, dt, snap, 0, _hold2, WEAPONS[a.weapon].long ? null : 'R');
  } else if (cap === 'crawl') {
    task(rig, 'crawl'); for (const s of ['L', 'R']) if (a[s === 'L' ? 'leftOK' : 'rightOK'] && !(a.weapon && s === (a.rightOK ? 'R' : 'L'))) armIK(rig, s, crawlHand(a, s, _t1), _t2.set(s === 'L' ? 1 : -1, -0.5, -0.25), dt, snap, null, a.speed > 0.1 ? 'loose' : 'flat'); if (a.weapon && (a.leftOK || a.rightOK)) holdGun(a, rig, dt, snap);
  } else if (a.weapon && !lying && !over && !stamp) { task(rig, drag ? 'drag' : ''); holdGun(a, rig, dt, snap, gunUp, null, drag ? 'R' : null); }
  else if (a.clutch && cap === 'stand') { const s = a.leftOK ? 'L' : a.rightOK ? 'R' : null; if (s && a.clutch.distanceTo(j['sh' + s].g.position) < 0.6) armIK(rig, s, a.clutch, _t2.set(s === 'L' ? 0.7 : -0.7, -0.6, -0.3), dt, snap); }
  if (drag && a.leftOK) { const c = Math.cos(a.yaw), n = Math.sin(a.yaw); rig.root.updateMatrixWorld(true); _t1.set(a.x + HAND.x * c + HAND.z * n, (a.y || 0) + HAND.y, a.z - HAND.x * n + HAND.z * c); rig.j.chest.g.worldToLocal(_t1); armIK(rig, 'L', _t1, _t2.set(0.6, 0.1, -0.6), dt, snap, null, 'fist'); }
  if (!snap) for (const s of ['L', 'R']) if (!rig.ikUsed[s]) for (const k of ['sh' + s, 'el' + s]) setJointQ(j[k], _q0.setFromEuler(_e.set(j[k].p.x, j[k].p.y, j[k].p.z)), 's', dt, false);
  if (rig.hand) for (const s of ['L', 'R']) { const H = rig.hand[s], e = snap ? 1 : Math.min(1, dt * 14); if (!H.held) H.w.quaternion.slerp(_qid, e); for (let i = 0; i < 6; i++) { const c = (H.c[i] += (H.to[i] - H.c[i]) * e); H.b[i].quaternion.setFromAxisAngle(H.ax[i], c); } H.tuck += ((H.to === CURL.punch ? 1 : 0) - H.tuck) * e; H.w.scale.setScalar(H.tuck > 0.5 ? 0.02 : 1); }
}
// the client gives a skeleton its own feet to stand on; the server's stays without
export function giveFeet(rig, x, z, yaw) { const f = (sx) => ({ x: x + sx * Math.cos(yaw), z: z - sx * Math.sin(yaw), y: 0, yaw, t: 1, k: 1, x0: 0, z0: 0, y0: 0, hx: 0, hz: 0, hy: 0 }); rig.gait = { yaw, L: f(0.12), R: f(-0.12), turn: false, shift: 0, blend: 1, tap: false }; }
