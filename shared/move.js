// Movement and camera maths run identically on the server and in the player's
// own browser, so walking feels instant and the two agree afterwards.
import { BTN, SPEED, WEAPONS, clamp } from './config.js';
import { collide, castBoxes } from './city.js';

// s: { x, z, vx, vz, aim }  c: { b, yaw }  body: { cap, slow, armed }
export function stepMove(s, c, body, dt) {
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), rx = -fz, rz = fx, b = c.b;
  let mx = 0, mz = 0;
  if (b & BTN.FWD) { mx += fx; mz += fz; } if (b & BTN.BACK) { mx -= fx; mz -= fz; }
  if (b & BTN.RIGHT) { mx += rx; mz += rz; } if (b & BTN.LEFT) { mx -= rx; mz -= rz; }
  const l = Math.hypot(mx, mz), aiming = !!(b & BTN.AIM) && body.armed, cap = body.cap;
  let top = 0;
  if (cap === 'stand') top = (b & BTN.CROUCH) ? SPEED.crouch : aiming ? SPEED.aim : isSprint(b) ? SPEED.sprint : SPEED.run;
  else if (cap === 'hop') top = SPEED.hop; else if (cap === 'crawl') top = SPEED.crawl;
  top *= body.slow; if (l > 0) { mx = mx / l * top; mz = mz / l * top; }
  const k = Math.min(1, dt * 11); s.vx += (mx - s.vx) * k; s.vz += (mz - s.vz) * k;
  s.x += s.vx * dt; s.z += s.vz * dt; collide(s, 0.38);
  s.aim += ((aiming ? 1 : 0) - s.aim) * Math.min(1, dt * 11);
}
export const isSprint = (b) => !!(b & BTN.SPRINT) && !!(b & BTN.FWD) && !(b & (BTN.AIM | BTN.CROUCH | BTN.BANDAGE | BTN.USE | BTN.FIRE));

// over-the-shoulder camera: where it sits and which way it looks
export function cameraAt(x, z, yaw, pitch, aim, eye, out) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx, cp = Math.cos(pitch), sp = Math.sin(pitch);
  const off = Math.max(0.1, Math.min(0.78 - 0.06 * aim, castBoxes(x, z, rx, rz, 1.05, 2) - 0.25));
  const px = x + rx * off, pz = z + rz * off; let d = 3.1 - 1.25 * aim;
  const back = castBoxes(px, pz, -fx, -fz, d * cp + 0.25, 2); d = Math.max(0.35, Math.min(d, (back - 0.25) / Math.max(cp, 0.2)));
  out.dx = fx * cp; out.dy = sp; out.dz = fz * cp; out.px = px; out.py = eye; out.pz = pz; out.dist = d;
  out.x = px - out.dx * d; out.y = Math.max(0.25, eye - out.dy * d); out.z = pz - out.dz * d;
  return out;
}
export const eyeHeight = (cap, crouch) => (cap === 'stand' || cap === 'hop' ? (crouch ? 1.24 : 1.68) : cap === 'rising' ? 1.1 : 0.62);
export const gunHeight = (cap, crouch) => (cap === 'stand' || cap === 'hop' ? (crouch ? 1.2 : 1.42) : 0.4);
export function shotSpread(W, aim, speed, bloom, crouch, oneHand) {
  return W.spread * (1 - 0.4 * aim) + bloom + (1 - aim) * (0.02 + speed * 0.004) * (crouch ? 0.7 : 1) + (oneHand ? 0.02 : 0);
}
export const canUseGun = (cap) => cap === 'stand' || cap === 'hop' || cap === 'groundfire';
export const clampPitch = (p) => clamp(p, -1.1, 1.15);
export { WEAPONS };
