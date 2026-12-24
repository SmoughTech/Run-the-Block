// The city as plain data, generated from a fixed seed, so the server and every
// client build exactly the same one. No rendering in here.
import { clamp } from './config.js';
import { rayCar, rollH, PIVOT } from './carshape.js';
import { rayHusk, HUSKS } from './husks.js';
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
// cars that have been driven: turned boxes that move. The server and each client keep this list up to date.
export const movers = [];
// y0 > 0 is something overhead (a ceiling, the top of a door): only bullets care
function collider(x0, x1, z0, z1, h, surf = 'concrete', low = false, y0 = 0) {
  const b = { minX: x0, maxX: x1, minZ: z0, maxZ: z1, h, y0, surf, low, off: false, stamp: 0 }; boxes.push(b);
  for (let cz = hcell(z0 - 13); cz <= hcell(z1 + 13); cz++) for (let cx = hcell(x0 - 13); cx <= hcell(x1 + 13); cx++) hash[cz * HN + cx].push(b);
  return b;
}

// ---- what the client will draw ---------------------------------------------
let burnt = 0; const husk = (q, box) => { q.v = burnt++ % HUSKS; clutter.push(q); box.husk = q.ry; box.kind = q.v; }; // a burnt-out car: which kind it is, and which way it points
export const buildings = [], cars = [], trees = [], walls = [], barriers = [], dumpsters = [], hydrants = [], alleys = [], TILES = [], props = [], pieces = [], edge = [];
const WALLS = [0xa9573f, 0x8f4a36, 0xb9a98c, 0xc9bca2, 0x8f8f8a, 0x6f767d, 0x7a5a48, 0xa39c8d, 0x5f6e7d, 0x9c8a72, 0xb26a4a, 0x7e8790];
const CARS = [0xf2b818, 0xf2b818, 0xf2b818, 0x2f2f33, 0xd9d9d9, 0x7a7f86, 0x2b5ea7, 0xa3261e, 0x1f3d2c, 0x101216];
const NAMES = [['DELI', 5], ['BODEGA', 4], ['PIZZA', 5], ['BAGELS', 4], ['PAWN SHOP', 7], ['BAR', 6], ['DINER', 5], ['LAUNDROMAT', 4], ['NIGHT CLUB', 10], ['GARAGE', 8], ['PHARMACY', 7], ['BARBER', 4], ['TATTOO', 5], ['ARCADE', 6], ['LIQUOR', 6], ['NEWSSTAND', 3], ['HOT DOGS', 3], ['THEATER', 9], ['RECORDS', 5], ['HARDWARE', 6], ['FLORIST', 4], ['TAILOR', 5], ['JEWELER', 11], ['BOOKIE', 9], ['BOXING GYM', 6], ['CAR WASH', 6], ['HOTEL', 9], ['WAREHOUSE', 8], ['BANK', 12], ['FISH MARKET', 6], ['CHOP SHOP', 9], ['PARKING', 5], ['POOL HALL', 6], ['CHECK CASHING', 8]];
const NEON = [0xff3d6e, 0x35d6ff, 0xffb02e, 0x9d6bff, 0x54ff9f, 0xff6a2b];

const solid = []; // the ground each block of buildings stands on; shops are cut out of it below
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
    solid.push({ c, r, x0: fx0, x1: ax0, z0: fz0, z1: fz1 }, { c, r, x0: ax1, x1: fx1, z0: fz0, z1: fz1 }); alleys.push({ x: (ax0 + ax1) / 2, z: cz, w: AL, d: fz1 - fz0 });
    for (const zz of [srr(fz0 + 5, cz - 4), srr(cz + 4, fz1 - 5)]) { const s = sr() < 0.5, x = s ? ax0 + 0.75 : ax1 - 0.75; dumpsters.push({ x, z: zz, side: s ? 1 : -1 }); collider(x - 0.7, x + 0.7, zz - 1.2, zz + 1.2, 1.35, 'metal'); }
  } else solid.push({ c, r, x0: fx0, x1: fx1, z0: fz0, z1: fz1 });
  for (let i = 0; i < nlot; i++) for (let s = 0; s < 2; s++) {
    const x = fx0 + lw * (i + 0.5) + (alley && i >= alley ? AL : 0), z = fz0 + half * (s + 0.5), color = sp(WALLS);
    let h = srr(11, 30) + mid * srr(10, 75); if (sr() < 0.06 + mid * 0.12) h += srr(40, 90);
    const b = { c, r, x, z, w: lw, h, d: half, y0: 0, color, face: s ? 1 : -1, seed: sr(), top: null, tank: null, escape: h < 40 && sr() < 0.55, sign: sr() < 0.42 ? ((sr() * 16) | 0) : -1 };
    buildings.push(b);
    if (h > 45 && sr() < 0.7) b.top = { w: lw * 0.62, h: h * srr(0.18, 0.4), d: half * 0.62 };
    else if (h < 34 && sr() < 0.4) b.tank = { x: x + srr(-lw * 0.25, lw * 0.25), z: z + srr(-half * 0.2, half * 0.2) };
  }
  if (sr() < 0.5) for (let i = 0; i < 3; i++) { const x = x0 + 1.3 + i * (BW - 2.6) / 2, z = sr() < 0.5 ? z0 + 1.1 : z1 - 1.1; trees.push({ x, z, s: srr(1.3, 1.9) }); collider(x - 0.2, x + 0.2, z - 0.2, z + 0.2, 3); }
  hydrants.push({ x: x0 + 0.7, z: z0 + srr(8, 16) });
}

