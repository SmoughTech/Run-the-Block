// What a crash does to a car you can see. The server only says where it was hit and how hard; every client bends the
// same metal the same way, so everyone sees the same wreck, however late they arrive.
import * as THREE from 'three';
import { clamp } from '../shared/config.js';
import { F0, MID, shapeOf } from '../shared/carshape.js';
import { LID } from './bodies.js';
import { bendWheels } from '../shared/car.js';
import { particle, puff, V, rand } from './fx.js';
import { scene, glowTex, lit } from './world.js';
import * as snd from './audio.js';
import { dent } from './husk.js';
function bend(mesh, d, M) { if (!mesh.userData.own) { mesh.userData.rest = mesh.geometry.attributes.position.array; mesh.geometry = mesh.geometry.clone(); mesh.userData.own = true; } dent(mesh.geometry, mesh.userData.rest, mesh.userData.at || { x: 0, y: 0, z: 0 }, d, M.name === 'car' ? null : M); }
// ---- parts on the road -----------------------------------------------------
const junk = [];
function drop(L, m, kick, quiet) { // it comes off, tumbles and lies there for a while
  m.userData.gone = true; if (quiet) { m.removeFromParent(); return; } scene.attach(m); const s = Math.sin(L.yaw), k = Math.cos(L.yaw), o = m.userData.throw || [0, 1, 0], v = V(s * L.v * 0.6 + (o[0] * k + o[2] * s) * kick + rand(-1, 1), o[1] * kick * 0.8 + rand(1, 2.4), k * L.v * 0.6 + (-o[0] * s + o[2] * k) * kick + rand(-1, 1));
  junk.push({ m, v, w: V(rand(-6, 6), rand(-4, 4), rand(-6, 6)), t: 0, rest: false }); if (junk.length > 40) { const j = junk.shift(); j.m.removeFromParent(); if (j.m.userData.own) j.m.geometry.dispose(); }
}
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = V();
export function updateJunk(dt) {
  for (let i = junk.length - 1; i >= 0; i--) {
    const j = junk[i], m = j.m; j.t += dt; if (j.t > 40) { m.removeFromParent(); if (m.userData.own) m.geometry.dispose(); junk.splice(i, 1); continue; } if (j.rest) { if (j.flat < 1) { j.flat += dt * 5; m.quaternion.slerp(j.to, Math.min(1, dt * 12)); } continue; }
    j.v.y -= 13 * dt; m.position.addScaledVector(j.v, dt); m.quaternion.premultiply(_q.setFromEuler(_e.set(j.w.x * dt, j.w.y * dt, j.w.z * dt))); if (m.position.y > 0.14) continue; m.position.y = 0.14; const hard = -j.v.y; if (hard > 2) snd.play('thunk', m.position, Math.min(1, hard / 6)); j.v.y = hard > 1.4 ? hard * 0.32 : 0; j.v.x *= 0.62; j.v.z *= 0.62; j.w.multiplyScalar(0.55);
    if (!j.v.y && Math.hypot(j.v.x, j.v.z) < 0.7) { j.rest = true; j.flat = 0; _e.setFromQuaternion(m.quaternion, 'YXZ'); const y = _e.y; j.to = new THREE.Quaternion().setFromEuler(_e.set(m.userData.lie?.[0] || 0, y, m.userData.lie?.[1] || 0, 'YXZ')); m.position.y = 0.12; }
  }
  for (let i = marks.length - 1; i >= 0; i--) { const s = marks[i]; s.t -= dt; s.m.material.opacity = Math.min(0.8, s.t * 0.05); if (s.t <= 0) { scene.remove(s.m); s.m.material.dispose(); marks.splice(i, 1); } }
  if (blast.t > 0) { blast.t -= dt; const k = 1 - blast.t / 0.45; blast.m.scale.setScalar(4 + 7 * k ** 0.5); blast.m.material.opacity = (1 - k) ** 1.4; blast.l.intensity = 420 * (1 - k) ** 2; if (blast.t <= 0) blast.m.visible = false; }
}
// ---- damage adds up: loose first, then gone --------------------------------
export function shatter(L, k, quiet) { // k: which pane, in the order carshape.js uses
  const m = L.panes[k]; if (!m || m.userData.gone) return; m.userData.gone = true; m.removeFromParent(); if (quiet) return; const s = Math.sin(L.yaw), c = Math.cos(L.yaw), M = shapeOf(L), up = M.BELT - 0.96, lx = k < 2 ? 0 : k < 4 ? M.XB : -M.XB, lz = k === 0 ? (M.F0 + M.F1) / 2 : k === 1 ? (M.B0 + M.B1) / 2 : k % 2 ? (M.MID + M.B1) / 2 : (M.MID + M.F1) / 2, x = L.x + lx * c + lz * s, z = L.z - lx * s + lz * c;
  for (let i = 0; i < 26; i++) { const a = rand(-0.5, 0.5), b = k < 2 ? rand(-0.6, 0.6) : 0; particle(_p.set(x + b * c + (k < 2 ? 0 : a * s), up + rand(0.95, 1.4), z - b * s + (k < 2 ? 0 : a * c)), s * L.v * 0.5 + rand(-1.6, 1.6), rand(0, 2), c * L.v * 0.5 + rand(-1.6, 1.6), rand(0.015, 0.04), 0xb9d8dc, rand(5, 9)); } snd.play('glass', { x, z });
}
function harm(L, name, n, loose, off, quiet) { const m = L.parts[name]; if (!m || m.userData.gone) return; const u = m.userData; u.harm = (u.harm || 0) + n; if (u.harm > off) drop(L, m, 2 + n * 2, quiet); else if (u.harm > loose) u.loose = true; }
export function crash(L, d, quiet = false) {
  const [u, v0, nu, nv, hard] = d, M = shapeOf(L), v = v0 * 2.15 / M.hl; for (const m of [L.body, ...Object.values(L.parts)]) if (!m.userData.gone) bend(m, d, M); const n = Math.max(0, hard - 3) / 10, end = Math.abs(nv) > Math.abs(nu), S = u > 0 ? 'L' : 'R';
  if (end && nv < 0) { harm(L, 'bumperF', n, 0.4, 1.1, quiet); harm(L, 'hood', n, 0.8, 2.4, quiet); if (hard > 9) L.dark[u < -0.25 ? 'R' : u > 0.25 ? 'L' : hard > 13 ? 'both' : S] = true; if (hard > 13) shatter(L, 0, quiet); }
  else if (end) { harm(L, 'bumperB', n, 0.4, 1.1, quiet); harm(L, 'trunk', n, 0.6, 2.2, quiet); if (hard > 13) shatter(L, 1, quiet); }
  else { const f = v > MID; if (v > 1 && v < 2.2) { harm(L, 'bumperF', n * 0.7, 0.4, 1.1, quiet); if (hard > 9) L.dark[S] = true; } if (v < -1.4) harm(L, 'bumperB', n * 0.7, 0.4, 1.1, quiet); harm(L, 'door' + S + (f ? 'F' : 'B'), v < F0 + 0.4 && v > -1.7 ? n : n * 0.3, 0.55, 1.6, quiet); if (hard > 7) shatter(L, (S === 'L' ? 2 : 4) + (f ? 0 : 1), quiet); if (hard > 13) shatter(L, (S === 'L' ? 2 : 4) + (f ? 1 : 0), quiet); }
  const lean = L.wheels.map((w) => w[2]); bendWheels(lean, u, v0, hard, L.mod); lean.forEach((k, i) => { L.wheels[i][2] = k; });
}
// loose things flap about. acc: speeding up; turn: which way it is swinging
export function flap(L, dt, acc, turn) {
  const h = Math.min(dt, 0.033), sp = Math.abs(L.v); for (const [name, m] of Object.entries(L.parts)) {
    const u = m.userData; const lid = name === 'trunk' && !L.dead; if (u.gone || (!u.loose && !(lid && (L.open || u.a > 0.004)))) continue; u.a ??= 0; u.av ??= 0; const jolt = Math.sin(L.spin * 1.7 + m.id) * Math.min(1, sp / 8); let to, max = 1.1;
    if (name === 'hood') { to = 0.16 + clamp(L.v, 0, 25) * 0.012 + jolt * 0.05; max = 1; } else if (lid && (L.open || !u.loose)) { max = Math.abs(LID[L.mod]) + 0.05; to = L.open ? max - 0.05 : -0.3; } else if (name === 'trunk') { to = 0.45 + jolt * 0.12 + acc * 0.012; } else if (name[0] === 'd') { const s = name[4] === 'L' ? 1 : -1; to = 0.42 - clamp(L.v, -5, 20) * 0.014 + turn * s * -0.16 - acc * 0.02 + jolt * 0.05; } else { to = 0.16 + jolt * 0.03; max = 0.3; }
    u.av += ((clamp(to, u.loose ? 0.03 : -0.3, max) - u.a) * 60 - u.av * 5) * h; u.a = clamp(u.a + u.av * h, 0, max + 0.1); if (name === 'hood') m.rotation.x = -u.a; else if (name === 'trunk') m.rotation.x = u.a * Math.sign(LID[L.mod]); else if (name[0] === 'd') m.rotation.y = name[4] === 'L' ? -u.a : u.a; else { m.rotation.z = u.a * (m.id % 2 ? 1 : -1); m.position.y = u.at.y - u.a * 0.5; }
    if (name[0] === 'b' && sp > 6 && Math.random() < dt * 14) { const s = Math.sin(L.yaw), k = Math.cos(L.yaw), z = u.at.z; particle(_p.set(L.x + s * z, 0.12, L.z + k * z), -s * 2 + rand(-1, 1), rand(1, 3), -k * 2 + rand(-1, 1), 0.02, 0xffc860, 0.4); }
  }
}
// ---- fire and the end ------------------------------------------------------
const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8a20, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), coreMat = flameMat.clone(); flameMat.color.setRGB(3.2, 0.9, 0.12); coreMat.color.setRGB(5, 3, 0.8);
const flameGeo = new THREE.ConeGeometry(0.3, 1, 7, 1, true).translate(0, 0.5, 0);
export function burn(L, dt, on) {
  if (!on) { if (L.flames) L.flames.visible = false; return; } if (!L.flames) { L.flames = new THREE.Group(); for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(flameGeo, i % 3 ? flameMat : coreMat); m.position.set(rand(-0.6, 0.6), 0.82, i < 7 ? rand(1, 1.8) : rand(0.2, 0.7)); m.userData.p = rand(0, 6); L.flames.add(m); } const g = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xff7a20, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); g.position.set(0, 0.13, 1.2); L.flames.add(g); const M = shapeOf(L); L.flames.position.set(0, M.hood[1] - 0.97, (M.hl - 2.15) * 0.85); L.g.add(L.flames); }
  L.flames.visible = true; L.burnT = (L.burnT || 0) + dt; const grow = Math.min(1, 0.35 + L.burnT * 0.2); L.flames.children.forEach((m, i) => { if (i === 9) { m.material.opacity = 0.4 + Math.random() * 0.15; return; } const f = 0.7 + 0.3 * Math.sin(L.burnT * (11 + i) + m.userData.p) + rand(-0.12, 0.12); m.scale.set(grow * (0.7 + f * 0.4), grow * (0.5 + f * (i % 3 ? 1.1 : 0.7)), grow * (0.7 + f * 0.4)); m.rotation.z = Math.sin(L.burnT * 7 + i) * 0.12; });
}
const blast = { t: 0, m: new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })), l: new THREE.PointLight(0xff9040, 0, 45, 1.5) }, marks = []; blast.m.material.color.setRGB(7, 3.4, 0.9); blast.m.visible = false; scene.add(blast.m, blast.l);
export const charred = lit(new THREE.MeshLambertMaterial(), { key: 'char', vpars: 'varying vec3 vCP;', vert: 'vCP = position;', fpars: 'varying vec3 vCP;', color: 'float ck = vnoise(vCP.xz * 1.9 + vCP.y * 1.3 + 3.0), cs = vnoise(vCP.zy * 9.0 + vCP.x * 6.0), cf = vnoise(vCP.xz * 31.0 + vCP.y * 27.0); diffuseColor.rgb = mix(vec3(0.036, 0.033, 0.031), vec3(0.105, 0.052, 0.03), smoothstep(0.4, 0.85, ck * 0.7 + cs * 0.3)) * (0.75 + 0.5 * cf); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.143, 0.135), 0.6 * smoothstep(0.55, 0.8, cs * 0.4 + ck * 0.2 + 0.4 * cf));' });
export function explode(L, quiet = false) {
  for (let k = 0; k < 6; k++) shatter(L, k, true); for (const [n, m] of Object.entries(L.parts)) if (!m.userData.gone && (n !== 'doorRB' && n !== 'trunk')) drop(L, m, rand(5, 9), quiet); L.dark.both = true; for (const m of [L.body, ...Object.values(L.parts)]) m.material = charred; for (const w of L.rubber) w.rim.material = w.tire.material = charred; L.dead = true; burn(L, 0, false); if (quiet) return;
  L.hopV = 5.2; const p = _p.set(L.x, 1.2, L.z).clone(); blast.t = 0.45; blast.m.position.set(p.x, 3.4, p.z); blast.l.position.set(p.x, 3, p.z); blast.m.visible = true;
  for (let i = 0; i < 16; i++) puff(V(p.x + rand(-1.4, 1.4), rand(0.6, 3), p.z + rand(-1.4, 1.4)), i < 7 ? 0xff8a30 : i < 11 ? 0x4a3a30 : 0x18181a, rand(1.6, 3), i < 7 ? rand(0.4, 0.8) : rand(1.6, 2.8), i < 7 ? 0.9 : 0.7);
  for (let i = 0; i < 46; i++) { const a = rand(0, 6.28), s = rand(3, 13); particle(p, Math.sin(a) * s, rand(3, 11), Math.cos(a) * s, rand(0.03, 0.12), i % 3 ? 0x1c1c1e : i % 2 ? 0x8b8f96 : 0xff9a40, rand(3, 8)); } snd.play('boom', p);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 7.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: 0x000000, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); m.position.set(p.x, 0.085, p.z); scene.add(m); marks.push({ m, t: 60 });
}
