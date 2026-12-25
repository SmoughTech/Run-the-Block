// A body with nothing holding it up. When somebody is knocked down, killed or thrown, their skeleton is handed over to this: fourteen
// points with weight, joined by bones, that fall, fold at the joints, slide, roll over cars and come to rest where they land. Somebody
// who is still alive fights it: the legs try to hold for a moment, and the arms go out toward the ground.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { collide, groundAt, paved, land, levelAt } from '../shared/city.js';
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), DOWN = V(0, -1, 0), UP = V(0, 1, 0), G = 13;
const HL = 0, HR = 1, S = 2, SL = 3, SR = 4, H = 5, EL = 6, ER = 7, WL = 8, WR = 9, KL = 10, KR = 11, AL = 12, AR = 13, N = 14;
const RAD = [0.11, 0.11, 0.12, 0.09, 0.09, 0.11, 0.05, 0.05, 0.045, 0.045, 0.065, 0.065, 0.07, 0.07], INVM = [0.7, 0.7, 0.6, 0.8, 0.8, 1.3, 2, 2, 3, 3, 1.6, 1.6, 2.2, 2.2];
// [a, b, how stiff, 0 a bone | 1 only never closer than its length]
const LINKS = [[HL, HR, 1], [HL, S, 1], [HR, S, 1], [SL, SR, 1], [SL, S, 1], [SR, S, 1], [SL, H, 1], [SR, H, 1], [HL, SL, 0.12], [HR, SR, 0.12], [HL, SR, 0.12], [HR, SL, 0.12], [S, H, 0.2], [SL, EL, 1], [EL, WL, 1], [SR, ER, 1], [ER, WR, 1], [HL, KL, 1], [KL, AL, 1], [HR, KR, 1], [KR, AR, 1]];
const APART = [[EL, S, 0.2], [ER, S, 0.2], [WL, S, 0.2], [WR, S, 0.2], [KL, S, 0.26], [KR, S, 0.26], [KL, KR, 0.14], [AL, AR, 0.13], [SL, WL, 0.16], [SR, WR, 0.16], [HL, AL, 0.2], [HR, AR, 0.2], [WL, H, 0.17], [WR, H, 0.17], [HL, SL, 0.3], [HR, SR, 0.3], [S, H, 0.4]];
// he does not fold up: a knee comes no nearer his shoulders or his head than this, nor a foot his middle. Brought in over the first moments, so that somebody shot while crouching is not thrown open
const FOLD = [[KL, SL, 0.54], [KR, SR, 0.54], [KL, SR, 0.5], [KR, SL, 0.5], [KL, H, 0.62], [KR, H, 0.62], [AL, S, 0.44], [AR, S, 0.44]];
const KEEP = Array.from({ length: N }, () => new Vector3()), MASS = INVM.reduce((s, v) => s + 1 / v, 0), _p0 = V(), _a = V(), _b = V(), _c = V(), _x = V(), _y = V(), _z = V(), _px = V(), _py = V(), _pz = V(), _m = new Matrix4(), _q = new Quaternion(), _qp = new Quaternion(), _qc = new Quaternion(), _qr = new Quaternion(), _qt = new Quaternion(), _at = { x: 0, y: 0, z: 0 };
const REST_HEAD = V(0, 0.25, 0.04).normalize();
// how high the bodywork is under a point in the car's own space: hood, windscreen, roof, trunk
const deck = (z) => (z > 0.95 ? 0.98 : z > 0.3 ? 0.98 + (0.95 - z) / 0.65 * 0.5 : z > -0.95 ? 1.48 : z > -1.45 ? 1.0 + (z + 1.45) / 0.5 * 0.48 : 1.0);
// Down in a trench there is room to lie only along it: of the ways it runs from here, the one nearest yaw. null on open ground
export function trenchYaw(x, z, yaw) { if (!land.on || land.dig(x, z) < 0.6) return null; let best = -1, by = yaw, bd = 9; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, sx = Math.sin(a) * 1.3, sz = Math.cos(a) * 1.3, sc = Math.min(land.dig(x + sx, z + sz), land.dig(x - sx, z - sz)), d = Math.abs(Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw))); if (sc > best + 0.15 || (sc > best - 0.15 && d < bd)) { if (sc > best) best = sc; by = a; bd = d; } } return best > 0.6 ? by : null; }
export class Ragdoll {
  // v: how fast he was moving. alive: whether he does anything about it. bad: legs and arms that are no use, as { legL: true }
  constructor(rig, v, { alive = false, bad = {} } = {}) {
    this.t = 0; this.w = 1; this.still = 0; this.asleep = false; this.alive = alive; this.bad = bad; this.fly = false; this.rv = V(); this.p = []; this.v = []; this.o = []; this.on = new Uint8Array(N); this.floor = new Float32Array(N); this.seed = Math.random() * 9; this.calm = 0; this.lift = 1; this.hitT = 0;
    rig.root.updateMatrixWorld(true); const j = rig.j, W = (g, x = 0, y = 0, z = 0) => g.localToWorld(V(x, y, z));
    this.p = [W(j.hipL.g), W(j.hipR.g), W(rig.body, 0, 0.2, 0), W(j.shL.g), W(j.shR.g), W(j.neck.g, 0, 0.2, 0.04), W(j.elL.g), W(j.elR.g), W(j.elL.g, 0, -0.3), W(j.elR.g, 0, -0.3), W(j.knL.g), W(j.knR.g), W(rig.foot.L), W(rig.foot.R)];
    for (let i = 0; i < N; i++) { this.v.push(V(v.x, v.y || 0, v.z)); this.o.push(this.p[i].clone()); }
    this.len = [0.19, 0.169, 0.169, 0.41, 0.432, 0.432, 0.33, 0.33, 0.531, 0.531, 0.6, 0.6, 0.64, 0.3, 0.3, 0.3, 0.3, 0.45, 0.435, 0.45, 0.435]; this.rx = rig.root.position.x; this.rz = rig.root.position.z; this.ry = rig.root.position.y; this.drop = 0;
  }
  // a blow at a place in the world
  hit(at, dx, dy, dz, k) { this.wake(); this.lift = Math.max(this.lift, k * 0.6); for (let i = 0; i < N; i++) { const d = this.p[i].distanceTo(at), n = k * Math.max(0, 1 - d / 0.55); if (n > 0) { this.v[i].x += dx * n; this.v[i].y += dy * n + n * 0.1; this.v[i].z += dz * n; } } }
  // legs taken from under him: the lower he is struck, the more of it he gets
  sweep(dx, dz, k, top = 1.0, y0 = 0) { this.wake(); this.lift = 4; for (let i = 0; i < N; i++) { const h = (this.p[i].y - y0) / top, n = k * (h < 1 ? 1 - 0.35 * h : -0.35 * Math.min(1, h - 1 + 0.4)); this.v[i].x += dx * n; this.v[i].z += dz * n; } }
  wake() { this.asleep = false; this.hitT = this.t; this.still = 0; this.calm = 0; }
  fast() { let e = 0; for (let i = 0; i < N; i++) e += this.v[i].lengthSq() / INVM[i]; return e; }
  faceUp() { this.frame(); return _pz.y > 0.1; }
  low() { return this.p[S].y - this.floor[S] < 0.32; }
  down() { const p = this.p, f = this.floor, up = (i) => p[i].y - f[i]; return up(AL) < 0.3 && up(AR) < 0.3 && up(KL) < 0.48 && up(KR) < 0.48 && up(H) < 0.42 && Math.min(p[KL].distanceTo(p[SL]), p[KR].distanceTo(p[SR])) > 0.62; } // all of him is on the ground and laid out, not propped on a knee or curled up
  frame() { // which way his hips and his chest face
    const p = this.p; _px.subVectors(p[HL], p[HR]).normalize(); _py.addVectors(p[HL], p[HR]).multiplyScalar(-0.5).add(p[S]); _py.addScaledVector(_px, -_py.dot(_px)).normalize(); _pz.crossVectors(_px, _py);
  }
  // root: where the server says he is. y: how high up. yaw: which way he lies once he is down. cars: whatever is moving about
  update(dt, root, y, yaw, cars) {
    this.inT = false; if (!this.fly) { const a = trenchYaw(root.x, root.z, yaw); if (a !== null) { yaw = a; this.inT = true; } }
    this.t += dt; const mx = root.x - this.rx, mz = root.z - this.rz; this.rx = root.x; this.rz = root.z; const jump = Math.hypot(mx, mz) > 3, near = []; for (const c of cars) if (Math.hypot(c.x - root.x, c.z - root.z) < 4.5) near.push(c);
    if (this.asleep) { if (Math.hypot(mx, mz) > 0.02 || y > 0.12 + Math.max(0, this.gy || 0) || near.some((c) => Math.abs(c.v) > 1.5 && Math.hypot(c.x - root.x, c.z - root.z) < 3)) this.wake(); else { this.drop = Math.min(0, root.y - this.sy); return; } } this.drop = 0;
    if (jump) for (let i = 0; i < N; i++) { this.p[i].x += mx; this.p[i].z += mz; } else if (dt > 0) this.rv.set(mx / dt, (root.y - this.ry) / dt, mz / dt); this.ry = root.y;
    for (let i = 0; i < N; i++) { const p = this.p[i]; this.floor[i] = Math.max(groundAt(p.x, p.z, Math.max(p.y - RAD[i], y), 0), p.y < 1 ? paved(p.x, p.z) : 0) + RAD[i]; } if (land.on) { const own = groundAt(root.x, root.z, y); if (own < -0.5) for (let i = 0; i < N; i++) if (this.floor[i] - RAD[i] > own + 0.45) this.floor[i] = own + RAD[i]; } /* down in a trench, an arm or a leg that reaches into the wall is not lifted to the ground above: it lies on the trench floor */ { const d = land.on && levelAt(root.x, root.z, y); if (d) { const f = d.h - land.at(root.x, root.z); for (let i = 0; i < N; i++) { const p = this.p[i]; if (p.x > d.minX && p.x < d.maxX && p.z > d.minZ && p.z < d.maxZ && p.y > f - 0.5) this.floor[i] = f + RAD[i]; } } } /* on a bridge the floor is the deck, level, and not the shape of the river bed under it */ this.gy = this.floor[S] - RAD[S];
    const fly = y > this.gy + 0.15; if (this.fly && !fly) for (const v of this.v) { v.x += this.rv.x * 0.8; v.y += clamp(this.rv.y, -8, 0) * 0.6; v.z += this.rv.z * 0.8; } this.fly = fly;
    if (fly) this.lift = 6; else this.lift += (0.9 - this.lift) * Math.min(1, dt * 2.5); if (fly) this.hitT = this.t; this.calm = fly || !this.low() || (!this.down() && this.t - this.hitT < 7) ? 0 : this.calm + dt; /* he is not left as he is until he is laid out, or has had long enough */ const n = Math.max(1, Math.ceil(dt * 110)), h = dt / n; for (let k = 0; k < n; k++) this.step(h, root, y, yaw, near);
    for (let i = 0; i < N; i++) { const p = this.p[i]; _at.x = p.x; _at.z = p.z; _at.y = Math.max(0, p.y - RAD[i]); collide(_at, RAD[i] * 0.8, near[0]?.m); if (land.on && p.y - RAD[i] < -0.4) land.wall(_at, RAD[i] * 0.8, p.y - RAD[i]); /* below ground the trench walls hold him in */ if (_at.x !== p.x || _at.z !== p.z) { const d = Math.hypot(_at.x - p.x, _at.z - p.z), q = Math.min(1, 0.25 / (d || 1)); p.x += (_at.x - p.x) * q; p.z += (_at.z - p.z) * q; this.v[i].x *= 0.4; this.v[i].z *= 0.4; } }
    let top = 0; for (const v of this.v) top = Math.max(top, v.lengthSq()); this.still = top < 0.05 && !fly && this.low() ? this.still + dt : 0; if (this.still > 0.35 || this.calm > 1.9) { this.asleep = true; this.sy = root.y; for (const v of this.v) v.set(0, 0, 0); }
  }
  step(h, root, y, yaw, cars) {
    const p = this.p, v = this.v, o = this.o, T = this.t, D = this.bad;
    if (this.fly) { _a.set(0, 0, 0); for (let i = 0; i < N; i++) _a.addScaledVector(v[i], 1 / N); for (let i = 0; i < N; i++) v[i].sub(_a); } // the server carries him; only how he tumbles is worked out here
    const legs = (this.on[AL] && !D.legL ? 0.5 : 0) + (this.on[AR] && !D.legR ? 0.5 : 0), hold = this.alive && !this.fly && T < 0.55 ? 0.86 * (1 - (T / 0.55) ** 1.5) * legs : 0; // his legs still push, less and less
    for (let i = 0; i < N; i++) { if (!this.fly) v[i].y -= G * h * (i < KL && i !== EL && i !== ER && i !== WL && i !== WR ? 1 - hold : 1); const d = 1 - Math.min(40, (this.fly ? 0.5 : 0.9) + 14 * Math.max(0, this.calm - 0.45) + (this.fly ? 0 : 4 * Math.max(0, T - this.hitT - 1.4))) * h; v[i].multiplyScalar(d); }
    if (this.alive) {
      const sh = (p[SL].y + p[SR].y) / 2 - this.floor[S] + RAD[S]; _b.addVectors(v[SL], v[SR]).multiplyScalar(0.5); _b.y = 0; const sp = _b.length(); if (sp > 0.01) _b.multiplyScalar(1 / sp);
      for (const [s, w, bad] of [[SL, WL, D.armL], [SR, WR, D.armR]]) { if (bad) continue; if (this.fly) { v[w].x += Math.sin(T * 9 + this.seed + w) * 26 * h; v[w].y += Math.cos(T * 7 + w * 2) * 26 * h; continue; } if (T > 1.2 || sh > 1.28 || sh < 0.3) continue; _c.copy(p[s]).addScaledVector(_b, 0.34); _c.y -= 0.42; _c.x += (p[s].x - p[S].x) * 0.35; _c.z += (p[s].z - p[S].z) * 0.35; _c.sub(p[w]); v[w].addScaledVector(_c, 130 * h).multiplyScalar(1 - 7 * h); } // arms out to break the fall
    }
    if (!this.fly && T - this.hitT > 0.3 && this.low()) { _a.addVectors(p[HL], p[HR]).multiplyScalar(0.5); _b.addVectors(p[SL], p[SR]).multiplyScalar(0.5); _a.sub(_b); _a.y = 0; const l = _a.length(); if (l > 0.1) { _a.multiplyScalar(1 / l); for (const [k, a, s] of [[KL, AL, SL], [KR, AR, SR]]) { const d = p[k].distanceTo(p[s]); if (d < 0.8) { const g = 11 * Math.min(1, (0.8 - d) / 0.25) * h; v[k].addScaledVector(_a, g); v[a].addScaledVector(_a, g * 1.3); } } } } // down, his legs slide out from under him and away from his chest
    if (!this.fly && T > 0.22) { _a.addVectors(p[SL], p[SR]).multiplyScalar(0.5); _b.addVectors(p[HL], p[HR]).multiplyScalar(0.5); _a.sub(_b); const l = Math.hypot(_a.x, _a.z), up = _a.y / (_a.length() || 1); if (up > 0.35) { const k = 9 * up * h, x = l > 0.12 ? _a.x / l : Math.sin(yaw), z = l > 0.12 ? _a.z / l : Math.cos(yaw); for (const i of [SL, SR, H]) { v[i].x += x * k; v[i].z += z * k; } } } // nobody ends up balanced on his knees
    if (!this.fly && T - this.hitT > 0.5) for (const [m, n, lim, g] of [[HL, HR, 0.3, 22], [SL, SR, 0.4, 14], [KL, KR, 0.4, 10], [AL, AR, 0.4, 10], [H, H, 0.45, 8]]) { // propped up on something bent, he tips over sideways and straightens out
      const hi = Math.max(p[m].y - this.floor[m], p[n].y - this.floor[n]); if (hi < lim - 0.12) continue; const k = g * h * Math.min(1, (hi - lim + 0.12) * 5) * (this.seed > 4.5 ? 1 : -1); this.frame(); _c.set(_px.x, 0, _px.z); if (_c.lengthSq() < 0.1) _c.set(_pz.x, 0, _pz.z); _c.normalize(); for (const i of m === n ? [m] : [m, n]) { v[i].x += _c.x * k; v[i].z += _c.z * k; v[i].y -= Math.abs(k) * 0.6; }
    }
    for (let i = 0; i < N; i++) { const l = v[i].length(); if (l > 12) v[i].multiplyScalar(12 / l); if (v[i].y > this.lift) v[i].y = this.lift; o[i].copy(p[i]); p[i].addScaledVector(v[i], h); }
    { // he stays about where the server has him, and comes to lie the way it has him lying
      const cx = (p[HL].x + p[HR].x) / 2, cz = (p[HL].z + p[HR].z) / 2, cy = (p[HL].y + p[HR].y) / 2, k = 1 - Math.exp(-h * (this.fly ? 14 : 2.6)); const ex = (root.x - cx) * k, ez = (root.z - cz) * k, ey = this.fly ? (y + 0.5 - cy) * k : 0; for (let i = 0; i < N; i++) { p[i].x += ex; p[i].z += ez; p[i].y += ey; o[i].x += ex; o[i].z += ez; o[i].y += ey; }
      _a.addVectors(p[SL], p[SR]).multiplyScalar(0.5); const hx = _a.x - cx, hz = _a.z - cz, flat = Math.hypot(hx, hz); if (T < (this.inT ? 3 : 1.1) && flat > 0.15 && !this.fly) { let d = yaw - Math.atan2(hx, hz); d = Math.atan2(Math.sin(d), Math.cos(d)); const r = clamp(d * (this.inT ? 5 : 3), -2.2, 2.2) * h, c = Math.cos(r), s = Math.sin(r); for (const L of [p, o]) for (let i = 0; i < N; i++) { const X = L[i].x - cx, Z = L[i].z - cz; L[i].x = cx + X * c + Z * s; L[i].z = cz - X * s + Z * c; } }
    }
    const e0 = this.fast(); this.on.fill(0); for (let it = 0; it < 7; it++) { this.solve(); this.solids(cars, h); }
    for (let i = 0; i < N; i++) v[i].subVectors(p[i], o[i]).multiplyScalar(1 / h); const e1 = this.fast(), q = e1 > e0 && !cars.length ? Math.sqrt(e0 / e1) : 1; // bones and joints pass movement on, they never make any
    for (let i = 0; i < N; i++) {
      v[i].multiplyScalar(q); if (!this.on[i]) continue; if (v[i].y > 0) v[i].y *= 0.25;
      const foot = i >= AL, f = Math.exp(-h * (foot && T < 0.5 ? 22 : i >= EL && i <= WR ? 9 : 5.5)), l = Math.hypot(v[i].x, v[i].z), g = Math.max(0, l * f - 2.6 * h) / (l || 1); v[i].x *= g; v[i].z *= g;
    }
  }
  pull(a, b, len, k, min) { const p = this.p[a], q = this.p[b]; _a.subVectors(q, p); const d = _a.length() || 1e-6; if (min && d >= len) return; const wa = INVM[a], wb = INVM[b], c = (d - len) / d / (wa + wb) * k; p.addScaledVector(_a, c * wa); q.addScaledVector(_a, -c * wb); }
  solve() {
    const p = this.p; LINKS.forEach(([a, b, k], i) => this.pull(a, b, this.len[i], k)); for (const [a, b, l] of APART) this.pull(a, b, l, 0.6, true); { const r = Math.min(1, this.t / 0.7); for (const [a, b, l] of FOLD) this.pull(a, b, l * r, 0.3, true); }
    for (let i = 0; i < N; i++) KEEP[i].copy(p[i]); this.frame(); _p0.set(0, 0, 0); for (let i = 0; i < N; i++) _p0.addScaledVector(p[i], 1 / INVM[i]); // joints only go the way they go
    _a.addVectors(p[SL], p[SR]).multiplyScalar(0.5); _b.addVectors(p[HL], p[HR]).multiplyScalar(0.5); _c.addVectors(_a, _b).multiplyScalar(0.5).sub(p[S]).negate(); const arch = _c.dot(_pz); if (arch > 0.05) { const e = (arch - 0.05) * 0.4; p[S].addScaledVector(_pz, -e); for (const i of [HL, HR, SL, SR]) p[i].addScaledVector(_pz, e * 0.4); }
    for (const [hp, k, a, sx] of [[HL, KL, AL, 1], [HR, KR, AR, -1]]) {
      _a.subVectors(p[k], p[hp]).normalize(); let e = -_a.dot(_pz) - 0.35; if (e > 0) { p[k].addScaledVector(_pz, e * 0.2); p[hp].addScaledVector(_pz, -e * 0.06); } e = _a.dot(_px) * sx; if (e > 0.6) p[k].addScaledVector(_px, -sx * (e - 0.6) * 0.2); else if (e < -0.25) p[k].addScaledVector(_px, sx * (-0.25 - e) * 0.2); e = _a.dot(_py) - 0.6; if (e > 0) p[k].addScaledVector(_py, -e * 0.2);
      _c.crossVectors(_a, _px).normalize(); _b.subVectors(p[a], p[k]).normalize(); e = _b.dot(_c); if (e > -0.04) { e = (e + 0.04) * 0.22; p[a].addScaledVector(_c, -e); p[k].addScaledVector(_c, e * 0.7); } // a knee bends backward only
    }
    for (const [l, r, gap] of [[KL, KR, 0.1], [AL, AR, 0.06]]) { const e = gap - _a.subVectors(p[l], p[r]).dot(_px); if (e > 0) { p[l].addScaledVector(_px, e * 0.25); p[r].addScaledVector(_px, -e * 0.25); } } // his left leg stays on his left: they do not cross and wind round each other
    _x.subVectors(p[SL], p[SR]).normalize(); for (const [s, e, w, sx] of [[SL, EL, WL, 1], [SR, ER, WR, -1]]) { _a.subVectors(p[e], p[s]).normalize(); const f = _a.dot(_x) * sx; if (f < -0.35) p[e].addScaledVector(_x, sx * (-0.35 - f) * 0.2); _y.addVectors(p[SL], p[SR]).multiplyScalar(0.5).sub(p[S]).normalize(); _z.crossVectors(_x, _y); const b = -_a.dot(_z) - 0.6; if (b > 0) p[e].addScaledVector(_z, b * 0.2); _b.subVectors(p[w], p[e]).normalize(); if (_b.dot(_a) > 0.985) p[w].addScaledVector(_z, 0.006); }
    _a.subVectors(p[H], _b.addVectors(p[SL], p[SR]).multiplyScalar(0.5)).normalize(); _b.sub(p[S]).normalize(); if (_a.dot(_b) < 0.55) p[H].addScaledVector(_b, 0.02); // the neck
    for (let i = 0; i < N; i++) _p0.addScaledVector(p[i], -1 / INVM[i]); _p0.multiplyScalar(1 / MASS); for (let i = 0; i < N; i++) { p[i].add(_p0); this.o[i].addScaledVector(KEEP[i].negate().add(p[i]), 0.85); } // and holding a joint in never moves him along
  }
  solids(cars, h) {
    const p = this.p; for (let i = 0; i < N; i++) if (p[i].y < this.floor[i]) { p[i].y = this.floor[i]; this.on[i] = 1; }
    for (const c of cars) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), up = c.up || 0; for (let i = 0; i < N; i++) {
      const dx = p[i].x - c.x, dz = p[i].z - c.z, X = dx * k - dz * s, Z = dx * s + dz * k, R = RAD[i], sx = 0.88 + R - Math.abs(X), sz = 2.15 + R - Math.abs(Z); if (sx <= 0 || sz <= 0) continue; const over = up + deck(Z) + R - p[i].y; if (over <= 0) continue;
      let ax = 0, az = 0; if (over < 0.5 && over < sx + 0.2 && over < sz + 0.2) { p[i].y += over; } else if (sx < sz) ax = Math.sign(X) * sx; else az = Math.sign(Z) * sz; if (ax || az) { const q = Math.min(1, 0.12 / (Math.abs(ax + az) || 1)); p[i].x += (ax * k + az * s) * q; p[i].z += (-ax * s + az * k) * q; } const m = h * 0.03; this.o[i].x -= s * c.v * m; this.o[i].z -= k * c.v * m;
    } }
  }
  // on to the skeleton. w: how much of it shows; the rest is whatever pose() has just made of him
  apply(rig) {
    const p = this.p, j = rig.j, w = this.w, put = (g, q) => (w >= 1 ? g.quaternion.copy(q) : g.quaternion.slerp(q, w)); this.frame(); _qr.copy(rig.root.quaternion).invert(); _m.makeBasis(_px, _py, _pz); _qp.setFromRotationMatrix(_m);
    _a.addVectors(p[HL], p[HR]).multiplyScalar(0.5).addScaledVector(_py, -0.06); _a.y += this.drop; _a.sub(rig.root.position).applyQuaternion(_qr); if (w >= 1) rig.body.position.copy(_a); else rig.body.position.lerp(_a, w); _q.copy(_qr).multiply(_qp); if (this.flop) { _qt.setFromAxisAngle(UP, Math.PI * w); rig.body.quaternion.premultiply(_qt).multiply(_qt).slerp(_q, w * w * w); } else put(rig.body, _q); // from his back to his front he turns over along the ground, not up through standing
   
    _x.subVectors(p[SL], p[SR]).normalize(); _y.addVectors(p[SL], p[SR]).multiplyScalar(0.5).sub(p[S]); _y.addScaledVector(_x, -_y.dot(_x)).normalize(); _z.crossVectors(_x, _y); _m.makeBasis(_x, _y, _z); _qc.setFromRotationMatrix(_m); _q.copy(_qp).invert().multiply(_qc); _qt.identity().slerp(_q, 0.5); put(j.spine.g, _qt); put(j.chest.g, _qt.invert().multiply(_q));
    _qt.copy(_qc).invert(); _a.addVectors(p[SL], p[SR]).multiplyScalar(0.5).addScaledVector(_y, 0.05); _b.subVectors(p[H], _a).applyQuaternion(_qt).normalize(); put(j.neck.g, _q.setFromUnitVectors(REST_HEAD, _b));
    const limb = (s, e, h, g1, g2, par, lat, arm) => { // the upper bone turns so that the joint in the middle bends its own way
      _a.subVectors(p[e], p[s]).normalize(); _b.subVectors(p[h], p[e]).normalize(); if (arm) _c.crossVectors(_b, _a); else _c.crossVectors(_a, _b); _c.addScaledVector(lat, 0.25); _c.addScaledVector(_a, -_c.dot(_a)); if (_c.lengthSq() < 1e-5) _c.set(_a.y, _a.z, _a.x).addScaledVector(_a, -(_a.x * _a.y + _a.y * _a.z + _a.z * _a.x)); _c.normalize(); const up = _a.negate(), f = V().crossVectors(_c, up);
      _m.makeBasis(_c, up, f); _q.setFromRotationMatrix(_m); _b.applyQuaternion(_qt.copy(_q).invert()); put(g1, _q.premultiply(_qt.copy(par).invert())); put(g2, _q.setFromUnitVectors(DOWN, _b));
    };
    limb(SL, EL, WL, j.shL.g, j.elL.g, _qc, _x, true); limb(SR, ER, WR, j.shR.g, j.elR.g, _qc, _x, true); limb(HL, KL, AL, j.hipL.g, j.knL.g, _qp, _px, false); limb(HR, KR, AR, j.hipR.g, j.knR.g, _qp, _px, false);
  }
  // whatever he still has in his hand goes where the hand goes
  carry(rig, s) { const e = this.p[s === 'L' ? EL : ER], h = this.p[s === 'L' ? WL : WR]; _z.subVectors(h, e).normalize(); _x.set(_z.z, 0, -_z.x); if (_x.lengthSq() < 1e-4) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(_z, _x); _m.makeBasis(_x, _y, _z); _q.setFromRotationMatrix(_m); _qt.copy(_qc).invert(); rig.root.updateMatrixWorld(true); _a.copy(h).addScaledVector(_y, 0.05); _a.y = Math.max(_a.y, this.floor[s === 'L' ? WL : WR] + 0.03); rig.j.chest.g.worldToLocal(_a); const w = this.w; if (w >= 1) { rig.holder.position.copy(_a); rig.holder.quaternion.copy(_qt.multiply(_q)); } else { rig.holder.position.lerp(_a, w); rig.holder.quaternion.slerp(_qt.multiply(_q), w); } }
}
