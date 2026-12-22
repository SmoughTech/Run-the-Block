// The city as plain data, generated from a fixed seed, so the server and every
// client build exactly the same one. No rendering in here.
import { clamp } from './config.js';
export const MAP = 500, HEX_R = 100, AVE_W = 16, ST_W = 12, NX = 10, NZ = 16, SW = 3.5;
export const BW = (1000 - (NX + 1) * AVE_W) / NX, BD = (1000 - (NZ + 1) * ST_W) / NZ, PX = BW + AVE_W, PZ = BD + ST_W;
export const aveX = (i) => -MAP + AVE_W / 2 + i * PX, stZ = (j) => -MAP + ST_W / 2 + j * PZ;
export const blockX0 = (c) => -MAP + AVE_W + c * PX, blockZ0 = (r) => -MAP + ST_W + r * PZ;
export const PARK = (c, r) => c >= 4 && c <= 5 && r >= 10 && r <= 12;

let seed = 23; const sr = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, srr = (a, b) => a + sr() * (b - a), sp = (a) => a[(sr() * a.length) | 0];

// ---- colliders in a spatial hash -------------------------------------------
const HC = 25, HN = 46, HOFF = 575, hash = Array.from({ length: HN * HN }, () => []); let stamp = 0;
const hcell = (v) => clamp(Math.floor((v + HOFF) / HC), 0, HN - 1), cellAt = (x, z) => hash[hcell(z) * HN + hcell(x)];
export const boxes = [];
function collider(x0, x1, z0, z1, h, surf = 'concrete', low = false) {
  const b = { minX: x0, maxX: x1, minZ: z0, maxZ: z1, h, surf, low, stamp: 0 }; boxes.push(b);
  for (let cz = hcell(z0 - 13); cz <= hcell(z1 + 13); cz++) for (let cx = hcell(x0 - 13); cx <= hcell(x1 + 13); cx++) hash[cz * HN + cx].push(b);
}

// ---- what the client will draw ---------------------------------------------
export const buildings = [], cars = [], trees = [], walls = [], barriers = [], dumpsters = [], hydrants = [], alleys = [], TILES = [];
const WALLS = [0xa9573f, 0x8f4a36, 0xb9a98c, 0xc9bca2, 0x8f8f8a, 0x6f767d, 0x7a5a48, 0xa39c8d, 0x5f6e7d, 0x9c8a72, 0xb26a4a, 0x7e8790];
const CARS = [0xf2b818, 0xf2b818, 0xf2b818, 0x2f2f33, 0xd9d9d9, 0x7a7f86, 0x2b5ea7, 0xa3261e, 0x1f3d2c, 0x101216];
const NAMES = [['DELI', 5], ['BODEGA', 4], ['PIZZA', 5], ['BAGELS', 4], ['PAWN SHOP', 7], ['BAR', 6], ['DINER', 5], ['LAUNDROMAT', 4], ['NIGHT CLUB', 10], ['GARAGE', 8], ['PHARMACY', 7], ['BARBER', 4], ['TATTOO', 5], ['ARCADE', 6], ['LIQUOR', 6], ['NEWSSTAND', 3], ['HOT DOGS', 3], ['THEATER', 9], ['RECORDS', 5], ['HARDWARE', 6], ['FLORIST', 4], ['TAILOR', 5], ['JEWELER', 11], ['BOOKIE', 9], ['BOXING GYM', 6], ['CAR WASH', 6], ['HOTEL', 9], ['WAREHOUSE', 8], ['BANK', 12], ['FISH MARKET', 6], ['CHOP SHOP', 9], ['PARKING', 5], ['POOL HALL', 6], ['CHECK CASHING', 8]];
const NEON = [0xff3d6e, 0x35d6ff, 0xffb02e, 0x9d6bff, 0x54ff9f, 0xff6a2b];

