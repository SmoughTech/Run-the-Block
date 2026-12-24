// Cars: heavy, slow to turn, easy to slide. The same step runs on the server and for the driver's own prediction.
import { BTN, clamp } from './config.js';
import { WHEELS } from './carshape.js';
import { collide, roomOf, depthIn } from './city.js';
import { SEATS, rollH } from './carshape.js';
export const over = (c) => Math.abs(c.ro) > 0.6; // no longer on its wheels
const TAU = Math.PI * 2;
function tumble(c, turn, dt) {
  if (!c.ro && !c.rv) return; const slope = (r) => (rollH(r + 0.02) - rollH(r - 0.02)) / 0.04;
  if (Math.abs(c.ro) > 0.6 && turn && Math.abs(c.rv) < 2.2) c.rv -= turn * 5.2 * dt; // rock it with the steering
  c.rv -= slope(c.ro) * 5.6 * dt; const a = c.ro, face = Math.sign(slope(a + 0.001)); c.ro += c.rv * dt; if (Math.sign(slope(c.ro)) !== face && slope(c.ro) * c.rv > 0) c.rv *= 0.62; // a face slaps down on the road
  if (!turn && Math.abs(c.rv) < 0.5 && slope(c.ro - 0.05) < 0 && slope(c.ro + 0.05) > 0) { c.rv = 0; if (Math.abs(c.ro) < 0.1) c.ro = 0; } if (c.ro > Math.PI) c.ro -= TAU; else if (c.ro < -Math.PI) c.ro += TAU;
}
export const CAR = { hw: 0.92, hl: 2.15, h: 1.49, hp: 420, top: 25, back: 7.5 };
// where people sit, from the middle of the car: u to its left, v forward
export { SEATS };
export const seatPos = (c, i, out = {}) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), [u, v] = SEATS[i]; out.x = c.x + u * k + v * s; out.z = c.z - u * s + v * k; return out; };
// a trunk holds this many bags or boxes, and this many guns and smaller things on top of them
export const TRUNK = 5, SMALLS = 6, isBig = (w) => w === 'cash' || w === 'i:supplies';
// where each of them lies, in the car's own space: the big ones two by two with the fifth on top
const BIGS = [[-0.33, 0.6, -1.86], [0.33, 0.6, -1.86], [-0.33, 0.6, -1.56], [0.33, 0.6, -1.56], [0, 0.82, -1.7]], TOPS_ = [[-0.4, 0.78, -1.86], [0.4, 0.78, -1.86], [-0.4, 0.78, -1.62], [0.4, 0.78, -1.62], [0, 0.93, -1.86], [0, 0.93, -1.58]];
export const layout = (types) => { let b = 0, s = 0; const big = types.filter(isBig).length; return types.map((t) => { if (isBig(t)) return BIGS[b++ % 5]; const q = TOPS_[s++ % 6]; return big ? q : [q[0], q[1] - 0.26, q[2]]; }); };
export const trunkSpot = (c) => ({ x: c.x - Math.sin(c.yaw) * 1.72, y: 0.85, z: c.z - Math.cos(c.yaw) * 1.72 });
export const overTrunk = (c, p) => { if (p.y < 0.4 || p.y > 1.5 || p.vy > 1 || Math.abs(c.ro || 0) > 0.5) return false; const dx = p.x - c.x, dz = p.z - c.z, s = Math.sin(c.yaw), k = Math.cos(c.yaw), v = dx * s + dz * k; return v > -2.35 && v < -1.25 && Math.abs(dx * k - dz * s) < 0.95; };
// whether somebody is standing at the back of the car
export const atTrunk = (c, p) => { const dx = p.x - c.x, dz = p.z - c.z, s = Math.sin(c.yaw), k = Math.cos(c.yaw), v = -(dx * s + dz * k) - CAR.hl; return v > -0.2 && v < 1.3 && Math.abs(dx * k - dz * s) < 1.15; };
export const newCar = (i, x, z, yaw, color, police) => ({ i, x, z, yaw, color, police, hw: CAR.hw, hl: CAR.hl, h: CAR.h, vx: 0, vz: 0, w: 0, st: 0, hp: CAR.hp, seats: [null, null, null, null], b: 0, eng: 1, idle: 0, open: false, hold: [], fl: 0, ro: 0, rv: 0, pull: 0, tune: 1, nos: 0, plated: 0, bomb: null, burn: 0, dents: [], ty: [0, 0, 0, 0], air: [0, 0, 0, 0], tw: [0, 0, 0, 0], hub: [0, 0, 0, 0], bent: [0, 0, 0, 0], scuff: false }) /* fl: a police car's lights (1) and siren (2) */;
export const carSpeed = (c) => c.vx * Math.sin(c.yaw) + c.vz * Math.cos(c.yaw);
// Tires, in the order of WHEELS: 0 sound, 1 flat, 2 down to the bare rim, 3 torn off.
export const FLAT = 1, RIM = 2, OFF = 3, crippled = (c) => c.ty.includes(OFF) || c.ty.filter(Boolean).length > 2;
const T = { top: 1, drag: 0, pull: 0, front: 1, rear: 1 }, TOPS = [1, 0.86, 0.66, 0.45], DRAGS = [0, 0.35, 1.4, 3], PULLS = [0, 0.022, 0.045, 0.09], GRIPS = [1, 0.8, 0.6, 0.5];
function tires(c) { T.top = T.front = T.rear = 1; T.drag = T.pull = 0; for (let i = 0; i < 4; i++) { const k = c.ty[i]; if (!k) continue; T.top *= TOPS[k]; T.drag += DRAGS[k]; T.pull += PULLS[k] * (i % 2 ? -1 : 1) * (i < 2 ? 1 : 0.35); T[i < 2 ? 'front' : 'rear'] *= GRIPS[k]; } return T; }
const P = { x: 0, z: 0, y: 0 };
// b: the driver's buttons (0 when nobody drives). Returns the hardest knock it took: { v, nx, nz, with } or null.
export function stepCar(c, b, dt) {
  if (!c.eng) b &= ~(BTN.FWD | BTN.BACK); // not running: it only rolls
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), lx = fz, lz = -fx; let v = c.vx * fx + c.vz * fz, u = c.vx * lx + c.vz * lz; c.b = b;
  const alive = c.hp > 0, gas = alive ? (b & BTN.FWD ? 1 : 0) - (b & BTN.BACK ? 1 : 0) : 0, turn = (b & BTN.LEFT ? 1 : 0) - (b & BTN.RIGHT ? 1 : 0), hand = !!(b & BTN.JUMP), driven = b !== 0 || c.seats[0];
  if (Math.abs(c.ro) > 0.3) { // sliding along on its side or its roof
    const sp = Math.hypot(v, u), k = sp > 0 ? Math.max(0, sp - 5.2 * dt) / sp : 0; v *= k; u *= k; c.w *= Math.exp(-0.9 * dt); c.st *= 0.9;
  } else {
  const W = tires(c);
  // engine and brakes: strong off the line, breathless near the top
  if (gas > 0) v += (v < -0.5 ? 15 : (c.hp < 170 ? 0.5 + c.hp / 340 : 1) * 7.8 * (c.tune || 1) * (1 - Math.max(0, v) / (CAR.top * Math.min(1.35, c.tune || 1) * W.top)) + 0.4) * dt; else if (gas < 0) v = v > 0.5 ? Math.max(0, v - 15 * dt) : Math.max(-CAR.back, v - 5 * dt);
  const drag = (hand ? 7 : gas ? 0.12 : driven ? 1.5 : 3.5) * dt + Math.abs(v) * (gas ? 0.012 : 0.09) * dt + (Math.abs(c.pull) * 9 + W.drag) * dt; v = Math.abs(v) <= drag ? 0 : v - Math.sign(v) * drag;
  // the wheel takes time to come round, and turns less at speed
  const lock = 0.58 / (1 + Math.abs(v) * 0.075) * (0.5 + 0.5 * W.front), want = turn * lock + (Math.abs(v) > 0.5 ? c.pull + W.pull : 0); /* a bent wheel or a flat drags it to one side */ c.st += clamp(want - c.st, -1.9 * dt, 1.9 * dt) + (turn ? 0 : -c.st * Math.min(1, dt * 3));
  const spin = v / 2.7 * Math.tan(c.st) * (hand ? 1.55 : 1); c.w += (spin - c.w) * Math.min(1, dt * (hand ? 4 : 6.5));
  // tyres pull the slide straight; with the handbrake on they mostly do not
  const grip = (hand ? 1.3 : Math.abs(u) > 3.5 ? 3 : 7.5) * W.rear; u *= Math.exp(-grip * dt); if (Math.abs(u) > 1.5) v -= Math.sign(v) * Math.abs(u) * 0.35 * dt;
    if (Math.abs(u) > 12.5) c.rv -= Math.sign(u) * (Math.abs(u) - 10) * 4.5 * dt; // the tyres dig in and it trips over them
  }
  tumble(c, turn, dt);
  c.vx = fx * v + lx * u; c.vz = fz * v + lz * u; c.yaw += c.w * dt; c.x += c.vx * dt; c.z += c.vz * dt;
  // three circles along its length against everything solid
  let knock = null; const s = Math.sin(c.yaw), k = Math.cos(c.yaw);
  for (const o of [1.24, -1.24, 0]) {
    const x = c.x + s * o, z = c.z + k * o; P.x = x; P.z = z; let hit = collide(P, 0.93, c); const rm = roomOf(P.x + 0.93, P.z) || roomOf(P.x - 0.93, P.z);
    if (rm) { const d = depthIn(rm, P.x) + 0.93; if (d > 0 && d < 4) { P.x += rm.side * d; hit = hit || rm; } } // too big for the door
    const dx = P.x - x, dz = P.z - z, d = Math.hypot(dx, dz); if (d < 1e-5) continue; const nx = dx / d, nz = dz / d, rx = s * o, rz = k * o;
    c.x += dx; c.z += dz; const arm = rz * nx - rx * nz; c.yaw += clamp(arm * d * 0.22, -0.06, 0.06); // glancing blows turn it
    let px = c.vx + c.w * rz, pz = c.vz - c.w * rx; if (hit && hit.hl) { px -= hit.vx || 0; pz -= hit.vz || 0; } const into = -(px * nx + pz * nz); if (into <= 0) continue;
    const j = into * (hit && hit.hl ? 0.6 : 1.12); c.vx += nx * j * 0.9; c.vz += nz * j * 0.9; c.w = clamp(c.w * 0.85 + arm * j * 0.12, -2.5, 2.5); const side = nx * k - nz * s, ahead = nx * s + nz * k; if (into > 9 && Math.abs(side) > 0.55) c.rv += Math.sign(side) * (into - 7) * 0.28;
    if (!knock || into > knock.v) knock = { v: into, nx, nz, with: hit, lu: clamp(-side * 0.93, -0.92, 0.92), lv: clamp(o - ahead * 0.93, -2.12, 2.12), nu: side, nv: ahead }; // lu, lv: where on the car
  }
  return knock;
}
// what a garage asks to put it right, and what a gang asks for a new one
// how far a knock leans each wheel over, the same on both sides. BENT: enough to see
export const BENT = 0.02, bendWheels = (bent, u, v, hard) => { if (hard > 7) WHEELS.forEach(([x, z], i) => { const r = Math.hypot(x - u, z - v); if (r < 1) bent[i] = clamp((bent[i] || 0) + (hard - 6) * 0.018 * (1.2 - r), 0, 0.3); }); };
export const CAR_PRICE = 900, fixCost = (c) => Math.ceil(Math.max(0, CAR.hp - c.hp) / 3) + c.ty.filter(Boolean).length * 40;
export const still = (c) => !c.rv && Math.abs(c.vx) + Math.abs(c.vz) < 0.05 && Math.abs(c.w) < 0.02;
