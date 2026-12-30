// How everyone who is not a player gets about by car: walk to one, drive the streets in the right-hand lane, get out near the goal.
import { BTN, clamp, angDiff } from '../shared/config.js';
import { cars as PARKED, movers, aveX, stZ, NX, NZ, PX, PZ, TILES, castBoxes, precinct } from '../shared/city.js';
import { CAR, carSpeed, crippled } from '../shared/car.js';
import { rand, d2 } from './util.js';
import { nerves, onward } from './traffic.js';
import { vanOf } from './convoy.js';

export const FAR = 110, MAX_DRIVERS = 18, MAX_TRAFFIC = 10; // nobody bothers with a car for less than FAR metres
export const LIGHTS = 1, SIREN = 2;
export const LANE = 2.6; const KERB = 4.7, SHIFT = 3.3;
// a headquarters' own stretch of avenue is barricaded; the precinct's gates open for squad cars
export const shut = new Set(TILES.filter((t) => t.kind === 'hq').map((t) => `${t.c + (t.side > 0 ? 1 : 0)},${t.r}`));
export const HQS = TILES.filter((t) => t.kind === 'hq'), inYard = (p) => HQS.some((t) => Math.abs(t.faceX + t.side * 11.5 - p.x) < 10 && Math.abs(t.shopZ - p.z) < 29);
export const yardOf = (p) => HQS.find((t) => t.fac !== 'P' && Math.abs(t.faceX + t.side * 11.5 - p.x) < 21 && (p.x - t.faceX) * t.side > -9 && Math.abs(t.shopZ - p.z) < 23);
const HOME = precinct && `${precinct.c + (precinct.side > 0 ? 1 : 0)},${precinct.r}`, closed = (k, pol) => shut.has(k) && !(pol && k === HOME);
const ave = (x) => clamp(Math.round((x - aveX(0)) / PX), 0, NX), st = (z) => clamp(Math.round((z - stZ(0)) / PZ), 0, NZ);