// ---- inside a business ------------------------------------------------------
// Every one has the same plan. d is the distance in from the front, l the distance along it.
export const ROOM = { D: 13.4, W: 8, DOOR: 1.3, H: 3.6, SILL: 0.9, WIN: [1.9, 6.9], HEAD: 3, PART: 8.8, GAP: [3.2, 5], SAFE: [12.5, -5], DROP: [11.3, -4.4], COUNTER: [2.6, 6.6, -4.6, -3.8], TABLE: [3.7, 5.1, 2, 3.4], SHELF: [3.4, 8.2, 6.5, 7.6] };
export const spot = (t, d, l) => ({ x: t.faceX - t.side * d, z: t.shopZ + l });
const rooms = new Map();
// Eight businesses have two more floors and an open roof above them, with stairs along the back wall. FH: a storey; STAIR: how deep they stand; RUN: from the top step to the bottom one, along the front.
export const FH = 3.6, STAIR = [11.9, 13.4], RUN = [0.5, 6.9], tall = [], high = [], lookouts = [], LAB = [4.4, 4.4];
export const FURN = [[1, 'crate', 1, 2.2, -7.7, -6.5, 1.1], [1, 'crate', 4.6, 5.8, -7.8, -6.7, 1.1], [1, 'desk', 3.4, 5, -3.4, -2.4, 0.8], [1, 'bench', 3.5, 5.3, 3.9, 4.9, 0.85], [2, 'bed', 6.3, 8.5, -7.7, -6.2, 0.6], [2, 'desk', 1, 1.8, -1.8, -0.4, 0.8], [2, 'sofa', 3, 5.2, 6.9, 7.8, 0.8], [2, 'table', 3.5, 4.7, 4.4, 5.4, 0.5], [3, 'vent', 4, 5.8, -5.4, -3.6, 1.25], [3, 'vent', 6.4, 7.6, 2, 3.4, 1.1]];
// The bases have the same floors, fitted out for defence: something to get behind a few steps back from every window.
const NEST = (k) => [[k, 'sand', 3.4, 4.1, -6.2, -3.4, 1.05], [k, 'sand', 3.4, 4.1, 3.2, 6, 1.05]];
export const BASEFURN = [...NEST(1), ...NEST(2), [1, 'crate', 1, 2.2, -7.9, -6.95, 1.1], [1, 'desk', 6.4, 8, 2.4, 3.4, 0.8], [2, 'bed', 6.3, 8.5, -7.7, -6.2, 0.6], [2, 'sofa', 5.4, 7.6, 6.9, 7.8, 0.8], [3, 'vent', 4, 5.8, -5.4, -3.6, 1.25], [3, 'vent', 6.4, 7.6, 2, 3.4, 1.1]];
// Across the street from each base stands a lookout: open floors without glass or inner walls, and a roof as wide as the block.
export const OPEN = [0.35, 7.6], LOOKFURN = [...NEST(1), ...NEST(2), [0, 'crate', 6, 7.2, -7.7, -6.5, 1.1], [0, 'crate', 5.2, 6.4, 6.2, 7.4, 1.1], [1, 'crate', 8, 9.2, -7.7, -6.5, 1.1], [2, 'crate', 7.4, 8.6, 6.2, 7.4, 1.1], [3, 'sand', 3.2, 3.9, -17, -13.5, 1.05], [3, 'sand', 3.2, 3.9, 13.5, 17, 1.05], [3, 'sand', 3.2, 3.9, -6, -3, 1.05], [3, 'sand', 3.2, 3.9, 3, 6, 1.05], [3, 'vent', 7, 8.8, -12, -10.2, 1.25], [3, 'vent', 7, 8.2, 10.4, 11.8, 1.1]];
// The second floor of a base, and of the lookout facing it, runs on into the buildings at both corners of the block.
// The only way there is through the middle: up the stairs, and then along. FRONT: windows on the avenue; END: on the side street; WAY: the two doors into each corner.
// At street level one of those corners is a garage with a wide door on the avenue. THINGS: bench, tire rack, tool chest (d0, d1, l0, l1, h)
export const GARAGE = { DOOR: [9.8, 16], HEAD: 2.95, BAY: [6.2, 12.9], THINGS: [[12.1, 13, 9.2, 13.4, 0.95], [3, 6.6, 20.2, 21, 1.9], [9.4, 11.4, 20.2, 21, 1.1]] };
export const WING = { FRONT: [[9.4, 13.6], [15, 19.6]], END: [[1.6, 5.6], [7.4, 11.4]], WAY: [[4.4, 6], [9.6, 11.2]] };
for (const L of [BASEFURN, LOOKFURN]) for (const s of [-1, 1]) for (const [k, d0, d1, a, b, h] of [['sand', 3, 3.7, 10, 12.8, 1.05], ['sand', 3, 3.7, 15.2, 17.6, 1.05], ['sand', 8, 10.7, 17.6, 18.3, 1.05], ['crate', 11.9, 13.1, 14, 15.2, 1.1]]) L.push([1, k, d0, d1, s > 0 ? a : -b, s > 0 ? b : -a, h]);
export const furn = (t) => (t.look ? LOOKFURN : t.kind === 'hq' ? BASEFURN : FURN);
export const labSpot = (t) => Object.assign(spot(t, ...LAB), { y: FH }), storey = (y) => (y > 3 ? Math.floor(y / FH + 0.12) : 0);
const rampH = (k, l) => (k + clamp((RUN[1] - l) / (RUN[1] - RUN[0]), 0, 1)) * FH;
export function roomOf(x, z) {
  const c = Math.floor((x + MAP - AVE_W) / PX), r = Math.floor((z + MAP - ST_W) / PZ), t = rooms.get(c * 100 + r); if (!t) return null;
  const d = (t.faceX - x) * t.side; return d > 0 && d < ROOM.D && Math.abs(z - t.shopZ) < ROOM.W ? t : null;
}
// the same, with the corners on the second floor of a base. y: how high the feet are
export function inside(x, z, y = 0) {
  const m = roomOf(x, z); if (m || y < 3 || y > FH * 2 - 0.4) return m; const t = rooms.get(Math.floor((x + MAP - AVE_W) / PX) * 100 + Math.floor((z + MAP - ST_W) / PZ)); if (!t || !t.wide) return null;
  const d = (t.faceX - x) * t.side; return d > 0 && d < ROOM.D && Math.abs(z - t.shopZ) < t.hz ? t : null;
}
// the same, but a lookout does not count: it is near the base, not part of it
export const homeOf = (x, z, y = 0) => { const r = inside(x, z, y); return r && !r.look ? r : null; };
// the craps machine stands where other places have a table
export const DUMMIES = [[3.2, -5.6], [5.4, -5.9], [7.4, -5.6]], BAGS = [[3.4, 5.4], [6.6, 5.4]]; // in a dojo: [inward, along] of what there is to hit
export const machine = (t) => spot(t, (ROOM.TABLE[0] + ROOM.TABLE[1]) / 2, (ROOM.TABLE[2] + ROOM.TABLE[3]) / 2), SEAT_R = 2.6;
// An outpost is a gang's forward base: whoever holds it can buy there, indoors or behind the sandbags in front.
export const atPost = (t, x, z) => t.kind === 'gun' && (roomOf(x, z)?.i === t.i || (Math.abs(z - t.shopZ) < 11 && (x - t.faceX) * t.side > 0 && (x - t.faceX) * t.side < 9));
export const depthIn = (t, x) => (t.faceX - x) * t.side;
function carve(t) {
  const R = ROOM, box = (d0, d1, l0, l1, h, surf, low, y0) => { const a = t.faceX - t.side * d0, b = t.faceX - t.side * d1; collider(Math.min(a, b), Math.max(a, b), t.shopZ + l0, t.shopZ + l1, h, surf, low, y0); };
  rooms.set(t.c * 100 + t.r, t); const top = t.tall ? R.H : 200;
  const S = solid.find((q) => !q.cut && q.c === t.c && q.r === t.r && Math.abs((t.side > 0 ? q.x1 : q.x0) - t.faceX) < 0.01), deep = S.x1 - S.x0, hz = (S.z1 - S.z0) / 2; S.cut = true;
  t.hz = hz; t.wide = !!t.look || t.kind === 'hq'; const flank = t.look ? FH * 3 : 200; box(R.D, deep, -hz, hz, 200, 'brick'); if (t.wide) wings(t, flank); else { box(0, R.D, -hz, -R.W, flank, 'brick'); box(0, R.D, R.W, hz, flank, 'brick'); } if (t.tall) upper(t); else box(0, R.D, -R.W, R.W, 200, 'brick', false, R.H);
  box(0, 0.3, -R.W, R.W, R.H, 'brick', false, R.HEAD);
  for (const s of [-1, 1]) { const f = (a, b, ...k) => box(0, 0.3, s > 0 ? a : -b, s > 0 ? b : -a, ...k); f(R.DOOR, R.WIN[0], top, 'brick'); f(R.WIN[1], R.W, top, 'brick'); f(R.WIN[0], R.WIN[1], R.SILL, 'brick', true); }
  if (!t.look) {
  box(R.PART, R.PART + 0.2, -R.W, R.GAP[0], top, 'concrete'); box(R.PART, R.PART + 0.2, R.GAP[1], R.W, top, 'concrete'); box(R.PART, R.PART + 0.2, R.GAP[0], R.GAP[1], R.H, 'concrete', false, 2.4);
  box(R.SAFE[0] - 0.5, R.SAFE[0] + 0.5, R.SAFE[1] - 0.6, R.SAFE[1] + 0.6, 1.4, 'metal'); box(R.COUNTER[0], R.COUNTER[1], R.COUNTER[2], R.COUNTER[3], 1.08, 'concrete', true); box(R.TABLE[0], R.TABLE[1], R.TABLE[2], R.TABLE[3], 0.8, 'concrete', true); if (t.kind === 'biz') { box(3.4, 4.65, 6.55, 7.65, 1.1, 'brick', true); box(6.95, 8.2, 6.55, 7.65, 1.1, 'brick', true); } else if (t.kind === 'gun' || t.fac === 'P') box(R.SHELF[0], R.SHELF[1], R.SHELF[2], R.SHELF[3], 2.1, 'concrete');
  }
  // the two buildings above keep their upper floors; what is left of them at street level is drawn in pieces
  const x0 = Math.min(t.faceX, t.faceX - t.side * R.D), x1 = Math.max(t.faceX, t.faceX - t.side * R.D);
  for (const b of buildings) {
    if (b.c !== t.c || b.r !== t.r) continue; const bx0 = b.x - b.w / 2, bx1 = b.x + b.w / 2; if (bx1 < x0 + 0.1 || bx0 > x1 - 0.1) continue;
    const was = b.h; if (t.kind !== 'biz') b.top = null; if (t.look) { b.h = FH * 3 - 0.04; b.tank = null; } if (t.wide) { b.escape = false; b.sign = -1; b.wide = true; }
    b.y0 = R.H; const z0 = b.z - b.d / 2, z1 = b.z + b.d / 2, put = (a0, a1, c0, c1, back, split) => { if (a1 - a0 < 0.05 || c1 - c0 < 0.05) return; pieces.push({ x: (a0 + a1) / 2, z: (c0 + c1) / 2, w: a1 - a0, d: c1 - c0, y0: split ? FH + 3.4 : 0, h: back && t.look ? clamp(was, 15, 30) : t.tall ? b.h : R.H, color: b.color, roof: !!t.tall && !(t.look && !back) }); if (split && !(split === 2)) pieces.push({ x: (a0 + a1) / 2, z: (c0 + c1) / 2, w: a1 - a0, d: c1 - c0, y0: 0, h: FH - 0.03, color: b.color, roof: false }); }; if (t.tall) b.gone = true;
    put(bx0, Math.max(bx0, x0), z0, z1, true); put(Math.min(bx1, x1), bx1, z0, z1, true); const rx0 = Math.max(bx0, x0), rx1 = Math.min(bx1, x1); put(rx0, rx1, z0, Math.max(z0, t.shopZ - R.W), false, t.wide); put(rx0, rx1, Math.min(z1, t.shopZ + R.W), z1, false, t.wide && !t.look ? 2 : t.wide); t.color = b.color; t.of = b; for (const p of pieces) p.of ??= b;
  }
}
// the corners: solid at street level, a room with windows on two sides above that, and solid again on top. wall: nobody climbs in from the street
function wings(t, flank) {
  const R = ROOM, W = R.W, H = t.hz, y = FH, G = WING, box = (d0, d1, l0, l1, y0, y1, low = false) => { const a = t.faceX - t.side * d0, b = t.faceX - t.side * d1, c = collider(Math.min(a, b), Math.max(a, b), t.shopZ + Math.min(l0, l1), t.shopZ + Math.max(l0, l1), y1, 'brick', low, y0); c.up = y0 > 0; c.wall = true; };
  const rows = (L, end, put) => { let at = 0; for (const [a, b] of L) { put(at, a, y, y + 3.4); put(a, b, y, y + R.SILL, true); put(a, b, y + 3, y + 3.4); at = b; } put(at, end, y, y + 3.4); };
  for (const s of [-1, 1]) {
    if (s > 0 && !t.look) { const [g0, g1] = GARAGE.DOOR; box(0, 0.3, W, g0, 0, y); box(0, 0.3, g1, H, 0, y); box(0, 0.3, g0, g1, GARAGE.HEAD, y); box(0, R.D, H - 0.3, H, 0, y); box(R.D - 0.3, R.D, W, H, 0, y); box(0.3, R.D, W, W + 0.2, 0, y); box(0, R.D, W, H, y - 0.22, y); for (const [d0, d1, l0, l1, h] of GARAGE.THINGS) box(d0, d1, l0, l1, 0, h, h < 1.3); } // the garage
    else box(0, R.D, s * W, s * H, 0, y); box(0, R.D, s * W, s * H, y + 3.4, flank);
    rows(G.FRONT, H, (a, b, ...q) => box(0, 0.3, s * Math.max(a, W), s * b, ...q)); rows(G.END, R.D, (a, b, ...q) => box(a, b, s * (H - 0.3), s * H, ...q));
    if (!t.look) { let at = 0.3; for (const [a, b] of [...G.WAY, [R.D, R.D]]) { if (a > at) box(at, a, s * W, s * (W + 0.2), y, y + 3.4); if (b > a) box(a, b, s * W, s * (W + 0.2), y + 2.4, y + 3.4); at = b; } }
  }
}
// the floors above: slabs, walls with windows, two rooms to a floor, rails round the stairs. up marks what only matters to somebody at that height
function upper(t) {
  const R = ROOM, W = R.W, box = (d0, d1, l0, l1, y0, y1, surf = 'concrete', low = false) => { const a = t.faceX - t.side * d0, b = t.faceX - t.side * d1, c = collider(Math.min(a, b), Math.max(a, b), t.shopZ + l0, t.shopZ + l1, y1, surf, low, y0); c.up = true; c.wall = !!t.wide; return c; };
  high.push(t); if (t.kind === 'biz') tall.push(t); const [w0, w1] = t.look ? OPEN : R.WIN; for (let k = 1; k <= 3; k++) {
    const y = k * FH; box(0, STAIR[0], -W, W, y - 0.2, y); box(STAIR[0], R.D, -W, RUN[0], y - 0.2, y); box(STAIR[0], R.D, RUN[1], W, y - 0.2, y); box(STAIR[0] - 0.1, STAIR[0], RUN[0], RUN[1], y, y + 0.95, 'metal', true);
    if (k === 3 && t.look) { box(STAIR[0], R.D, RUN[1], RUN[1] + 0.1, y, y + 0.95, 'metal', true); box(0, 0.3, -t.hz, t.hz, y, y + 0.95, 'brick', true); for (const s of [-1, 1]) box(0, R.D, s > 0 ? t.hz - 0.3 : -t.hz, s > 0 ? t.hz : 0.3 - t.hz, y, y + 0.95, 'brick', true); continue; }
    if (k === 3) { box(STAIR[0], R.D, RUN[1], RUN[1] + 0.1, y, y + 0.95, 'metal', true); box(0, 0.3, -4.9, 4.9, y, y + 2, 'metal'); for (const s of [-1, 1]) box(0, 0.3, s > 0 ? 4.9 : -W, s > 0 ? W : -4.9, y, y + 0.95, 'brick', true); continue; }
    box(0, 0.3, -w0, w0, y, y + 3.4, 'brick'); for (const s of [-1, 1]) { const f = (a, b, ...q) => box(0, 0.3, s > 0 ? a : -b, s > 0 ? b : -a, ...q); f(w1, W, y, y + 3.4, 'brick'); f(w0, w1, y, y + R.SILL, 'brick', true); f(w0, w1, y + 3, y + 3.4, 'brick'); } if (t.look) continue;
    for (const [a, b] of [[-W, -4.5], [-3.3, 3.3], [4.5, W]]) box(R.PART, R.PART + 0.2, a, b, y, y + 3.4); for (const a of [-4.5, 3.3]) box(R.PART, R.PART + 0.2, a, a + 1.2, y + 2.4, y + 3.4); box(0.3, R.PART, -0.1, 0.1, y, y + 3.4);
  }
  for (const [k, , d0, d1, l0, l1, h] of furn(t)) box(d0, d1, l0, l1, k * FH, k * FH + h, k === 3 ? 'metal' : 'brick', h < 1.3);
  for (let k = 0; k < 3; k++) for (let i = 0; i < 8; i++) { const w = (RUN[1] - RUN[0]) / 8, c = box(STAIR[0], R.D, RUN[1] - (i + 1) * w, RUN[1] - i * w, Math.max(0.001, k * FH - 0.3), k * FH + (i + 0.5) * FH / 8); c.up = false; } // the steps, for bullets only
}
// somewhere sensible to stand: mostly the shop floor, sometimes the back room
export function roomSpot(t, back = Math.random() < 0.25) {
  const q = (a, b) => a + Math.random() * (b - a), p = back ? spot(t, q(9.7, t.tall ? 11.2 : 12), q(-3, 6.5)) : spot(t, q(1.2, 8), Math.random() < 0.7 ? q(-3, 1.4) : q(-7, -5.2)); collide(p, 0.42); return p;
}
// kind: 'wild' (stolen off a lot), 'police', or 'buy' (sold at a gang's garage). there: whether it stands in its place now; the server decides
function parkCar(x, z, color, yaw, police = false, kind = police ? 'police' : 'wild') { const box = collider(x - 0.9, x + 0.9, z - 2.15, z + 2.15, 1.49, 'metal'); box.car = cars.length; cars.push({ i: cars.length, x, z, color, yaw, police, kind, box }); }

