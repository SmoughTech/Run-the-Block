// The plane: one engine, one seat, two machine guns in the wings and one bomb under it. Two stand on the airstrip beside each
// fortress, free to whoever gets there first. It goes where its pilot looks, as fast as its throttle says.
// y here is height above the sea, not above the ground under it as it is for everything that walks or drives.
import { BTN, clamp, angDiff } from './config.js';
import { land, MAP } from './solid.js';
import { STRIP } from './land.js';
export const ZL = 400; // the map's edge along z: ZLIM in frontmap.js
export const PLANE = { hp: 260, gear: 0.95, vTake: 17, vMin: 19, vMax: 36, ceil: 230, out: 190, bombT: 12, gunT: 0.1, R: 13, power: 2.2, back: 40, GUNS: [[-1.9, -0.3, 1.2], [1.9, -0.3, 1.2]] };
export const sideOf = (f) => (f === 'A' ? -1 : 1);
export const planeSpots = (s) => [-4.4, 4.4].map((d) => ({ x: s * (STRIP.u + d), z: s * (STRIP.v1 - 7), yaw: s > 0 ? Math.PI : 0 })); // side by side at the far end, noses down the strip
// which way its nose, its right wing and its roof point. Roll is left out: the guns and the camera do not need it
export const axes = (p, o = {}) => { const s = Math.sin(p.yaw), c = Math.cos(p.yaw), sp = Math.sin(p.pitch), cp = Math.cos(p.pitch); o.n = [s * cp, sp, c * cp]; o.r = [c, 0, -s]; o.u = [-s * sp, cp, -c * sp]; return o; };
export const tooFar = (p) => Math.abs(p.x) > MAP + PLANE.out || Math.abs(p.z) > ZL + PLANE.out;
// c: what its pilot wants ({ b: buttons, yaw, pitch }), or null with nobody in it
export function stepPlane(p, c, dt) {
  const P = PLANE, b = c ? c.b : 0; p.thr = c ? clamp(p.thr + ((b & BTN.FWD ? 1 : 0) - (b & BTN.BACK ? 1 : 0)) * dt * 0.6, 0, 1) : 0;
  let wy = c ? c.yaw : p.yaw, wp = c ? c.pitch : -0.45; p.back = tooFar(p); if (p.back) { wy = Math.atan2(-p.x, -p.z); wp = clamp(wp, -0.1, 0.3); } // past the edge of its sky it comes round by itself
  if (!p.air) {
    p.v = Math.max(0, p.v + clamp(p.thr * 30 - p.v, -(b & BTN.BACK || !c ? 10 : 3) * dt, 7.5 * dt)); p.yaw += clamp(angDiff(wy, p.yaw) * 2, -0.9, 0.9) * clamp(p.v / 8, 0, 1) * dt;
    const s = Math.sin(p.yaw), k = Math.cos(p.yaw); p.x += s * p.v * dt; p.z += k * p.v * dt; const g = land.at(p.x, p.z), slope = Math.atan((land.at(p.x + s * 2, p.z + k * 2) - land.at(p.x - s * 2, p.z - k * 2)) / 4);
    p.pitch += (slope + (p.v < 13 ? 0.17 : 0.03) - p.pitch) * Math.min(1, dt * 5); p.roll *= Math.max(0, 1 - dt * 6); p.y = g + P.gear; p.vy = 0; // its tail is down until it is rolling
    if (p.v >= P.vTake && c && wp > 0.04) { p.air = true; p.pitch = Math.max(p.pitch, 0.1); } return;
  }
  let tp = clamp(wp, -1.05, 0.95); if (p.v < 14) tp = -0.6; /* too slow to hold its nose up */ if (p.y > P.ceil) tp = Math.min(tp, -0.08);
  const yr = clamp(angDiff(wy, p.yaw) * 2.2, -0.8, 0.8); p.yaw = angDiff(p.yaw + yr * dt, 0); p.pitch += clamp((tp - p.pitch) * 3, -0.9, 0.9) * dt; p.roll += (clamp(yr * 1.25, -1.1, 1.1) - p.roll) * Math.min(1, dt * 4);
  p.v = clamp(p.v + clamp(P.vMin + (P.vMax - P.vMin) * p.thr - p.v, -5 * dt, 7 * dt) - 9.8 * Math.sin(p.pitch) * dt * 0.45, 10, 52);
  const cp = Math.cos(p.pitch); p.x += Math.sin(p.yaw) * cp * p.v * dt; p.z += Math.cos(p.yaw) * cp * p.v * dt; p.vy = Math.sin(p.pitch) * p.v; p.y += p.vy * dt;
}
