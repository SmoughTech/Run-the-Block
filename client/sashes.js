// The windows of the town: every small pane and every length of frame is its own piece, and goes on its own. As with the glass in
// the city this only changes what you see: bullets, bodies and eyes go through a window either way, so the server need not know.
import * as THREE from 'three';
import * as C from '../shared/city.js';
import { scene } from './world.js';
import { kit, propMat } from './props.js';
import { particle, rand, V } from './fx.js';
import { groundY } from './lift.js';
import * as snd from './audio.js';
const COLOR = { house: 0x5a4a38, guild: 0x4a3f30, nave: 0x3a342a, brew: 0x33373a, hall: 0x33373a }, MEND = 240, T = 0.07, D = 0.09, wins = [], chunks = new Map();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
const luck = (x, y, z) => { const q = Math.sin(x * 12.9898 + y * 37.719 + z * 78.233) * 43758.5453; return q - Math.floor(q); };
for (const b of C.works || []) for (const w of b.wins || []) {
  if (!w.glass) continue; const nx = Math.max(2, Math.round(w.w / 0.62)), h = w.y1 - w.y0, ny = Math.max(2, Math.round(h / 0.62)), k = Math.floor(w.x / 100) * 100 + Math.floor(w.z / 100), W = { ...w, h, nx, ny, metal: b.kind === 'brew' || b.kind === 'hall', color: COLOR[b.kind], panes: [], bars: [], t: 0, hurt: false, rang: 0 };
  const cw = w.w / nx, ch = h / ny; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) W.panes.push({ u: -w.w / 2 + (i + 0.5) * cw, y: w.y0 + (j + 0.5) * ch, w: cw, h: ch, was: luck(w.x + i, w.y0 + j, w.z) > 0.24 }); // a war has been through: some are gone already
  // the frame round it in lengths, then the bars between the panes
  const bar = (u, y, l, t, up, rim) => W.bars.push({ u, y, l, t, up, rim, hp: rim ? 3 : 2, was: true }); for (const e of [-1, 1]) { for (let j = 0; j < ny; j++) bar(e * (w.w / 2 - T / 2), w.y0 + (j + 0.5) * ch, ch, T, 1, 1); for (let i = 0; i < nx; i++) bar(-w.w / 2 + (i + 0.5) * cw, w.y0 + h / 2 + e * (h - T) / 2, cw, T, 0, 1); }
  for (let i = 1; i < nx; i++) for (let j = 0; j < ny; j++) bar(-w.w / 2 + i * cw, w.y0 + (j + 0.5) * ch, ch, 0.045, 1, 0); for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) bar(-w.w / 2 + (i + 0.5) * cw, w.y0 + j * ch, cw, 0.045, 0, 0);
  for (const q of [...W.panes, ...W.bars]) q.on = q.was; wins.push(W); if (!chunks.has(k)) chunks.set(k, []); chunks.get(k).push(W);
}
const show = (W, q, glass) => { const o = q.on ? 1 : 0; _q.setFromAxisAngle(UP, W.along ? Math.PI / 2 : 0); _p.set(W.along ? W.x : W.x + q.u, q.y, W.along ? W.z + q.u : W.z); if (glass) _s.set(q.w * o, q.h * o, o); else _s.set((q.up ? q.t : q.l) * o, (q.up ? q.l : q.t) * o, (q.rim ? D : 0.06) * o); const im = glass ? W.gl : W.fr; im.setMatrixAt(q.i, _m.compose(_p, _q, _s)); im.instanceMatrix.needsUpdate = true; };
const plots = []; export function buildSashes(mat) {
  const plank = kit.join([kit.B(1, 1, 1, 0, 0, 0, 0xffffff, kit.PAINTED)]), sheet = new THREE.PlaneGeometry(1, 1);
  for (const L of chunks.values()) {
    const n = (k) => L.reduce((a, W) => a + W[k].length, 0), gl = new THREE.InstancedMesh(sheet, mat, n('panes')), fr = new THREE.InstancedMesh(plank, propMat, n('bars')); let a = 0, b = 0; fr.receiveShadow = true; gl.renderOrder = 4;
    for (const W of L) { W.gl = gl; W.fr = fr; for (const q of W.panes) { q.i = a++; q.on = true; show(W, q, 1); } for (const q of W.bars) { q.i = b++; show(W, q, 0); fr.setColorAt(q.i, _c.set(W.color)); } }
    gl.computeBoundingSphere(); fr.computeBoundingSphere(); for (const W of L) for (const q of W.panes) { q.on = q.was; show(W, q, 1); } const s = fr.boundingSphere; plots.push({ gl, fr, x: s.center.x, z: s.center.z, r: s.radius }); scene.add(gl, fr);
  }
}
const at = (W, q, a = 0) => V(W.along ? W.x : W.x + q.u + a, q.y, W.along ? W.z + q.u + a : W.z);
function breakPane(W, q, dx, dz) { if (!q.on) return 0; q.on = false; W.t = MEND; W.hurt = true; show(W, q, 1); for (let i = 0; i < 9; i++) { const p = at(W, q, rand(-0.45, 0.45) * q.w); p.y += rand(-0.45, 0.45) * q.h; particle(p, dx * rand(0.4, 2.8) + rand(-0.7, 0.7), rand(-0.5, 1), dz * rand(0.4, 2.8) + rand(-0.7, 0.7), rand(0.018, 0.055), 0xb9d8dc, rand(4, 9), false, [1, rand(0.5, 1.3), 0.12]); } return 1; }
function breakBar(W, q, dx, dz) {
  if (!q.on) return; q.on = false; W.t = MEND; W.hurt = true; show(W, q, 0); // in two or three lengths, with splinters. What it held up comes out with it
  const n = q.l > 0.5 ? 3 : 2; for (let i = 0; i < n; i++) { const p = at(W, q, q.up ? 0 : (i + 0.5 - n / 2) * q.l / n); if (q.up) p.y += (i + 0.5 - n / 2) * q.l / n; particle(p, dx * rand(0.5, 2.6) + rand(-0.5, 0.5), rand(-0.2, 1.4), dz * rand(0.5, 2.6) + rand(-0.5, 0.5), q.t, W.color, rand(9, 15), false, [1, 0.8, q.l / n / q.t * rand(0.75, 1)]); }
  if (!W.metal) for (let i = 0; i < 5; i++) particle(at(W, q, rand(-0.1, 0.1)), dx * rand(0.5, 3.5) + rand(-1, 1), rand(0, 1.8), dz * rand(0.5, 3.5) + rand(-1, 1), rand(0.009, 0.018), i % 2 ? 0xb08a5a : 0x8a6a44, rand(3, 7), false, [1, 1, rand(3, 7)]);
  for (const p of W.panes) if (p.on && Math.abs(p.u - q.u) < (q.up ? p.w * 0.6 : p.w * 0.4) && Math.abs(p.y - q.y) < (q.up ? p.h * 0.4 : p.h * 0.6)) breakPane(W, p, dx, dz);
}
const ring = (W, n) => { const t = performance.now(); if (!n || t - W.rang < 160) return; W.rang = t; snd.play(n > 2 ? 'glass' : 'chink', { x: W.x, y: (W.y0 + W.y1) / 2, z: W.z }, n > 2 ? 1 : 0.8); };
// a shot from a to b. A buckshot pellet does more to a frame than a small round
export function sashShot(a, b, many) {
  if (!wins.length) return; const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, ga = groundY(a.x, a.z), A = a.y + ga, dy = b.y + groundY(b.x, b.z) - A;
  for (const W of wins) {
    const d = W.along ? dx : dz; if (Math.abs(d) < 1e-6) continue; const t = (W.along ? W.x - a.x : W.z - a.z) / d; if (t < 0 || t > 1.002) continue; const u = W.along ? a.z + dz * t - W.z : a.x + dx * t - W.x; if (Math.abs(u) > W.w / 2) continue; const y = A + dy * t - groundY(W.x, W.z); if (y < W.y0 || y > W.y1) continue;
    let n = 0; for (const q of W.panes) if (q.on && Math.abs(u - q.u) < q.w / 2 && Math.abs(y - q.y) < q.h / 2) n += breakPane(W, q, dx / l, dz / l); for (const q of W.bars) if (q.on && Math.abs(u - q.u) < (q.up ? 0.07 : q.l / 2) && Math.abs(y - q.y) < (q.up ? q.l / 2 : 0.07)) { W.hurt = true; W.t = MEND; if ((q.hp -= many ? 2 : W.metal ? 0.5 : 1) <= 0) breakBar(W, q, dx / l, dz / l); } ring(W, n);
  }
}
const allOut = (W, dx, dz, rim) => { let n = 0; for (const q of W.panes) n += breakPane(W, q, dx, dz); for (const q of W.bars) if (!q.rim || rim) breakBar(W, q, dx, dz); ring(W, n); };
export function sashBlast(x, z, r) { for (const W of wins) { const d = Math.hypot(W.x - x, W.z - z); if (d < r) allOut(W, (W.x - x) / r * 1.6, (W.z - z) / r * 1.6, d < r * 0.6); } }
let turn = 0; export function updateSashes(dt, people, cam) {
  for (const p of plots) { const d = Math.hypot(p.x - cam.x, p.z - cam.z) - p.r; p.gl.visible = d < 260; p.fr.visible = d < 170; }
  for (const q of people) { if (!(q.y > 0.3)) continue; for (const W of wins) { if (Math.abs(W.x - q.x) > 1.6 || Math.abs(W.z - q.z) > 1.6 || Math.abs(q.y + 0.9 - (W.y0 + W.y1) / 2) > 1.5) continue; const n = W.along ? q.x - W.x : q.z - W.z, u = W.along ? q.z - W.z : q.x - W.x; if (Math.abs(n) < 0.34 && Math.abs(u) < W.w / 2 && (W.panes.some((p) => p.on) || W.bars.some((p) => p.on && !p.rim))) allOut(W, W.along ? -Math.sign(n) * 1.3 : 0, W.along ? 0 : -Math.sign(n) * 1.3, false); } }
  for (let i = 0; i < 40 && wins.length; i++) { const W = wins[turn = (turn + 1) % wins.length]; if (!W.hurt) continue; W.t -= dt * wins.length / 40; if (W.t > 0 || Math.hypot(cam.x - W.x, cam.z - W.z) < 60) continue; W.hurt = false; for (const q of W.panes) { q.on = q.was; show(W, q, 1); } for (const q of W.bars) { q.on = true; q.hp = q.rim ? 3 : 2; show(W, q, 0); } } // nobody watches it being mended
}
export const sashes = wins;
