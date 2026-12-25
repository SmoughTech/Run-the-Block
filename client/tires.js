// Wheels: a tire with grooves and tread blocks round a spoked alloy, or a plain steel wheel on police cars, with a brake
// disc behind it. Each can go flat, shred down to the rim, or come off and roll away. The server says which.
import * as THREE from 'three';
import { clamp } from '../shared/config.js';
import { collide } from '../shared/city.js';
import { WHEELS, shapeOf } from '../shared/carshape.js';
import { wellsOf, wheelScale } from './bodies.js';
import { R, HW, RIM_R, RUBBER, SAG, FINE, hubGeo, tireGeo, rimGeo, wellGeo, openWells } from './wheelgeo.js';
import { scene, vcMat } from './world.js';
import { cyl, merge } from './geo.js';
import { particle, puff, spark, V, rand } from './fx.js';
import * as snd from './audio.js';
export { SAG };
export function parkedWheels(police, near) { // all four, for the parked cars; plain drums from far away
  const one = near ? merge([tireGeo(false), rimGeo(police, false), hubGeo]) : merge([cyl(R, R, 0.21, 0, 0, 0, 0x131315, 0, 0, Math.PI / 2, 10), cyl(0.2, 0.2, 0.225, 0, 0, 0, police ? 0x3a3c40 : 0x8d9096, 0, 0, Math.PI / 2, 8)]); const L = WHEELS.map(([x, z], i) => { const g = one.clone(); if (i % 2) g.rotateY(Math.PI); return g.translate(x, R, z); }); if (near) L.push(wellGeo); return merge(L);
}
// ---- on a car --------------------------------------------------------------
const wellBy = {};
export function mountWheels(L, police) {
  const M = shapeOf(L), k = (L.wk = wheelScale(L.mod)), own = L.mod !== 'car' && (wellBy[L.mod] ||= wellsOf(L.mod));
  L.wheels = []; L.rubber = []; L.ty = null; L.pol = !!police; L.rimK = police ? 'pol' : L.mod === 'jeep' || L.mod === 'lorry' || L.mod === 'track' ? 'army' : 'reg'; { const m = new THREE.Mesh(own || openWells, vcMat); m.receiveShadow = true; L.tilt.add(m); } M.WHEELS.forEach(([x, z], i) => {
    const s = new THREE.Group(), side = new THREE.Group(), w = new THREE.Group(), hub = new THREE.Mesh(hubGeo, vcMat), rim = new THREE.Mesh(FINE[L.rimK], vcMat), tire = new THREE.Mesh(FINE.tire, vcMat); s.position.set(x, R * k, z); s.scale.setScalar(k); if (L.mod === 'track' && i > 1) s.visible = false; /* its tracks are part of the body */
    if (i % 2) side.rotation.y = Math.PI; for (const m of [hub, rim, tire]) m.castShadow = m.receiveShadow = true; w.add(rim, tire); side.add(hub); s.add(side, w); if (i % 2) rim.rotation.y = tire.rotation.y = Math.PI; L.in.add(s); L.wheels.push([s, w, 0]); L.rubber.push({ rim, tire, x, z, side: i % 2 ? -1 : 1, turn: rand(0, 6), t: 0 });
  });
}
const own = (m) => { if (!m.userData.own) { m.geometry = FINE.tire.clone(); m.userData.own = true; } }, _p = V(), _v = V();
export const freeWheels = (L) => { for (const w of L.rubber) if (w.tire.userData.own && !w.away) w.tire.geometry.dispose(); };
const where = (L, w, y, o = _p) => { const s = Math.sin(L.yaw), k = Math.cos(L.yaw); return o.set(L.x + w.x * k + w.z * s, y, L.z - w.x * s + w.z * k); };
function change(L, i, to, quiet) {
  const w = L.rubber[i], was = L.ty ? L.ty[i] : 0, p = where(L, w, 0.2).clone(), s = Math.sin(L.yaw), k = Math.cos(L.yaw);
  if (to === 1) { w.tire.removeFromParent(); L.wheels[i][0].add(w.tire); own(w.tire); w.k = 0; if (!quiet) { snd.play('blowout', p); for (let n = 0; n < 3; n++) puff(p.clone(), 0xa8a8a4, 0.5, 0.6, 0.4); } }
  if (to === 2) w.tire.removeFromParent(); if (to === 3) { if (quiet) { w.rim.removeFromParent(); w.tire.removeFromParent(); } else { launch(L, w, i, was < 2, p, s, k); w.away = was < 2; } }
  if (!quiet && to < 3) for (let n = 0; n < (to === 2 ? 22 : 7); n++) particle(p, s * L.v * 0.5 + rand(-3, 3), rand(0.5, 4), k * L.v * 0.5 + rand(-3, 3), rand(0.03, 0.07), RUBBER[n % 3], rand(8, 14), false, [rand(1, 3.4), 0.35, 1]); if (to === 2 && !quiet) snd.play('flap', p, 1.4);
}
// a sound wheel where a bad one was. One that came off is still lying about somewhere, so this is another
export function newWheel(L, i) {
  const w = L.rubber[i], a = L.wheels[i][1]; if (!w.away) { w.rim.removeFromParent(); w.tire.removeFromParent(); if (w.tire.userData.own) w.tire.geometry.dispose(); }
  w.rim = new THREE.Mesh(FINE[L.rimK], vcMat); w.tire = new THREE.Mesh(FINE.tire, vcMat); for (const m of [w.rim, w.tire]) { m.castShadow = m.receiveShadow = true; m.rotation.y = i % 2 ? Math.PI : 0; a.add(m); } w.away = false; w.k = 0; w.up = undefined; L.wheels[i][2] = 0; if (L.ty) L.ty[i] = 0;
}
const REST = FINE.tire.attributes.position.array, NORM = FINE.tire.attributes.normal.array;
function squash(m, turn, sag, flip) { // where a flat meets the road it lies flat and spreads sideways
  const p = m.geometry.attributes.position, n = m.geometry.attributes.normal, P = p.array, N = n.array, s = Math.sin(turn), c = Math.cos(turn), floor = sag - R;
  for (let i = 0; i < P.length; i += 3) { const y0 = REST[i + 1], z0 = REST[i + 2]; let x = REST[i], y = y0 * c - z0 * s; const z = y0 * s + z0 * c, low = clamp(1 - (y - floor) / 0.13, 0, 1.4); x *= 1 + low * sag * 5.5 * Math.min(1, (Math.hypot(y0, z0) - 0.2) * 12); if (y < floor) y = floor + (floor - y) * 0.06; P[i] = x; P[i + 1] = y; P[i + 2] = z; const a = NORM[i + 1], b = NORM[i + 2]; N[i] = NORM[i]; N[i + 1] = a * c - b * s; N[i + 2] = a * s + b * c; } p.needsUpdate = n.needsUpdate = true; m.rotation.y = flip ? Math.PI : 0;
}
// every frame for every car that has been moved. ty: what the server says; d: how far off it is
export function runWheels(L, dt, ty, d) {
  if (ty) { const quiet = !L.ty || d > 110; if (!L.ty || ty.some((k, i) => k !== L.ty[i])) { ty.forEach((k, i) => { const was = L.ty ? L.ty[i] : 0; if (k > was) change(L, i, k, quiet); else if (k < was && !L.dead) newWheel(L, i); }); L.ty = [...ty]; } }
  const T = L.ty || [0, 0, 0, 0], up = Math.abs(L.ro) < 0.5, sp = Math.abs(L.v), go = L.v / (R * L.wk) * dt, drop = [0, 0, 0, 0];
  L.wheels.forEach(([s, w, bent], i) => {
    const q = L.rubber[i], k = T[i], held = L.hand && i > 1; s.rotation.y = i < 2 ? L.st : 0; s.rotation.z = (i % 2 ? -1 : 1) * bent * (1 + 0.35 * Math.sin(L.spin)); /* a bent one wobbles */ if (!held) { q.turn += k === 2 ? go * R / RIM_R : go; w.rotation.x = q.turn; }
    q.k = k === 1 ? Math.min(1, (q.k || 0) + dt * 3) : 1; const sag = SAG[k] * (up ? 1 : 0) * q.k; drop[i] = sag; s.position.y = R * L.wk - (k === 3 ? 0.16 * (up ? 1 : 0) : sag);
    if (k === 1 && d < 70 && (sp > 0.05 || q.k < 1 || q.up !== up)) { q.up = up; squash(q.tire, q.turn * (i % 2 ? -1 : 1), sag, i % 2); } if (!k || !up || d > 60 || sp < 1.5) return;
    q.t -= dt * (k === 1 ? sp / 2.1 : Math.min(15, 5 + sp)); const beat = q.t <= 0; if (beat) q.t += 1; if (q.t < -1) q.t = 0;
    if (k === 1) { if (beat) { snd.play('flap', where(L, q, 0.1), Math.min(1, 0.25 + sp / 18)); if (sp > 8) particle(where(L, q, 0.08), rand(-1, 1), rand(1, 3), rand(-1, 1), rand(0.015, 0.035), RUBBER[0], 6); } return; }
    if (beat && d < 45) snd.play('scrape', where(L, q, 0.1), Math.min(1, sp / 11)); if (Math.random() < dt * Math.min(70, sp * 7)) { const a = Math.sin(L.yaw) * Math.sign(L.v), b = Math.cos(L.yaw) * Math.sign(L.v); for (let n = 0; n < 2; n++) spark(where(L, q, 0.1), -a * sp * 0.3 + rand(-2, 2), rand(0.6, 3.4), -b * sp * 0.3 + rand(-2, 2)); }
  });
  L.sagDip = ((drop[0] + drop[1]) - (drop[2] + drop[3])) / 2 / 2.58; L.sagRoll = ((drop[0] + drop[2]) - (drop[1] + drop[3])) / 2 / 1.53; L.sag = (drop[0] + drop[1] + drop[2] + drop[3]) / 4;
}
// ---- off it ----------------------------------------------------------------
const loose = [], _w = { x: 0, y: 0, z: 0 };
function launch(L, w, i, tire, p, s, k) {
  const g = new THREE.Group(); w.rim.removeFromParent(); w.tire.removeFromParent(); w.rim.rotation.set(0, 0, 0); g.add(w.rim); if (tire) { w.tire.rotation.set(0, 0, 0); w.tire.position.set(0, 0, 0); g.add(w.tire); } g.rotation.order = 'YZX'; g.scale.setScalar(L.wk); scene.add(g); const kick = L.dead ? rand(4, 8) : rand(1.5, 3.5), run = L.v * 0.95, vx = s * run + w.side * k * kick, vz = k * run - w.side * s * kick;
  loose.push({ g, own: tire && w.tire.userData.own ? w.tire : null, r: (tire ? R : RIM_R) * L.wk, x: p.x, y: 0.5, z: p.z, vx, vy: L.dead ? rand(6, 10) : rand(2, 4.5), vz, yaw: Math.atan2(vx, vz), lean: rand(-0.2, 0.2), lv: rand(-0.6, 0.6), turn: 0, face: i % 2 ? Math.PI : 0, t: 0 });
  if (loose.length > 16) gone(0); for (let n = 0; n < 10; n++) spark(p, rand(-4, 4), rand(1, 5), rand(-4, 4)); snd.play('thunk', p, 1);
}
function gone(i) { const o = loose.splice(i, 1)[0]; scene.remove(o.g); if (o.own) o.own.geometry.dispose(); }
export function updateWheels(dt) { // it rolls, bounces off things, wobbles as it slows and falls over
  const h = Math.min(dt, 0.033); for (let i = loose.length - 1; i >= 0; i--) {
    const o = loose[i]; o.t += dt; if (o.t > 60) { gone(i); continue; } if (o.rest) continue; o.vy -= 13 * h; o.x += o.vx * h; o.y += o.vy * h; o.z += o.vz * h;
    _w.x = o.x; _w.y = Math.max(0, o.y - o.r); _w.z = o.z; if (collide(_w, 0.3)) { const dx = _w.x - o.x, dz = _w.z - o.z, l = Math.hypot(dx, dz); if (l > 1e-5) { const nx = dx / l, nz = dz / l, into = o.vx * nx + o.vz * nz; if (into < 0) { o.vx -= nx * into * 1.45; o.vz -= nz * into * 1.45; o.lv += rand(-2, 2); if (into < -2) snd.play('thunk', o, Math.min(1, -into / 8)); } o.x = _w.x; o.z = _w.z; } }
    const base = o.r * Math.abs(Math.cos(o.lean)) + HW * Math.abs(Math.sin(o.lean)), sp = Math.hypot(o.vx, o.vz), down = o.y <= base; if (down) {
      o.y = base; if (o.vy < -1.6) { snd.play('thunk', o, Math.min(1, -o.vy / 7)); o.vy *= -0.5; o.lv += rand(-0.8, 0.8); } else o.vy = 0; const flat = Math.abs(o.lean) > 1.1, slow = (flat ? 7 : 1.8 + sp * 0.1) * h, q = sp > slow ? (sp - slow) / sp : 0; o.vx *= q; o.vz *= q;
      if (!flat) { const bend = -o.lean * h * 1.1, c = Math.cos(bend), s = Math.sin(bend), vx = o.vx; o.vx = vx * c + o.vz * s; o.vz = o.vz * c - vx * s; } // it curves the way it leans
      const keep = clamp((sp - 2.2) * 1.6, 0, 14); o.lv += (Math.sin(o.lean) * 9 - o.lean * keep * 1.6 - o.lv * (keep ? 1.2 : 0.4)) * h; if (sp > 0.4 && !flat) o.yaw = Math.atan2(o.vx, o.vz);
    } o.lean += o.lv * h; if (Math.abs(o.lean) > Math.PI / 2) { o.lean = Math.sign(o.lean) * Math.PI / 2; if (Math.abs(o.lv) > 1.5) snd.play('thunk', o, 0.5); o.lv *= -0.25; if (Math.abs(o.lv) < 0.5) { o.lv = 0; if (down && sp < 0.3) o.rest = true; } }
    o.turn += sp / o.r * h * (Math.abs(o.lean) > 1.1 ? 0.1 : 1); o.g.position.set(o.x, o.y, o.z); o.g.rotation.set(o.turn, o.yaw, -o.lean); o.g.children.forEach((m) => { m.rotation.y = o.face; });
  }
}
export const looseWheels = loose;