// ---- districts: 39 hexagons, one business each -----------------------------
const S3 = Math.sqrt(3), blocks = [], used = new Set();
for (let c = 0; c < NX; c++) for (let r = 0; r < NZ; r++) if (!PARK(c, r)) blocks.push([c, r, blockX0(c) + BW / 2, blockZ0(r) + BD / 2]);
for (let r = -3; r <= 3; r++) for (let q = -6; q <= 6; q++) {
  const x = S3 * HEX_R * (q + r / 2), z = 1.5 * HEX_R * r; if (Math.abs(x) > 455 || Math.abs(z) > 455) continue;
  TILES.push({ i: TILES.length, x, z, kind: 'biz', fac: null });
}
const nearest = (x, z) => TILES.reduce((b, t) => (Math.hypot(t.x - x, t.z - z) < Math.hypot(b.x - x, b.z - z) ? t : b));
Object.assign(nearest(-430, -430), { kind: 'hq', fac: 'A', name: 'THE FURNACE', income: 0, neon: 0xff3b30 });
Object.assign(nearest(430, 430), { kind: 'hq', fac: 'B', name: 'THE SNAKE PIT', income: 0, neon: 0x34e07a });
Object.assign(nearest(0, 0), { kind: 'hq', fac: 'P', name: 'POLICE PRECINCT', income: 0, neon: 0x5b95ff });
Object.assign(nearest(-430, 0), { kind: 'gun', name: 'WEST OUTPOST', income: 4, neon: 0xffb02e });
Object.assign(nearest(430, 0), { kind: 'gun', name: 'EAST OUTPOST', income: 4, neon: 0xffb02e });
{
  const order = NAMES.map((n, i) => [sr(), i]).sort((a, b) => a[0] - b[0]).map((e) => e[1]); let ni = 0;
  for (const t of TILES) {
    if (!t.name) { const nm = NAMES[order[ni++ % NAMES.length]]; t.name = nm[0]; t.income = nm[1]; t.neon = sp(NEON); }
    let bb = null, bd = 1e9; for (const b of blocks) { const d = Math.hypot(b[2] - t.x, b[3] - t.z); if (d < bd && !used.has(b[0] + ',' + b[1])) { bd = d; bb = b; } }
    used.add(bb[0] + ',' + bb[1]);
    { const over = buildings.filter((b) => b.c === bb[0] && b.r === bb[1] && Math.abs(b.x + (t.x >= bb[2] ? 1 : -1) * b.w / 2 - (bb[2] + (t.x >= bb[2] ? 1 : -1) * (BW / 2 - SW))) < 0.1); t.tall = t.kind === 'hq' || t.kind === 'biz' && tall.length < 8 && t.i % 3 !== 1 && over.length === 2 && over.every((b) => b.h > 15 && !b.top && b.w > ROOM.D); }
    const side = t.x >= bb[2] ? 1 : -1, fx = bb[2] + side * (BW / 2 - SW), zc = bb[3];
    t.c = bb[0]; t.r = bb[1]; t.side = side; t.faceX = fx; t.shopZ = zc; t.shopX = fx + side * (SW + 1.2); t.outX = fx + side * 6.5; t.outZ = zc; carve(t);
    if (t.kind === 'hq') { t.capX = t.outX; t.capZ = zc; } else { const p = spot(t, 5.2, 0); t.capX = p.x; t.capZ = p.z; }
    if (t.kind === 'gun') t.posts = [-2.6, 2.6].map((l) => ({ ...spot(t, -1.5, l), yaw: Math.atan2(-t.side, 0) }));
    if (t.fac === 'P') for (const dz of [-9, -3, 3]) { const z = zc + dz; parkCar(t.shopX, z, 0xd2d6dc, 0, true); }
    else for (const dz of t.kind === 'hq' ? [-10.5, -5, 5] : [-10.5, -5, 5, 10.5]) { const z = zc + dz; barriers.push({ x: t.shopX, z, sand: t.kind === 'gun' }); collider(t.shopX - 0.3, t.shopX + 0.3, z - 1.25, z + 1.25, 1.05, 'concrete', true); }
  }
}
// two dojos, each as far from one gang's hideout as from the other's
const far = (t, x, z) => Math.hypot(t.x - x, t.z - z) + 3 * Math.abs(Math.hypot(t.x + 430, t.z + 430) - Math.hypot(t.x - 430, t.z - 430));
for (const [x, z] of [[-215, 215], [215, -215]]) { const t = TILES.filter((q) => q.kind === 'biz' && !q.tall && !q.dojo && !/GARAGE|CHOP|CAR WASH/.test(q.name)).sort((a, b) => far(a, x, z) - far(b, x, z))[0]; Object.assign(t, { name: 'DOJO', income: 6, dojo: true, neon: 0xff5a3c });
  for (const [d, l] of [[4.6, -4.2], [4.4, 2.7], [4, 7.1], [7.6, 7.1]]) { const p = spot(t, d, l); for (const c of boxes) if (p.x > c.minX && p.x < c.maxX && p.z > c.minZ && p.z < c.maxZ && c.h < 1.3) c.off = true; } // the counter, table and crates of a shop make way
  for (const [d, l] of [...DUMMIES, ...BAGS]) { const p = spot(t, d, l); collider(p.x - 0.2, p.x + 0.2, p.z - 0.2, p.z + 0.2, 1.75, 'brick'); } }
