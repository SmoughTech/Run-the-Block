// A way out for anybody who has stopped getting anywhere. The streets need no path (see route in shared/city.js); this is a
// search of the ground close by, run only for a walker who has made no headway for some seconds.
import { collide, route, aimed, land } from '../shared/city.js';
import { d2 } from './util.js';
const CELL = 0.5, N = 113, H = N >> 1, REACH = H * CELL; // fifty-six metres across
const seen = new Int32Array(N * N), cost = new Float32Array(N * N), from = new Int32Array(N * N), open = new Int8Array(N * N), _p = { x: 0, z: 0, y: 0 }; let run = 0, deep = 0; // deep: how far down whoever is asking is
const DIR = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]];
const clear = (x, z) => { _p.x = x; _p.z = z; _p.y = deep; if (land.on && deep === 0 && land.open(x, z) > 0.4) return false; collide(_p, 0.37); return Math.abs(_p.x - x) + Math.abs(_p.z - z) < 0.02; };
const straight = (a, b) => { const d = d2(a, b), k = Math.ceil(d / 0.3); for (let i = 1; i < k; i++) if (!clear(a.x + (b.x - a.x) * i / k, a.z + (b.z - a.z) * i / k)) return false; return true; };
// the corners of a walk to the reachable spot nearest gx, gz; empty when he is already as near as he can get
export function findWay(x, z, gx, gz) {
  deep = land.on && land.dig(x, z, false) > 0.4 ? -land.dig(x, z, false) : 0; run++; const heap = [], at = (i) => ({ x: x + (i % N - H) * CELL, z: z + (((i / N) | 0) - H) * CELL }), h = (i) => { const p = at(i); return Math.hypot(p.x - gx, p.z - gz); }, start = H * N + H;
  const push = (f, i) => { let k = heap.push([f, i]) - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[k][0]) break; [heap[c], heap[k]] = [heap[k], heap[c]]; k = c; } } return top; };
  const free = (i) => { if (seen[i] !== run) { seen[i] = run; cost[i] = 1e9; const p = at(i); open[i] = clear(p.x, p.z) ? 1 : 0; } return open[i]; };
  free(start); open[start] = 1; cost[start] = 0; from[start] = -1; push(h(start), start); let best = start, bh = h(start);
  while (heap.length) {
    const [f, i] = pop(), g = cost[i], hi = h(i); if (f > g + hi + 0.01) continue; if (hi < bh) { bh = hi; best = i; if (hi < CELL) break; } const cx = i % N, cz = (i / N) | 0;
    for (const [dx, dz, w] of DIR) { const nx = cx + dx, nz = cz + dz; if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue; const j = nz * N + nx; if (!free(j) || (dx && dz && !(free(cz * N + nx) && free(nz * N + cx)))) continue; const c = g + w * CELL; if (c < cost[j] - 1e-4) { cost[j] = c; from[j] = i; push(c + h(j), j); } }
  }
  if (best === start) return []; const L = []; for (let i = best; i >= 0; i = from[i]) L.unshift(at(i));
  const out = []; let a = L[0], k = 1; while (k < L.length) { let j = Math.min(L.length - 1, k + 24); while (j > k && !straight(a, L[j])) j--; out.push(L[j]); a = L[j]; k = j + 1; } return out;
}
// Which way to walk to get to q, or null when he is there. n.way, while he has one, comes before the usual rules.
export function walk(g, n, q, out) {
  const W = n.way; if (W) {
    if (Math.hypot(W.gx - q.x, W.gz - q.z) > 3 || (W.t -= 1 / 30) < 0) n.way = null;
    else { while (W.pts.length && d2(n, W.pts[0]) < 0.45) W.pts.shift(); const p = W.pts[0]; if (p) { const d = d2(n, p); out.x = (p.x - n.x) / d; out.z = (p.z - n.z) / d; return out; } n.way = null; if (W.end) { n.near = { x: q.x, z: q.z }; } }
  }
  if (n.near) { if (n.near.x === q.x && n.near.z === q.z) return null; n.near = null; } // as close as anybody can get
  return route(n.x, n.z, q.x, q.z, n.lane, out);
}
// called for whoever is trying to walk somewhere: four metres in a fair time, or he looks for another way
export function headway(g, n, q, v, dt) {
  const M = (n.mark ||= { x: n.x, z: n.z, t: 0 }); if (Math.hypot(n.x - M.x, n.z - M.z) > 4) { M.x = n.x; M.z = n.z; M.t = 0; return; }
  M.t += dt; if (M.t > 4) n.slip = g.time + 2; /* held up by somebody in a tight spot: they squeeze past each other */ if (M.t < 4.2 + 3 / Math.max(1, v) || g.sought === g.tickN) return; g.sought = g.tickN; M.t = 0; M.x = n.x; M.z = n.z;
  aimed.x = q.x; aimed.z = q.z; n.lane.hn = 0; route(n.x, n.z, q.x, q.z, n.lane, { x: 0, z: 0 }); const end = Math.max(Math.abs(q.x - n.x), Math.abs(q.z - n.z)) < REACH - 1, t = end ? q : aimed, pts = findWay(n.x, n.z, t.x, t.z);
  n.way = { pts, gx: q.x, gz: q.z, t: 40, end };
}
// people give each other room: a step to the right for whoever is coming or standing ahead
export function mind(g, n, d) {
  if (n.slip > g.time) return; deep = 0;
  if ((g.tickN + n.id) % 4 === 0) { n.aside = 0; for (const m of g.actors) { const dx = m.x - n.x, dz = m.z - n.z; if (dx > 2 || dx < -2 || dz > 2 || dz < -2 || m === n || m.dead || m.car || m.y > 0.8) continue; const f = dx * d.x + dz * d.z, u = dx * d.z - dz * d.x; if (f < 0.1 || f > 1.9 || Math.abs(u) > 0.75) continue; const same = m.speed > 0.6 && Math.sin(m.yaw) * d.x + Math.cos(m.yaw) * d.z > 0.4; if (same) continue; const fits = (k) => clear(n.x + d.z * k * 0.45, n.z - d.x * k * 0.45), k = u < -0.35 ? 1 : -1; n.aside = fits(k) ? k : fits(-k) ? -k : 0; break; } } /* never into a wall or a parked car */
  if (!n.aside) return; const s = n.aside * 0.75, x = d.x, z = d.z, l = Math.hypot(1, s); d.x = (x + z * s) / l; d.z = (z - x * s) / l;
}
