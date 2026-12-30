// What everything solid is made of, whichever map is being played: boxes in a grid, cars that move, and the questions the
// rest of the game asks of them (what is in the way, what is underfoot, what a bullet meets).
import { clamp } from './config.js';
import { rayCar, rollH, PIVOT, MODELS, shapeOf } from './carshape.js';
import { rayHusk } from './husks.js';
export const MAP = 500, SW = 3.5, cars = [];
// storeys and stairs. A map with rooms in it answers these two for itself
export const FH = 3.6, STAIR = [11.9, 13.4], RUN = [0.5, 6.9], depthIn = (t, x) => (t.faceX - x) * t.side, indoors = { roomOf: () => null, inside: () => null };
export const rampH = (k, l) => (k + clamp((RUN[1] - l) / (RUN[1] - RUN[0]), 0, 1)) * FH;

// The lie of the land. Heights everywhere are above the ground somebody is on; land.at says how high that ground is, and
// land.dig how far down it has been dug. A flat map leaves all this alone.
export const land = { on: false, at: () => 0, dig: () => 0, wall: () => false, open: () => 0, wet: () => 0, ride: () => 0, top: 0 };
const surf = (x, z) => land.at(x, z) - land.dig(x, z);
// a height above the ground at a, as a height above the ground at b
export const shift = (ax, az, bx, bz) => (land.on ? land.at(ax, az) - land.at(bx, bz) : 0);
// ---- colliders in a spatial hash -------------------------------------------
const HC = 25, HN = 46, HOFF = 575, hash = Array.from({ length: HN * HN }, () => []); let stamp = 0;
const hcell = (v) => clamp(Math.floor((v + HOFF) / HC), 0, HN - 1), cellAt = (x, z) => hash[hcell(z) * HN + hcell(x)];
export const boxes = [];
// a flight of stairs is a box with a slope for a top: ramp: { x0, len, y0, y1 }, climbing toward +x
// the level floor (a bridge's deck) these feet are on, if any
export const levelAt = (x, z, y) => { for (const b of cellAt(x, z)) if (b.level && b.deck && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && Math.abs(b.h - land.at(x, z) - y) < 0.7) return b; return null; };
export const topOf = (b, x) => { const r = b.ramp; return r.y0 + clamp((x - r.x0) / r.len, 0, 1) * (r.y1 - r.y0); };
// cars that have been driven: turned boxes that move. The server and each client keep this list up to date.
export const movers = [];
// y0 > 0 is something overhead (a ceiling, the top of a door): only bullets care
export function collider(x0, x1, z0, z1, h, surf = 'concrete', low = false, y0 = 0) {
  const b = { minX: x0, maxX: x1, minZ: z0, maxZ: z1, h, y0, surf, low, off: false, stamp: 0, g: land.at((x0 + x1) / 2, (z0 + z1) / 2) }; boxes.push(b);
  for (let cz = hcell(z0 - 13); cz <= hcell(z1 + 13); cz++) for (let cx = hcell(x0 - 13); cx <= hcell(x1 + 13); cx++) hash[cz * HN + cx].push(b);
  return b;
}

