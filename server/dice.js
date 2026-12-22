// Two dice in a glass dome over a floor that kicks. Rigid bodies: corners against the floor, the glass and each other.
// Which number is painted on which face is drawn at random, evenly, for every roll, so however they bounce the throw is fair.
import { randomInt } from 'node:crypto';
export const H = 0.055, DOME = 0.4; const DTS = 1 / 240, I = 4 * H * H / 6, G = 9.8, CORNERS = []; for (const x of [-H, H]) for (const y of [-H, H]) for (const z of [-H, H]) CORNERS.push([x, y, z]);
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const rot = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
const norm = (q) => { const l = Math.hypot(...q); return q.map((v) => v / l); }, inv = (q) => [-q[0], -q[1], -q[2], q[3]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const TURNS = []; { const r = Math.SQRT1_2, X = [r, 0, 0, r], Y = [0, r, 0, r], todo = [[0, 0, 0, 1]]; while (todo.length) { const q = todo.pop(); if (TURNS.some((t) => Math.abs(t[0] * q[0] + t[1] * q[1] + t[2] * q[2] + t[3] * q[3]) > 0.99)) continue; TURNS.push(q); todo.push(norm(mul(q, X)), norm(mul(q, Y))); } }
export const FACES = [[0, 1, 0, 1], [1, 0, 0, 2], [0, 0, 1, 3], [0, 0, -1, 4], [-1, 0, 0, 5], [0, -1, 0, 6]]; // which way each number faces on a die that has not been turned
export const topFace = (q) => FACES.map((f) => [rot(q, f)[1], f[3]]).sort((a, b) => b[0] - a[0])[0];
// push body a (and b the other way) at a point, along n
function hit(a, ra, b, rb, n, bounce, mu) {
  const va = cross(a.w, ra), vb = b ? cross(b.w, rb) : null, rel = [0, 1, 2].map((i) => a.v[i] + va[i] - (b ? b.v[i] + vb[i] : 0)), vn = dot(rel, n); if (vn >= 0) return 0;
  const k = (d) => 1 + dot(cross(ra, d), cross(ra, d)) / I + (b ? 1 + dot(cross(rb, d), cross(rb, d)) / I : 0), j = -(1 + (vn < -0.35 ? bounce : 0)) * vn / k(n), go = (d, m) => { const J = d.map((x) => x * m), t = cross(ra, J); for (let i = 0; i < 3; i++) { a.v[i] += J[i]; a.w[i] += t[i] / I; } if (b) { const u = cross(rb, J); for (let i = 0; i < 3; i++) { b.v[i] -= J[i]; b.w[i] -= u[i] / I; } } };
  go(n, j); const tan = rel.map((x, i) => x - n[i] * vn), l = Math.hypot(...tan); if (l > 1e-5) { const d = tan.map((x) => x / l); go(d, -Math.min(mu * j, l / k(d))); } return -vn;
}
function attempt(start) {
  const R = Math.random, r = (a) => (R() * 2 - 1) * a, D = [-1, 1].map((s, i) => ({ p: start ? [...start[i].p] : [s * 0.12, H + 0.01, r(0.08)], v: [0, 0, 0], w: [0, 0, 0], q: start ? [...start[i].q] : norm([0, r(1), 0, 1]) })), frames = [], hits = [];
  const kicks = []; let kt = 0.05; const n = 5 + (R() * 3 | 0); for (let i = 0; i < n; i++) { kicks.push(kt); kt += 0.2 + R() * 0.14; } let calm = 0, loud = 0;
  for (let s = 0; s < 240 * 6; s++) {
    const t = s * DTS; if (kicks.length && t >= kicks[0]) { kicks.shift(); for (const d of D) if (d.p[1] < H * 2.6) { d.v[1] = 1.7 + R() * 0.9; d.v[0] += r(0.8) - d.p[0]; d.v[2] += r(0.8) - d.p[2]; for (let i = 0; i < 3; i++) d.w[i] += r(20); loud = Math.max(loud, 1.4); } }
    for (const d of D) { d.v[1] -= G * DTS; for (let i = 0; i < 3; i++) { d.p[i] += d.v[i] * DTS; d.w[i] *= 0.9985; } const h = DTS / 2, dq = mul([d.w[0] * h, d.w[1] * h, d.w[2] * h, 0], d.q); d.q = norm(d.q.map((x, i) => x + dq[i])); d.c = CORNERS.map((c) => rot(d.q, c)); }
    for (let it = 0; it < 4; it++) {
      for (const d of D) { let low = 0, out = 0, on = null; for (const c of d.c) { const y = d.p[1] + c[1]; if (y < 0) { loud = Math.max(loud, hit(d, c, null, null, [0, 1, 0], 0.38, 0.45)); low = Math.max(low, -y); } const w = [d.p[0] + c[0], y, d.p[2] + c[2]], l = Math.hypot(...w); if (l > DOME) { const m = w.map((x) => -x / l); loud = Math.max(loud, hit(d, c, null, null, m, 0.5, 0.2)); if (l - DOME > out) { out = l - DOME; on = m; } } } d.p[1] += low * 0.3; if (on) for (let i = 0; i < 3; i++) d.p[i] += on[i] * out * 0.5; }
      const [a, b] = D, gap = [0, 1, 2].map((i) => a.p[i] - b.p[i]), far = Math.hypot(...gap); if (far > H * 3.5) continue;
      for (const [m, o] of [[a, b], [b, a]]) for (const c of m.c) { const w = [0, 1, 2].map((i) => m.p[i] + c[i] - o.p[i]), l = rot(inv(o.q), w); if (Math.abs(l[0]) > H || Math.abs(l[1]) > H || Math.abs(l[2]) > H) continue; let ax = 0; for (let i = 1; i < 3; i++) if (Math.abs(l[i]) > Math.abs(l[ax])) ax = i; const nl = [0, 0, 0]; nl[ax] = Math.sign(l[ax]) || 1; const nw = rot(o.q, nl), deep = H - Math.abs(l[ax]); loud = Math.max(loud, hit(m, c, o, w, nw, 0.4, 0.3)); for (let i = 0; i < 3; i++) { m.p[i] += nw[i] * deep * 0.25; o.p[i] -= nw[i] * deep * 0.25; } }
      if (far < H * 2) { const nw = gap.map((x) => x / (far || 1)); hit(a, nw.map((x) => -x * H), b, nw.map((x) => x * H), nw, 0.4, 0.2); for (let i = 0; i < 3; i++) { a.p[i] += nw[i] * (H * 2 - far) * 0.25; b.p[i] -= nw[i] * (H * 2 - far) * 0.25; } }
    }
    if (s % 8 === 0) { if (loud > 0.5) hits.push([frames.length, Math.min(9, Math.round(loud * 3))]); loud = 0; frames.push(D.map((d) => ({ p: [...d.p], q: [...d.q] }))); }
    const still = !kicks.length && D.every((d) => Math.hypot(...d.v) < 0.09 && Math.hypot(...d.w) < 0.9 && topFace(d.q)[0] > 0.998 && d.p[1] < H * 1.1); calm = still ? calm + 1 : 0; if (calm > 24) return { frames, hits, end: D.map((d) => ({ p: d.p, q: d.q })) };
  }
  return null; // one is leaning on the glass or on the other: that throw does not count
}
export function throwDice(from) {
  let t = null, tries = 0; while (!t && tries++ < 20) t = attempt(tries < 6 ? from : null); if (!t) throw new Error('The dice will not settle');
  const turn = [0, 1].map(() => TURNS[randomInt(24)]), end = t.end.map((d, i) => ({ p: d.p, q: norm(mul(d.q, turn[i])) })), dice = end.map((d) => topFace(d.q)[1]);
  return { dice, end, tries, hits: t.hits, frames: t.frames.map((f) => f.flatMap((d, i) => [...d.p.map((v) => Math.round(v * 1000)), ...mul(d.q, turn[i]).map((v) => Math.round(v * 1000))])) };
}