for (let c = 0; c < NX; c++) for (let r = 0; r < NZ; r++) {
  const x0 = blockX0(c), z0 = blockZ0(r), x1 = x0 + BW, z1 = z0 + BD, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  if (PARK(c, r)) {
    for (let i = 0; i < 16; i++) { const x = srr(x0 + 3, x1 - 3), z = srr(z0 + 3, z1 - 3), s = srr(1.6, 2.6); trees.push({ x, z, s }); collider(x - 0.2, x + 0.2, z - 0.2, z + 0.2, 3); }
    for (let i = 0; i < 4; i++) { const x = srr(x0 + 10, x1 - 10), z = srr(z0 + 8, z1 - 8), al = sr() < 0.5, hw = al ? 3.5 : 0.3, hd = al ? 0.3 : 3.5; walls.push({ x, z, w: hw * 2, d: hd * 2, h: 0.95 }); collider(x - hw, x + hw, z - hd, z + hd, 0.95, 'concrete', true); }
    continue;
  }
  const fx0 = x0 + SW, fx1 = x1 - SW, fz0 = z0 + SW, fz1 = z1 - SW;
  const mid = Math.max(0, 1 - Math.hypot(cx, cz) / 430), nlot = 3 + ((sr() * 3) | 0), alley = sr() < 0.5 ? 1 + ((sr() * (nlot - 1)) | 0) : 0, AL = 5.4;
  const lw = (fx1 - fx0 - (alley ? AL : 0)) / nlot, half = (fz1 - fz0) / 2;
  if (alley) { // a passage right through the block: a flanking route, with a dumpster or two for cover
    const ax0 = fx0 + lw * alley, ax1 = ax0 + AL;
    collider(fx0, ax0, fz0, fz1, 200, 'brick'); collider(ax1, fx1, fz0, fz1, 200, 'brick'); alleys.push({ x: (ax0 + ax1) / 2, z: cz, w: AL, d: fz1 - fz0 });
    for (const zz of [srr(fz0 + 5, cz - 4), srr(cz + 4, fz1 - 5)]) { const s = sr() < 0.5, x = s ? ax0 + 0.75 : ax1 - 0.75; dumpsters.push({ x, z: zz, side: s ? 1 : -1 }); collider(x - 0.7, x + 0.7, zz - 1.2, zz + 1.2, 1.35, 'metal'); }
  } else collider(fx0, fx1, fz0, fz1, 200, 'brick');
  for (let i = 0; i < nlot; i++) for (let s = 0; s < 2; s++) {
    const x = fx0 + lw * (i + 0.5) + (alley && i >= alley ? AL : 0), z = fz0 + half * (s + 0.5), color = sp(WALLS);
    let h = srr(11, 30) + mid * srr(10, 75); if (sr() < 0.06 + mid * 0.12) h += srr(40, 90);
    const b = { x, z, w: lw, h, d: half, y0: 0, color, face: s ? 1 : -1, seed: sr(), top: null, tank: null, escape: h < 40 && sr() < 0.55, sign: sr() < 0.42 ? ((sr() * 16) | 0) : -1 };
    buildings.push(b);
    if (h > 45 && sr() < 0.7) b.top = { w: lw * 0.62, h: h * srr(0.18, 0.4), d: half * 0.62 };
    else if (h < 34 && sr() < 0.4) b.tank = { x: x + srr(-lw * 0.25, lw * 0.25), z: z + srr(-half * 0.2, half * 0.2) };
  }
  if (sr() < 0.5) for (let i = 0; i < 3; i++) { const x = x0 + 1.3 + i * (BW - 2.6) / 2, z = sr() < 0.5 ? z0 + 1.1 : z1 - 1.1; trees.push({ x, z, s: srr(1.3, 1.9) }); collider(x - 0.2, x + 0.2, z - 0.2, z + 0.2, 3); }
  hydrants.push({ x: x0 + 0.7, z: z0 + srr(8, 16) });
}

