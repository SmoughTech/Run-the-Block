// Window glass: whole until somebody shoots it, jumps through it or blows something up beside it, and put back a while later.
// It only changes what you see and hear. Bullets, bodies and everyone's eyes go through it either way, so the server need not know.
import * as THREE from 'three';
import * as C from '../shared/city.js';
import { scene, lit } from './world.js';
import { canvasTex } from './geo.js';
import { particle, rand, V } from './fx.js';
import * as snd from './audio.js';
import { buildSashes, sashShot, sashBlast, updateSashes } from './sashes.js';
export const panes = [], MEND = 90;
const mat = lit(new THREE.MeshLambertMaterial({ color: 0x1a252b, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false }), { key: 'pane', out: `
  vec3 gv = normalize(cameraPosition - vWP), gn = dot(gv, wN) < 0.0 ? -wN : wN, gr = reflect(-gv, gn); float gf = 0.1 + 0.75 * pow(1.0 - max(dot(gv, gn), 0.0), 3.5), sk = smoothstep(-0.1, 0.8, gr.y);
  float streak = smoothstep(0.55, 0.8, vnoise(vec2((vWP.x + vWP.z) * 0.9 + vWP.y * 0.7, 3.0))) * 0.09;
  outgoingLight += (gf + streak) * mix(uSkyLo * 1.5, uSkyHi * 1.7, sk); diffuseColor.a = clamp(diffuseColor.a + gf * 0.6 + streak, 0.0, 0.85);` });
