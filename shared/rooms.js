// Buildings you can walk into: walls made of pieces round real openings, floors with stairs between them, and what is in the rooms.
// Every piece is both what stops a bullet and what is drawn, so what looks open is open.
import { collider } from './solid.js';
export const FL = 3.1, TH = 0.3; // from one floor to the next; how thick the outside walls are
const SURF = { ruin: 'brick', nave: 'concrete', hall: 'brick', house: 'brick', guild: 'brick', brew: 'brick' };
export function open(kind, x, z, w, d, h, o = {}) { return { k: 'bld', kind, x, z, w, d, h, y0: 0, s: 1, v: 0.5, bits: [], wins: [], doors: [], inner: [], stairs: [], floors: [], ...o }; }
const solid = (b, x0, x1, z0, z1, y0, y1, surf) => { const c = collider(b.x + x0, b.x + x1, b.z + z0, b.z + z1, y1, surf, y0 < 0.05 && y1 < 1.4, y0 < 0.05 ? 0 : y0); if (y0 >= 0.05) c.up = true; (b.boxes ||= []).push(c); return c; };
// one outside wall. ops: { a, w, y0, y1, door, glass } with a measured along the wall from its middle; those one over the other share a and w
export function wall(b, side, ops, th = TH, top = () => b.h) {
  const flat = side === 'n' || side === 's', len = flat ? b.w : b.d - 2 * th, mid = (flat ? b.d : b.w) / 2 - th / 2, m = side === 'n' || side === 'w' ? -mid : mid, surf = SURF[b.kind] || 'brick';
  const piece = (a0, a1, y0, y1) => { if (a1 - a0 < 0.03 || y1 - y0 < 0.03) return; const q = flat ? [a0, a1, m - th / 2, m + th / 2] : [m - th / 2, m + th / 2, a0, a1]; solid(b, ...q, y0, y1, surf); b.bits.push({ side, x: (q[0] + q[1]) / 2, z: (q[2] + q[3]) / 2, w: q[1] - q[0], d: q[3] - q[2], y0, y1 }); };
  const cols = new Map(); for (const q of ops) { const k = q.a.toFixed(2); cols.has(k) ? cols.get(k).push(q) : cols.set(k, [q]); } let p = -len / 2;
  for (const L of [...cols.values()].sort((u, v) => u[0].a - v[0].a)) { const { a, w } = L[0], h = top(); piece(p, a - w / 2, 0, h); p = a + w / 2; let y = 0; const over = top(); for (const q of L.sort((u, v) => u.y0 - v.y0)) { if (q.y0 > y) piece(a - w / 2, p, y, Math.min(q.y0, Math.max(over, 0.9))); y = q.y1; const at = flat ? { x: b.x + a, z: b.z + m } : { x: b.x + m, z: b.z + a }; (q.door ? b.doors : b.wins).push({ ...at, w, y0: q.y0, y1: q.y1, along: flat ? 0 : 1, side, door: !!q.door, glass: !!q.glass, whole: over > q.y1 + 0.1 }); } piece(a - w / 2, p, y, over); }
  piece(p, len / 2, 0, top());
}
// a wall between two rooms, with a way through the middle
function partition(b, x, f, z0, z1) { const y = f * FL, h = y + FL - 0.2; for (const [a, c] of [[z0, -0.85], [0.85, z1]]) { solid(b, x - 0.07, x + 0.07, a, c, y, h, 'wood'); b.floors.push({ part: 1, x, z: (a + c) / 2, w: 0.14, d: c - a, y0: y, y1: h }); } solid(b, x - 0.07, x + 0.07, -0.85, 0.85, y + 2.25, h, 'wood'); b.floors.push({ part: 1, x, z: 0, w: 0.14, d: 1.7, y0: y + 2.25, y1: h }); if (!f) b.doors.push({ x: b.x + x, z: b.z, w: 1.7, y0: 0, y1: 2.25, along: 1, in: 1 }); }
const thing = (b, k, x, z, w, d, h, y = 0, ry = 0) => { solid(b, x - w / 2, x + w / 2, z - d / 2, z + d / 2, y, y + h, k === 'stove' || k === 'kettle' ? 'metal' : 'wood'); b.inner.push({ k, x, z, w, d, h, y, ry }); };
const RUN = [-4.6, 0], WIDE = 1.25; // each flight climbs along one of the end walls, by turns
export function storeys(b, n, seed) {
  const X = b.w / 2 - TH, Z = b.d / 2 - TH, slab = (x0, x1, z0, z1, y) => { if (x1 - x0 < 0.05 || z1 - z0 < 0.05) return; solid(b, x0, x1, z0, z1, y - 0.2, y, 'wood'); b.floors.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y0: y - 0.2, y1: y }); };
  for (let f = 0; f < n; f++) {
    const y = f * FL, e = f % 2 ? 1 : -1; if (f < n - 1) { const a = e * Z, c = e * (Z - WIDE), z0 = Math.min(a, c), z1 = Math.max(a, c), r = solid(b, RUN[0], RUN[1], z0, z1, y, y + FL, 'wood'); r.ramp = { x0: b.x + RUN[0], len: RUN[1] - RUN[0], y0: y, y1: y + FL }; b.stairs.push({ x: (RUN[0] + RUN[1]) / 2, z: (z0 + z1) / 2, w: RUN[1] - RUN[0], d: WIDE, y0: y, y1: y + FL, e });
      const up = y + FL; slab(-X, X, e > 0 ? -Z : z1, e > 0 ? z0 : Z, up); slab(-X, RUN[0], z0, z1, up); slab(RUN[1], X, z0, z1, up);
      solid(b, RUN[0], RUN[1] - 0.05, (e > 0 ? z0 : z1) - 0.04, (e > 0 ? z0 : z1) + 0.04, up, up + 0.95, 'wood'); b.floors.push({ rail: 1, x: (RUN[0] + RUN[1]) / 2, z: e > 0 ? z0 : z1, w: RUN[1] - RUN[0], d: 0.08, y0: up, y1: up + 0.95 }); }
    else slab(-X, X, -Z, Z, y + FL); // the ceiling
    if (b.kind !== 'brew' && (seed + f) % 3) partition(b, 2, f, -Z, Z);
  }
}
export function furnish(b, n, seed) {
  const X = b.w / 2 - TH, Z = b.d / 2 - TH; if (b.kind === 'brew') { for (const e of [-1, 1]) { thing(b, 'kettle', 3.6, e * 3.9, 2.2, 2.2, 2.3); thing(b, 'barrels', -X + 0.6, e * 4.2, 1, 2.6, 1.1); } }
  for (let f = 0; f < n; f++) { const y = f * FL, k = (seed + f * 3) % 4; if (b.kind === 'guild' || (b.kind === 'brew' && f)) { thing(b, 'desk', 4.6, -3, 0.8, 1.6, 0.78, y); thing(b, 'desk', 4.6, 3, 0.8, 1.6, 0.78, y); thing(b, 'shelf', -X + 0.25, 1.5, 0.45, 1.1, 1.9, y); thing(b, 'table', -2.6, f % 2 ? -3 : 3, 2.2, 1, 0.78, y); continue; } if (b.kind === 'brew') continue;
    if (!f) { thing(b, 'table', -2.8, 2.7, 1.7, 0.95, 0.78, y); thing(b, 'stove', X - 0.45, -Z + 0.5, 0.8, 0.8, 1, y); thing(b, 'dresser', X - 0.3, Z - 0.7, 0.5, 1.2, 0.95, y); }
    else { thing(b, 'bed', X - 0.65, k & 1 ? Z - 1.6 : 1.9 - Z, 1.1, 2, 0.55, y); thing(b, 'shelf', -X + 0.3, 1.75, 0.5, 1.1, 1.9, y); if (k > 1) thing(b, 'table', -2.4, f % 2 ? -3.1 : 3.1, 1.1, 0.8, 0.76, y); } }
}
// every floor's windows for one wall, and the ways in on the ground
export const sash = (as, n, o = {}) => { const L = []; for (let f = 0; f < n; f++) for (const a of as) { if (!f && (o.doors || []).includes(a)) { L.push({ a, w: 1.5, y0: 0, y1: 2.3, door: 1 }); continue; } if (o.skip?.(a, f)) continue; L.push({ a, w: (o.doors || []).includes(a) ? 1.5 : o.w || 1.1, y0: f * FL + 1, y1: f * FL + (o.tall || 2.35), glass: 1 }); } return L; };