// ---- districts: 39 hexagons, one business each -----------------------------
const S3 = Math.sqrt(3), blocks = [], used = new Set();
for (let c = 0; c < NX; c++) for (let r = 0; r < NZ; r++) if (!PARK(c, r)) blocks.push([c, r, blockX0(c) + BW / 2, blockZ0(r) + BD / 2]);
for (let r = -3; r <= 3; r++) for (let q = -6; q <= 6; q++) {
  const x = S3 * HEX_R * (q + r / 2), z = 1.5 * HEX_R * r; if (Math.abs(x) > 455 || Math.abs(z) > 455) continue;
  TILES.push({ i: TILES.length, x, z, kind: 'biz', fac: null });
}
const nearest = (x, z) => TILES.reduce((b, t) => (Math.hypot(t.x - x, t.z - z) < Math.hypot(b.x - x, b.z - z) ? t : b));
Object.assign(nearest(-430, -430), { kind: 'hq', fac: 'A', name: 'RED HOUSE', income: 0, neon: 0xff3b30 });
Object.assign(nearest(430, 430), { kind: 'hq', fac: 'B', name: 'GREEN ROOM', income: 0, neon: 0x34e07a });
Object.assign(nearest(0, 0), { kind: 'hq', fac: 'P', name: 'POLICE PRECINCT', income: 0, neon: 0x5b95ff });
Object.assign(nearest(-430, 0), { kind: 'gun', name: 'GUN STORE', income: 4, neon: 0xffb02e });
Object.assign(nearest(430, 0), { kind: 'gun', name: 'GUN STORE', income: 4, neon: 0xffb02e });
{
  const order = NAMES.map((n, i) => [sr(), i]).sort((a, b) => a[0] - b[0]).map((e) => e[1]); let ni = 0;
  for (const t of TILES) {
    if (!t.name) { const nm = NAMES[order[ni++ % NAMES.length]]; t.name = nm[0]; t.income = nm[1]; t.neon = sp(NEON); }
    let bb = null, bd = 1e9; for (const b of blocks) { const d = Math.hypot(b[2] - t.x, b[3] - t.z); if (d < bd && !used.has(b[0] + ',' + b[1])) { bd = d; bb = b; } }
    used.add(bb[0] + ',' + bb[1]);
    const side = t.x >= bb[2] ? 1 : -1, fx = bb[2] + side * (BW / 2 - SW), zc = bb[3];
    t.side = side; t.faceX = fx; t.shopZ = zc; t.shopX = fx + side * (SW + 1.2); t.capX = fx + side * 6.5; t.capZ = zc;
    if (t.fac === 'P') for (const dz of [-9, -3, 3, 9]) { const z = zc + dz; cars.push({ x: t.shopX, z, color: 0xf2f2f2, police: true }); collider(t.shopX - 0.9, t.shopX + 0.9, z - 2.1, z + 2.1, 1.45, 'metal'); }
    else for (const dz of [-10.5, -5, 5, 10.5]) { const z = zc + dz; barriers.push({ x: t.shopX, z }); collider(t.shopX - 0.3, t.shopX + 0.3, z - 1.25, z + 1.25, 1.05, 'concrete', true); }
  }
}
for (const t of TILES) t.near = TILES.filter((o) => o !== t && Math.hypot(o.x - t.x, o.z - t.z) < HEX_R * 1.9).map((o) => o.i);
for (let c = 0; c < NX; c++) for (let r = 0; r < NZ; r++) for (const side of [-1, 1]) {
  const x = side < 0 ? blockX0(c) - 1.2 : blockX0(c) + BW + 1.2, z0 = blockZ0(r);
  for (let z = z0 + 5; z < z0 + BD - 4; z += 6.2) {
    if (sr() > 0.42) continue; if (TILES.some((t) => Math.abs(t.shopX - x) < 4 && Math.abs(t.shopZ - z) < 14)) continue;
    cars.push({ x, z, color: sp(CARS) }); collider(x - 0.9, x + 0.9, z - 2.1, z + 2.1, 1.45, 'metal');
  }
}

export function tileAt(x, z) { let best = 0, bd = 1e9; for (const t of TILES) { const d = (t.x - x) ** 2 + (t.z - z) ** 2; if (d < bd) { bd = d; best = t.i; } } return best; }