// x, z: the middle; along: 0 if the pane runs along x, 1 if along z
export function pane(x, z, w, y0, y1, along) { const p = { i: panes.length, x, z, w, y: (y0 + y1) / 2, h: y1 - y0, along, hits: 0, out: 0, decal: null, cracks: [] }; panes.push(p); return p; }
let im = null, cr = null, next = 0; const NC = 90, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), owner = [];
const put = (m, i, x, y, z, w, h, along, roll = 0) => { m.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, along ? Math.PI / 2 : 0, roll)), _s.set(w, h, w && 1))); m.instanceMatrix.needsUpdate = true; };
const draw = (p) => { const on = !p.out; put(im, p.i, p.x, p.y, p.z, on ? p.w : 0, on ? p.h : 0, p.along); if (p.decal) p.decal.visible = on; };
for (const t of C.precinct ? C.TILES : []) for (const s of [-1, 1]) { const R = C.ROOM, m = 4.4; for (const [a, b] of [[R.WIN[0], m], [m, R.WIN[1]]]) { const p = pane(t.faceX - t.side * 0.15, t.shopZ + s * (a + b) / 2, b - a, R.SILL + 0.02, 2.93, 1); p.shop = t; p.outer = b > m; p.s = s; if (t.tall) for (const y of [C.FH, C.FH * 2]) pane(p.x, p.z, b - a, y + R.SILL + 0.02, y + 3, 1); } }
for (const t of C.TILES) if (t.wide) for (const s of [-1, 1]) { // the corners of the bases
  const lo = C.FH + C.ROOM.SILL + 0.02, hi = C.FH + 3; for (const [a, b] of C.WING.FRONT) for (const q of [0, 1]) pane(t.faceX - t.side * 0.15, t.shopZ + s * (a + (b - a) * (q + 0.5) / 2), (b - a) / 2, lo, hi, 1);
  for (const [a, b] of C.WING.END) for (const q of [0, 1]) pane(t.faceX - t.side * (a + (b - a) * (q + 0.5) / 2), t.shopZ + s * (t.hz - 0.15), (b - a) / 2, lo, hi, 0);
}
if (C.precinct) { const G = C.GATE, T = C.precinct; for (const e of [-1, 1]) { const z = T.shopZ + G.Z * e; pane(C.roadX, z + (G.HD - 0.07) * e, G.HW * 2 - 0.28, G.SILL, G.H, 0); for (const s of [-1, 1]) pane(C.roadX + s * (G.HW - 0.07), z, G.HD * 2 - 0.28, G.SILL, G.H, 1); } }
buildSashes(mat);
im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, Math.max(1, panes.length)); im.count = panes.length; im.frustumCulled = false; im.renderOrder = 4; scene.add(im); panes.forEach(draw);
{ // a bullet hole with cracks running out from it
  const tex = canvasTex(256, 256, (g) => { g.translate(128, 128); g.strokeStyle = 'rgba(235,245,250,.9)'; for (let i = 0; i < 15; i++) { let a = i / 15 * 6.283 + rand(-0.15, 0.15), r = 7; g.lineWidth = rand(1, 2.4); g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r); const n = rand(50, 122); while (r < n) { r += rand(12, 26); a += rand(-0.13, 0.13); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); } g.lineWidth = 1; for (const r of [20, 38]) { g.beginPath(); for (let i = 0; i <= 15; i++) { const a = i / 15 * 6.283, q = r * rand(0.8, 1.2); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.stroke(); } g.fillStyle = 'rgba(240,248,252,.75)'; g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fill(); g.fillStyle = 'rgba(5,6,8,.95)'; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill(); });
  cr = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), lit(new THREE.MeshLambertMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false })), NC); cr.frustumCulled = false; cr.renderOrder = 6; for (let i = 0; i < NC; i++) put(cr, i, 0, -9, 0, 0, 0, 0); scene.add(cr);
}
const clear = (p) => { for (const i of p.cracks) if (owner[i] === p) { owner[i] = null; put(cr, i, 0, -9, 0, 0, 0, 0); } p.cracks.length = 0; };
export function smash(p, dx = 0, dz = 0) {
  if (p.out) return; p.out = MEND; p.hits = 0; clear(p); draw(p); const c = p.along ? 0 : 1, s = p.along ? 1 : 0; snd.play('glass', p);
  for (let i = 0; i < 46; i++) { const a = rand(-0.5, 0.5) * p.w; particle(V(p.x + a * c, p.y + rand(-0.5, 0.5) * p.h, p.z + a * s), dx * rand(0.4, 2.6) + rand(-0.9, 0.9), rand(-0.5, 1.2), dz * rand(0.4, 2.6) + rand(-0.9, 0.9), rand(0.015, 0.05), 0xb9d8dc, rand(4, 9)); }
}
// a shot from a to b
export function shotAt(a, b, many) {
  sashShot(a, b, many);
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
  for (const p of panes) {
    if (p.out) continue; const d = p.along ? dx : dz; if (Math.abs(d) < 1e-6) continue; const t = ((p.along ? p.x - a.x : p.z - a.z)) / d; if (t < 0 || t > 1.002) continue;
    const u = p.along ? a.z + dz * t - p.z : a.x + dx * t - p.x, y = a.y + dy * t; if (Math.abs(u) > p.w / 2 || Math.abs(y - p.y) > p.h / 2) continue;
    if (++p.hits > (many ? 1 : 3)) { smash(p, dx / l, dz / l); continue; }
    const i = next; next = (next + 1) % NC; const was = owner[i]; if (was) was.cracks.splice(was.cracks.indexOf(i), 1); owner[i] = p; p.cracks.push(i); const k = rand(0.5, 0.85), m = Math.min(k, 2 * Math.min(p.w / 2 - Math.abs(u), p.h / 2 - Math.abs(y - p.y)) + 0.12), x = p.along ? p.x : p.x + u, z = p.along ? p.z + u : p.z;
    put(cr, i, x, y, z, m, m, p.along, rand(0, 6)); snd.play('chink', p, 0.8); for (let n = 0; n < 6; n++) particle(V(x, y, z), dx / l * rand(0.5, 2) + rand(-0.6, 0.6), rand(0, 1), dz / l * rand(0.5, 2) + rand(-0.6, 0.6), rand(0.008, 0.02), 0xc9e2e8, 3);
  }
}
export function blast(x, z, r) { sashBlast(x, z, r); for (const p of panes) if (!p.out && Math.hypot(p.x - x, p.z - z) < r) smash(p, (p.x - x) / r, (p.z - z) / r); }
export function updateGlass(dt, people, cam) {
  updateSashes(dt, people, cam);
  for (const p of panes) {
    if (p.out) { p.out = Math.max(0.01, p.out - dt); if (p.out <= 0.01 && Math.hypot(cam.x - p.x, cam.z - p.z) > 18) { p.out = 0; draw(p); } continue; } // nobody watches it being mended
    if (Math.abs(p.x - cam.x) > 90 || Math.abs(p.z - cam.z) > 90) continue;
    for (const q of people) { if (!(q.y > 0.3) || Math.abs(q.y + 0.9 - p.y) > 1.7) continue; const n = p.along ? q.x - p.x : q.z - p.z, u = p.along ? q.z - p.z : q.x - p.x; if (Math.abs(n) < 0.34 && Math.abs(u) < p.w / 2 + 0.1) { smash(p, p.along ? -Math.sign(n) * 1.3 : 0, p.along ? 0 : -Math.sign(n) * 1.3); break; } }
  }
}
// lettering painted on the glass
export function letter(p, text, color, h = 0.42) {
  const w = Math.min(p.w * 0.86, h * text.length * 0.72), tx = canvasTex(512, 128, (g) => { g.font = '800 104px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 7; g.strokeStyle = 'rgba(10,12,18,.85)'; g.strokeText(text, 256, 68, 490); g.fillStyle = color; g.fillText(text, 256, 68, 490); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit(new THREE.MeshLambertMaterial({ map: tx, transparent: true, depthWrite: false, side: THREE.DoubleSide }))), T = p.shop; m.position.set(p.x + T.side * 0.02, 1.95, p.z); m.rotation.y = T.side * Math.PI / 2; m.renderOrder = 5; scene.add(m); p.decal = m;
}
