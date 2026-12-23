// The graffiti: old tags, throw-ups and painted-over patches worn into the walls. All drawn here rather than loaded, onto one sheet, and all of it goes up in one draw call.
import * as THREE from 'three';
import * as C from '../shared/city.js';
import { scene, lit, scatter, vcMat } from './world.js';
import { box, merge, canvasTex, rng } from './geo.js';
import { COURSES } from './surfaces.js';
import { years, coat, hand, HUE } from './spray.js';
// where each is on the sheet: x, y, width, height, how wide it is on the wall, and who paints it (A, B, or anybody)
const SHEET = 2048;
export const PIECES = [];
const piece = (who, x, y, w, h, m, seed, how, k) => PIECES.push({ who, x, y, w, h, m, fn: (g) => { g.scale(w / 1024, w / 1024); years(g, who, seed, how, k); } });
piece('A', 0, 0, 1024, 512, 6.6, 5, 'wbh'); piece('B', 1024, 0, 1024, 512, 6.6, 11, 'wbh'); piece('', 0, 512, 1024, 512, 5.8, 23, 'twh'); piece('', 1024, 512, 1024, 512, 5.8, 31, 'htbh'); piece('A', 0, 1024, 1024, 512, 5.6, 41, 'htbh'); piece('B', 1024, 1024, 1024, 512, 5.6, 53, 'htbh');
piece('', 1024, 1536, 512, 256, 4.2, 59, 'tbh'); piece('', 1536, 1536, 512, 256, 4.2, 61, 'thh'); piece('A', 1024, 1792, 512, 256, 4, 67, 'th'); piece('B', 1536, 1792, 512, 256, 4, 73, 'th');
// what a gang leaves on an outpost: the same hand, but fresher. Square, and never picked for the street
const FRESH = { A: { x: 0, y: 1536, w: 512, h: 512, seed: 83 }, B: { x: 512, y: 1536, w: 512, h: 512, seed: 97 } };
for (const who in FRESH) FRESH[who].fn = (g) => { const r = rng(FRESH[who].seed), hue = () => r.pick(HUE[who]); g.scale(0.5, 0.5); for (const [y, how] of [[0, 't'], [430, 'h'], [250, 'h']]) { g.save(); g.translate(0, y); years(g, who, FRESH[who].seed + y, how, 1.15); g.restore(); } coat(g, r, 0.8, 0.6, (q) => hand(q, r, 200, 260, 250, hue(), 4)); };
export const muralTex = canvasTex(SHEET, SHEET, (g) => { for (const p of [...PIECES, ...Object.values(FRESH)]) { g.save(); g.beginPath(); g.rect(p.x + 2, p.y + 2, p.w - 4, p.h - 4); g.clip(); g.translate(p.x, p.y); p.fn(g); g.restore(); } });
// ---- where it goes: street fronts and the mouths of the alleys. The Cinders paint the south-west, the Mambas the north-east, and anybody the middle
const spots = [], doors = [], R = rng(83), HQ = Object.fromEntries(C.TILES.filter((t) => t.kind === 'hq').map((t) => [t.fac, t])), rich = (c) => { const r = c >> 16, g = (c >> 8) & 255, b = c & 255; return Math.max(r, g, b) - Math.min(r, g, b) > 0.5 * Math.max(r, g, b); }; let last = [];
function paintAt(x, z, nx, nz, room, u0, color) { // nx, nz: the way the wall faces; u0: the middle of the building, which its bricks are laid from
  const a = Math.hypot(x - HQ.A.x, z - HQ.A.z), b = Math.hypot(x - HQ.B.x, z - HQ.B.z), who = Math.min(a, b) < 520 && R.r() < 0.72 ? (a < b ? 'A' : 'B') : '', L = PIECES.map((p, i) => i).filter((i) => (who ? PIECES[i].who === who : !PIECES[i].who || R.r() < 0.15) && !last.includes(i) && PIECES[i].m <= room); if (!L.length) return;
  const i = R.pick(L), p = PIECES[i], w = Math.min(room, p.m * R.range(0.88, 1.1)), h = Math.min(w * p.h / p.w, 3.3); last = [i, ...last].slice(0, 2); spots.push([x + nx * 0.012, 0.62 + h / 2 + R.range(0.05, Math.max(0.06, 3.3 - h) * 0.6), z + nz * 0.012, nx, nz, h * p.w / p.h, h, u0, i, rich(color) ? 1 : 0]);
}
for (const b of C.buildings) {
  if (b.gone || b.y0 || b.h >= 60) continue; const z = b.z + b.face * b.d / 2, e = R.r() < 0.5 ? -1 : 1; // a service door at one end of the front, and paint on the rest of it
  if (b.w > 7) doors.push([b.x + e * (b.w / 2 - 1.5), 0.06, z + b.face * 0.02, 1, 1, 1, b.face > 0 ? 0 : Math.PI, R.pick([0x3f4a52, 0x5a3a30, 0x3b4b3c, 0x55585c, 0x6a5a3c])]); const free = b.w - 3.4; if (R.r() < 0.55 && free > 2.4) paintAt(b.x - e * 1.3, z, 0, b.face, Math.min(free, 7), b.x, b.color);
}
C.alleys.forEach((a, i) => { for (const s of [1, -1]) for (const b of C.buildings) { // s: the way the wall faces
  const x = b.x + s * b.w / 2; if (b.gone || b.y0 || b.h >= 60 || Math.abs(x - (a.x - s * a.w / 2)) > 0.6 || Math.abs(b.z - a.z) > a.d / 2 || R.r() > 0.6) continue; const out = Math.sign(b.z - a.z) || 1, z = b.z + out * (b.d / 2 - 4.3); if (b.d < 9 || C.dumpsters.some((q) => Math.abs(q.x - x) < 4 && Math.abs(q.z - z) < 4.6)) continue; paintAt(x, z, s, 0, 6.4, b.z, b.color);
} });
for (const b of C.edge) if (R.r() < 0.45 && b.h < 60 && Math.abs(b.nx ? b.z : b.x) < C.MAP - 8) paintAt(b.nx ? b.x - b.nx * b.w / 2 : b.x, b.nz ? b.z - b.nz * b.d / 2 : b.z, -b.nx, -b.nz, 7, b.nx ? b.z : b.x, b.color);
export const murals = spots;
{
  const mat = lit(new THREE.MeshLambertMaterial({ map: muralTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { key: 'mural', vpars: 'attribute vec3 aB; flat varying vec3 vB;', vert: 'vB = aB;', fpars: 'flat varying vec3 vB;' + COURSES, color: `{ float along = vB.z > 0.5 ? vWP.z : vWP.x; vec2 w = vec2(along, vWP.y), q = vec2(along - vB.x + 200.0, vWP.y) / vec2(0.24, 0.08), aa = vec2(fwidth(along) / 0.24, fwidth(vWP.y) / 0.08); float row = floor(q.y), bx = q.x + 0.5 * mod(row, 2.0), dist = length(cameraPosition - vWP), seen = (1.0 - smoothstep(0.12, 0.4, max(aa.x, aa.y))) * vB.y, near = 1.0 - smoothstep(10.0, 34.0, dist);
    float mx = mix(0.1, lines(bx, 0.05, aa.x), 1.0 - smoothstep(0.12, 0.3, aa.y)), joint = vB.y * mix(0.33, 1.0 - (1.0 - mx) * (1.0 - lines(q.y, 0.13, aa.y)), 1.0 - smoothstep(14.0, 42.0, dist)), one = mix(0.5, h21(vec2(floor(bx), row) + 7.0), seen);
    /* paint sits on the face of a brick, thins in the joints, and is gone from the bricks that shed their skin */
    float left = (1.0 - 0.55 * joint) * (0.62 + 0.38 * smoothstep(0.1, 0.55, one)) * mix(0.86, 1.0 - 0.7 * smoothstep(0.6, 0.85, vnoise(w * 17.0) * 0.6 + vnoise(w * 5.0) * 0.4), near) * (0.55 + 0.5 * smoothstep(0.25, 0.7, vnoise(w * 0.55 + 3.0)));
    diffuseColor.a = min(1.0, diffuseColor.a * left * 1.12); diffuseColor.rgb *= (0.8 + 0.2 * one) * (1.0 - 0.2 * joint); }` });
  // each copy looks at its own part of the sheet, so the geometry carries it
  const n = spots.length, P = new Float32Array(n * 12), N = new Float32Array(n * 12), T = new Float32Array(n * 8), B = new Float32Array(n * 12), I = []; spots.forEach(([x, y, z, nx, nz, w, h, u0, i, j], k) => { const p = PIECES[i], rx = nz, rz = -nx; [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([a, b], v) => { const o = k * 4 + v; P.set([x + rx * a * w / 2, y + b * h / 2, z + rz * a * w / 2], o * 3); N.set([nx, 0, nz], o * 3); T.set([(p.x + (a > 0 ? p.w - 2 : 2)) / SHEET, 1 - (p.y + (b > 0 ? 2 : p.h - 2)) / SHEET], o * 2); B.set([u0, j, Math.abs(nx)], o * 3); }); I.push(k * 4, k * 4 + 2, k * 4 + 1, k * 4 + 2, k * 4 + 3, k * 4 + 1); });
  const geo = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['normal', N, 3], ['uv', T, 2], ['aB', B, 3]]) geo.setAttribute(k, new THREE.BufferAttribute(a, s)); geo.setIndex(I); const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m);
  // steel doors, with a frame, a kick plate, a handle, a step and a lamp hood
  scatter(merge([box(1.24, 2.24, 0.1, 0, 1.18, 0.02, 0x3a3c40), box(1.06, 2.1, 0.06, 0, 1.12, 0.07, 0xffffff), box(1.0, 0.28, 0.02, 0, 0.26, 0.105, 0xb4b8bc), box(0.05, 0.22, 0.06, 0.4, 1.06, 0.13, 0xd0d3d6), box(0.09, 0.09, 0.02, 0.4, 1.3, 0.11, 0xd0d3d6), box(1.5, 0.1, 0.5, 0, 0.03, 0.25, 0x77797d), box(0.3, 0.1, 0.24, 0, 2.52, 0.14, 0x2a2c30)]), vcMat, doors, false, 180);
}
// the marks of whoever holds an outpost, on the wall facing the door and out on the street at both ends
const badges = {}; for (const t of C.TILES) if (t.kind === 'gun') badges[t.i] = Object.fromEntries(Object.entries(FRESH).map(([f, p]) => {
  const L = [[C.ROOM.PART - 0.02, -1.5, 1.85, 2.3], [-0.02, -10.4, 2.1, 2.7], [-0.02, 10.4, 2.1, 2.7]].map(([d, l, y, s]) => { const g = new THREE.PlaneGeometry(s, s), u = g.attributes.uv, q = C.spot(t, d, l); for (let i = 0; i < 4; i++) u.setXY(i, (p.x + u.getX(i) * p.w) / SHEET, 1 - (p.y + (1 - u.getY(i)) * p.h) / SHEET); return g.rotateY(t.side * Math.PI / 2).translate(q.x, y, q.z); });
  const pos = [], nor = [], uv = [], ix = []; L.forEach((g, k) => { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array); ix.push(...[...g.index.array].map((i) => i + k * 4)); }); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix);
  const m = new THREE.Mesh(geo, badgeMat()); m.visible = false; m.receiveShadow = true; scene.add(m); return [f, m];
}));
function badgeMat() { return (badgeMat.m ||= lit(new THREE.MeshLambertMaterial({ map: muralTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))); }
export function badge(i, owner) { if (badges[i]) for (const f in badges[i]) badges[i][f].visible = f === owner; }
