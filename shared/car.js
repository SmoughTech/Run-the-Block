// Cars: heavy, slow to turn, easy to slide. The same step runs on the server and for the driver's own prediction.
import { BTN, clamp } from './config.js';
import { collide, roomOf, depthIn } from './city.js';
import { SEATS } from './carshape.js';
export const CAR = { hw: 0.92, hl: 2.15, h: 1.49, hp: 420, top: 25, back: 7.5 };
// where people sit, from the middle of the car: u to its left, v forward
export { SEATS };
export const seatPos = (c, i, out = {}) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), [u, v] = SEATS[i]; out.x = c.x + u * k + v * s; out.z = c.z - u * s + v * k; return out; };
export const newCar = (i, x, z, yaw, color, police) => ({ i, x, z, yaw, color, police, hw: CAR.hw, hl: CAR.hl, h: CAR.h, vx: 0, vz: 0, w: 0, st: 0, hp: CAR.hp, seats: [null, null, null, null], b: 0, idle: 0 });
export const carSpeed = (c) => c.vx * Math.sin(c.yaw) + c.vz * Math.cos(c.yaw);
const P = { x: 0, z: 0, y: 0 };
// b: the driver's buttons (0 when nobody drives). Returns the hardest knock it took: { v, nx, nz, with } or null.
export function stepCar(c, b, dt) {
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), lx = fz, lz = -fx; let v = c.vx * fx + c.vz * fz, u = c.vx * lx + c.vz * lz; c.b = b;
  const alive = c.hp > 0, gas = alive ? (b & BTN.FWD ? 1 : 0) - (b & BTN.BACK ? 1 : 0) : 0, turn = (b & BTN.LEFT ? 1 : 0) - (b & BTN.RIGHT ? 1 : 0), hand = !!(b & BTN.JUMP), driven = b !== 0 || c.seats[0];
  // engine and brakes: strong off the line, breathless near the top
  if (gas > 0) v += (v < -0.5 ? 15 : 7.8 * (1 - Math.max(0, v) / CAR.top) + 0.4) * dt; else if (gas < 0) v = v > 0.5 ? Math.max(0, v - 15 * dt) : Math.max(-CAR.back, v - 5 * dt);
  const drag = (hand ? 7 : gas ? 0.12 : driven ? 1.5 : 3.5) * dt + Math.abs(v) * (gas ? 0.012 : 0.09) * dt; v = Math.abs(v) <= drag ? 0 : v - Math.sign(v) * drag;
  // the wheel takes time to come round, and turns less at speed
  const lock = 0.58 / (1 + Math.abs(v) * 0.075), want = turn * lock; c.st += clamp(want - c.st, -1.9 * dt, 1.9 * dt) + (turn ? 0 : -c.st * Math.min(1, dt * 3));
  const spin = v / 2.7 * Math.tan(c.st) * (hand ? 1.55 : 1); c.w += (spin - c.w) * Math.min(1, dt * (hand ? 4 : 6.5));
  // tyres pull the slide straight; with the handbrake on they mostly do not
  const grip = hand ? 1.3 : Math.abs(u) > 3.5 ? 3 : 7.5; u *= Math.exp(-grip * dt); if (Math.abs(u) > 1.5) v -= Math.sign(v) * Math.abs(u) * 0.35 * dt;
  c.vx = fx * v + lx * u; c.vz = fz * v + lz * u; c.yaw += c.w * dt; c.x += c.vx * dt; c.z += c.vz * dt;
  // three circles along its length against everything solid
  let knock = null; const s = Math.sin(c.yaw), k = Math.cos(c.yaw);
  for (const o of [1.24, -1.24, 0]) {
    const x = c.x + s * o, z = c.z + k * o; P.x = x; P.z = z; let hit = collide(P, 0.93, c); const rm = roomOf(P.x + 0.93, P.z) || roomOf(P.x - 0.93, P.z);
    if (rm) { const d = depthIn(rm, P.x) + 0.93; if (d > 0 && d < 4) { P.x += rm.side * d; hit = hit || rm; } } // too big for the door
    const dx = P.x - x, dz = P.z - z, d = Math.hypot(dx, dz); if (d < 1e-5) continue; const nx = dx / d, nz = dz / d, rx = s * o, rz = k * o;
    c.x += dx; c.z += dz; const arm = rz * nx - rx * nz; c.yaw += clamp(arm * d * 0.22, -0.06, 0.06); // glancing blows turn it
    const px = c.vx + c.w * rz, pz = c.vz - c.w * rx, into = -(px * nx + pz * nz); if (into <= 0) continue;
    const j = into * (hit && hit.hl ? 0.6 : 1.12); c.vx += nx * j * 0.9; c.vz += nz * j * 0.9; c.w = clamp(c.w * 0.85 + arm * j * 0.12, -2.5, 2.5); if (!knock || into > knock.v) knock = { v: into, nx, nz, with: hit };
  }
  return knock;
}
export const still = (c) => Math.abs(c.vx) + Math.abs(c.vz) < 0.05 && Math.abs(c.w) < 0.02;
