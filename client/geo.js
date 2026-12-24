// Small geometry kit: faceted lofts and boxes with baked colours, merged into one mesh.
import * as THREE from 'three';
const _c = new THREE.Color();
export function paint(g, color) { if (g.index) g = g.toNonIndexed(); g.computeVertexNormals(); _c.set(color); { const l = _c.r * 0.3 + _c.g * 0.59 + _c.b * 0.11, k = 0.8; _c.setRGB(l + (_c.r - l) * k, l + (_c.g - l) * k, l + (_c.b - l) * k); } const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; }
export function merge(list) { let n = 0; for (const g of list) n += g.attributes.position.count; const out = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const a = new Float32Array(n * 3); let o = 0; for (const g of list) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, 3)); } return out; }
const place = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); return g.translate(x, y, z); };
export const box = (w, h, d, x, y, z, c, rx, ry, rz) => paint(place(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz), c);
export const cyl = (r0, r1, h, x, y, z, c, rx, ry, rz, seg = 8) => paint(place(new THREE.CylinderGeometry(r0, r1, h, seg), x, y, z, rx, ry, rz), c);
// rings: [y, half width, half depth, x offset, z offset]; sq > 2 squares the outline off
export function loft(rings, c, seg = 10, sq = 2.6) {
  const p = [], R = rings.map(([y, rx, rz, ox = 0, oz = 0]) => Array.from({ length: seg }, (_, i) => { const a = (i + 0.5) / seg * Math.PI * 2, s = Math.sin(a), k = Math.cos(a), f = (v) => Math.sign(v) * Math.abs(v) ** (2 / sq); return [ox + f(s) * rx, y, oz + f(k) * rz]; }));
  const tri = (a, b, d) => p.push(...a, ...b, ...d), mid = (r, i) => [rings[i][3] || 0, rings[i][0], rings[i][4] || 0];
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < seg; i++) { const n = (i + 1) % seg, a = R[j][i], b = R[j][n], d = R[j + 1][i], e = R[j + 1][n]; tri(a, b, e); tri(a, e, d); }
  const T = R.length - 1; for (let i = 0; i < seg; i++) { const n = (i + 1) % seg; tri(mid(R, 0), R[0][n], R[0][i]); tri(mid(R, T), R[T][i], R[T][n]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); return paint(g, c);
}
export function rng(seed) { let s = (seed * 7919 + 13) % 2147483647 || 1; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; r(); r(); return { r, pick: (a) => a[(r() * a.length) | 0], range: (a, b) => a + r() * (b - a) }; }
export function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
// Two boxes with faces in one plane fight over which is seen, and flicker. This finds every such pair of different colours in a list of
// { a: [x, y, z], b: [x, y, z], c } (its low and high corners) and stands the smaller face out from the larger one by the thickness of paint
export function settle(list, gap = 0.005) {
  const F = new Map(); for (const q of list) for (let x = 0; x < 3; x++) for (const e of ['a', 'b']) { const u = (x + 1) % 3, v = (x + 2) % 3, k = x + e, f = { q, x, e, o: q[e][x], u0: q.a[u], u1: q.b[u], v0: q.a[v], v1: q.b[v] }; f.s = (f.u1 - f.u0) * (f.v1 - f.v0); F.has(k) ? F.get(k).push(f) : F.set(k, [f]); }
  for (const [k, L] of F) { const S = k[1] === 'b' ? 1 : -1, near = new Map(), cell = (o) => Math.round(o / 0.02); L.sort((m, n) => n.s - m.s);
    for (const f of L) { let o = f.o; const by = []; for (const c of [-1, 0, 1]) for (const p of near.get(cell(f.o) + c) || []) if (p.q.c !== f.q.c && Math.min(p.u1, f.u1) - Math.max(p.u0, f.u0) > 0.002 && Math.min(p.v1, f.v1) - Math.max(p.v0, f.v0) > 0.002) by.push(p.now); by.sort((m, n) => (m - n) * S);
      for (const p of by) if (Math.abs(p - o) < gap * 0.95) o = p + S * gap; f.now = o; const c = cell(o); near.has(c) ? near.get(c).push(f) : near.set(c, [f]); } }
  for (const L of F.values()) for (const f of L) f.q[f.e][f.x] = f.now; return list;
}