// where to leave the car for somebody going to x, z: on the avenue beside it, or as near as the barricades allow
function stopFor(x, z, pol) {
  const i = ave(x); let j = clamp(Math.floor((z - stZ(0)) / PZ), 0, NZ - 1), at = clamp(z, stZ(j) + 13, stZ(j + 1) - 13);
  if (closed(`${i},${j}`, pol)) { const up = j + 1 < NZ && (j === 0 || z > stZ(j) + PZ / 2); j += up ? 1 : -1; at = up ? stZ(j) + 14 : stZ(j + 1) - 14; }
  return { i, j, z: at };
}
const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];
// out of a gang's own garage, or off the road in front of its hideout, and through the gate. s: which side of the road the open lane is on
const GAP = 4.2;
function leaveYard(c, t, gx, gz) {
  const X = t.faceX + t.side * 11.5, s = t.side, a = (c.x - X) * s, dz = c.z - t.shopZ, on = Math.abs(Math.cos(c.yaw)) > 0.5, e = on ? Math.sign(Math.cos(c.yaw)) : Math.sign(dz) || 1, at = (a, z, turn) => ({ x: X + s * a, z: t.shopZ + e * z, turn }), pts = [{ x: c.x, z: c.z }];
  if (on) { if (dz * e < 11) pts.push(at(GAP, Math.max(dz * e + 5, 12))); } else if (a < -4) pts.push(at(-3.4, dz * e), at(-0.2, 13.9, true), at(2.6, 15.6, true));
  pts.push(at(GAP + 0.25, 18.4), at(GAP, 21.5)); const p = plan({ x: X + s * GAP, z: t.shopZ + e * 21.5, yaw: e > 0 ? 0 : Math.PI, out: true }, gx, gz); return p && { pts: pts.concat(p.pts.slice(2)), stop: p.stop };
}
// A line to follow, or null: { pts, stop }. It sets off the way the car is pointing, and never turns round in the road.
export function plan(c, gx, gz, fac) {
  const Y = fac && fac !== 'P' && !c.out ? yardOf(c) : null, H = fac && fac !== 'P' ? HQS.find((t) => t.fac === fac && Math.hypot(t.outX - gx, t.outZ - gz) < 25) : null; if (Y) return Y === H ? null : leaveYard(c, Y, gx, gz);
  const pol = !!c.police, G = H ? { i: ave(H.outX), j: H.r, z: H.shopZ } : stopFor(gx, gz, pol), i0 = ave(c.x), onA = Math.abs(c.x - aveX(i0)) < 8.5, j0 = st(c.z), pts = [{ x: c.x, z: c.z }]; let d, i, j;
  if (onA && Math.abs(Math.cos(c.yaw)) > 0.5 || !onA && Math.abs(c.z - stZ(j0)) > 7) {
    d = Math.cos(c.yaw) > 0 ? 0 : 2; const s = clamp(Math.floor((c.z - stZ(0)) / PZ), 0, NZ - 1); i = i0; j = d ? s : s + 1; if (closed(`${i},${s}`, pol) && !c.out) return null;
    const way = d ? -1 : 1; if (!H && G.i === i && G.j === s && (G.z - c.z) * way > 14) { pts.push({ x: aveX(i) - way * LANE, z: c.z + way * 7 }, { x: aveX(i) - way * KERB, z: G.z }); return { pts, stop: pts[2] }; }
    if ((stZ(j) - c.z) * way < 9) j += way; if (j < 0 || j > NZ) return null;
  } else { d = Math.sin(c.yaw) > 0 ? 1 : 3; j = j0; const s = clamp(Math.floor((c.x - aveX(0)) / PX), 0, NX - 1), way = d === 1 ? 1 : -1; i = d === 1 ? s + 1 : s; if ((aveX(i) - c.x) * way < 10) i += way; if (i < 0 || i > NX) return null; }
  // cheapest way over the grid; a state is a corner and the direction it was reached from
  const key = (i, j, d) => (i * (NZ + 1) + j) * 4 + d, cost = new Map(), from = new Map(), open = [[0, i, j, d]]; cost.set(key(i, j, d), 0); let end = null;
  while (open.length) {
    let b = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[b][0]) b = k; const [w, ci, cj, cd] = open[b]; open[b] = open[open.length - 1]; open.pop(); if (w > cost.get(key(ci, cj, cd))) continue;
    if (ci === G.i && (cj === G.j && cd !== 2 || cj === G.j + 1 && cd !== 0)) { end = [ci, cj, cd]; break; }
    for (let k = 0; k < 4; k++) { if ((k + 2) % 4 === cd) continue; const ni = ci + DIRS[k][0], nj = cj + DIRS[k][1]; if (ni < 0 || nj < 0 || ni > NX || nj > NZ || (DIRS[k][1] && closed(`${ci},${Math.min(cj, nj)}`, pol))) continue; const nw = w + (DIRS[k][0] ? PX : PZ) + (k === cd ? 0 : 14), q = key(ni, nj, k); if (nw < (cost.get(q) ?? 1e9)) { cost.set(q, nw); from.set(q, [ci, cj, cd]); open.push([nw, ni, nj, k]); } }
  }
  if (!end) return null; const path = []; for (let s = end; s; s = from.get(key(...s))) path.unshift(s);
  const last = path[path.length - 1][1] === G.j ? 0 : 2, way = last ? -1 : 1;
  pts.push(DIRS[d][1] ? { x: aveX(i) - DIRS[d][1] * LANE, z: c.z + DIRS[d][1] * 8 } : { x: c.x + DIRS[d][0] * 8, z: stZ(j) + DIRS[d][0] * LANE });
  path.forEach(([pi, pj, pd], k) => { const o = k + 1 < path.length ? path[k + 1][2] : last; if (o === pd) return; pts.push({ x: aveX(pi) - (DIRS[pd][1] + DIRS[o][1]) * LANE, z: stZ(pj) + (DIRS[pd][0] + DIRS[o][0]) * LANE, turn: true }); });
  if (H) { const X = H.faceX + H.side * 11.5, L = (a, z) => ({ x: X + H.side * a, z: H.shopZ + way * z }); pts.push(L(GAP, -22), L(GAP, -13), L(GAP + 2.6, -4), L(GAP + 2.6, 3)); return { pts, stop: pts[pts.length - 1] }; }
  const e = stZ(way > 0 ? G.j : G.j + 1) + way * 9; if (Math.abs(G.z - e) > 16) pts.push({ x: aveX(G.i) - way * LANE, z: G.z - way * 13 }); pts.push({ x: aveX(G.i) - way * KERB, z: G.z }); return { pts, stop: pts[pts.length - 1] };
}

