// Street things a car can hit: bins, news boxes, post boxes, meters, hydrants and rubbish. The server says which one was hit and how; here it comes apart and tumbles.
import * as THREE from 'three';
import * as C from '../shared/city.js';
import { scene, vcMat, scatter } from './world.js';
import { merge } from './geo.js';
import { particle, V, rand } from './fx.js';
import { play } from './audio.js';
const KIND = {}, spots = new Map(), flying = [], was = new WeakMap(), jets = [], NONE = new THREE.Matrix4().makeScale(0, 0, 0), UP = V(0, 1, 0);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = V(), _a = V();
// one piece that comes off whole, turned about its own middle
export function part(list, o = {}) { const g = merge(list); g.computeBoundingBox(); const at = g.boundingBox.getCenter(V()), h = g.boundingBox.getSize(V()).multiplyScalar(0.5); g.translate(-at.x, -at.y, -at.z); return { g, at, h, go: 1, bounce: 0.3, ...o }; }
// everything of one kind, standing where it belongs
export function stand(kind, parts, shadow = true) {
  KIND[kind] = parts; const L = C.loose.filter((p) => p.kind === kind).map((p) => Object.assign([p.x, 0.06, p.z, 1, 1, 1, p.yaw], { p })); if (L.length) scatter(merge(parts.map((q) => q.g.clone().translate(q.at.x, q.at.y, q.at.z))), vcMat, L, shadow); for (const v of L) spots.set(v.p.i, v);
}
function show(p, on) { const v = spots.get(p.i); if (!v || p.hid === !on) return; p.hid = !on; v.im.getMatrixAt(v.k, _m); if (!on) { v.was = _m.clone(); v.im.setMatrixAt(v.k, NONE); } else v.im.setMatrixAt(v.k, v.was); v.im.instanceMatrix.needsUpdate = true; }
const NOISE = { bin: 'bin', news: 'news', post: 'post', meter: 'pole', hydrant: 'pole', bags: 'bags' }, loud = (sp) => Math.min(1, 0.3 + sp / 18); let rang = 0;
const drop = (k) => { flying[k].m.removeFromParent(); flying.splice(k, 1); };
// a car at speed (vx, vz) has caught j; off is how far to the car's side it was, from -1 to 1
function kick(j, vx, vz, sx, sz, off) {
  const sp = Math.hypot(vx, vz), f = j.q.go * rand(0.7, 1.05), s = off * sp * rand(0.12, 0.3) + rand(-0.6, 0.6); j.v.set(vx * f + sx * s, rand(0.6, 1.4) + Math.min(5, sp * rand(0.1, 0.24)) * j.q.go, vz * f + sz * s); j.w.set(vz * f, rand(-3, 3), -vx * f).multiplyScalar(0.55).add(_v.set(rand(-2, 2), 0, rand(-2, 2))); j.rest = false; j.cool = 0.45;
}
function burst(p, vx, vz) { const bag = p.kind === 'bags', n = bag ? 16 : p.kind === 'bin' ? 12 : p.kind === 'news' ? 14 : 4, L = bag ? [0xc9c4b2, 0x8a6a45, 0x2a2b2f, 0x6d6a30] : p.kind === 'bin' ? [0xd8d2c0, 0xb93a2a, 0x8a8f95] : p.kind === 'news' ? [0xd6d2c4, 0xe4e1d6, 0xbfb9a8] : [0x8b8f95]; for (let i = 0; i < n; i++) particle(_v.set(p.x + rand(-0.3, 0.3), rand(0.3, 1), p.z + rand(-0.3, 0.3)), vx * rand(0.3, 0.9) + rand(-1.5, 1.5), rand(1, 3.6), vz * rand(0.3, 0.9) + rand(-1.5, 1.5), rand(0.03, 0.09), L[i % L.length], rand(4, 9)); }
function fling(p, vx, vz, off) {
  show(p, false); const v = spots.get(p.i), l = Math.hypot(vx, vz) || 1, s = Math.sin(p.yaw), c = Math.cos(p.yaw); if (!v) return;
  for (const q of KIND[p.kind]) { const m = new THREE.Mesh(q.g, vcMat); m.castShadow = m.receiveShadow = true; m.position.set(p.x + q.at.x * c + q.at.z * s, 0.06 + q.at.y, p.z - q.at.x * s + q.at.z * c); m.quaternion.setFromAxisAngle(UP, p.yaw); scene.add(m); const j = { p, q, m, v: V(), w: V(), rest: false, cool: 0 }; kick(j, vx, vz, vz / l, -vx / l, off); flying.push(j); } while (flying.length > 90) drop(0);
  play(NOISE[p.kind], { x: p.x, y: 0.7, z: p.z }, loud(Math.hypot(vx, vz))); burst(p, vx, vz); if (p.kind === 'hydrant') play('spray', { x: p.x, y: 0.4, z: p.z }); if (p.kind === 'hydrant') jets.push({ x: p.x, z: p.z, t: 14 });
}
// ---- what the server says
export function looseHit(i, vx, vz, off, cam) { const p = C.loose[i]; if (!p) return; const seen = p.guess; p.guess = 0; C.knock(p, true); if (seen) return; if (Math.hypot(p.x - cam.x, p.z - cam.z) < 160) fling(p, vx, vz, off); else show(p, false); }
export function looseBack(i) { const p = C.loose[i]; if (!p) return; p.guess = 0; C.knock(p, false); show(p, true); for (let k = flying.length - 1; k >= 0; k--) if (flying[k].p === p) drop(k); }
export function looseAll(L) { const S = new Set(L); for (const p of C.loose) if (S.has(p.i)) { p.guess = 0; C.knock(p, true); show(p, false); } else if (p.off || p.hid) looseBack(p.i); }
// how far its lowest corner is below its middle, the way it is turned now
const reach = (j) => { const e = _m.makeRotationFromQuaternion(j.m.quaternion).elements, h = j.q.h; return j.q.round ? j.q.h.y * 0.92 : Math.abs(e[1]) * h.x + Math.abs(e[5]) * h.y + Math.abs(e[9]) * h.z; };
// own: the car you drive. What it hits goes at once, without waiting for the server. Returns how many that was
export function updateLoose(dt, own) {
  let hits = 0; if (dt <= 0) return 0; const now = performance.now();
  if (own && Math.hypot(own.vx, own.vz) > C.TIP) for (const p of C.looseNear(own.x, own.z)) if (!p.off && C.touches(own, p)) { const s = Math.sin(own.yaw), c = Math.cos(own.yaw); C.knock(p, true); p.guess = now; fling(p, own.vx, own.vz, ((p.x - own.x) * c - (p.z - own.z) * s) / own.hw); hits++; }
  if (own || flying.length) for (const p of own ? C.looseNear(own.x, own.z) : []) if (p.guess && now - p.guess > 2500) looseBack(p.i); // the server never agreed
  const cars = flying.length ? C.movers.map((m) => { let o = was.get(m); if (!o) was.set(m, o = { x: m.x, z: m.z, vx: 0, vz: 0 }); const k = Math.min(1, dt * 14), jump = Math.hypot(m.x - o.x, m.z - o.z) > 3; if (!jump) { o.vx += ((m.x - o.x) / dt - o.vx) * k; o.vz += ((m.z - o.z) / dt - o.vz) * k; } o.x = m.x; o.z = m.z; return { m, vx: o.vx, vz: o.vz, sp: Math.hypot(o.vx, o.vz) }; }) : [];
  for (const j of flying) {
    const o = j.m.position; j.cool -= dt; if (j.cool <= 0 && o.y < 1.3) for (const { m, vx, vz, sp } of cars) { const dx = o.x - m.x, dz = o.z - m.z; if (sp < 1 || dx * dx + dz * dz > 9) continue; const s = Math.sin(m.yaw), c = Math.cos(m.yaw), u = dx * c - dz * s, v = dx * s + dz * c; if (Math.abs(u) < m.hw + 0.15 && Math.abs(v) < m.hl + 0.15) { if (j.rest) play(NOISE[j.p.kind], { x: o.x, y: 0.5, z: o.z }, 0.6 * loud(sp)); kick(j, vx, vz, c, -s, u / m.hw); break; } }
    if (j.rest) continue; j.v.y -= 13 * dt; o.addScaledVector(j.v, dt); const wl = j.w.length(); if (wl > 0.01) j.m.quaternion.premultiply(_q.setFromAxisAngle(_v.copy(j.w).divideScalar(wl), wl * dt));
    const r = reach(j), floor = C.paved(o.x, o.z) + r, sp = Math.hypot(j.v.x, j.v.z);
    if (sp > 0.4) { _a.set(o.x, Math.max(0, o.y - r), o.z); C.collide(_a, 0.22, true); const dx = _a.x - o.x, dz = _a.z - o.z, l = Math.hypot(dx, dz); if (l > 1e-4) { const nx = dx / l, nz = dz / l, n = j.v.x * nx + j.v.z * nz; o.x = _a.x; o.z = _a.z; if (n < 0) { j.v.x -= nx * n * 1.35; j.v.z -= nz * n * 1.35; } } }
    if (o.y > floor + 0.01) continue; const hard = -j.v.y; o.y = floor; if (hard > 1.6 && j.p.kind !== 'bags' && now - rang > 70) { rang = now; play('strewn', { x: o.x, y: 0.2, z: o.z }, Math.min(1, hard / 6)); } j.v.y = hard > 1.2 ? hard * j.q.bounce : 0; const k = sp ? Math.max(0, sp - (j.q.drag || 6.5) * dt - Math.max(0, hard - 1.2) * 0.22) / sp : 0; j.v.x *= k; j.v.z *= k; j.w.lerp(_v.set(j.v.z / r, j.w.y * 0.9, -j.v.x / r), Math.min(1, dt * 9)); // what slides along the ground starts to roll
    if (j.v.y || sp > 0.9) continue; // slow: it topples onto the nearest side, and lies there
    let best = null, d = -2; for (const [x, y, z] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) { _v.set(x, y, z).applyQuaternion(j.m.quaternion); const t = Math.abs(_v.y) * (j.q.round ? 1 : [j.q.h.y * j.q.h.z, j.q.h.x * j.q.h.z, j.q.h.x * j.q.h.y][x ? 0 : y ? 1 : 2] ** 0.35 * (y && j.q.h.y > j.q.h.x * 1.1 ? 0 : 1)); /* tall things end up on their sides */ if (t > d) { d = t; best = _v.clone().multiplyScalar(Math.sign(_v.y) || 1); } }
    const turn = Math.acos(Math.min(1, best.y)); j.w.multiplyScalar(Math.exp(-6 * dt)); if (turn > 0.01) j.m.quaternion.premultiply(_q.setFromUnitVectors(best, UP).slerp(_id, Math.exp(-7 * dt))); o.y = C.paved(o.x, o.z) + reach(j); if (turn <= 0.012 && sp < 0.05) { j.rest = true; j.v.set(0, 0, 0); }
  }
  for (let i = jets.length - 1; i >= 0; i--) { const q = jets[i]; if ((q.t -= dt) <= 0) { jets.splice(i, 1); continue; } const k = Math.min(1, q.t / 4); q.n = (q.n || 0) + dt * 70; for (; q.n > 1; q.n--) particle(_v.set(q.x, 0.15, q.z), rand(-0.9, 0.9), rand(5.5, 8.5) * k, rand(-0.9, 0.9), rand(0.03, 0.06), 0xc4dbe6, 1.3); } // the main under a hydrant, until the pressure is gone
  return hits;
}
const _id = new THREE.Quaternion();
