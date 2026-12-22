// Binary messages: the two that are sent constantly. Everything else is JSON.
import { CAPS, capIdx, clamp } from './config.js';
export const M_CMD = 1, M_SNAP = 2, CMD_BYTES = 19, ENT_BYTES = 17, SELF_BYTES = 33;
const TAU = Math.PI * 2, wrap = (a) => ((a % TAU) + TAU) % TAU;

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
export const F = { READY: 1, HALF: 2, CROUCH: 4, DAZED: 8, GUT: 16, PANIC: 32, LUNGS: 64, WEAK: 128, FACEDOWN: 256, LEGSDEAD: 512, VEST: 1024, BUSY: 2048, SHIELD: 4096, BLEED: 8192, CIVIL: 16384 };
export function writeEnt(d, o, e) {
  d.setUint16(o, e.id); d.setInt16(o + 2, Math.round(e.x * 64)); d.setInt16(o + 4, Math.round(e.z * 64)); d.setUint16(o + 6, Math.round(wrap(e.yaw) / TAU * 65535)); d.setInt8(o + 8, Math.round(e.pitch * 100));
  d.setUint8(o + 9, clamp(Math.round(e.speed * 25), 0, 255)); d.setUint8(o + 10, Math.round(wrap(e.ph) / TAU * 255)); d.setUint8(o + 11, capIdx[e.cap] | (e.wid << 4)); d.setUint16(o + 12, e.flags); d.setUint8(o + 14, e.reloadK >= 0 ? 1 + Math.round(e.reloadK * 254) : 0); d.setUint16(o + 15, 0);
}
export function readEnt(d, o) {
  const cw = d.getUint8(o + 11), r = d.getUint8(o + 14);
  return { id: d.getUint16(o), x: d.getInt16(o + 2) / 64, z: d.getInt16(o + 4) / 64, yaw: d.getUint16(o + 6) / 65535 * TAU, pitch: d.getInt8(o + 8) / 100, speed: d.getUint8(o + 9) / 25, ph: d.getUint8(o + 10) / 255 * TAU, cap: CAPS[cw & 15], wid: cw >> 4, flags: d.getUint16(o + 12), reloadK: r ? (r - 1) / 254 : -1 };
}
export function writeSelf(d, o, s) {
  d.setUint32(o, s.ack); d.setFloat32(o + 4, s.x); d.setFloat32(o + 8, s.z); d.setFloat32(o + 12, s.vx); d.setFloat32(o + 16, s.vz); d.setFloat32(o + 20, s.aim);
  d.setUint8(o + 24, clamp(Math.ceil(s.blood * 2), 0, 200)); d.setUint8(o + 25, clamp(Math.round(s.bleed * 10), 0, 255)); d.setUint8(o + 26, clamp(Math.round(s.act * 255), 0, 255)); d.setUint8(o + 27, s.ammo); d.setUint16(o + 28, s.reserve); d.setUint8(o + 30, clamp(Math.round(s.vest), 0, 255)); d.setUint8(o + 31, clamp(Math.ceil(s.wait * 10), 0, 255)); d.setUint8(o + 32, Math.round(s.slow * 100));
}
export function readSelf(d, o) {
  return { ack: d.getUint32(o), x: d.getFloat32(o + 4), z: d.getFloat32(o + 8), vx: d.getFloat32(o + 12), vz: d.getFloat32(o + 16), aim: d.getFloat32(o + 20), blood: d.getUint8(o + 24) / 2, bleed: d.getUint8(o + 25) / 10, act: d.getUint8(o + 26) / 255, ammo: d.getUint8(o + 27), reserve: d.getUint16(o + 28), vest: d.getUint8(o + 30), wait: d.getUint8(o + 31) / 10, slow: d.getUint8(o + 32) / 100 };
}