// ---- finding a car ---------------------------------------------------------
const goalOf = (n) => (n.fac === 'C' ? n.dest : n.boss ? n.boss : n.dest);
const drivers = (g, civ) => { let k = 0; for (const c of g.cars.live.values()) if (c.trip && (c.trip.by.fac === 'C') === civ) k++; for (const m of g.cars.claims.values()) if ((m.fac === 'C') === civ) k++; return k; };
// two men on the same job share a car
const same = (m, n) => !!m && m !== n && n.fac !== 'C' && m.fac === n.fac && !m.dead && !m.boss === !n.boss && m.order.tile === n.order.tile && m.order.type === n.order.type;
export function dropClaim(g, n) { if (n.board && g.cars.claims.get(n.board.i) === n) g.cars.claims.delete(n.board.i); n.board = null; }
// On foot: null to carry on walking, a point beside a car to walk to, or true once sitting in it.
export function board(g, n, dt) {
  if (n.fac === 'C') return null; // whoever is out walking walks
  const C = g.cars, B = n.board, goal = goalOf(n);
  if (B) {
    B.t += dt; const c = C.live.get(B.i) || PARKED[B.i], L = C.live.get(B.i), D = L && L.seats[0], ok = goal && B.t < (L && L.gang ? 45 : 25) && (!L || L.hp > 0) && (B.lift ? (D && L.trip && L.trip.by === D && L.trip.wait > 0) || (!D && same(C.claims.get(B.i), n)) : !D && !(L && L.seats.some(Boolean)));
    if (!ok) { dropClaim(g, n); n.carT = rand(4, 9); return null; }
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = n.x - c.x, dz = n.z - c.z, u = dx * k - dz * s, v = dx * s + dz * k;
    if (Math.abs(u) < CAR.hw + 1.5 && Math.abs(v) < CAR.hl + 1) {
      if (B.lift && !D) return { x: n.x, z: n.z }; if (L && Math.hypot(L.vx, L.vz) > 4) return null; const w = C.wake(B.i), seat = w ? w.seats.findIndex((p) => !p) : -1, p = B.lift ? null : w && plan(w, goal.x, goal.z, n.fac); dropClaim(g, n); n.carT = rand(4, 9); if (seat < 0 || (!B.lift && !p)) return null;
      C.sit(n, w, seat); if (p) { w.trip = { ...p, by: n, gx: goal.x, gz: goal.z, k: 0, t: 0, w0: w.gang ? 18 : 7, wait: w.gang ? 18 : 7, stuck: 0, back: 0, tries: 0, shift: 0, block: 0, pass: null }; } return true;
    }
    const side = u > 0 ? 1 : -1; return { x: c.x + side * k * 0.95, z: c.z - side * s * 0.95 }; // the door itself: walking counts as there from more than a metre off
  }
  n.carT = (n.carT ?? rand(0, 2)) - dt; if (n.carT > 0 || !goal || n.guard || n.tgt || n.blood < 40) return null; n.carT = rand(1.5, 3); const far = d2(n, goal), V = vanOf(g, n); if (V && far > 45 && n.order.type !== 'stow') { const D = V.seats[0]; if (!C.claims.has(V.i) && !D) { C.claims.set(V.i, n); n.board = { i: V.i, t: 0, lift: false }; } else if (!D || (V.trip && V.trip.wait > 0)) n.board = { i: V.i, t: 0, lift: true }; return null; } if (far < FAR || V) return null;
  for (const c of C.live.values()) if (c.trip && c.trip.wait > 0 && c.trip.by !== n && c.trip.by.fac === n.fac && n.fac !== 'C' && c.seats.some((p) => !p) && Math.hypot(c.trip.gx - goal.x, c.trip.gz - goal.z) < 45 && d2(n, c) < 24) { n.board = { i: c.i, t: 0, lift: true }; return null; }
  for (const [i, m] of C.claims) if (same(m, n) && d2(m, n) < 30) { n.board = { i, t: 0, lift: true }; return null; }
  const civ = n.fac === 'C'; if (drivers(g, civ) >= (civ ? MAX_TRAFFIC : MAX_DRIVERS)) return null; const reach = Math.min(60, far * 0.35), pol = n.fac === 'P'; let L = [];
  const see = (c) => { if (!(pol && c.police && !PARKED[c.i].amb === !n.emt) && c.gang !== n.fac || /* only the police have cars standing ready; a gang's crew uses what the gang has bought */ Math.abs(c.x - n.x) > reach || Math.abs(c.z - n.z) > reach || C.claims.has(c.i)) return; const d = d2(c, n); if (d < reach) L.push([d, c]); };
  for (const c of PARKED) if (!c.box.off) see(c); for (const c of C.live.values()) if (!c.hold.length && !(c.gang && g.actors.some((m) => m.van === c)) && c.hp > CAR.hp * 0.35 && !crippled(c) && !c.trip && !c.seats.some(Boolean) && !(c.last && c.last.human && c.idle < 40) && Math.hypot(c.vx, c.vz) < 0.5) see(c);
  L.sort((a, b) => a[0] - b[0]); for (const [, c] of L.slice(0, 6)) { if ((inYard(c) && !c.gang) || !room(c) || !plan(c, goal.x, goal.z, n.fac)) continue; C.claims.set(c.i, n); n.board = { i: c.i, t: 0, lift: false }; return null; }
  n.carT = rand(4, 8); return null;
}
// enough space ahead to pull out
function room(c) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw); if (castBoxes(c.x + s * 2.3, c.z + k * 2.3, s, k, 4, 0, false) < 3) return false; return !movers.some((m) => { const dx = m.x - c.x, dz = m.z - c.z, v = dx * s + dz * k; return m !== c && v > 0 && v < 7.5 && Math.abs(dx * k - dz * s) < 1.7; }); }