const LIM = MAP + SW - 0.4;
// pushes a circle at p.x, p.z out of anything solid. p.y (if any) is how high its feet are: they clear what is below them.
// skip: a car that is asking about itself, or true to ask only about what never moves. Neither is stopped by loose things
export function collide(p, r, skip = null) {
  p.x = clamp(p.x, -LIM, LIM); p.z = clamp(p.z, -LIM, LIM); let y = (p.y || 0) + STEP, hit = null; if (land.on && skip && skip !== true) y += land.ride(p.x, p.z) - land.at(p.x, p.z); /* a car on a bridge is up on its deck */ if (land.on) { if (skip && skip !== true) { /* a car stays out of the trenches */ if (land.open(p.x, p.z) > 0.4) { hit = skip; const o = land.out(p.x, p.z); p.x = o.x; p.z = o.z; } } else if (land.wall(p, r, p.y || 0)) hit = land; }
  for (const b of cellAt(p.x, p.z)) {
    const lv = b.level ? land.at(p.x, p.z) : 0; /* level: its heights are heights in the world, not heights above the ground under it */ if (b.off || b.h - lv <= y || (b.loose && skip) || (b.y0 && !(b.up && b.y0 - lv < y + 1.2))) continue;
    const nx = clamp(p.x, b.minX, b.maxX), nz = clamp(p.z, b.minZ, b.maxZ), dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r || (b.ramp && topOf(b, nx) <= y)) continue; hit = b;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = nx + dx / d * r; p.z = nz + dz / d * r; }
    else { const l = p.x - b.minX, rr = b.maxX - p.x, n = p.z - b.minZ, f = b.maxZ - p.z, m = Math.min(l, rr, n, f); if (m === l) p.x = b.minX - r; else if (m === rr) p.x = b.maxX + r; else if (m === n) p.z = b.minZ - r; else p.z = b.maxZ + r; }
  }
  const rm = indoors.roomOf(p.x, p.z); if (rm && rm.tall) { // the stairs: solid from the side and from the high end
    const d = depthIn(rm, p.x), l = p.z - rm.shopZ; if (d > STAIR[0] - r && l > RUN[0] - r && l < RUN[1]) for (let k = 0; k < 3; k++) { const h = rampH(k, l); if (h <= y || h - 0.35 > y + 1.4) continue; if (d > STAIR[0] && l < RUN[0]) p.z = rm.shopZ + RUN[0] - r; else p.x = rm.faceX - rm.side * (STAIR[0] - r); hit = rm; break; }
  }
  if (skip !== true) for (const m of movers) {
    if (m === skip || m.h <= y) continue; const dx = p.x - m.x, dz = p.z - m.z; if (dx * dx + dz * dz > 9) continue;
    const s = Math.sin(m.yaw), c = Math.cos(m.yaw), u = dx * c - dz * s, v = dx * s + dz * c, nu = clamp(u, -m.hw, m.hw), nv = clamp(v, -m.hl, m.hl); let eu = u - nu, ev = v - nv; const d2 = eu * eu + ev * ev;
    if (d2 >= r * r) continue; let k; hit = m;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); k = r - d; eu /= d; ev /= d; } else { const du = m.hw - Math.abs(u), dv = m.hl - Math.abs(v); if (du < dv) { eu = Math.sign(u) || 1; ev = 0; k = du + r; } else { eu = 0; ev = Math.sign(v) || 1; k = dv + r; } }
    p.x += (eu * c + ev * s) * k; p.z += (-eu * s + ev * c) * k;
  }
  return hit;
}
export const STEP = 0.3;
// the highest thing under these feet
export function groundAt(x, z, y, r = 0.22) {
  let g = land.on ? -land.dig(x, z) : 0; const rm = indoors.roomOf(x, z); if (rm && rm.tall && depthIn(rm, x) > STAIR[0] - 0.05) { const l = z - rm.shopZ; if (l > RUN[0] - 0.02 && l < RUN[1]) for (let k = 0; k < 3; k++) { const h = rampH(k, l); if (h <= y + STEP) g = h; } }
  for (const b of cellAt(x, z)) { if (b.off || (b.y0 && !b.up) || !(x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r)) continue; const t = b.ramp ? topOf(b, x) : b.level ? b.h - land.at(x, z) : b.h; if (t > g && t <= y + STEP + (b.level ? 0.6 : 0)) g = t; /* the ground falls away under a deck faster than a step is high */ } return g;
}
// What is in the way along a flat ray, for climbing over: { t, out, nx, nz, h, car, hood, side }. t and out are where the ray enters and leaves it.
const CAR_TOP = 1.52, lidAt = (v) => (v > 0 ? 0.99 - Math.max(0, v - 0.92) * 0.085 : 1 - Math.max(0, -1.4 - v) * 0.11); // the hood and the trunk fall away a little toward the ends of the car
export function ledge(ax, az, dx, dz, maxT, y) {
  if (land.on && y < -0.3) { for (let t = 0.1; t <= maxT + 0.2; t += 0.05) { const h = -land.dig(ax + dx * t, az + dz * t); if (h > y + STEP) return h < -0.3 ? null : { t, out: t + 2, nx: -dx, nz: -dz, h, car: false, hood: false, side: true }; } return null; } // out of a trench
  let best = maxT, out = null; const F = 14, street = y < FH * 2 && !indoors.inside(ax, az, Math.max(y, FH));
  const car = (c, hw, hl) => { const M = shapeOf(c); if (M.cover) return; /* too tall to climb */ const rx = ax - c.x, rz = az - c.z; if (rx * rx + rz * rz > 25) return; const s = Math.sin(c.yaw), k = Math.cos(c.yaw), u = rx * k - rz * s, v = rx * s + rz * k, du = dx * k - dz * s, dv = dx * s + dz * k; if (!slab(u, du, -hw, hw, v, dv, -hl, hl, best) || H.ax < 0) return;
    const t = H.t, a = H.ax, p = a ? 0 : H.sg, q = a ? H.sg : 0; slab(u + du * F, -du, -hw, hw, v + dv * F, -dv, -hl, hl, F); const e = F - H.t, mid = v + dv * (t + e) / 2, hood = mid > M.hood[0] || mid < M.deck[0], h = M !== MODELS.car ? (mid > M.hood[0] ? M.hood[1] : hood ? M.deck[1] : M.ROOF + 0.05) : hood ? lidAt(mid) : CAR_TOP + (c.police && Math.abs(mid + 0.25) < 0.36 ? 0.14 : c.color === 0xf2b818 && Math.abs(mid + 0.25) < 0.3 ? 0.16 : 0); /* over the light bar, or the sign on a taxi */ if (h <= y + STEP) return; best = t; out = { t, out: e, nx: p * k + q * s, nz: -p * s + q * k, h, car: true, hood, side: a === 0 }; };
  for (const cell of new Set([cellAt(ax, az), cellAt(ax + dx * maxT, az + dz * maxT)])) for (const b of cell) {
    if (b.off || b.ramp || b.level || (b.y0 && !(b.up && b.y0 < y + 1.5)) || b.h <= y + STEP) continue; if (b.car !== undefined) { car(cars[b.car], 0.9, 2.15); continue; }
    if (!slab(ax, dx, b.minX, b.maxX, az, dz, b.minZ, b.maxZ, best) || H.ax < 0) continue; const t = H.t, a = H.ax, g = H.sg; slab(ax + dx * F, -dx, b.minX, b.maxX, az + dz * F, -dz, b.minZ, b.maxZ, F);
    best = t; out = { t, out: F - H.t, nx: a ? 0 : g, nz: a ? g : 0, h: b.wall && street ? 99 : b.h, car: false, hood: false, side: true };
  }
  for (const m of movers) if (Math.abs(m.ro || 0) < 0.3 && Math.hypot(m.vx || 0, m.vz || 0) < 2) car(m, m.hw, m.hl);
  return out;
}
const H = { t: 0, ax: 0, sg: 0 };
function slab(O0, D0, a0, b0, O1, D1, a1, b1, best) { // a flat ray against a rectangle
  let t0 = 0, t1 = best, ax = -1;
  if (Math.abs(D0) < 1e-9) { if (O0 < a0 || O0 > b0) return false; } else { const p = (a0 - O0) / D0, q = (b0 - O0) / D0, lo = Math.min(p, q); if (lo > t0) { t0 = lo; ax = 0; } t1 = Math.min(t1, Math.max(p, q)); if (t0 > t1) return false; }
  if (Math.abs(D1) < 1e-9) { if (O1 < a1 || O1 > b1) return false; } else { const p = (a1 - O1) / D1, q = (b1 - O1) / D1, lo = Math.min(p, q); if (lo > t0) { t0 = lo; ax = 1; } t1 = Math.min(t1, Math.max(p, q)); if (t0 > t1) return false; }
  H.t = t0; H.ax = ax; H.sg = ax === 0 ? -Math.sign(D0) : ax === 1 ? -Math.sign(D1) : 0; return true;
}
// first box along a flat ray; low cover is ignored unless asked for
// fy: how high the feet are of whoever is looking, once that is upstairs
const aloft = (b, fy, min) => !b.level && b.h >= fy + min && (!b.y0 || (b.up && b.y0 < fy + 1.5));
export function castBoxes(ax, az, dx, dz, maxT, minH = 0, skipLow = true, fy = 0) {
  let best = maxT; stamp++;
  for (let s = 0; s <= best + 12; s += 12) for (const b of cellAt(ax + dx * s, az + dz * s)) {
    if (b.stamp === stamp) continue; b.stamp = stamp; if (b.off || b.ramp || (b.low && skipLow) || (b.wire && minH < 2) /* a wire fence is seen through, but nobody plans a walk through it */ || (fy > 3 ? !aloft(b, fy, minH || 0.3) : b.y0 || b.h < minH)) continue;
    if (slab(ax, dx, b.minX, b.maxX, az, dz, b.minZ, b.maxZ, best)) best = H.t;
  }
  if (minH < 1.49 && fy < 3) for (const m of movers) { const rx = m.x - ax, rz = m.z - az, al = rx * dx + rz * dz; if (al < -3 || al > best + 3 || Math.abs(rx * dz - rz * dx) > 3) continue; const s = Math.sin(m.yaw), c = Math.cos(m.yaw); if (slab(-rx * c + rz * s, dx * c - dz * s, -m.hw, m.hw, -rx * s - rz * c, dx * s + dz * c, -m.hl, m.hl, best)) best = H.t; }
  return best;
}
export const HUSK_COVER = 0.82, CAR_COVER = 0.92; // you can see through the windows, so only what is below them hides you
// something to hide behind along a flat ray: { t, nx, nz, h, low } or null. Poles and trees are too thin.
export function castCover(ax, az, dx, dz, maxT, fy = 0) {
  let best = maxT, out = null; stamp++;
  for (let s = 0; s <= best + 12; s += 12) for (const b of cellAt(ax + dx * s, az + dz * s)) {
    if (b.stamp === stamp) continue; b.stamp = stamp; if (b.off || b.ramp || (fy > 3 ? !aloft(b, fy, 0.75) : b.y0 || b.h < 0.75) || (b.maxX - b.minX < 0.45 && b.maxZ - b.minZ < 0.45)) continue;
    if (slab(ax, dx, b.minX, b.maxX, az, dz, b.minZ, b.maxZ, best) && H.ax >= 0) { best = H.t; out = { t: best, nx: H.ax ? 0 : H.sg, nz: H.ax ? H.sg : 0, h: b.husk !== undefined ? HUSK_COVER : b.car === undefined ? b.h - (fy > 3 ? fy : 0) : CAR_COVER, low: b.h - (fy > 3 ? fy : 0) < 1.6 }; }
  }
  if (fy < 3) for (const m of movers) { const rx = m.x - ax, rz = m.z - az; if (rx * rx + rz * rz > (best + 3) ** 2) continue; const s = Math.sin(m.yaw), c = Math.cos(m.yaw); if (slab(-rx * c + rz * s, dx * c - dz * s, -m.hw, m.hw, -rx * s - rz * c, dx * s + dz * c, -m.hl, m.hl, best) && H.ax >= 0) { best = H.t; const u = H.ax ? 0 : H.sg, v = H.ax ? H.sg : 0; out = { t: best, nx: u * c + v * s, nz: -u * s + v * c, h: shapeOf(m).cover || CAR_COVER, low: !shapeOf(m).cover }; } }
  return out;
}
// is there a rise in the ground between two points, each so far above the ground there?
export function hill(ax, az, ya, bx, bz, yb) {
  const l = Math.hypot(bx - ax, bz - az), A = land.at(ax, az) + ya, B = land.at(bx, bz) + yb; if (l < 0.5) return false; const bad = (t) => A + (B - A) * t < surf(ax + (bx - ax) * t, az + (bz - az) * t);
  for (const d of [0.7, 1.2, 1.9, 2.8]) if (d < l && (bad(d / l) || bad(1 - d / l))) return true; for (let d = 5; d < l; d += 4) if (bad(d / l)) return true; return false;
}
export function los2D(ax, az, bx, bz, minH = 0, fy = 0, ya = fy + 1.5, yb = fy + 1.25) { const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1; if (land.on && hill(ax, az, ya, bx, bz, yb)) return false; return castBoxes(ax, az, dx / l, dz / l, l, minH, true, fy) >= l - 1e-6; }
// which way the surface that was hit faces, as one number: 0 up, 1 to 4 along the streets, and from 10 any way at all (a burnt-out car)
export const faceOf = (h) => (h.husk ? 10 + (Math.round(Math.atan2(h.nx, h.nz) / Math.PI * 32) + 64) % 64 * 33 + Math.round(Math.asin(Math.max(-1, Math.min(1, h.ny))) / Math.PI * 32) + 16 : h.nx ? (h.nx > 0 ? 1 : 2) : h.nz ? (h.nz > 0 ? 3 : 4) : 0);
export const faceDir = (k) => { const a = Math.floor((k - 10) / 33) * Math.PI / 32, e = ((k - 10) % 33 - 16) * Math.PI / 32, c = Math.cos(e); return [Math.sin(a) * c, Math.sin(e), Math.cos(a) * c]; };
// a bullet against the scenery; returns distance, normal, surface and the car it struck, if any
// at(m), if given, says where a moving car was. A car that is hit comes with shell: how the ray met it (see carshape.js).
// where a ray meets the ground: long strides while it is well above it, short ones close to it and down in anything dug
function ground(o, d, y0, hl, maxT, hit) {
  if (hl < 1e-6) { if (d.y < 0) { hit.t = Math.min(maxT, y0 - surf(o.x, o.z)); hit.surf = 'dirt'; } return; } let t = 0; const e = 0.02;
  for (let i = 0; i < 400 && t < maxT; i++) {
    const x = o.x + d.x * t, z = o.z + d.z * t, y = y0 + d.y * t, up = y - land.at(x, z); if (up > 0 && d.y >= 0 && y > land.top) return; const h = up > 0.02 ? up : y - surf(x, z);
    if (h <= 0) { if (i === 0) { t += 0.05; continue; } let a = Math.max(0, t - hit.k), b = t; for (let k = 0; k < 9; k++) { const m = (a + b) / 2; if (y0 + d.y * m < surf(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; } hit.t = a; hit.surf = 'dirt';
      const X = o.x + d.x * a, Z = o.z + d.z * a, gx = surf(X + e, Z) - surf(X - e, Z), gz = surf(X, Z + e) - surf(X, Z - e); if (Math.abs(gx) > 0.2 || Math.abs(gz) > 0.2) { hit.ny = 0; if (Math.abs(gx) > Math.abs(gz)) hit.nx = -Math.sign(d.x); else hit.nz = -Math.sign(d.z); } return; }
    hit.k = up > 0.02 ? Math.min(3, Math.max(0.12, h * 0.8)) : 0.12; t += hit.k;
  }
}
const _mn = [0, 0, 0], _mx = [0, 0, 0];
export function cast3D(o, d, maxT, skip = null, at = null) {
  const hit = { t: Infinity, nx: 0, ny: 1, nz: 0, surf: 'concrete', car: null, shell: null, husk: false, ci: -1 }; stamp++; let best = maxT;
  const hl = Math.hypot(d.x, d.z), lo = land.at(o.x, o.z); if (!land.on) { if (d.y < -1e-6) { const tg = -o.y / d.y; if (tg < best) { best = tg; hit.t = tg; } } } else ground(o, d, lo + o.y, hl, best, hit); if (hit.t < best) best = hit.t; const O = [o.x, o.y + lo, o.z], D = [d.x, d.y, d.z]; let ax = 1, t0 = 0, te = 0;
  const cube = (P, Q) => { t0 = te = 0; let t1 = best; ax = 1; for (let a = 0; a < 3; a++) { if (Math.abs(Q[a]) < 1e-9) { if (P[a] < _mn[a] || P[a] > _mx[a]) return false; continue; } let ta = (_mn[a] - P[a]) / Q[a], tb = (_mx[a] - P[a]) / Q[a]; if (ta > tb) { const q = ta; ta = tb; tb = q; } if (ta > t0) { t0 = ta; ax = a; } t1 = Math.min(t1, tb); if (t0 > t1) return false; } te = t1; return t0 > 0; };
  const shell = (m, i, mover) => { const s = Math.sin(m.yaw), c = Math.cos(m.yaw), rx = o.x - m.x, rz = o.z - m.z, P = [rx * c - rz * s, o.y + lo - land.at(m.x, m.z), rx * s + rz * c], Q = [d.x * c - d.z * s, d.y, d.x * s + d.z * c], a = m.ro || 0, sa = Math.sin(a), ca = Math.cos(a);
    if (a) { const h = P[1] - rollH(a, shapeOf(mover)), x = P[0]; P[0] = x * ca + h * sa; P[1] = h * ca - x * sa + PIVOT; const qx = Q[0]; Q[0] = qx * ca + Q[1] * sa; Q[1] = Q[1] * ca - qx * sa; }
    const r = rayCar(P, Q, mover && mover.ty, !!mover && mover.hp <= 0, shapeOf(mover)); if (r && a) { const x = r.n[0]; r.n = [x * ca - r.n[1] * sa, x * sa + r.n[1] * ca, r.n[2]]; } if (!r || r.t >= best) return; best = hit.t = r.t; hit.nx = r.n[0] * c + r.n[2] * s; hit.ny = r.n[1]; hit.nz = -r.n[0] * s + r.n[2] * c; hit.surf = 'metal'; hit.car = mover; hit.shell = r; hit.husk = false; hit.ci = i; };
  const burnt = (b) => { const s = Math.sin(b.husk), c = Math.cos(b.husk), rx = o.x - (b.minX + b.maxX) / 2, rz = o.z - (b.minZ + b.maxZ) / 2, r = rayHusk(b.kind, [rx * c - rz * s, o.y + lo - b.g, rx * s + rz * c], [d.x * c - d.z * s, d.y, d.x * s + d.z * c], best); if (!r) return; best = hit.t = r.t; hit.nx = r.n[0] * c + r.n[2] * s; hit.ny = r.n[1]; hit.nz = -r.n[0] * s + r.n[2] * c; hit.surf = 'metal'; hit.car = hit.shell = null; hit.husk = true; };
  for (let s = 0; s <= best * hl + 12; s += 12) {
    const k = hl > 1e-6 ? s / hl : 0;
    for (const b of cellAt(o.x + d.x * k, o.z + d.z * k)) {
      if (b.stamp === stamp) continue; b.stamp = stamp; if (b.off || b.wire) continue; /* a bullet goes through wire */
      if (b.husk !== undefined) { burnt(b); continue; }
      _mn[0] = b.minX; _mn[1] = b.y0 + b.g - (land.on && !b.y0 ? 1.5 : 0); _mn[2] = b.minZ; _mx[0] = b.maxX; _mx[1] = b.h + b.g; _mx[2] = b.maxZ;
      if (b.car !== undefined) { if (cube(O, D)) shell(cars[b.car], b.car, null); continue; }
      if (b.ramp) { cube(O, D); if (te > t0 && te > 0) { const F = (t) => O[1] + D[1] * t - b.g - topOf(b, O[0] + D[0] * t), a = F(t0), e = F(te); if (a > 0 && e >= 0) continue; const T = a <= 0 ? t0 : t0 + a / (a - F(t0 + 0.1)) * 0.1; if (T > 0 && T < best) { hit.car = hit.shell = null; hit.husk = false; best = hit.t = T; hit.nx = a <= 0 && ax === 0 ? -Math.sign(d.x) : 0; hit.nz = a <= 0 && ax === 2 ? -Math.sign(d.z) : 0; hit.ny = hit.nx || hit.nz ? 0 : 1; hit.surf = b.surf; } } continue; }
      if (cube(O, D)) { hit.car = hit.shell = null; hit.husk = false; best = t0; hit.t = t0; hit.nx = ax === 0 ? -Math.sign(d.x) : 0; hit.ny = ax === 1 ? -Math.sign(d.y) : 0; hit.nz = ax === 2 ? -Math.sign(d.z) : 0; hit.surf = b.surf; }
    }
    if (hl < 1e-6) break;
  }
  for (const m of movers) {
    if (m === skip) continue; const rx = o.x - m.x, rz = o.z - m.z, al = hl > 1e-6 ? -(rx * d.x + rz * d.z) / hl : 0; if (hl > 1e-6 && !at && (al < -3.2 || al > best * hl + 3.2 || Math.abs(rx * d.z - rz * d.x) / hl > 3.2)) continue;
    shell(at ? at(m) : m, m.i, m);
  }
  return hit;
}

// everything out there that a car knocks flying. box: what stops people, if anything does. r: how far it reaches
export const loose = [], TIP = 0.8; const near25 = new Map(), lkey = (x, z) => Math.floor(x / 25) * 1000 + Math.floor(z / 25);
export const addLoose = (kind, x, z, yaw, r, box = null) => { const p = { i: loose.length, kind, x, z, yaw, r, box, off: false }; if (box) box.loose = true; loose.push(p); for (const k of new Set([[-4, -4], [4, -4], [-4, 4], [4, 4]].map(([a, b]) => lkey(x + a, z + b)))) near25.has(k) ? near25.get(k).push(p) : near25.set(k, [p]); };
export const looseNear = (x, z) => near25.get(lkey(x, z)) || [], knock = (p, off) => { p.off = off; if (p.box) p.box.off = off; };
export const touches = (c, p) => { const dx = p.x - c.x, dz = p.z - c.z, s = Math.sin(c.yaw), k = Math.cos(c.yaw); return Math.abs(dx * k - dz * s) < c.hw + p.r && Math.abs(dx * s + dz * k) < c.hl + p.r; };
// go round small things in the way (trees, cars, barriers, dumpsters) by whichever corner makes the shorter walk
const blocked = (px, pz) => { for (const o of cellAt(px, pz)) if (!o.off && !o.y0 && px > o.minX - 0.36 && px < o.maxX + 0.36 && pz > o.minZ - 0.36 && pz < o.maxZ + 0.36) return true; return false; };
export function steer(x, z, d, m) { // m: the walker's own memory, so once it has picked a corner it goes there
  if (m.hn > 0) { const dx = m.hx - x, dz = m.hz - z, n = Math.hypot(dx, dz); m.hn--; if (n > 0.2 && n < 9) { d.x = dx / n; d.z = dz / n; return d; } m.hn = 0; }
  let first = null, at = 1.8;
  for (const b of cellAt(x, z)) { if (b.maxX - b.minX > 8 || b.maxZ - b.minZ > 8 || b.off || b.y0) continue; if (slab(x, d.x, b.minX - 0.5, b.maxX + 0.5, z, d.z, b.minZ - 0.5, b.maxZ + 0.5, at) && ((b.minX + b.maxX) / 2 - x) * d.x + ((b.minZ + b.maxZ) / 2 - z) * d.z > 0) { at = H.t; first = b; } }
  if (!first) return d; const b = first, gx = x + d.x * 7, gz = z + d.z * 7; let best = 1e9, bx = 0, bz = 0;
  for (const cx of [b.minX - 0.6, b.maxX + 0.6]) for (const cz of [b.minZ - 0.6, b.maxZ + 0.6]) {
    const dx = cx - x, dz = cz - z, n = Math.hypot(dx, dz); if (n < 0.2 || slab(x, dx / n, b.minX - 0.3, b.maxX + 0.3, z, dz / n, b.minZ - 0.3, b.maxZ + 0.3, n)) continue;
    const c = n + Math.hypot(gx - cx, gz - cz) + (blocked(cx, cz) ? 60 : 0); if (c < best) { best = c; bx = dx / n; bz = dz / n; m.hx = cx; m.hz = cz; m.hn = Math.min(160, 10 + n * 25); }
  }
  if (best < 1e9) { d.x = bx; d.z = bz; } return d;
}
export const rnd = (a, b) => a + Math.random() * (b - a), sgn = () => (Math.random() < 0.5 ? -1 : 1);
