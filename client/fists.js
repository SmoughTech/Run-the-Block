// A closed fist. The fingers of a hand bend well enough round a grip, but folding them right up leaves gaps, so when somebody
// puts his fists up the open hands give way to these. Made as a left hand: fingers down (-y), palm to -x, thumb side +z; the wrist is at 0.
import * as THREE from 'three';
const tint = (g, k) => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); const n = g.attributes.position.count, c = new Float32Array(n * 3).fill(k); return { p: g.attributes.position.array, n: g.attributes.normal.array, c }; };
function build() {
  const L = [], add = (g, k = 1) => L.push(tint(g, k));
  { // the back of the hand and the palm, from the wrist to the knuckles
    const R = [[0.012, 0, 0, 0.0235, 0.029], [-0.012, 0, 0.001, 0.0235, 0.03], [-0.045, -0.004, 0.002, 0.026, 0.038], [-0.078, -0.006, 0.0, 0.025, 0.0415], [-0.1, -0.007, 0, 0.019, 0.039]], N = 8, P = [], I = [];
    for (const [y, x, z, a, b] of R) for (let i = 0; i < N; i++) { const t = (i + 0.5) / N * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), q = 1 / Math.max(Math.abs(c), Math.abs(s)) * 0.35 + 0.65; P.push(x + c * a * q, y, z + s * b * q); }
    for (let r = 0; r < R.length - 1; r++) for (let i = 0; i < N; i++) { const a = r * N + i, b = r * N + (i + 1) % N; I.push(a, a + N, b, b, a + N, b + N); } const e = (R.length - 1) * N; for (let i = 1; i < N - 1; i++) I.push(e, e + i + 1, e + i);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(I); const q = g.toNonIndexed(), a = q.attributes.position.array, v = (i) => new THREE.Vector3().fromArray(a, i * 3); if (v(1).sub(v(0)).cross(v(2).sub(v(0))).dot(v(0).setY(0)) < 0) for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; } add(q);
  }
  // four fingers folded over: out from the knuckle, across the front and back in to the palm
  for (const [z, s, k] of [[0.0305, 0.98, 1.02], [0.0098, 1.05, 0.98], [-0.0108, 1, 1.02], [-0.0302, 0.86, 0.98]]) {
    const w = 0.0198 * (s > 0.9 ? 1 : 0.92), S = new THREE.Shape(), O = [[0.0135, -0.08], [0.0165, -0.094], [0.0095, -0.105], [-0.027, -0.1085], [-0.043, -0.103], [-0.05, -0.09], [-0.049, -0.066], [-0.04, -0.056], [-0.02, -0.056], [0.002, -0.07]]; O.forEach(([x, y], i) => { const X = x * (0.55 + 0.45 * s), Y = -0.06 + (y + 0.06) * s; i ? S.lineTo(X, Y) : S.moveTo(X, Y); });
    const b = 0.004, g = new THREE.ExtrudeGeometry(S, { depth: w - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1 }); g.translate(0, 0, z - w / 2 + b); add(g, k);
  }
  { // the thumb, laid across the front of the first two
    const P = [[-0.006, -0.024, 0.026], [-0.026, -0.05, 0.043], [-0.051, -0.076, 0.036], [-0.0605, -0.087, 0.016], [-0.06, -0.092, -0.002]].map((q) => new THREE.Vector3(...q)), R = [0.0165, 0.0155, 0.0132, 0.0118, 0.0085];
    for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], d = b.clone().sub(a), g = new THREE.CylinderGeometry(R[i + 1], R[i], d.length(), 7); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); add(g, 1.01); const j = new THREE.IcosahedronGeometry(R[i + 1] * 1.02, 1); j.translate(b.x, b.y, b.z); add(j, 1.01); }
  }
  return L;
}
const kinds = {}; let raw = null;
export function fistGeo(side, color) {
  const key = side + color.getHexString(); if (kinds[key]) return kinds[key]; raw ||= build(); const m = side === 'L' ? 1 : -1, P = [], N = [], C = [];
  for (const { p, n, c } of raw) for (let i = 0; i < p.length; i += 9) for (const v of m > 0 ? [0, 1, 2] : [0, 2, 1]) { const o = i + v * 3; P.push(p[o] * m, p[o + 1], p[o + 2]); N.push(n[o] * m, n[o + 1], n[o + 2]); C.push(color.r * c[o], color.g * c[o], color.b * c[o]); }
  const g = new THREE.BufferGeometry(); for (const [k, L] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(L), 3)); return (kinds[key] = g);
}
// what colour the back of this hand is, glove or skin
export function handColor(body, bone) { const s = body.attributes.skinIndex, c = body.attributes.color, q = new THREE.Color(0.5, 0.35, 0.25); if (!s || !c) return q; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < s.count; i++) if (s.getX(i) === bone) { r += c.getX(i); g += c.getY(i); b += c.getZ(i); n++; } return n ? q.setRGB(r / n, g / n, b / n) : q; }
