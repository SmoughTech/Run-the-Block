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