// ---- at the wheel ----------------------------------------------------------
export const riding = (c) => !!(c.trip && c.seats[0] === c.trip.by);
function finish(g, c, walk) { const T = c.trip; c.trip = null; if (c.police) c.eng = T.by.order.type === 'respond' && !walk ? 1 : 0; /* jumping out at a call, they leave it running */ if (c.police) c.fl = T.by.order.type === 'respond' && !walk ? LIGHTS : 0; for (const a of [...c.seats]) if (a && !a.human && !(a.boss && a.boss.car === c)) { g.cars.leave(a); a.carT = walk ? 25 : 6; } c.idle = c.gang ? 0 : 105; }
export function driveAI(g, n, dt) {
  const c = n.car, T = c.trip, v = carSpeed(c), s = Math.sin(c.yaw), k = Math.cos(c.yaw), goal = goalOf(n) || { x: T.gx, z: T.gz }; T.t += dt;
  if (c.police) c.fl = n.order.type === 'respond' || n.order.type === 'arrest' ? LIGHTS | SIREN : 0;
  const hold = () => g.cars.drive(c, Math.abs(v) > 1 ? (v > 0 ? BTN.BACK : BTN.FWD) : BTN.JUMP);
  const foe = n.tgt || c.seats.find((a) => a && a.tgt)?.tgt; if (foe && n.fac !== 'C' && n.order.type !== 'deliver' && n.order.type !== 'retreat' && d2(foe, c) < 30) T.fight = true; // close enough: stop and get out
  if (T.fight || (n.boss && d2(n.boss, c) < 16)) { if (Math.abs(v) < 2.5) finish(g, c, false); else hold(); return; }
  const mood = T.roam ? nerves(g, n, c, dt) : null; if (T.roam) { if (T.t > 100) T.t = 0; if (mood === 'freeze') { hold(); return; } }
  if (T.t > 150 || T.tries > 5 || crippled(c)) { if (Math.abs(v) < 2.5) finish(g, c, true); else hold(); return; }
  if (!T.roam && Math.hypot(goal.x - T.gx, goal.z - T.gz) > 35 && T.t > (T.next || 0)) { T.next = T.t + 3; const p = plan(c, goal.x, goal.z, n.fac); if (p) Object.assign(T, p, { gx: goal.x, gz: goal.z, k: 0 }); else if (d2(goal, c) < FAR) { T.fight = true; return; } }
  if (T.wait > 0) { T.wait -= dt; if (!g.actors.some((a) => a.board && a.board.lift && a.board.i === c.i) && T.wait < T.w0 - 0.7) T.wait = 0; hold(); return; }
  if (T.back > 0) { T.back -= dt; g.cars.drive(c, BTN.BACK | (T.turn > 0 ? BTN.RIGHT : T.turn < 0 ? BTN.LEFT : 0)); return; }
  // where on the line, and the point to steer at
  const P = T.pts, seg = (i) => { const a = P[i], b = P[i + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 0.01; return { a, b, ux: dx / l, uz: dz / l, l }; };
  let S = seg(T.k), along = (c.x - S.a.x) * S.ux + (c.z - S.a.z) * S.uz; while (T.k < P.length - 2 && along > S.l - 1.2) { T.k++; S = seg(T.k); along = (c.x - S.a.x) * S.ux + (c.z - S.a.z) * S.uz; } along = clamp(along, 0, S.l);
  let left = S.l - along, look = 4.6 + Math.abs(v) * 0.42, i = T.k, at = along; while (look > seg(i).l - at && i < P.length - 2) { look -= seg(i).l - at; i++; at = 0; } const Q = seg(i), qx = Q.a.x + Q.ux * (at + look) + Q.uz * T.shift, qz = Q.a.z + Q.uz * (at + look) - Q.ux * T.shift;
  // how fast: slow for corners and the end, and for whatever is in the way
  const flee = mood === 'flee', cruise = n.fac === 'C' ? flee ? 17 : 9.5 : c.fl & SIREN ? 18 : 13; let top = cruise, run = left; for (let q = T.k + 1; q < P.length; q++) { if (P[q].turn) top = Math.min(top, Math.sqrt((c.mod === 'car' || c.mod === 'muscle' ? 27 : 15) + 9 * Math.max(0, run - 4))); if (q < P.length - 1) run += seg(q).l; } if (run < 60) top = Math.min(top, Math.sqrt(9 * Math.max(0, run - 0.5)));
  if (c.gang && yardOf(c)) top = Math.min(top, 3.6); // easy through the gate
  if (T.roam && run < 34 && (T.ask = (T.ask || 0) - dt) <= 0) { T.ask = 0.7; const o = onward(c, flee ? T.foe : null); if (o) { Object.assign(T, o); n.dest = { x: o.gx, z: o.gz }; return; } }
  if (run < 1.6 && Math.abs(v) < 2) { finish(g, c, false); return; }
  const curve = Math.tan(c.st) / 2.7, reach = 5 + Math.max(0, v) * 0.7 + v * v / 16; let gap = reach, by = null;
  const check = (o, half, len) => { const dx = o.x - c.x, dz = o.z - c.z, f = dx * s + dz * k; if (f < 0.5 || f > reach + len) return; const u = dx * k - dz * s - curve * f * f / 2; if (Math.abs(u) > half) return; const away = Math.max(0, (o.vx || 0) * s + (o.vz || 0) * k), q = f - len + away * 0.8; if (q < gap) { gap = q; by = o; } };
  for (const m of movers) if (m !== c && m !== T.pass) check(m, 1.95, 4.9); for (const a of g.actors) if (!a.car && !a.dead) check(a, 1.45, 3.2);
  if (T.pass) { T.passT -= dt; if (T.passT <= 0) { T.pass = null; T.shift = 0; } }
  if (flee && by) { // round it, away from whoever is after the car; and if there is no room, back out
    const o = T.foe || by, u = (o.x - c.x) * k - (o.z - c.z) * s; if (!(T.dodge > T.t)) { T.dodge = T.t + 1.6; T.shift = u > 0 ? 2.2 : -2.2; if (gap < 3.5 && Math.abs(v) < 3 && by === T.foe && castBoxes(c.x - s * 2.3, c.z - k * 2.3, -s, -k, 6, 0, false) > 5.5) { T.back = 1.1; T.turn = -T.shift; return; } }
  } else if (T.dodge && T.t > T.dodge) { T.dodge = 0; if (!T.pass) T.shift = 0; }
  if (by) top = Math.min(top, Math.max(flee && by === T.foe ? 4.6 : 0, Math.sqrt(11 * Math.max(0, gap - 0.6))));
  if (by && by.hl && top < 1 && Math.abs(v) < 0.6) { T.block += dt; if (T.block > T.patience) { T.block = 0; T.patience = rand(1.5, 4); T.tries++; T.pass = by; T.passT = 5; T.shift = SHIFT; T.back = 1.3; T.turn = 0; return; } } else { T.block = Math.max(0, T.block - dt); T.patience ??= rand(1.5, 4); }
  const want = Math.atan(5.4 * Math.sin(clamp(angDiff(Math.atan2(qx - c.x, qz - c.z), c.yaw), -1.5, 1.5)) / Math.hypot(qx - c.x, qz - c.z)); let b = 0; if (want > c.st + 0.025) b |= BTN.LEFT; else if (want < c.st - 0.025) b |= BTN.RIGHT;
  if (top > 1.5 && Math.abs(v) < 0.5) { T.stuck += dt; if (T.stuck > 1.6) { T.stuck = 0; T.tries++; T.back = rand(0.9, 1.5); T.turn = want; } } else if (v > 3) { T.stuck = 0; if (v > 6) T.tries = Math.max(0, T.tries - dt * 0.2); }
  if (v > top + 0.8) b |= v > 1 ? BTN.BACK : BTN.JUMP; else if (v < top - 0.3) b |= BTN.FWD; g.cars.drive(c, b);
}
