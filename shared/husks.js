export const HUSKS = 4; // how many kinds there are
// A ray against a burnt-out car: the very triangles that are drawn, so that a bullet goes through where the windows were.
// Only faces turned toward the ray count. Returns { t, n } or null. The shapes come from client/husk.js, on the server and in the game alike.
const tree = (T) => {
  const n = T.length / 9, id = Uint32Array.from({ length: n }, (_, i) => i), B = [], nodes = [];
  const mid = (i, a) => T[i * 9 + a] + T[i * 9 + 3 + a] + T[i * 9 + 6 + a];
  const split = (from, to) => { const me = nodes.length, m = [9, 9, 9, -9, -9, -9]; nodes.push([from, to, 0]); for (let k = from; k < to; k++) for (let j = 0; j < 9; j++) { const v = T[id[k] * 9 + j], a = j % 3; if (v < m[a]) m[a] = v; if (v > m[a + 3]) m[a + 3] = v; } B.push(m); if (to - from > 6) { const a = [0, 1, 2].sort((x, y) => m[y + 3] - m[y] - m[x + 3] + m[x])[0], h = (from + to) >> 1; id.subarray(from, to).sort((x, y) => mid(x, a) - mid(y, a)); split(from, h); split(h, to); } nodes[me][2] = nodes.length; };
  if (n) split(0, n); return { T, id, B, nodes }; // nodes: first and last triangle, and where to go on when the box is missed
};
let trees = []; export const fitHusks = (L) => { trees = L.map(tree); };
export function rayHusk(k0, P, Q, far) {
  if (!trees[k0]) return null; const { T, id, B, nodes } = trees[k0]; let best = far, hit = -1;
  for (let k = 0; k < nodes.length;) {
    const m = B[k], [from, to, skip] = nodes[k]; let a0 = 0, a1 = best, ok = true;
    for (let a = 0; a < 3 && ok; a++) { if (Math.abs(Q[a]) < 1e-9) { ok = P[a] >= m[a] && P[a] <= m[a + 3]; continue; } const x = (m[a] - P[a]) / Q[a], y = (m[a + 3] - P[a]) / Q[a]; a0 = Math.max(a0, Math.min(x, y)); a1 = Math.min(a1, Math.max(x, y)); ok = a0 <= a1; }
    if (!ok) { k = skip; continue; } if (skip > k + 1) { k++; continue; }
    for (let i = from; i < to; i++) {
      const o = id[i] * 9, ax = T[o], ay = T[o + 1], az = T[o + 2], ux = T[o + 3] - ax, uy = T[o + 4] - ay, uz = T[o + 5] - az, vx = T[o + 6] - ax, vy = T[o + 7] - ay, vz = T[o + 8] - az;
      const hx = Q[1] * vz - Q[2] * vy, hy = Q[2] * vx - Q[0] * vz, hz = Q[0] * vy - Q[1] * vx, det = ux * hx + uy * hy + uz * hz; if (det < 1e-10) continue;
      const sx = P[0] - ax, sy = P[1] - ay, sz = P[2] - az, u = (sx * hx + sy * hy + sz * hz) / det; if (u < 0 || u > 1) continue; const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (Q[0] * qx + Q[1] * qy + Q[2] * qz) / det; if (v < 0 || u + v > 1) continue;
      const t = (vx * qx + vy * qy + vz * qz) / det; if (t > 0 && t < best) { best = t; hit = o; }
    }
    k = skip;
  }
  if (hit < 0) return null; const o = hit, ux = T[o + 3] - T[o], uy = T[o + 4] - T[o + 1], uz = T[o + 5] - T[o + 2], vx = T[o + 6] - T[o], vy = T[o + 7] - T[o + 1], vz = T[o + 8] - T[o + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; return { t: best, n: [x / l, y / l, z / l] };
}
