// Cars: heavy, slow to turn, easy to slide. The same step runs on the server and for the driver's own prediction.
import { BTN, clamp } from './config.js';
import { isCrate } from './frontgame.js';
import { collide, roomOf, depthIn } from './city.js';
import { WAR } from './mode.js';
import { cameraAt, noClimb, STEEP_CAR } from './move.js';
import { SEATS, rollH, MODELS, STOCK, shapeOf } from './carshape.js';
export const over = (c) => Math.abs(c.ro) > 0.6; // no longer on its wheels
const TAU = Math.PI * 2;
function tumble(c, turn, dt) {
  if (!c.ro && !c.rv) return; const M = shapeOf(c), slope = (r) => (rollH(r + 0.02, M) - rollH(r - 0.02, M)) / 0.04;
  if (Math.abs(c.ro) > 0.6 && turn && Math.abs(c.rv) < 2.2) c.rv -= turn * 5.2 * dt; // rock it with the steering
  c.rv -= slope(c.ro) * 5.6 * dt; const a = c.ro, face = Math.sign(slope(a + 0.001)); c.ro += c.rv * dt; if (Math.sign(slope(c.ro)) !== face && slope(c.ro) * c.rv > 0) c.rv *= 0.62; // a face slaps down on the road
  if (!turn && Math.abs(c.rv) < 0.5 && slope(c.ro - 0.05) < 0 && slope(c.ro + 0.05) > 0) { c.rv = 0; if (Math.abs(c.ro) < 0.1) c.ro = 0; } if (c.ro > Math.PI) c.ro -= TAU; else if (c.ro < -Math.PI) c.ro += TAU;
}
export const CAR = { hw: 0.92, hl: 2.15, h: 1.49, hp: 420, top: 25, back: 7.5 }; // a street car. The others are measured against it: see MODELS
// where people sit, from the middle of the car: u to its left, v forward
export { SEATS, MODELS, STOCK, shapeOf };
// where somebody stands to get into a seat, in the car's own terms: beside the door that leads to it
export const doorOf = (M, i) => { const S = M.SEATS[i], u = Math.sign(S[0]); return { u, d: M.hw + 0.4, v: S[1] }; };
// the free seat whose door is nearest to him. taken(i): is there somebody in it
export function seatFor(c, x, z, taken) {
  const M = shapeOf(c), s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = x - c.x, dz = z - c.z, u = dx * k - dz * s, v = dx * s + dz * k; let best = -1, bd = 1e9;
  for (let i = 0; i < M.SEATS.length; i++) { if (taken(i)) continue; const q = doorOf(M, i), d = Math.hypot(u - q.u * q.d, v - q.v) + (i > 1 && !M.SEATS[i][6] ? 0.15 : 0) - (i ? 0 : 0.35); /* from the nose or the tail it is the wheel he wants */ if (d < bd) { bd = d; best = i; } } return best;
}
// what somebody in that seat sees: from behind the car, or at the front from where he sits
const _sv = {}; export const seatEye = (M, i) => (M.SEATS[i][6] ? M.BED + 1.24 : M.sit ? M.sit[i > 1 ? 1 : 0] : M.SEATS[i][4] + 0.74);
export function seatView(c, i, yaw, pitch, aim, out) { const M = shapeOf(c); if (!WAR || out.third || !M.SEATS[i]) return cameraAt(c.x, c.z, yaw, pitch, aim, M.eye, out, 0.02, M.far); seatPos(c, i, _sv); const b = M.sit ? 0.2 : 0; /* sat well back from the wheel */ return cameraAt(_sv.x - Math.sin(c.yaw) * b, _sv.z - Math.cos(c.yaw) * b, yaw, pitch, aim, seatEye(M, i), out); }
export const seatPos = (c, i, out = {}) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), [u, v] = shapeOf(c).SEATS[i]; out.x = c.x + u * k + v * s; out.z = c.z - u * s + v * k; return out; };
// a trunk holds this many bags or boxes, and this many guns and smaller things on top of them
export const TRUNK = 5, SMALLS = 6, isBig = (w) => w === 'cash' || isCrate(w);
// where each of them lies, in the car's own space: the big ones two by two with the fifth on top
const BIGS = [[-0.33, 0.6, -1.86], [0.33, 0.6, -1.86], [-0.33, 0.6, -1.56], [0.33, 0.6, -1.56], [0, 0.82, -1.7]], TOPS_ = [[-0.4, 0.78, -1.86], [0.4, 0.78, -1.86], [-0.4, 0.78, -1.62], [0.4, 0.78, -1.62], [0, 0.93, -1.86], [0, 0.93, -1.58]];
// the van stacks them two across and five deep, two high; the truck keeps them by the tailgate, clear of whoever rides in the bed
const FLOORS = { van: [0.81, -2.36, 0.3, 5, 6], truck: [0.86, -2.68, 0.3, 2, 3], lorry: [0.81, -2.36, 0.3, 5, 6], track: [0.92, -2.5, 0.3, 3, 3], jeep: [0.86, -1.5, 0.3, 1, 3] };
export const layout = (types, mod = 'car') => {
  let b = 0, s = 0; const F = FLOORS[mod]; if (!F) return trunkful(types); const [y0, z0, dz, deep, wide] = F, n = types.filter(isBig).length, high = (r) => { let m = 0; for (let k = 0; k < n; k++) if (((k % (deep * 2)) >> 1) === r) m = Math.max(m, 1 + ((k / (deep * 2)) | 0)); return m; }; // guns lie on whatever is under them
  return types.map((t) => { if (isBig(t)) { const k = b++, q = k % (deep * 2); return [q % 2 ? 0.33 : -0.33, y0 + 0.22 * ((k / (deep * 2)) | 0), z0 + dz * (q >> 1)]; } const k = s++, w = ((k >> 2) % wide) / (wide - 1) * (deep - 1); return [-0.54 + (k % 4) * 0.36, y0 - 0.06 + 0.22 * Math.max(high(Math.floor(w)), high(Math.ceil(w))) + ((k >> 2) >= wide ? 0.1 : 0), z0 + dz * w]; });
};
const trunkful = (types) => { let b = 0, s = 0; const big = types.filter(isBig).length; return types.map((t) => { if (isBig(t)) return BIGS[b++ % 5]; const q = TOPS_[s++ % 6]; return big ? q : [q[0], q[1] - 0.26, q[2]]; }); };
const LOADS = { car: [1.72, 0.85, -2.35, -1.25, 1.5], muscle: [1.95, 0.85, -2.55, -1.5, 1.5], van: [2.0, 0.95, -2.85, -0.6, 2.0], truck: [2.5, 1.05, -3.1, -2.0, 1.9], lorry: [2.0, 0.95, -2.85, -0.6, 2.0], track: [2.4, 1.1, -3, -1.6, 2.0], jeep: [1.4, 0.95, -1.95, -1.0, 1.6] }, loads = (c) => LOADS[c.mod || 'car']; // how far back things land, how high, and the opening they go in by
export const trunkSpot = (c) => { const [b, y] = loads(c); return { x: c.x - Math.sin(c.yaw) * b, y, z: c.z - Math.cos(c.yaw) * b }; };
export const overTrunk = (c, p) => { const [, , z0, z1, y1] = loads(c); if (p.y < 0.4 || p.y > y1 || p.vy > 1 || Math.abs(c.ro || 0) > 0.5) return false; const dx = p.x - c.x, dz = p.z - c.z, s = Math.sin(c.yaw), k = Math.cos(c.yaw), v = dx * s + dz * k; return v > z0 && v < z1 && Math.abs(dx * k - dz * s) < 0.95; };
// whether somebody is standing at the back of the car
export const atTrunk = (c, p) => { const dx = p.x - c.x, dz = p.z - c.z, s = Math.sin(c.yaw), k = Math.cos(c.yaw), v = -(dx * s + dz * k) - shapeOf(c).hl; return v > -0.2 && v < 1.3 && Math.abs(dx * k - dz * s) < 1.15; };
export const newCar = (i, x, z, yaw, color, police, mod = 'car') => ({ i, x, z, yaw, color, police, mod, hw: MODELS[mod].hw, hl: MODELS[mod].hl, h: MODELS[mod].h, vx: 0, vz: 0, w: 0, st: 0, hp: MODELS[mod].hp, seats: MODELS[mod].SEATS.map(() => null), b: 0, eng: 1, idle: 0, open: false, hold: [], fl: 0, ro: 0, rv: 0, pull: 0, tune: 1, nos: 0, plated: 0, bomb: null, burn: 0, dents: [], ty: [0, 0, 0, 0], air: [0, 0, 0, 0], tw: [0, 0, 0, 0], hub: [0, 0, 0, 0], bent: [0, 0, 0, 0], scuff: false }) /* fl: a police car's lights (1) and siren (2) */;
export const KIND = { muscle: 'Car', van: 'Van', truck: 'Truck', car: 'Car', jeep: 'Jeep', lorry: 'Supply truck', track: 'Half-track' }, ownLabel = (who, mod) => `${who}${/s$/i.test(who) ? "'" : "'s"} ${KIND[mod]}`, keyLabel = (label) => `The key to ${label}`; // what an owner's vehicle and its key are called
export const carSpeed = (c) => c.vx * Math.sin(c.yaw) + c.vz * Math.cos(c.yaw);
// Tires, in the order of WHEELS: 0 sound, 1 flat, 2 down to the bare rim, 3 torn off.
export const FLAT = 1, RIM = 2, OFF = 3, crippled = (c) => c.ty.includes(OFF) || c.ty.filter(Boolean).length > 2;
const T = { top: 1, drag: 0, pull: 0, front: 1, rear: 1 }, TOPS = [1, 0.86, 0.66, 0.45], DRAGS = [0, 0.35, 1.4, 3], PULLS = [0, 0.022, 0.045, 0.09], GRIPS = [1, 0.8, 0.6, 0.5];
function tires(c) { T.top = T.front = T.rear = 1; T.drag = T.pull = 0; for (let i = 0; i < 4; i++) { const k = c.ty[i]; if (!k) continue; T.top *= TOPS[k]; T.drag += DRAGS[k]; T.pull += PULLS[k] * (i % 2 ? -1 : 1) * (i < 2 ? 1 : 0.35); T[i < 2 ? 'front' : 'rear'] *= GRIPS[k]; } return T; }
const P = { x: 0, z: 0, y: 0 };
// b: the driver's buttons (0 when nobody drives). Returns the hardest knock it took: { v, nx, nz, with } or null.
export function stepCar(c, b, dt) {
  const M = shapeOf(c); if (!c.eng) b &= ~(BTN.FWD | BTN.BACK); // not running: it only rolls
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), lx = fz, lz = -fx; let v = c.vx * fx + c.vz * fz, u = c.vx * lx + c.vz * lz; c.b = b;
  const alive = c.hp > 0, gas = alive ? (b & BTN.FWD ? 1 : 0) - (b & BTN.BACK ? 1 : 0) : 0, turn = (b & BTN.LEFT ? 1 : 0) - (b & BTN.RIGHT ? 1 : 0), hand = !!(b & BTN.JUMP), driven = b !== 0 || c.seats[0];
  if (Math.abs(c.ro) > 0.3) { // sliding along on its side or its roof
    const sp = Math.hypot(v, u), k = sp > 0 ? Math.max(0, sp - 5.2 * dt) / sp : 0; v *= k; u *= k; c.w *= Math.exp(-0.9 * dt); c.st *= 0.9;
  } else {
  const W = tires(c);
  // engine and brakes: strong off the line, breathless near the top
  if (gas > 0) v += (v < -0.5 ? 15 : (c.hp < M.hp * 0.4 ? 0.5 + c.hp / M.hp * 1.25 : 1) * 7.8 * M.pull * (c.tune || 1) * (1 - Math.max(0, v) / (CAR.top * M.top * Math.min(1.35, c.tune || 1) * W.top)) + 0.4) * dt; else if (gas < 0) v = v > 0.5 ? Math.max(0, v - 15 * dt) : Math.max(-CAR.back, v - 5 * dt);
  const drag = (hand ? 7 : gas ? 0.12 : driven ? 1.5 : 3.5) * dt + Math.abs(v) * (gas ? 0.012 : 0.09) * dt + (Math.abs(c.pull) * 9 + W.drag) * dt; v = Math.abs(v) <= drag ? 0 : v - Math.sign(v) * drag;
  // the wheel takes time to come round, and turns less at speed
  const lock = 0.58 / (1 + Math.abs(v) * 0.075) * (0.5 + 0.5 * W.front), want = turn * lock + (Math.abs(v) > 0.5 ? c.pull + W.pull : 0); /* a bent wheel or a flat drags it to one side */ c.st += clamp(want - c.st, -1.9 * dt, 1.9 * dt) + (turn ? 0 : -c.st * Math.min(1, dt * 3));
  const spin = v / M.base * Math.tan(c.st) * (hand ? 1.55 : 1); c.w += (spin - c.w) * Math.min(1, dt * (hand ? 4 : 6.5));
  // tyres pull the slide straight; with the handbrake on they mostly do not
  const grip = (hand ? 1.3 : (Math.abs(u) > 3.5 ? 3 : 7.5) * M.grip) * W.rear; u *= Math.exp(-grip * dt); if (Math.abs(u) > 1.5) v -= Math.sign(v) * Math.abs(u) * 0.35 * dt;
    if (Math.abs(u) > 12.5) c.rv -= Math.sign(u) * (Math.abs(u) - 10) * 4.5 * dt; // the tyres dig in and it trips over them
  }
  tumble(c, turn, dt);
  c.vx = fx * v + lx * u; c.vz = fz * v + lz * u; c.yaw += c.w * dt; { const ox = c.x, oz = c.z; c.x += c.vx * dt; c.z += c.vz * dt; if (WAR && noClimb(c, ox, oz, STEEP_CAR)) { c.vx = (c.x - ox) / dt; c.vz = (c.z - oz) / dt; } }
  // three circles along its length against everything solid
  let knock = null; const s = Math.sin(c.yaw), k = Math.cos(c.yaw), R = M.hw + 0.01, E = M.hl - 0.91;
  for (const o of E > 1.6 ? [E, -E, E / 3, -E / 3] : [E, -E, 0]) {
    const x = c.x + s * o, z = c.z + k * o; P.x = x; P.z = z; let hit = collide(P, R, c); const rm = roomOf(P.x + R, P.z) || roomOf(P.x - R, P.z);
    if (rm) { const d = depthIn(rm, P.x) + R; if (d > 0 && d < 4) { P.x += rm.side * d; hit = hit || rm; } } // too big for the door
    const dx = P.x - x, dz = P.z - z, d = Math.hypot(dx, dz); if (d < 1e-5) continue; const nx = dx / d, nz = dz / d, rx = s * o, rz = k * o;
    c.x += dx; c.z += dz; const arm = rz * nx - rx * nz; c.yaw += clamp(arm * d * 0.22, -0.06, 0.06); // glancing blows turn it
    let px = c.vx + c.w * rz, pz = c.vz - c.w * rx; if (hit && hit.hl) { px -= hit.vx || 0; pz -= hit.vz || 0; } const into = -(px * nx + pz * nz); if (into <= 0) continue;
    const j = into * (hit && hit.hl ? 0.6 : 1.12); c.vx += nx * j * 0.9; c.vz += nz * j * 0.9; c.w = clamp(c.w * 0.85 + arm * j * 0.12, -2.5, 2.5); const side = nx * k - nz * s, ahead = nx * s + nz * k; if (into > 9 && Math.abs(side) > 0.55) c.rv += Math.sign(side) * (into - 7) * 0.28;
    if (!knock || into > knock.v) knock = { v: into, nx, nz, with: hit, lu: clamp(-side * R, -M.hw, M.hw), lv: clamp(o - ahead * R, 0.03 - M.hl, M.hl - 0.03), nu: side, nv: ahead }; // lu, lv: where on the car
  }
  return knock;
}
// what a garage asks to put it right, and what a gang asks for a new one
// how far a knock leans each wheel over, the same on both sides. BENT: enough to see
export const BENT = 0.02, bendWheels = (bent, u, v, hard, mod = 'car') => { if (hard > 7) MODELS[mod].WHEELS.forEach(([x, z], i) => { const r = Math.hypot(x - u, z - v); if (r < 1) bent[i] = clamp((bent[i] || 0) + (hard - 6) * 0.018 * (1.2 - r), 0, 0.3); }); };
export const fixCost = (c) => Math.ceil(Math.max(0, shapeOf(c).hp - c.hp) / 3) + c.ty.filter(Boolean).length * 40;
export const still = (c) => !c.rv && Math.abs(c.vx) + Math.abs(c.vz) < 0.05 && Math.abs(c.w) < 0.02;