// pushes a circle at p.x, p.z out of anything solid
export function collide(p, r) {
  p.x = clamp(p.x, -MAP + 1.5, MAP - 1.5); p.z = clamp(p.z, -MAP + 1.5, MAP - 1.5);
  for (const b of cellAt(p.x, p.z)) {
    const nx = clamp(p.x, b.minX, b.maxX), nz = clamp(p.z, b.minZ, b.maxZ), dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = nx + dx / d * r; p.z = nz + dz / d * r; }
    else { const l = p.x - b.minX, rr = b.maxX - p.x, n = p.z - b.minZ, f = b.maxZ - p.z, m = Math.min(l, rr, n, f); if (m === l) p.x = b.minX - r; else if (m === rr) p.x = b.maxX + r; else if (m === n) p.z = b.minZ - r; else p.z = b.maxZ + r; }
  }
}
// first box along a flat ray; low cover is ignored unless asked for
export function castBoxes(ax, az, dx, dz, maxT, minH = 0, skipLow = true) {
  let best = maxT; stamp++;
  for (let s = 0; s <= best + 12; s += 12) for (const b of cellAt(ax + dx * s, az + dz * s)) {
    if (b.stamp === stamp) continue; b.stamp = stamp; if ((b.low && skipLow) || b.h < minH) continue;
    let t0 = 0, t1 = best;
    if (Math.abs(dx) < 1e-9) { if (ax < b.minX || ax > b.maxX) continue; } else { const ta = (b.minX - ax) / dx, tb = (b.maxX - ax) / dx; t0 = Math.max(t0, Math.min(ta, tb)); t1 = Math.min(t1, Math.max(ta, tb)); if (t0 > t1) continue; }
    if (Math.abs(dz) < 1e-9) { if (az < b.minZ || az > b.maxZ) continue; } else { const ta = (b.minZ - az) / dz, tb = (b.maxZ - az) / dz; t0 = Math.max(t0, Math.min(ta, tb)); t1 = Math.min(t1, Math.max(ta, tb)); if (t0 > t1) continue; }
    best = t0;
  }
  return best;
}
export function los2D(ax, az, bx, bz, minH = 0) { const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1; return castBoxes(ax, az, dx / l, dz / l, l, minH) >= l - 1e-6; }
// a bullet against the scenery; returns distance, normal and surface
export function cast3D(o, d, maxT) {
  const hit = { t: Infinity, nx: 0, ny: 1, nz: 0, surf: 'concrete' }; stamp++; let best = maxT;
  if (d.y < -1e-6) { const tg = -o.y / d.y; if (tg < best) { best = tg; hit.t = tg; } }
  const hl = Math.hypot(d.x, d.z), O = [o.x, o.y, o.z], D = [d.x, d.y, d.z];
  for (let s = 0; s <= best * hl + 12; s += 12) {
    const k = hl > 1e-6 ? s / hl : 0;
    for (const b of cellAt(o.x + d.x * k, o.z + d.z * k)) {
      if (b.stamp === stamp) continue; b.stamp = stamp;
      const mn = [b.minX, 0, b.minZ], mx = [b.maxX, b.h, b.maxZ]; let t0 = 0, t1 = best, ax = 1, ok = true;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(D[a]) < 1e-9) { if (O[a] < mn[a] || O[a] > mx[a]) { ok = false; break; } continue; }
        let ta = (mn[a] - O[a]) / D[a], tb = (mx[a] - O[a]) / D[a]; if (ta > tb) { const q = ta; ta = tb; tb = q; }
        if (ta > t0) { t0 = ta; ax = a; } t1 = Math.min(t1, tb); if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 > 0) { best = t0; hit.t = t0; hit.nx = ax === 0 ? -Math.sign(d.x) : 0; hit.ny = ax === 1 ? -Math.sign(d.y) : 0; hit.nz = ax === 2 ? -Math.sign(d.z) : 0; hit.surf = b.surf; }
    }
    if (hl < 1e-6) break;
  }
  return hit;
}

