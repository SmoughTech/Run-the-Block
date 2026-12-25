// The planes of the war game as you see them: the model, where each one is between the server's reports, the view from behind
// your own, its tracers and its bombs. The server flies them (server/planes.js); nothing here decides anything.
import * as THREE from 'three';
import { scene } from './world.js';
import { groundY } from './lift.js';
import { dressMine } from './mine.js';
import { tracer, impact } from './fx.js';
import { play, planeHum } from './audio.js';
import { PLANE, axes } from '../shared/plane.js';
import { WAR } from '../shared/mode.js';
import { angDiff, clamp } from '../shared/config.js';

const AIR = {}, air = new THREE.Group(), list = [], bombs = [], _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _ax = {}, hidden = new Set(); scene.add(air);
const PAINT = { A: [0x70757c, 0xa3201e, 0xd8d4c8], B: [0x596238, 0xc9a43c, 0xd9d2b8] }, mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, side: THREE.DoubleSide, ...o });
const DARK = mat(0x1e2023), TYRE = mat(0x141516), METAL = mat(0x8a8d90), INSIDE = mat(0x3c4a44), LEATHER = mat(0x4a3524), GLASS = mat(0x9fc4d4, { transparent: true, opacity: 0.22, depthWrite: false }), BLUR = new THREE.MeshBasicMaterial({ color: 0x2a2c2e, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide });
export const EYE = [0, 0.93, -0.25]; // where the pilot's eyes are in it
// a skin over a row of rings of points, each ring the same number round
function loft(rings, caps = true) {
  const pos = [], n = rings[0].length, tri = (a, b, c) => pos.push(...a, ...b, ...c); for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = rings[i][j], b = rings[i][(j + 1) % n], c = rings[i + 1][(j + 1) % n], d = rings[i + 1][j]; tri(a, b, c); tri(a, c, d); }
  if (caps) for (const R of [rings[0], rings[rings.length - 1]]) for (let j = 1; j < n - 1; j++) tri(R[0], R[j], R[j + 1]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
}
const hoop = (z, w, h, y = 0, n = 10, e = 0.8) => Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return [w * Math.sign(c) * Math.abs(c) ** e, y + h * Math.sign(s) * Math.abs(s) ** e, z]; });
const foil = (x, y, le, te, t) => { const c = le - te; return [[x, y, le], [x, y + t * 0.5, le - c * 0.25], [x, y + t * 0.35, le - c * 0.65], [x, y, te], [x, y - t * 0.25, le - c * 0.65], [x, y - t * 0.3, le - c * 0.25]]; }; // a wing cut across
const arch = (z, w, top, base = 0.5) => [[-w, base, z], [-w * 0.88, base + (top - base) * 0.62, z], [-w * 0.42, top, z], [w * 0.42, top, z], [w * 0.88, base + (top - base) * 0.62, z], [w, base, z]];
const _d = new THREE.Vector3(), bar = (a, b, t) => { _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const g = new THREE.BoxGeometry(t, t, _d.length()); g.lookAt(_d); return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), rod = (r, l, x, y, z, n = 8, r2 = r) => new THREE.CylinderGeometry(r2, r, l, n).rotateX(Math.PI / 2).translate(x, y, z);
const weld = (L) => { const all = L.map((g) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); q.deleteAttribute('normal'); return q; }), n = all.reduce((s, g) => s + g.attributes.position.count, 0), pos = new Float32Array(n * 3); let o = 0; for (const g of all) { pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; };
// One low-wing fighter: a round engine in a cowl, a framed canopy, wheels that stay down. Its shapes are worked out once and shared.
let SHAPES = null;
function shapes() {
  if (SHAPES) return SHAPES; const body = [], mark = [], band = [], dark = [], metal = [], glass = [], tyre = [], inside = [];
  body.push(loft([hoop(1.55, 0.5, 0.55), hoop(0.6, 0.46, 0.56), hoop(-0.8, 0.42, 0.5, 0.02), hoop(-1.45, 0.34, 0.41, 0.06), hoop(-1.75, 0.3, 0.36, 0.08), hoop(-2.4, 0.2, 0.27, 0.12), hoop(-3.55, 0.05, 0.11, 0.2)]));
  band.push(loft([hoop(-1.45, 0.35, 0.42, 0.06), hoop(-1.75, 0.31, 0.37, 0.08)], false)); // a band round it behind the canopy
  mark.push(loft([hoop(1.52, 0.63, 0.63), hoop(2.2, 0.62, 0.62), hoop(2.38, 0.5, 0.5)], false), new THREE.ConeGeometry(0.19, 0.5, 8).rotateX(Math.PI / 2).translate(0, 0, 2.72));
  dark.push(rod(0.5, 0.06, 0, 0, 2.3, 10), rod(0.2, 0.12, 0, 0, 2.42, 8)); for (let i = 0; i < 7; i++) { const t = i / 7 * Math.PI * 2; metal.push(box(0.11, 0.11, 0.1, Math.cos(t) * 0.33, Math.sin(t) * 0.33, 2.36)); } // the engine in the mouth of the cowl
  for (const e of [-1, 1]) {
    const w = (x) => { const k = (x - 0.45) / 3.25; return foil(e * x, -0.3 + k * 0.27, 1.25 - k * 0.3, -0.35 + k * 0.33, 0.2 - k * 0.11); };
    body.push(loft([w(0.45), w(3.0)])); mark.push(loft([w(3.0), w(3.7), foil(e * 3.86, -0.03, 0.82, 0.12, 0.03)])); // a wing, and its painted tip
    body.push(loft([foil(e * 0.08, 0.22, -2.75, -3.45, 0.07), foil(e * 1.3, 0.24, -2.95, -3.4, 0.04), foil(e * 1.4, 0.24, -3.05, -3.36, 0.02)])); // the tailplane
    dark.push(rod(0.035, 0.5, e * 1.9, -0.17, 1.3), bar([e * 1.05, -0.32, 0.6], [e * 1.08, -0.72, 0.52], 0.08)); metal.push(box(0.05, 0.3, 0.34, e * 1.14, -0.5, 0.54)); tyre.push(new THREE.CylinderGeometry(0.27, 0.27, 0.15, 12).rotateZ(Math.PI / 2).translate(e * 1.0, -0.72, 0.5)); // a gun, a leg, its cover and its wheel
    for (let i = 0; i < 3; i++) dark.push(box(0.07, 0.07, 0.16, e * 0.52, 0.1 - i * 0.13, 1.42 - i * 0.03)); // exhausts
    const A = arch(0.35, 0.39, 1.13), B = arch(-0.75, 0.38, 1.11), F = [[e * 0.27, 0.57, 0.72], A[e < 0 ? 0 : 5]], k = e < 0 ? [0, 1, 2] : [5, 4, 3];
    for (const R of [A, B]) { dark.push(bar(R[k[0]], R[k[1]], 0.035), bar(R[k[1]], R[k[2]], 0.035)); } dark.push(bar(A[k[0]], B[k[0]], 0.035), bar(A[k[2]], B[k[2]], 0.03), bar(F[0], A[k[1]], 0.035), bar(F[0], F[1], 0.035), bar(B[k[1]], [e * 0.2, 0.62, -1.42], 0.03));
  }
  { const A = arch(0.35, 0.39, 1.13), B = arch(-0.75, 0.38, 1.11); dark.push(bar(A[2], A[3], 0.035), bar(B[2], B[3], 0.035)); glass.push(loft([arch(0.72, 0.27, 0.58, 0.56), A, B, arch(-1.42, 0.2, 0.62, 0.56)], false)); }
  mark.push(loft([[[0.04, 0.2, -2.6], [0.04, 0.2, -3.55], [-0.04, 0.2, -3.55], [-0.04, 0.2, -2.6]], [[0.025, 0.95, -3.05], [0.025, 1.02, -3.58], [-0.025, 1.02, -3.58], [-0.025, 0.95, -3.05]], [[0.015, 1.14, -3.25], [0.015, 1.16, -3.56], [-0.015, 1.16, -3.56], [-0.015, 1.14, -3.25]]])); // the fin
  dark.push(bar([0, -0.1, -3.2], [0, -0.3, -3.28], 0.05), box(0.02, 0.5, 0.02, 0, 1.27, -0.95)); tyre.push(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 8).rotateZ(Math.PI / 2).translate(0, -0.32, -3.3)); // the tail wheel, and the mast for the radio
  // inside, as its pilot sees it: the panel with its dials, the sight on top of it, the stick, and the seat behind his head
  inside.push(box(0.7, 0.2, 0.06, 0, 0.6, 0.5), box(0.7, 0.04, 0.3, 0, 0.71, 0.62), box(0.36, 0.5, 0.06, 0, 0.8, -0.58)); dark.push(box(0.05, 0.05, 0.07, 0, 0.75, 0.5), bar([0, 0.2, 0.1], [0, 0.52, 0.02], 0.04));
  for (const [x, y, r] of [[-0.26, 0.61, 0.04], [-0.16, 0.61, 0.04], [-0.055, 0.61, 0.045], [0.055, 0.61, 0.045], [0.16, 0.61, 0.04], [0.26, 0.61, 0.04]]) { band.push(rod(r, 0.012, x, y, 0.466, 10)); dark.push(rod(r * 0.8, 0.012, x, y, 0.458, 10)); }
  const blades = []; for (let i = 0; i < 3; i++) blades.push(box(0.17, 1.15, 0.045, 0, 0.62, 0).rotateZ(i * Math.PI * 2 / 3));
  const bomb = [rod(0.17, 0.7, 0, 0, 0, 8), new THREE.ConeGeometry(0.17, 0.3, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5), new THREE.ConeGeometry(0.17, 0.4, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.55), box(0.4, 0.02, 0.22, 0, 0, -0.68), box(0.02, 0.4, 0.22, 0, 0, -0.68)];
  return (SHAPES = { body: weld(body), mark: weld(mark), band: weld(band), dark: weld(dark), metal: weld(metal), glass: weld(glass), tyre: weld(tyre), inside: weld(inside), blades: weld(blades), disc: new THREE.CircleGeometry(1.2, 20), bomb: weld(bomb), head: weld([new THREE.IcosahedronGeometry(0.135, 0).translate(0, 0.93, -0.27), box(0.46, 0.24, 0.22, 0, 0.62, -0.3)]) });
}
const paints = {};
function build(f) {
  const G = shapes(), [cb, cm, cl] = PAINT[f], P = paints[f] || (paints[f] = [mat(cb), mat(cm), mat(cl)]), g = new THREE.Group(), add = (geo, m, to = g) => { const o = new THREE.Mesh(geo, m); o.castShadow = m !== GLASS && m !== BLUR; o.frustumCulled = false; /* the test for what is in view adds the ground's height, which these already have */ to.add(o); return o; };
  add(G.body, P[0]); add(G.mark, P[1]); add(G.band, P[2]); add(G.dark, DARK); add(G.metal, METAL); add(G.tyre, TYRE); add(G.inside, INSIDE); add(G.glass, GLASS).renderOrder = 3;
  const prop = new THREE.Group(); prop.position.z = 2.5; g.add(prop); const blades = add(G.blades, DARK, prop); const disc = add(G.disc, BLUR, prop); disc.renderOrder = 3; const shell = add(G.bomb, DARK); shell.position.set(0, -0.78, 0.35); const head = add(G.head, LEATHER);
  g.rotation.order = 'YXZ'; air.add(g); return { g, prop, blades, disc, shell, head };
}
const bombGeo = () => shapes().bomb, bombMat = DARK;
// ---- the airstrips: a concrete stand for the two planes, a marked run, a windsock. These lie on the ground like everything else.
function strips(STRIP) {
  const con = [], white = [], red = [], dk = [], { u, v0, v1, hw } = STRIP;
  for (const s of [-1, 1]) {
    const at = (g, a, b) => g.rotateY(s > 0 ? 0 : Math.PI).translate(s * a, 0, s * b); con.push(at(box(21, 0.1, 17, 0, 0.03, 0), u, v1 - 7.5));
    for (let v = v0 + 5; v < v1 - 18; v += 9) white.push(at(box(0.45, 0.03, 4, 0, 0.035, 0), u, v)); white.push(at(box(hw * 2 - 3, 0.03, 0.6, 0, 0.035, 0), u, v0 + 2));
    for (let v = v0; v <= v1 - 18; v += 12) for (const e of [-1, 1]) (((v - v0) / 12) % 2 ? white : red).push(at(box(0.25, 0.4, 1.1, 0, 0.2, 0), u + e * (hw - 0.4), v));
    dk.push(at(new THREE.CylinderGeometry(0.06, 0.08, 5.2, 6).translate(0, 2.6, 0), u + hw + 2, v1 - 3)); red.push(at(new THREE.ConeGeometry(0.34, 1.7, 8).rotateZ(Math.PI / 2).translate(0.95, 5.0, 0), u + hw + 2, v1 - 3));
    for (const [a, b] of [[-9.2, 6.5], [-9.2, 5.3], [-8.1, 6.0]]) red.push(at(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 10).translate(0, 0.5, 0), u + a, v1 - 7.5 + b));
  }
  for (const [L, c] of [[con, 0x8f8c84], [white, 0xdedbd2], [red, 0xa3201e], [dk, 0x2a2c2e]]) { const m = new THREE.Mesh(weld(L), new THREE.MeshLambertMaterial({ color: c, flatShading: true })); m.receiveShadow = true; m.castShadow = L !== con && L !== white; m.frustumCulled = false; scene.add(m); }
}
let api = null, weapon = 'guns', fov = 64, was = null; const el = (css) => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;pointer-events:none;' + css; d.hidden = true; return d; };
const hud = el('left:50%;bottom:64px;transform:translateX(-50%);font-weight:600;font-size:15px;line-height:1.55;color:#e9e6df;text-shadow:0 1px 3px #000;white-space:nowrap;text-align:center'), steer = el('width:10px;height:10px;margin:-5px 0 0 -5px;border:2px solid rgba(233,230,223,.9);border-radius:50%;box-shadow:0 0 2px #000'), sight = el('width:64px;height:64px;margin:-32px 0 0 -32px');
sight.innerHTML = '<svg viewBox="0 0 64 64" width="64" height="64" fill="none" stroke="#ffd98a" stroke-width="1.6" style="filter:drop-shadow(0 0 1px #000)"><circle cx="32" cy="32" r="17"/><circle cx="32" cy="32" r="1.4" fill="#ffd98a"/><path d="M32 3v14M32 47v14M3 32h14M47 32h14"/></svg>';
const N = 150, arc = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd98a, depthTest: false, transparent: true })), ring = new THREE.Mesh(new THREE.RingGeometry(PLANE.R - 0.7, PLANE.R, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd98a, depthTest: false, transparent: true, opacity: 0.85, side: THREE.DoubleSide })), FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
arc.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); for (const o of [arc, ring]) { o.frustumCulled = false; o.renderOrder = 6; o.visible = false; }
export function initPlanes(o) { api = o; if (!WAR) return; document.body.append(hud, steer, sight); addEventListener('wheel', (e) => { if (api.playing() && planeWheel(e.deltaY)) e.stopImmediatePropagation(); }, { capture: true, passive: true }); scene.add(arc, ring); import('../shared/land.js').then((L) => strips(L.STRIP)); }
// ['pl', [[x, y, z, yaw, pitch, roll, v, throttle, hp, pilot, state, bomb, back], ...]]
let ahead = null; // this computer's clock less the server's, by the updates that get here quickest. It finds its place again within a second of the server stalling, which the soldiers' clock does not
export function planesMsg([, L, ts]) { const t = ts, e = performance.now() - ts; ahead = ahead === null || e < ahead || e > ahead + 400 ? e : ahead + (e - ahead) * 0.04; L.forEach((q, i) => { const f = i < L.length / 2 ? 'A' : 'B', p = list[i] || (list[i] = { i, ...build(f), fac: f, buf: [], x: q[0], y: q[1], z: q[2], yaw: q[3], pitch: q[4], roll: q[5] }); if (q[10] === 2 || p.st === 2) p.buf.length = 0; /* a new one does not fly in from where the old one fell */ p.buf.push({ t, x: q[0], y: q[1], z: q[2], yaw: q[3], pitch: q[4], roll: q[5] }); if (p.buf.length > 24) p.buf.shift(); p.v = q[6]; p.thr = q[7]; p.hp = q[8]; p.pilot = q[9]; p.st = q[10]; p.armed = q[11]; p.back = q[12]; }); }
export const myPlane = () => { const id = api?.myId(); return (id && list.find((p) => p.pilot === id && p.st !== 2)) || null; };
export const nearPlane = () => { const S = api.S; return !S.alive ? null : list.find((p) => p.st === 0 && p.pilot < 0 && p.fac === S.fac && Math.hypot(p.x - S.pos.x, p.z - S.pos.z) < 4.6) || null; };
export const planeKey = () => !!(myPlane() || nearPlane()); // E is about a plane
export function planeModeKey(code) { if (!myPlane()) return false; if (code === 'Digit1') weapon = 'guns'; else if (code === 'Digit2') weapon = 'bomb'; else if (code === 'KeyQ') weapon = weapon === 'guns' ? 'bomb' : 'guns'; else return false; return true; } // 1 the guns, 2 the bomb, Q the other one
let want = null; // the throttle the wheel has asked for, in hundredths, until it is reached or W or S takes over
export function planeWheel(dy) { const me = myPlane(); if (!me || !dy) return false; want = clamp((want ?? Math.round(me.thr / 10) * 10) + (dy < 0 ? 10 : -10), 0, 100); return true; }
export function planeButtons(b, BTN) { const me = myPlane(); if (!me) return b; b &= ~BTN.JUMP; if (b & (BTN.FWD | BTN.BACK)) want = null; else if (want !== null) { const d = want - me.thr; if (Math.abs(d) < 3) want = null; else b |= d > 0 ? BTN.FWD : BTN.BACK; } if (weapon === 'bomb' && b & BTN.FIRE) b = (b & ~BTN.FIRE) | BTN.JUMP; return b; } // the left button is whichever of the two he has picked
export function planeShots([, i, ends]) { const p = list[i]; if (!p) return; play('planegun', p === myPlane() ? { x: p.x, z: p.z, me: true } : { x: p.x, z: p.z }); const { n, r, u } = axes(p, _ax), S = api.S; PLANE.GUNS.forEach(([gx, gy, gz], k) => { const e = ends[k]; if (!e) return; _a.set(p.x + r[0] * gx + u[0] * gy + n[0] * gz, 0, p.z + r[2] * gx + u[2] * gy + n[2] * gz); _a.y = p.y + u[1] * gy + n[1] * gz - groundY(_a.x, _a.z); _b.set(e[0], e[1], e[2]); tracer(_a, _b, 420); if (e[3] > 0 && e[3] < 4 && Math.hypot(e[0] - S.pos.x, e[2] - S.pos.z) < 160) impact(_b, e[3], e[4]); }); }
export function planeBomb([, x, y, z, vx, vy, vz]) { const mine = myPlane(); if (mine && Math.hypot(mine.x - x, mine.z - z) < 12) play('planedrop'); /* heard by whoever let it go */ const m = new THREE.Mesh(bombGeo(), bombMat); m.castShadow = true; m.frustumCulled = false; air.add(m); bombs.push({ m, x, y, z, vx, vy, vz }); }
export function dressPlanes() { if (list.length) dressMine(air, 0, 0, 0, 0, 0, AIR); } // drawn where they are, not lifted onto the ground under them
// where a bomb let go now would fall: drawn as a line down to a ring the size of what it will flatten
function fall(me) {
  const { n } = axes(me, _ax), pos = arc.geometry.attributes.position; let x = me.x, y = me.y - 0.9, z = me.z, vx = n[0] * me.v, vy = n[1] * me.v, vz = n[2] * me.v, k = 0, g = groundY(x, z);
  for (; k < N; k++) { pos.setXYZ(k, x, y - g, z); if (y <= g + 0.2 && k) break; vy -= 9.8 * 0.1; x += vx * 0.1; y += vy * 0.1; z += vz * 0.1; g = groundY(x, z); }
  pos.needsUpdate = true; arc.geometry.setDrawRange(0, Math.min(N, k + 1)); ring.position.set(x, 0.5, z); return _b.set(x, g, z);
}
export function planeFrame(dt, camera) {
  const now = performance.now() - (ahead || 0) - 115, S = api.S, me = myPlane(), people = api.people, pilots = new Set();
  for (const p of list) {
    const b = p.buf; if (b.length) { let i = b.length - 1; while (i > 0 && b[i - 1].t > now) i--; const B = b[i], A = b[Math.max(0, i - 1)], k = B.t > A.t ? clamp((now - A.t) / (B.t - A.t), 0, 1.3) : 1; p.x = A.x + (B.x - A.x) * k; p.y = A.y + (B.y - A.y) * k; p.z = A.z + (B.z - A.z) * k; const ty = A.yaw + angDiff(B.yaw, A.yaw) * k, tp = A.pitch + (B.pitch - A.pitch) * k, tr = A.roll + (B.roll - A.roll) * k, e = b.length < 3 || p.st !== 1 ? 1 : 1 - Math.exp(-dt * 16); p.yaw += angDiff(ty, p.yaw) * e; p.pitch += (tp - p.pitch) * e; p.roll += (tr - p.roll) * e; } /* the nose is eased round: what the server sends turns in thirtieths of a second */
    const on = p.pilot > -1 && p.st !== 2; p.g.visible = p.st !== 2; p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(-p.pitch, p.yaw, -p.roll); p.shell.visible = !!p.armed; p.head.visible = on && p !== me; p.disc.visible = (p.spin || 0) > 14; p.blades.visible = !p.disc.visible; /* turning fast, the blades are a blur and nothing else */ p.spin = (p.spin || 0) + ((on ? 34 + p.thr * 0.3 : 0) - (p.spin || 0)) * Math.min(1, dt * 1.5); p.prop.rotation.z += dt * p.spin; if (on) pilots.add(p.pilot);
  }
  for (const id of pilots) { const q = people.get(id); if (q) { q.hide = q.fly = true; /* fly: he is sitting down, so no footsteps */ const root = (q.rig || q).root; if (root) root.visible = false; hidden.add(id); } } for (const id of hidden) if (!pilots.has(id)) { hidden.delete(id); const q = people.get(id); if (q) q.hide = q.fly = false; }
  for (let i = bombs.length - 1; i >= 0; i--) { const B = bombs[i]; B.vy -= 9.8 * dt; B.x += B.vx * dt; B.y += B.vy * dt; B.z += B.vz * dt; B.m.position.set(B.x, B.y, B.z); _v.set(B.x + B.vx, B.y + B.vy, B.z + B.vz); B.m.lookAt(_v); if (B.y < groundY(B.x, B.z) + 0.2) { air.remove(B.m); bombs.splice(i, 1); } }
  { let on = me, best = 1e9; if (!on) for (const p of list) { if (p.pilot < 0 || p.st === 2) continue; const d = Math.hypot(p.x - camera.position.x, p.y - camera.position.y, p.z - camera.position.z); if (d < best) { best = d; on = p; } } // the engine you hear
    if (!on || (!me && best > 420) || !api.playing()) planeHum(null); else { const dx = on.x - camera.position.x, dz = on.z - camera.position.z, m = camera.matrixWorld.elements, l = Math.hypot(m[0], m[2]) || 1; planeHum({ d: me ? 0 : best, side: me ? 0 : (dx * m[0] + dz * m[2]) / l / (Math.hypot(dx, dz) || 1), thr: on.thr / 100, mine: !!me }); } }
  const cross = document.getElementById('cross'); if (!me) { if (was) { was = null; fov = 64; camera.fov = 64; camera.updateProjectionMatrix(); if (cross) cross.style.visibility = ''; } steer.hidden = sight.hidden = true; arc.visible = ring.visible = false; const near = S.alive && api.playing() ? nearPlane() : null; hud.hidden = !near; if (near && hud._t !== 'fly') { hud.innerHTML = '<kbd>E</kbd> Fly'; hud._t = 'fly'; } return; }
  if (was !== me) { was = me; weapon = 'guns'; want = null; if (cross) cross.style.visibility = 'hidden'; }
  const bomb = weapon === 'bomb', flying = me.st === 1, zoom = api.mouse.r && !bomb; fov += ((zoom ? 24 : bomb ? 58 : 64) - fov) * Math.min(1, dt * 9); camera.fov = fov; camera.updateProjectionMatrix();
  // he steers by looking: the look is kept within reach of the nose, so the mark for it stays in the picture
  const lim = 0.62 * Math.min(1, fov / 50); S.yaw = me.yaw + clamp(angDiff(S.yaw, me.yaw), -lim, lim); S.pitch = clamp(S.pitch, me.pitch - lim * 0.75, me.pitch + lim * 0.75); S.pos.x = me.x; S.pos.z = me.z;
  me.g.updateMatrixWorld(true); const hit = bomb && flying ? fall(me) : null; arc.visible = ring.visible = !!hit;
  if (hit) { // the bomb view: from under it, looking down the line to where the bomb will land
    camera.position.set(me.x, me.y - 1.25, me.z); camera.up.set(0, 1, 0); const { n } = axes(me, _ax), d = Math.hypot(hit.x - me.x, hit.z - me.z); if (d < 6) _v.set(me.x + n[0] * 6, hit.y, me.z + n[2] * 6); else _v.copy(hit); camera.lookAt(_v);
  } else { _v.set(EYE[0], EYE[1], EYE[2]); camera.position.copy(me.g.localToWorld(_v)); camera.quaternion.copy(me.g.quaternion).multiply(FLIP); } // from his seat, turning and banking with it
  camera.updateMatrixWorld(true); const put = (d, x, y, z, far) => { _v.set(me.x + x * far, me.y + y * far, me.z + z * far).project(camera); d.hidden = _v.z > 1 || Math.abs(_v.x) > 1.05 || Math.abs(_v.y) > 1.05; d.style.left = (_v.x * 0.5 + 0.5) * innerWidth + 'px'; d.style.top = (0.5 - _v.y * 0.5) * innerHeight + 'px'; };
  const cp = Math.cos(S.pitch); put(steer, Math.sin(S.yaw) * cp, Math.sin(S.pitch), Math.cos(S.yaw) * cp, 400); if (bomb) sight.hidden = true; else { _a.set(EYE[0], EYE[1], EYE[2] + 300); me.g.localToWorld(_a); put(sight, (_a.x - me.x) / 300, (_a.y - me.y) / 300, (_a.z - me.z) / 300, 300); }
  hud.hidden = false; const alt = Math.max(0, Math.round(me.y - groundY(me.x, me.z) - PLANE.gear)), K = (k, t, on) => `<span style="opacity:${on ? 1 : 0.55}"><kbd>${k}</kbd> ${t}</span>`, how = me.back ? 'Turning back to the front' : !flying ? (me.v < 4 ? 'Mouse wheel or <kbd>W</kbd> <kbd>S</kbd>: throttle &nbsp; <kbd>E</kbd> Get out' : 'Look up to take off') : (bomb ? 'Left mouse: drop' : 'Left mouse: fire &nbsp; Right mouse: zoom') + ' &nbsp; Mouse wheel: throttle';
  const txt = `${K('1', 'Guns', !bomb)} &nbsp; ${K('2', me.armed ? 'Bomb' : 'Bomb reloading', bomb)}<br>Throttle ${want !== null ? want : me.thr}% &nbsp; ${Math.round(me.v * 3.6)} km/h &nbsp; ${alt} m &nbsp; Engine ${Math.round(me.hp / PLANE.hp * 100)}%<br>${how}`; if (hud._t !== txt) hud.innerHTML = hud._t = txt;
}
export const planeDebug = () => { const p = myPlane(); return p ? { late: p.buf.map((b) => Math.round(performance.now() - (ahead || 0) - b.t)), n: p.buf.length } : null; };
export const clearPlanes = () => { for (const p of list) air.remove(p.g); list.length = 0; for (const B of bombs) air.remove(B.m); bombs.length = 0; };