for (const h of TILES) if (h.kind === 'hq') { const c = h.c + h.side, t = { look: true, kind: 'look', tall: true, i: h.i, fac: h.fac, name: 'LOOKOUT', neon: h.neon, c, r: h.r, side: -h.side, shopZ: h.shopZ, faceX: blockX0(c) + (h.side > 0 ? SW : BW - SW) }; carve(t); lookouts.push(t); }
for (const t of TILES) t.near = TILES.filter((o) => o !== t && Math.hypot(o.x - t.x, o.z - t.z) < HEX_R * 1.9).map((o) => o.i);
let parity = 0, stands = 0; export const clutter = [], lots = [];
for (let c = 0; c < NX; c++) for (let r = 0; r < NZ; r++) for (const side of [-1, 1]) {
  const x = side < 0 ? blockX0(c) - 1.2 : blockX0(c) + BW + 1.2, z0 = blockZ0(r);
  for (let z = z0 + 5; z < z0 + BD - 4; z += 6.2) {
    if (sr() > 0.42) continue; if (TILES.some((t) => Math.abs(t.shopX - x) < 4 && Math.abs(t.shopZ - z) < 14)) continue;
    const color = sp(CARS), beat = Math.hypot(x, z) < 150; if (TILES.some((t) => t.kind === 'hq' && Math.abs(t.faceX + t.side * 11.5 - x) < 10 && Math.abs(t.shopZ - z) < 29)) continue; // room for the barricades
    parity++; if (beat && parity % 2 && stands < 10) { stands++; parkCar(x, z, 0xd2d6dc, side < 0 ? Math.PI : 0, true); continue; } // squad cars wait round the precinct
    if (parity % 6 === 0) { husk({ k: 'wreck', x, z, ry: side < 0 ? Math.PI : 0 }, collider(x - 0.9, x + 0.9, z - 2.15, z + 2.15, 1.45, 'metal')); } // everything else on the kerb has been stripped and burned
    else if (parity % 6 === 3) { clutter.push({ k: 'jersey', x, z, w: 0.62, d: 2.5, h: 1.05 }); collider(x - 0.31, x + 0.31, z - 1.25, z + 1.25, 1.05, 'concrete', true); }
  }
}
// ---- open lots between buildings: ten for parking and one tow yard, spread over the map. The only places a car can be stolen
{
  const near = [...TILES, ...lookouts], from = [], all = [];
  for (const q of solid) {
    if (q.cut || near.some((t) => t.c === q.c && t.r === q.r)) continue; const xs = [...new Set(buildings.filter((b) => b.c === q.c && b.r === q.r && b.x > q.x0 && b.x < q.x1).map((b) => b.x))].sort((a, b) => a - b);
    xs.forEach((x, k) => { const w = buildings.find((b) => b.c === q.c && b.r === q.r && b.x === x).w; if (k && k < xs.length - 1 && w > 13.5) all.push({ q, x, w, z: (q.z0 + q.z1) / 2, d: q.z1 - q.z0 }); });
  }
  for (const t of TILES) if (t.kind === 'hq') from.push({ x: t.outX, z: t.shopZ });
  while (lots.length < 11 && all.length) { let best = null, bd = -1; for (const l of all) { const d = Math.min(...from.map((o) => Math.hypot(o.x - l.x, o.z - l.z))); if (d > bd) { bd = d; best = l; } } all.splice(all.indexOf(best), 1); from.push(best); lots.push(best); }
  lots.reduce((a, b) => (b.w > a.w ? b : a)).tow = true;
  for (const l of lots) {
    const { q, x, w, z } = l; q.cut = true; for (const [x0, x1] of [[q.x0, x - w / 2], [x + w / 2, q.x1]]) solid.push({ ...q, cut: false, x0, x1 }); for (let i = buildings.length - 1; i >= 0; i--) if (buildings[i].c === q.c && buildings[i].r === q.r && buildings[i].x === x) buildings.splice(i, 1); delete l.q;
    const put = (k, u, v, a, b, h, o = {}) => { const q = { k, x: x + u, z: z + v, w: a, d: b, h, ...o }, c = collider(x + u - a / 2, x + u + a / 2, z + v - b / 2, z + v + b / 2, h, k === 'jersey' || k === 'block' ? 'concrete' : 'metal', h < 1.3); if (k === 'wreck') husk(q, c); else clutter.push(q); };
    l.bays = Math.floor((w - 1) / 2.9); const bay = (i) => (i - (l.bays - 1) / 2) * 2.9, pole = aveX(q.c) + PX / 2 - x, n = Array.from({ length: l.bays - 1 }, (_, i) => i).filter((i) => Math.abs(bay(i) - pole) > (l.tow ? 4.2 : 1.9)).sort((a, b) => Math.abs(bay(a)) - Math.abs(bay(b)))[0], go = bay(n); /* clear of the street lamp out front */ l.car = cars.length; parkCar(x + bay(n), z, sp2(l), lots.indexOf(l) % 2 ? 0 : Math.PI);
    if (l.tow) { const e = w / 2 - 1.6; for (const s of [-1, 1]) { put('wreck', s * (w / 2 - 1.3), 9.5, 1.8, 4.3, 1.45, { ry: 0 }); put('wreck', s * (w / 2 - 1.3), -9.5, 1.8, 4.3, 1.45, { ry: Math.PI }); for (const [a, b] of [[-w / 2, go - 3.5], [go + 3.5, w / 2]]) put('fence', (a + b) / 2, s * (l.d / 2 - 0.4), b - a, 0.12, 2.2); } put('container', e - 0.2, 15.6, 2.4, 5.6, 2.6, { color: 0x8c7a52 }); }
    else { if (l.bays > 3) put('wreck', bay(l.bays - 1), 0, 1.8, 4.3, 1.45, { ry: 0 }); for (const s of [-1, 1]) put('block', s * (w / 2 - 0.8), s * (l.d / 2 - 1), 1, 1, 1.1); put('drum', w / 2 - 0.7, 6 * (lots.indexOf(l) % 2 ? 1 : -1), 0.7, 0.7, 0.95, { color: 0x3b5d72 }); }
  }
}
function sp2(l) { return [0xa3261e, 0x2b5ea7, 0x2f2f33, 0xd9d9d9, 0x1f3d2c, 0x7a7f86, 0xf2b818][lots.indexOf(l) % 7]; }
// what the two gangs sell, eight of each, delivered in the bay of the garage. They are only ever there once somebody has paid
export const KEYS = []; for (const t of TILES) if (t.kind === 'hq' && t.fac !== 'P') [0x101216, 0xa3261e, 0x1f3d2c, 0x2b5ea7, 0xd9d9d9, 0x7a7f86, 0x5b2a6e, 0xc06a1c].forEach((color) => { const p = spot(t, ...GARAGE.BAY); parkCar(p.x, p.z, color, t.side * Math.PI / 2, false, 'buy'); const c = cars[cars.length - 1]; c.fac = t.fac; });
{ const order = { wild: 0, police: 1, buy: 2 }; cars.sort((a, b) => order[a.kind] - order[b.kind] || a.i - b.i); cars.forEach((c, i) => { const l = lots.find((l) => l.car === c.i && !l.set); if (l) { l.car = i; l.set = true; } c.i = c.box.car = i; c.there = c.kind !== 'buy'; if (c.kind === 'buy') { c.box.off = true; c.key = 'key' + KEYS.push(i); } }); }
// where cars are looked after: { t, home } for whoever stands there. home: a base's own garage. The GARAGE and the CHOP SHOP out in the city serve anybody
export function garageAt(x, z) {
  for (const t of TILES) { if (Math.abs(x - t.faceX) > 22 || Math.abs(z - t.shopZ) > 24) continue; const d = depthIn(t, x), l = z - t.shopZ;
    if (t.kind === 'hq') { if (d > -8 && d < ROOM.D && l > (d > 0 ? ROOM.W : 7.5) && l < 20) return { t, home: true }; } else if ((t.name === 'GARAGE' || t.name === 'CHOP SHOP') && d > -9 && d < ROOM.D && Math.abs(l) < 11) return { t, home: false }; } return null;
}
for (const q of solid) if (!q.cut) collider(q.x0, q.x1, q.z0, q.z1, 200, 'brick');

