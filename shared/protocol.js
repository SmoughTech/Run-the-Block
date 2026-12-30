// Binary messages: the ones that are sent constantly. Everything else is JSON.
import { WAR } from './mode.js';
import { CAPS, capIdx, clamp } from './config.js';
export const M_CMD = 1, M_SNAP = 2, CMD_BYTES = 19, ENT_BYTES = 25, SELF_BYTES = 130, CAR_BYTES = 14;
const TAU = Math.PI * 2, wrap = (a) => ((a % TAU) + TAU) % TAU, ang8 = (a) => Math.round(wrap(a) / TAU * 256) & 255;

export function writeCmd(c) {
  const d = new DataView(new ArrayBuffer(CMD_BYTES)); d.setUint8(0, M_CMD); d.setUint32(1, c.seq); d.setUint16(5, c.b); d.setFloat32(7, c.yaw); d.setFloat32(11, c.pitch); d.setUint32(15, Math.max(0, c.view) >>> 0); return d.buffer;
}
export function readCmd(d) {
  if (d.byteLength !== CMD_BYTES) return null;
  const c = { seq: d.getUint32(1), b: d.getUint16(5), yaw: d.getFloat32(7), pitch: d.getFloat32(11), view: d.getUint32(15) };
  if (!Number.isFinite(c.yaw) || !Number.isFinite(c.pitch) || Math.abs(c.yaw) > 1e6) return null;
  c.pitch = clamp(c.pitch, -1.1, 1.15); return c;
}
// F: flag bits describing how somebody looks right now
export const F = { READY: 1, HALF: 2, CROUCH: 4, DAZED: 8, GUT: 16, PANIC: 32, LUNGS: 64, WEAK: 128, FACEDOWN: 256, LEGSDEAD: 512, VEST: 1024, BUSY: 2048, SHIELD: 4096, BLEED: 8192, CARRY: 16384, DRAG: 32768 };
const LOW = WAR ? 3 : 0; // how far down a trench can go
// y: feet above the ground; md: which way they are going, measured from the way they face; cov/sd/ca: cover; roll; car: index + 1, and the seat
export function writeEnt(d, o, e) {
  d.setUint16(o, e.id); d.setInt16(o + 2, Math.round(e.x * 64)); d.setInt16(o + 4, Math.round(e.z * 64)); d.setUint16(o + 6, Math.round(wrap(e.yaw) / TAU * 65535)); d.setInt8(o + 8, Math.round(e.pitch * 100));
  d.setUint8(o + 9, clamp(Math.round(e.speed * 25), 0, 255)); d.setUint8(o + 10, Math.round(wrap(e.ph) / TAU * 255)); d.setUint8(o + 11, capIdx[e.cap] | ((e.xf || 0) << 4)); d.setUint8(o + 22, e.wid); d.setUint8(o + 23, e.sl || 0); d.setUint16(o + 12, e.flags); d.setUint8(o + 14, e.reloadK >= 0 ? 1 + Math.round(e.reloadK * 254) : 0);
  d.setUint8(o + 15, clamp(Math.round((e.y + LOW) * 20), 0, 255)); d.setUint8(o + 16, ang8(e.md)); d.setUint8(o + 17, e.cov | (e.sd < 0 ? 4 : 0) | (e.roll > 0 ? 8 : 0) | (e.air ? 16 : 0) | (e.blind ? 32 : 0) | ((e.mk || 0) << 6)); d.setUint8(o + 18, ang8(e.ca)); d.setUint16(o + 19, e.car ? e.car | (e.seat << 12) : 0); d.setUint8(o + 21, e.cov || e.mk ? clamp(Math.round(e.ch * 50), 0, 255) : 0); d.setUint8(o + 24, e.bl || 0); /* bl: what he is doing with a sword or a bow (blade.js) */
}
export function readEnt(d, o) {
  const cw = d.getUint8(o + 11), r = d.getUint8(o + 14), m = d.getUint8(o + 17), c = d.getUint16(o + 19);
  return { id: d.getUint16(o), x: d.getInt16(o + 2) / 64, z: d.getInt16(o + 4) / 64, yaw: d.getUint16(o + 6) / 65535 * TAU, pitch: d.getInt8(o + 8) / 100, speed: d.getUint8(o + 9) / 25, ph: d.getUint8(o + 10) / 255 * TAU, cap: CAPS[cw & 15], xf: cw >> 4, wid: d.getUint8(o + 22), sl: d.getUint8(o + 23), bl: d.getUint8(o + 24), flags: d.getUint16(o + 12), reloadK: r ? (r - 1) / 254 : -1,
    y: d.getUint8(o + 15) / 20 - LOW, md: d.getUint8(o + 16) / 256 * TAU, cov: (m & 3) % 3, x3: (m & 3) === 3, sd: m & 4 ? -1 : 1, rolling: !!(m & 8), air: !!(m & 16), blind: !!(m & 32), mk: m >> 6, ch: d.getUint8(o + 21) / 50, ca: d.getUint8(o + 18) / 256 * TAU, car: c & 4095, seat: c >> 12 };
}
const MOVE = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'aim', 'ca', 'et', 'pk', 'roll', 'ra', 'tap', 'tt', 'tb', 'sh', 'ch', 'mt', 'mk', 'mh', 'nt', 'ox', 'oy', 'oz', 'tx', 'ty', 'tz'], ML = MOVE.length * 4;
const DRIVE = ['x', 'z', 'yaw', 'vx', 'vz', 'w', 'st', 'ro', 'rv', 'pull', 'tune'];
export function writeSelf(d, o, s) { // s.m: movement state. While driving, s.drive is the car's state and takes its place.
  d.setUint32(o, s.ack); o += 4; const m = s.m; MOVE.forEach((k, i) => d.setFloat32(o + i * 4, m[k])); if (s.drive) DRIVE.forEach((k, i) => d.setFloat32(o + 12 + i * 4, s.drive[k])); o += ML;
  d.setUint8(o, m.cov | (m.sd < 0 ? 4 : 0) | ((m.cs + 1) << 3) | (s.drive ? 32 : 0) | (m.dk ? 64 : 0)); d.setUint16(o + 1, m.pb); d.setUint16(o + 3, s.car ? s.car | (s.seat << 12) : 0); o += 5;
  d.setUint8(o, clamp(Math.ceil(s.blood * 2), 0, 200)); d.setUint8(o + 1, clamp(Math.round(s.bleed * 10), 0, 255)); d.setUint8(o + 2, clamp(Math.round(s.act * 255), 0, 255)); d.setUint8(o + 3, s.ammo); d.setUint16(o + 4, s.reserve); d.setUint8(o + 6, clamp(Math.round(s.vest), 0, 255)); d.setUint8(o + 7, clamp(Math.ceil(s.wait * 10), 0, 255)); d.setUint8(o + 8, Math.round(s.slow * 100)); d.setUint16(o + 9, clamp(s.bag, 0, 65535)); d.setUint8(o + 11, clamp(Math.round(s.carHp * 255), 0, 255)); d.setUint8(o + 12, clamp(Math.round(s.stam ?? 100), 0, 100));
}
export function readSelf(d, o) {
  const s = { ack: d.getUint32(o), m: {}, drive: null }; o += 4; MOVE.forEach((k, i) => { s.m[k] = d.getFloat32(o + i * 4); }); const g = d.getUint8(o + ML), c = d.getUint16(o + ML + 3);
  s.m.cov = g & 3; s.m.sd = g & 4 ? -1 : 1; s.m.dk = g & 64 ? 1 : 0; s.m.cs = ((g >> 3) & 3) - 1; s.m.pb = d.getUint16(o + ML + 1); s.car = c & 4095; s.seat = c >> 12; if (g & 32) { s.drive = {}; DRIVE.forEach((k, i) => { s.drive[k] = d.getFloat32(o + 12 + i * 4); }); } o += ML + 5;
  return Object.assign(s, { x: s.m.x, z: s.m.z, blood: d.getUint8(o) / 2, bleed: d.getUint8(o + 1) / 10, act: d.getUint8(o + 2) / 255, ammo: d.getUint8(o + 3), reserve: d.getUint16(o + 4), vest: d.getUint8(o + 6), wait: d.getUint8(o + 7) / 10, slow: d.getUint8(o + 8) / 100, bag: d.getUint16(o + 9), carHp: d.getUint8(o + 11) / 255, stam: d.getUint8(o + 12) });
}
export function writeCar(d, o, c, v) { d.setUint16(o, c.i); d.setInt16(o + 2, Math.round(c.x * 64)); d.setInt16(o + 4, Math.round(c.z * 64)); d.setUint16(o + 6, Math.round(wrap(c.yaw) / TAU * 65535)); d.setInt8(o + 8, clamp(Math.round(v * 4), -127, 127)); d.setInt8(o + 9, Math.round(c.st * 200)); d.setUint8(o + 10, clamp(Math.ceil(c.hp / 4), 0, 255)); d.setUint8(o + 11, (c.seats[0] ? 1 : 0) | (c.b & 2 ? 2 : 0) | (c.b & 2048 ? 4 : 0) | (c.fl << 3) | (c.burn > 0 ? 32 : 0) | (c.open ? 64 : 0) | (c.eng ? 128 : 0)); d.setInt8(o + 12, Math.round(c.ro / Math.PI * 127)); d.setUint8(o + 13, c.ty[0] | (c.ty[1] << 2) | (c.ty[2] << 4) | (c.ty[3] << 6)); }
export function readCar(d, o) { const f = d.getUint8(o + 11), y = d.getUint8(o + 13); return { ty: [y & 3, y >> 2 & 3, y >> 4 & 3, y >> 6], i: d.getUint16(o), x: d.getInt16(o + 2) / 64, z: d.getInt16(o + 4) / 64, yaw: d.getUint16(o + 6) / 65535 * TAU, v: d.getInt8(o + 8) / 4, st: d.getInt8(o + 9) / 200, hp: d.getUint8(o + 10) * 4, on: !!(f & 1), brake: !!(f & 2), hand: !!(f & 4), fl: f >> 3 & 3, fire: !!(f & 32), open: !!(f & 64), eng: f & 128 ? 1 : 0, ro: d.getInt8(o + 12) / 127 * Math.PI }; }