// ---- getting about: the streets are a grid, so nobody needs a path ---------
const aveIdx = (x) => clamp(Math.round((x - aveX(0)) / PX), 0, NX), stIdx = (z) => clamp(Math.round((z - stZ(0)) / PZ), 0, NZ);
const onAve = (x) => { const i = aveIdx(x); return Math.abs(x - aveX(i)) <= AVE_W / 2 + SW ? i : -1; }, onSt = (z) => { const j = stIdx(z); return Math.abs(z - stZ(j)) <= ST_W / 2 + SW ? j : -1; };
// go round small things in the way (trees, cars, barriers, dumpsters)
function steer(x, z, d) {
  for (const b of cellAt(x, z)) {
    const w = b.maxX - b.minX, l = b.maxZ - b.minZ; if (w > 8 || l > 8) continue;
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2, rx = cx - x, rz = cz - z, along = rx * d.x + rz * d.z; if (along < 0) continue;
    const ex = w / 2 + 0.55, ez = l / 2 + 0.55; let t0 = 0, t1 = 1.7;
    if (Math.abs(d.x) > 1e-6) { const a = (-ex + rx) / d.x, c = (ex + rx) / d.x; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); } else if (Math.abs(rx) > ex) continue;
    if (Math.abs(d.z) > 1e-6) { const a = (-ez + rz) / d.z, c = (ez + rz) / d.z; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); } else if (Math.abs(rz) > ez) continue;
    if (t0 > t1) continue;
    let side = (rx * d.z - rz * d.x) > 0 ? -1 : 1;
    const half = Math.abs(d.z) * w / 2 + Math.abs(d.x) * l / 2 + 0.5, solid = (px, pz) => cellAt(px, pz).some((o) => px > o.minX - 0.3 && px < o.maxX + 0.3 && pz > o.minZ - 0.3 && pz < o.maxZ + 0.3);
    const open = (s) => !solid(x + d.z * s * 0.6, z - d.x * s * 0.6) && !solid(cx + d.z * s * half, cz - d.x * s * half); // room to step that way, and to pass?
    if (!open(side) && open(-side)) side = -side;
    const px = d.z * side, pz = -d.x * side, nx = px + d.x * 0.15, nz = pz + d.z * 0.15, n = Math.hypot(nx, nz);
    d.x = nx / n; d.z = nz / n; return d;
  }
  return d;
}
export function route(x, z, gx, gz, lane, out) { const d = route0(x, z, gx, gz, lane, out); return d && Math.hypot(gx - x, gz - z) > 2 ? steer(x, z, d) : d; }
function route0(x, z, gx, gz, lane, out) {
  const dxg = gx - x, dzg = gz - z, dg = Math.hypot(dxg, dzg); if (dg < 1.3) return null;
  const set = (a, b) => { out.x = a; out.z = b; return out; };
  if (los2D(x, z, gx, gz, 2)) return set(dxg / dg, dzg / dg);
  const ia = onAve(x), js = onSt(z), ga = onAve(gx), gs = onSt(gz); let tx, tz;
  const near = (v, g, f0, P, N) => { const f = clamp(Math.floor((v - f0(0)) / P), 0, N - 1); return (Math.abs(v - f0(f)) + Math.abs(g - f0(f)) <= Math.abs(v - f0(f + 1)) + Math.abs(g - f0(f + 1))) ? f : f + 1; };
  if (ia >= 0 && js >= 0) {
    let goZ = (ga >= 0 && gs < 0) ? ia === ga : (gs >= 0 && ga < 0) ? js !== gs : Math.abs(dzg) > Math.abs(dxg);
    if (goZ && Math.abs(dzg) < 4) goZ = false; if (!goZ && Math.abs(dxg) < 4) goZ = true;
    if (goZ) { tx = aveX(ia) + lane.ox; tz = stZ(clamp(js + Math.sign(dzg), 0, NZ)) + lane.oz; } else { tx = aveX(clamp(ia + Math.sign(dxg), 0, NX)) + lane.ox; tz = stZ(js) + lane.oz; }
  } else if (ia >= 0) { tx = aveX(ia) + lane.ox; tz = stZ(near(z, gz, stZ, PZ, NZ)) + lane.oz; }
  else if (js >= 0) { tx = aveX(near(x, gx, aveX, PX, NX)) + lane.ox; tz = stZ(js) + lane.oz; }
  else { const i = aveIdx(x), j = stIdx(z); if (Math.abs(x - aveX(i)) < Math.abs(z - stZ(j))) { tx = aveX(i) + lane.ox; tz = z; } else { tx = x; tz = stZ(j) + lane.oz; } }
  const l = Math.hypot(tx - x, tz - z); if (l < 0.5) return set(dxg / dg, dzg / dg);
  return set((tx - x) / l, (tz - z) / l);
}
const rnd = (a, b) => a + Math.random() * (b - a), sgn = () => (Math.random() < 0.5 ? -1 : 1);
export function streetPoint(cx, cz, rmin, rmax) {
  const a = rnd(0, 6.283), r = rnd(rmin, rmax), x = clamp(cx + Math.sin(a) * r, -MAP + 12, MAP - 12), z = clamp(cz + Math.cos(a) * r, -MAP + 10, MAP - 10);
  const v = Math.random() < 0.6 ? { x: aveX(aveIdx(x)) + sgn() * rnd(8.7, 10.4), z } : { x, z: stZ(stIdx(z)) + sgn() * rnd(6.6, 8.3) };
  collide(v, 0.6); return v;
}
export const newLane = () => ({ ox: Math.random() < 0.75 ? sgn() * rnd(8.7, 10.4) : rnd(-4, 4), oz: sgn() * rnd(6.6, 8.3) });