// ---- headquarters: both ends of the street are barricaded, with a gap a car can weave through
// a is measured across the avenue from its centre line, away from the building
for (const t of TILES) if (t.kind === 'hq' && t.fac !== 'P') {
  const put = (k, a, dz, w, d, h) => { const x = t.faceX + t.side * (11.5 + a), z = t.shopZ + dz; props.push({ k, x, z, w, d, h, s: props.length }); collider(x - w / 2, x + w / 2, z - d / 2, z + d / 2, h, k === 'sand' ? 'concrete' : k === 'crate' ? 'brick' : 'metal', h < 1.3); };
  t.posts = [];
  for (const e of [-1, 1]) {
    // the lane by the building is shut for good; the one across the street has a guard house and a barricade on wheels
    put('box', -4.2, 17.6 * e, 5.6, 2.4, 2.6); put('drum', -7.45, 18.4 * e, 0.7, 0.7, 0.95); put('crate', -10.2, 18.6 * e, 1.3, 1.3, 1.25); put('sand', 9.2, 18.4 * e, 1.9, 0.7, 1.1);
    if (e < 0) put('sand', -0.9, -13.6, 3, 0.7, 1.1); put('crate', 9.8, 12.4 * e, 1.3, 1.3, 1.25); put('drum', 8.7, 12.2 * e, 0.7, 0.7, 0.95);
    put('sand', -2.6, 7.2 * e, 2.6, 0.7, 1.1); put('crate', 0.1, 5.2 * e, 1.3, 1.3, 1.25); put('drum', -0.9, 5.6 * e, 0.7, 0.7, 0.95);
    t.posts.push({ x: t.faceX + t.side * 11.5, z: t.shopZ + 18.2 * e, yaw: e > 0 ? 0 : Math.PI }, { x: t.faceX + t.side * (11.5 + 8.9), z: t.shopZ + 17 * e, yaw: e > 0 ? 0 : Math.PI });
  }
}
// ---- the precinct: a guard house in the middle of the road at each end of its street, with a gate on either side of it.
// Behind each gate a steel barrier comes up out of the road. It is down only for a car with an officer at the wheel; people walk round by the pavement.
export const GATE = { Z: 18.2, HW: 1, HD: 1.4, SILL: 1.05, H: 2.7, IN: 1.15, OUT: 7.3, UP: 1.02, RISE: 1.15, ROLL: 6 }, gates = [];
function hut(at, G, e) {
  const o = (G.Z + G.HD) * e, n = (G.Z - G.HD) * e, w = 0.14 * e, S = G.SILL; // o faces out to the city, n into the yard, where the doorway is
    at(-G.HW, G.HW, o, o - w, S, 'concrete', true); for (const s of [-1, 1]) { at(s > 0 ? G.HW - 0.14 : -G.HW, s > 0 ? G.HW : 0.14 - G.HW, o, n, S, 'concrete', true); at(s > 0 ? 0.5 : -G.HW, s > 0 ? G.HW : -0.5, n, n + w, S, 'concrete', true); for (const q of [o - w / 2, n + w / 2]) at(s * (G.HW - 0.07) - 0.07, s * (G.HW - 0.07) + 0.07, q - 0.07, q + 0.07, G.H, 'metal'); }
    at(-G.HW - 0.2, G.HW + 0.2, o, n, G.H + 0.2, 'metal', false, G.H);
}
export const precinct = TILES.find((t) => t.fac === 'P'), roadX = precinct.faceX + precinct.side * 11.5;
{
  // a gang's: the same hut knocked together out of whatever there was, and one barricade that rolls aside in front of it
  for (const t of TILES) if (t.kind === 'hq' && t.fac !== 'P') for (const e of [-1, 1]) {
    const G = GATE, X = t.faceX + t.side * 11.5, at = (a0, a1, z0, z1, h, surf, low, y0) => collider(X + a0, X + a1, t.shopZ + Math.min(z0, z1), t.shopZ + Math.max(z0, z1), h, surf, low, y0); hut(at, G, e);
    const s = t.side, z = (G.Z + G.HD + 0.45) * e, span = (a, b) => [Math.min(a * s, b * s), Math.max(a * s, b * s)], box = at(...span(G.IN, G.OUT), z - 0.3, z + 0.3, 1.2, 'metal', true), rolled = at(...span(G.IN - G.ROLL, G.OUT - G.ROLL), z - 0.3, z + 0.3, 1.2, 'metal', true); rolled.off = true;
    gates.push({ s, e, fac: t.fac, X, tile: t.i, x: X + s * (G.IN + G.OUT) / 2, z: t.shopZ + z, w: G.OUT - G.IN, open: false, box, rolled });
  }
  const t = precinct, G = GATE, at = (a0, a1, z0, z1, h, surf, low, y0) => collider(roadX + a0, roadX + a1, t.shopZ + Math.min(z0, z1), t.shopZ + Math.max(z0, z1), h, surf, low, y0);
  const put = (k, a, dz, w, d, h) => { props.push({ k, x: roadX + a, z: t.shopZ + dz, w, d, h, s: props.length }); at(a - w / 2, a + w / 2, dz - d / 2, dz + d / 2, h, k === 'steel' || k === 'cone' ? 'metal' : 'concrete', true); };
  t.posts = []; const police = [];
  for (const e of [-1, 1]) {
    hut(at, G, e);
    for (const s of [-1, 1]) {
      at(s * 7.6 - 0.25, s * 7.6 + 0.25, G.Z * e - 0.25, G.Z * e + 0.25, 1.25, 'concrete', true);
      const z = G.Z * e + 1.1 * e, box = at(s > 0 ? G.IN : -G.OUT, s > 0 ? G.OUT : -G.IN, z - 0.3, z + 0.3, G.UP, 'metal', true); police.push({ s, e, fac: 'P', X: roadX, tile: t.i, x: roadX + s * (G.IN + G.OUT) / 2, z: t.shopZ + z, w: G.OUT - G.IN, open: false, box });
    }
    put('block', -10.4, G.Z * e, 1.8, 1.8, 1.25); put('jersey', 10.35, G.Z * e, 2.2, 0.7, 1.1); // no room for a car on the pavement either
    put('jersey', 0, 12.6 * e, 2.6, 0.7, 1.1); put('steel', 9.75, 9 * e, 3, 0.7, 1.15); put('cone', -0.8, 15.4 * e, 0.7, 0.7, 0.95); put('cone', 0.8, 15.4 * e, 0.7, 0.7, 0.95); put('cone', 9.6, 4.5 * e, 0.7, 0.7, 0.95);
    t.posts.push({ x: roadX, z: t.shopZ + G.Z * e, yaw: e > 0 ? 0 : Math.PI }, { x: roadX + 8.9, z: t.shopZ + 15.6 * e, yaw: e > 0 ? 0 : Math.PI });
  }
  gates.unshift(...police); gates.forEach((g, i) => { g.i = i; });
}
export function setGate(i, open) { const g = gates[i]; g.open = open; g.box.off = open; if (g.rolled) g.rolled.off = !open; }
// ---- the edge of the map: one unbroken wall of buildings across the last street
{
  const E = MAP + SW, D = 22, L = E + D; let es = 77; const er = () => { es = (es * 16807) % 2147483647; return es / 2147483647; };
  collider(-L, L, -L, -E, 200, 'brick'); collider(-L, L, E, L, 200, 'brick'); collider(-L, -E, -E, E, 200, 'brick'); collider(E, L, -E, E, 200, 'brick');
  for (const [nx, nz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) for (let a = -L; a < L - 0.1;) {
    let w = 14 + er() * 13; if (L - a - w < 12) w = L - a; const m = a + w / 2, out = E + D / 2, h = 24 + er() * 42 + (er() < 0.12 ? 40 : 0), corner = nx && Math.abs(m) > E;
    if (!corner) edge.push({ x: nx ? nx * out : m, z: nz ? nz * out : m, w: nx ? D : w, d: nx ? w : D, h, nx, nz, seed: er(), color: WALLS[(er() * WALLS.length) | 0], along: w }); a += w;
  }
}

export function tileAt(x, z) { const rm = roomOf(x, z); if (rm) return rm.i; let best = 0, bd = 1e9; for (const t of TILES) { const d = (t.x - x) ** 2 + (t.z - z) ** 2; if (d < bd) { bd = d; best = t.i; } } return best; }

const LIM = MAP + SW - 0.4;
// pushes a circle at p.x, p.z out of anything solid. p.y (if any) is how high its feet are: they clear what is below them.
// skip: a car that is asking about itself, or true to ask only about what never moves. Neither is stopped by loose things
export function collide(p, r, skip = null) {
  p.x = clamp(p.x, -LIM, LIM); p.z = clamp(p.z, -LIM, LIM); const y = (p.y || 0) + STEP; let hit = null;
  for (const b of cellAt(p.x, p.z)) {
    if (b.off || b.h <= y || (b.loose && skip) || (b.y0 && !(b.up && b.y0 < y + 1.2))) continue;
    const nx = clamp(p.x, b.minX, b.maxX), nz = clamp(p.z, b.minZ, b.maxZ), dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue; hit = b;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = nx + dx / d * r; p.z = nz + dz / d * r; }
    else { const l = p.x - b.minX, rr = b.maxX - p.x, n = p.z - b.minZ, f = b.maxZ - p.z, m = Math.min(l, rr, n, f); if (m === l) p.x = b.minX - r; else if (m === rr) p.x = b.maxX + r; else if (m === n) p.z = b.minZ - r; else p.z = b.maxZ + r; }
  }
  const rm = roomOf(p.x, p.z); if (rm && rm.tall) { // the stairs: solid from the side and from the high end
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
  let g = 0; const rm = roomOf(x, z); if (rm && rm.tall && depthIn(rm, x) > STAIR[0] - 0.05) { const l = z - rm.shopZ; if (l > RUN[0] - 0.02 && l < RUN[1]) for (let k = 0; k < 3; k++) { const h = rampH(k, l); if (h <= y + STEP) g = h; } }
  for (const b of cellAt(x, z)) if (!b.off && (!b.y0 || b.up) && b.h > g && b.h <= y + STEP && x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) g = b.h; return g;
}
// What is in the way along a flat ray, for climbing over: { t, out, nx, nz, h, car, hood, side }. t and out are where the ray enters and leaves it.
const CAR_TOP = 1.52, lidAt = (v) => (v > 0 ? 0.99 - Math.max(0, v - 0.92) * 0.085 : 1 - Math.max(0, -1.4 - v) * 0.11); // the hood and the trunk fall away a little toward the ends of the car
export function ledge(ax, az, dx, dz, maxT, y) {
  let best = maxT, out = null; const F = 14, street = y < FH * 2 && !inside(ax, az, Math.max(y, FH));
  const car = (c, hw, hl) => { const rx = ax - c.x, rz = az - c.z; if (rx * rx + rz * rz > 25) return; const s = Math.sin(c.yaw), k = Math.cos(c.yaw), u = rx * k - rz * s, v = rx * s + rz * k, du = dx * k - dz * s, dv = dx * s + dz * k; if (!slab(u, du, -hw, hw, v, dv, -hl, hl, best) || H.ax < 0) return;
    const t = H.t, a = H.ax, p = a ? 0 : H.sg, q = a ? H.sg : 0; slab(u + du * F, -du, -hw, hw, v + dv * F, -dv, -hl, hl, F); const e = F - H.t, mid = v + dv * (t + e) / 2, hood = mid > 1.0 || mid < -1.45, h = hood ? lidAt(mid) : CAR_TOP + (c.police && Math.abs(mid + 0.25) < 0.36 ? 0.14 : c.color === 0xf2b818 && Math.abs(mid + 0.25) < 0.3 ? 0.16 : 0); /* over the light bar, or the sign on a taxi */ if (h <= y + STEP) return; best = t; out = { t, out: e, nx: p * k + q * s, nz: -p * s + q * k, h, car: true, hood, side: a === 0 }; };
  for (const cell of new Set([cellAt(ax, az), cellAt(ax + dx * maxT, az + dz * maxT)])) for (const b of cell) {
    if (b.off || (b.y0 && !(b.up && b.y0 < y + 1.5)) || b.h <= y + STEP) continue; if (b.car !== undefined) { car(cars[b.car], 0.9, 2.15); continue; }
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
const aloft = (b, fy, min) => b.h >= fy + min && (!b.y0 || (b.up && b.y0 < fy + 1.5));
export function castBoxes(ax, az, dx, dz, maxT, minH = 0, skipLow = true, fy = 0) {
  let best = maxT; stamp++;
  for (let s = 0; s <= best + 12; s += 12) for (const b of cellAt(ax + dx * s, az + dz * s)) {
    if (b.stamp === stamp) continue; b.stamp = stamp; if (b.off || (b.low && skipLow) || (fy > 3 ? !aloft(b, fy, minH || 0.3) : b.y0 || b.h < minH)) continue;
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
    if (b.stamp === stamp) continue; b.stamp = stamp; if (b.off || (fy > 3 ? !aloft(b, fy, 0.75) : b.y0 || b.h < 0.75) || (b.maxX - b.minX < 0.45 && b.maxZ - b.minZ < 0.45)) continue;
    if (slab(ax, dx, b.minX, b.maxX, az, dz, b.minZ, b.maxZ, best) && H.ax >= 0) { best = H.t; out = { t: best, nx: H.ax ? 0 : H.sg, nz: H.ax ? H.sg : 0, h: b.husk !== undefined ? HUSK_COVER : b.car === undefined ? b.h - (fy > 3 ? fy : 0) : CAR_COVER, low: b.h - (fy > 3 ? fy : 0) < 1.6 }; }
  }
  if (fy < 3) for (const m of movers) { const rx = m.x - ax, rz = m.z - az; if (rx * rx + rz * rz > (best + 3) ** 2) continue; const s = Math.sin(m.yaw), c = Math.cos(m.yaw); if (slab(-rx * c + rz * s, dx * c - dz * s, -m.hw, m.hw, -rx * s - rz * c, dx * s + dz * c, -m.hl, m.hl, best) && H.ax >= 0) { best = H.t; const u = H.ax ? 0 : H.sg, v = H.ax ? H.sg : 0; out = { t: best, nx: u * c + v * s, nz: -u * s + v * c, h: CAR_COVER, low: true }; } }
  return out;
}
export function los2D(ax, az, bx, bz, minH = 0, fy = 0) { const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1; return castBoxes(ax, az, dx / l, dz / l, l, minH, true, fy) >= l - 1e-6; }
// which way the surface that was hit faces, as one number: 0 up, 1 to 4 along the streets, and from 10 any way at all (a burnt-out car)
export const faceOf = (h) => (h.husk ? 10 + (Math.round(Math.atan2(h.nx, h.nz) / Math.PI * 32) + 64) % 64 * 33 + Math.round(Math.asin(Math.max(-1, Math.min(1, h.ny))) / Math.PI * 32) + 16 : h.nx ? (h.nx > 0 ? 1 : 2) : h.nz ? (h.nz > 0 ? 3 : 4) : 0);
export const faceDir = (k) => { const a = Math.floor((k - 10) / 33) * Math.PI / 32, e = ((k - 10) % 33 - 16) * Math.PI / 32, c = Math.cos(e); return [Math.sin(a) * c, Math.sin(e), Math.cos(a) * c]; };
// a bullet against the scenery; returns distance, normal, surface and the car it struck, if any
// at(m), if given, says where a moving car was. A car that is hit comes with shell: how the ray met it (see carshape.js).
const _mn = [0, 0, 0], _mx = [0, 0, 0];
export function cast3D(o, d, maxT, skip = null, at = null) {
  const hit = { t: Infinity, nx: 0, ny: 1, nz: 0, surf: 'concrete', car: null, shell: null, husk: false, ci: -1 }; stamp++; let best = maxT;
  if (d.y < -1e-6) { const tg = -o.y / d.y; if (tg < best) { best = tg; hit.t = tg; } }
  const hl = Math.hypot(d.x, d.z), O = [o.x, o.y, o.z], D = [d.x, d.y, d.z]; let ax = 1, t0 = 0;
  const cube = (P, Q) => { t0 = 0; let t1 = best; ax = 1; for (let a = 0; a < 3; a++) { if (Math.abs(Q[a]) < 1e-9) { if (P[a] < _mn[a] || P[a] > _mx[a]) return false; continue; } let ta = (_mn[a] - P[a]) / Q[a], tb = (_mx[a] - P[a]) / Q[a]; if (ta > tb) { const q = ta; ta = tb; tb = q; } if (ta > t0) { t0 = ta; ax = a; } t1 = Math.min(t1, tb); if (t0 > t1) return false; } return t0 > 0; };
  const shell = (m, i, mover) => { const s = Math.sin(m.yaw), c = Math.cos(m.yaw), rx = o.x - m.x, rz = o.z - m.z, P = [rx * c - rz * s, o.y, rx * s + rz * c], Q = [d.x * c - d.z * s, d.y, d.x * s + d.z * c], a = m.ro || 0, sa = Math.sin(a), ca = Math.cos(a);
    if (a) { const h = P[1] - rollH(a), x = P[0]; P[0] = x * ca + h * sa; P[1] = h * ca - x * sa + PIVOT; const qx = Q[0]; Q[0] = qx * ca + Q[1] * sa; Q[1] = Q[1] * ca - qx * sa; }
    const r = rayCar(P, Q, mover && mover.ty, !!mover && mover.hp <= 0); if (r && a) { const x = r.n[0]; r.n = [x * ca - r.n[1] * sa, x * sa + r.n[1] * ca, r.n[2]]; } if (!r || r.t >= best) return; best = hit.t = r.t; hit.nx = r.n[0] * c + r.n[2] * s; hit.ny = r.n[1]; hit.nz = -r.n[0] * s + r.n[2] * c; hit.surf = 'metal'; hit.car = mover; hit.shell = r; hit.husk = false; hit.ci = i; };
  const burnt = (b) => { const s = Math.sin(b.husk), c = Math.cos(b.husk), rx = o.x - (b.minX + b.maxX) / 2, rz = o.z - (b.minZ + b.maxZ) / 2, r = rayHusk(b.kind, [rx * c - rz * s, o.y, rx * s + rz * c], [d.x * c - d.z * s, d.y, d.x * s + d.z * c], best); if (!r) return; best = hit.t = r.t; hit.nx = r.n[0] * c + r.n[2] * s; hit.ny = r.n[1]; hit.nz = -r.n[0] * s + r.n[2] * c; hit.surf = 'metal'; hit.car = hit.shell = null; hit.husk = true; };
  for (let s = 0; s <= best * hl + 12; s += 12) {
    const k = hl > 1e-6 ? s / hl : 0;
    for (const b of cellAt(o.x + d.x * k, o.z + d.z * k)) {
      if (b.stamp === stamp) continue; b.stamp = stamp; if (b.off) continue;
      if (b.husk !== undefined) { burnt(b); continue; }
      _mn[0] = b.minX; _mn[1] = b.y0; _mn[2] = b.minZ; _mx[0] = b.maxX; _mx[1] = b.h; _mx[2] = b.maxZ;
      if (b.car !== undefined) { if (cube(O, D)) shell(cars[b.car], b.car, null); continue; }
      if (cube(O, D)) { hit.car = hit.shell = null; hit.husk = false; best = t0; hit.t = t0; hit.nx = ax === 0 ? -Math.sign(d.x) : 0; hit.ny = ax === 1 ? -Math.sign(d.y) : 0; hit.nz = ax === 2 ? -Math.sign(d.z) : 0; hit.surf = b.surf; }
    }
    if (hl < 1e-6) break;
  }
  for (const m of movers) {
    if (m === skip) continue; const rx = o.x - m.x, rz = o.z - m.z, al = hl > 1e-6 ? -(rx * d.x + rz * d.z) / hl : 0; if (hl > 1e-6 && !at && (al < -3 || al > best * hl + 3 || Math.abs(rx * d.z - rz * d.x) / hl > 3)) continue;
    shell(at ? at(m) : m, m.i, m);
  }
  return hit;
}

// ---- small things by the kerb on the side streets: post boxes, bins, newspaper boxes. They have their own dice, so nothing else moves
export const kerbside = [];
// everything out there that a car knocks flying. box: what stops people, if anything does. r: how far it reaches
export const loose = [], TIP = 0.8; const near25 = new Map(), lkey = (x, z) => Math.floor(x / 25) * 1000 + Math.floor(z / 25), addLoose = (kind, x, z, yaw, r, box = null) => { const p = { i: loose.length, kind, x, z, yaw, r, box, off: false }; if (box) box.loose = true; loose.push(p); for (const k of new Set([[-4, -4], [4, -4], [-4, 4], [4, 4]].map(([a, b]) => lkey(x + a, z + b)))) near25.has(k) ? near25.get(k).push(p) : near25.set(k, [p]); };
export const looseNear = (x, z) => near25.get(lkey(x, z)) || [], knock = (p, off) => { p.off = off; if (p.box) p.box.off = off; };
export const touches = (c, p) => { const dx = p.x - c.x, dz = p.z - c.z, s = Math.sin(c.yaw), k = Math.cos(c.yaw); return Math.abs(dx * k - dz * s) < c.hw + p.r && Math.abs(dx * s + dz * k) < c.hl + p.r; };
{
  let k = 77; const d = () => { k = (k * 16807) % 2147483647; return k / 2147483647; }, no = new Set([...TILES, ...lookouts].filter((t) => t.wide).map((t) => t.c + ',' + t.r)), SIZE = { post: [0.3, 0.28, 1.25], bin: [0.3, 0.3, 0.98], news: [0.75, 0.22, 1.08] };
  for (let c = 0; c < NX; c++) for (let r = 0; r < NZ; r++) for (const s of [-1, 1]) {
    if (PARK(c, r) || no.has(c + ',' + r)) continue; const z = s < 0 ? blockZ0(r) + 0.62 : blockZ0(r) + BD - 0.62; for (let n = 0; n < 2; n++) {
      const kind = ['bin', 'post', 'news', 'bin'][(d() * 4) | 0], x = blockX0(c) + 6 + d() * (BW - 12), [hw, hd, h] = SIZE[kind], near = (q, m) => Math.abs(q.x - x) < m + hw && Math.abs(q.z - z) < 3; if (d() < 0.45 || Math.abs(x - blockX0(c) - BW / 2) < 1.8 + hw || lots.some((l) => Math.abs(cars[l.car].x - x) < 3 + hw && Math.abs(l.z - z) < 34) || trees.some((q) => near(q, 1.6)) || hydrants.some((q) => near(q, 1.2)) || kerbside.some((q) => near(q, 2.4)) || alleys.some((a) => Math.abs(a.x - x) < a.w / 2 + 1 && Math.abs(a.z - z) < BD)) continue;
      kerbside.push({ x, z, kind, s }); addLoose(kind, x, z, s < 0 ? Math.PI : 0, kind === 'news' ? 0.45 : 0.26, collider(x - hw, x + hw, z - hd, z + hd, h, 'metal', true));
    }
  }
}

// nothing that would stop a person: hydrants, parking meters along the avenues, and rubbish put out against the walls
{
  let k = 4177; const d = () => { k = (k * 16807) % 2147483647; return k / 2147483647; }, no = new Set([...TILES, ...lookouts].filter((t) => t.wide).map((t) => t.c + ',' + t.r));
  for (const h of hydrants) addLoose('hydrant', h.x, h.z, 0, 0.14);
  for (let c = 0; c < NX; c++) for (let r = 0; r < NZ; r++) for (const s of [-1, 1]) { if (PARK(c, r) || no.has(c + ',' + r) || d() < 0.45) continue; const x = s < 0 ? blockX0(c) + 0.34 : blockX0(c) + BW - 0.34; for (const f of [0.36, 0.5, 0.64]) { const z = blockZ0(r) + BD * f; if (![...hydrants, ...trees, ...kerbside].some((q) => Math.hypot(q.x - x, q.z - z) < 1.6)) addLoose('meter', x, z, s < 0 ? Math.PI / 2 : -Math.PI / 2, 0.08); } }
  for (const b of buildings) if (d() < 0.2 && !b.gone && !b.y0 && !no.has(b.c + ',' + b.r)) addLoose('bags', b.x + (d() - 0.5) * 0.6 * b.w, b.z + b.face * (b.d / 2 + 0.34), b.face > 0 ? 0 : Math.PI, 0.4);
}

// ---- getting about: the streets are a grid, so nobody needs a path ---------
const aveIdx = (x) => clamp(Math.round((x - aveX(0)) / PX), 0, NX), stIdx = (z) => clamp(Math.round((z - stZ(0)) / PZ), 0, NZ);
// The pavement is a little higher than the road. This only matters to how things are drawn and hit; everybody moves on the flat.
export const KERB = 0.06;
export function paved(x, z) { const d = Math.min(Math.abs(x - aveX(aveIdx(x))) - AVE_W / 2, Math.abs(z - stZ(stIdx(z))) - ST_W / 2); return KERB * Math.max(0, Math.min(1, (d + 0.12) / 0.16)); }
// the nearest edge of the pavement: { x, z, nx, nz, d }, n pointing into the road
export function curbNear(x, z) {
  const i = aveIdx(x), j = stIdx(z), dx = x - aveX(i), dz = z - stZ(j); let out = null; const put = (cx, cz, nx, nz, ok) => { const d = Math.hypot(cx - x, cz - z); if (ok && (!out || d < out.d)) out = { x: cx, z: cz, nx, nz, d }; };
  const sx = dx < 0 ? -1 : 1, sz = dz < 0 ? -1 : 1; put(aveX(i) + sx * AVE_W / 2, z, -sx, 0, Math.abs(dz) > ST_W / 2 + 0.6); put(x, stZ(j) + sz * ST_W / 2, 0, -sz, Math.abs(dx) > AVE_W / 2 + 0.6); return out;
}
const onAve = (x) => { const i = aveIdx(x); return Math.abs(x - aveX(i)) <= AVE_W / 2 + SW ? i : -1; }, onSt = (z) => { const j = stIdx(z); return Math.abs(z - stZ(j)) <= ST_W / 2 + SW ? j : -1; };
// go round small things in the way (trees, cars, barriers, dumpsters) by whichever corner makes the shorter walk
const blocked = (px, pz) => { for (const o of cellAt(px, pz)) if (!o.off && !o.y0 && px > o.minX - 0.36 && px < o.maxX + 0.36 && pz > o.minZ - 0.36 && pz < o.maxZ + 0.36) return true; return false; };
function steer(x, z, d, m) { // m: the walker's own memory, so once it has picked a corner it goes there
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
export function route(x, z, gx, gz, lane, out) {
  const from = roomOf(x, z), to = roomOf(gx, gz); let far = Math.hypot(gx - x, gz - z);
  if (from || to) { // through doors, one at a time
    const via = (t, d, l) => { const p = spot(t, d, l), dx = p.x - x, dz = p.z - z, n = Math.hypot(dx, dz) || 1; out.x = dx / n; out.z = dz / n; return n > 1.2 ? steer(x, z, out, lane) : out; };
    if (from) {
      const d = depthIn(from, x), l = z - from.shopZ, back = d > ROOM.PART + 0.1, same = from === to, mid = (ROOM.GAP[0] + ROOM.GAP[1]) / 2, gap = Math.abs(l - mid) < 0.4;
      if (back && !(same && depthIn(to, gx) > ROOM.PART)) return via(from, gap ? ROOM.PART - 1 : ROOM.PART + 0.9, mid);
      if (same && !back && depthIn(to, gx) > ROOM.PART) return via(from, gap && d > ROOM.PART - 2 ? ROOM.PART + 1.3 : ROOM.PART - 0.8, mid);
      if (same) { if (far < 0.9) return null; out.x = (gx - x) / far; out.z = (gz - z) / far; return far > 1.2 ? steer(x, z, out, lane) : out; }
      return Math.abs(l) < 0.8 && d < 2.6 ? via(from, -2.4, 0) : via(from, 1.4, 0);
    }
    const d = depthIn(to, x), l = z - to.shopZ; if (d > -3.4 && d < 0.1 && Math.abs(l) < 0.8) return via(to, 1.6, 0);
    const p = spot(to, -2.2, 0); gx = p.x; gz = p.z; far = Math.hypot(gx - x, gz - z); if (far < 2.5) return via(to, -2.2, 0);
  }
  let d = route0(x, z, gx, gz, lane, out); if (d) d = yard(x, z, gx, gz, d) || d; return d && far > 2 ? steer(x, z, d, lane) : d;
}
const bases = TILES.filter((t) => t.kind === 'hq'), WALK = -8.65, reg = (v) => (v < -20.4 ? -1 : v > 20.4 ? 1 : 0);
// past a headquarters' barricades there is one clear walk: along the pavement by the building
function yard(x, z, gx, gz, d) {
  for (const t of bases) {
    const a = (x - t.faceX) * t.side - 11.5, dz = z - t.shopZ; if (Math.abs(a) > 11.6 || Math.abs(dz) > 27) continue;
    const ga = (gx - t.faceX) * t.side - 11.5, from = reg(dz), to = Math.abs(ga) < 11.6 ? reg(gz - t.shopZ) : Math.abs(d.z) > 0.2 ? Math.sign(d.z) : from; if (from === to) return null;
    const off = WALK - a, e = Math.sign(to - from); if (Math.abs(off) < 0.45) { d.x = off * t.side * 0.5; d.z = e; } else { d.x = off * t.side; d.z = from ? from * 22.3 - dz : 0; }
    const n = Math.hypot(d.x, d.z); d.x /= n; d.z /= n; return d;
  }
  return null;
}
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
