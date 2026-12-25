// How the armies' own drivers get about: a truck on its rounds, or a squad on its way to the front.
import { BTN, clamp, angDiff } from '../shared/config.js';
import { route, newLane, movers, onRoad } from '../shared/city.js';
import { carSpeed, doorOf, crippled, shapeOf } from '../shared/car.js';
import { rand, d2 } from './util.js';
import { setOrder } from './ai.js';
import { fit } from './actor.js';
import { fill, unload } from './front.js';
export const driving = (c) => !!(c && c.ride && c.seats[0] === c.ride.by);
// n is to ride in c to t, in seat i; whoever has the first one drives
export function send(g, n, c, t, i) { n.ride = { c, i, t: 0, to: t }; if (!i) c.ride = { by: n, to: t, t: 0, wait: 14, lane: newLane(), stuck: 0, back: 0, tries: 0 }; }
const off = (n) => { const c = n.ride?.c; if (c && c.ride?.by === n && c.seats[0] !== n) { c.ride = c.run = null; } n.ride = null; };
const _o = { x: 0, z: 0 };
// on foot: the door to walk to, true once he is sitting, null when there is nothing to ride in
export function mount(g, n, dt) {
  const R = n.ride; if (!R) return null; const c = R.c; R.t += dt; if (R.t > 30 || c.hp <= 0 || !g.cars.live.has(c.i) || !c.ride || n.tgt || c.seats[R.i] || d2(n, c) > 120) { off(n); return null; }
  const D = doorOf(shapeOf(c), R.i), u = D.u * D.d, s = Math.sin(c.yaw), k = Math.cos(c.yaw), x = c.x + u * k + D.v * s, z = c.z - u * s + D.v * k; if (d2(n, c) < shapeOf(c).hl + 1.6) { g.cars.sit(n, c, R.i); n.ride = null; return true; } return { x, z };
}
function out(g, c) { c.ride = null; for (const a of [...c.seats]) if (a && !a.human && !a.boss) g.cars.leave(a); c.b = 0; }
// at the wheel, every step
export function drive(g, n, dt) {
  const c = n.car, T = c.ride, v = carSpeed(c); T.t += dt; const stop = () => g.cars.drive(c, Math.abs(v) > 1 ? (v > 0 ? BTN.BACK : BTN.FWD) : BTN.JUMP);
  if (T.t > 260 || T.tries > 8 || crippled(c) || c.hp < shapeOf(c).hp * 0.15) { if (Math.abs(v) < 2) { c.run = null; out(g, c); } else stop(); return; }
  if (T.wait > 0) { T.wait -= dt; if (!g.actors.some((a) => a.ride && a.ride.c === c && !a.dead)) T.wait = Math.min(T.wait, 0.4); stop(); return; }
  const t = T.to, gx = t.capX, gz = t.capZ, far = Math.hypot(gx - c.x, gz - c.z), foe = c.seats.find((a) => a && a.tgt && d2(a.tgt, c) < 45); if (!c.run && (foe || (t.owner !== n.fac && far < 75)) || far < (c.run ? 13 : 24)) { if (Math.abs(v) > 1) { stop(); return; } if (c.run) { round(g, n, c); return; } out(g, c); return; }
  if (T.back > 0) { T.back -= dt; g.cars.drive(c, BTN.BACK | (T.turn > 0 ? BTN.RIGHT : BTN.LEFT)); return; }
  const w = route(c.x, c.z, gx, gz, T.lane, _o, 1); if (!w) { stop(); return; } const turn = angDiff(Math.atan2(w.x, w.z), c.yaw), s = Math.sin(c.yaw), k = Math.cos(c.yaw); let top = (onRoad(c.x, c.z) ? 15 : 9) * clamp(1.15 - Math.abs(turn) * 0.75, 0.22, 1); top = Math.min(top, Math.sqrt(8 * Math.max(0.5, far - 10)));
  for (const L of [g.actors, movers]) for (const o of L) { if (o === c || o.dead || o.car) continue; const dx = o.x - c.x, dz = o.z - c.z, f = dx * s + dz * k; if (f < 0 || f > 5 + v * 0.9 + c.hl || Math.abs(dx * k - dz * s) > c.hw + 0.5) continue; if (o.fac && o.fac !== n.fac) continue; const m = Math.sqrt(10 * Math.max(0, f - c.hl - (o.hl || 0.4) - 1)); if (m < top) { top = m; T.held = true; } }
  if (Math.abs(turn) > 2 && Math.abs(v) < 3) { T.back = 1.1; T.turn = turn; return; } let b = turn > 0.04 ? BTN.LEFT : turn < -0.04 ? BTN.RIGHT : 0;
  if (Math.abs(v) < 0.6) { T.stuck += dt; if (T.stuck > (T.held ? 4 : 1.8)) { T.stuck = 0; T.tries++; T.back = rand(0.9, 1.6); T.turn = turn || rand(-1, 1); T.lane = newLane(); T.held = false; } } else if (v > 3) { T.stuck = 0; T.tries = Math.max(0, T.tries - dt * 0.15); T.held = false; }
  if (v > top + 0.8) b |= BTN.BACK; else if (v < top - 0.3) b |= BTN.FWD; g.cars.drive(c, b);
}
// a truck at the end of a leg: load up, set down, go home
function round(g, n, c) {
  const R = c.run, T = c.ride; if ((T.at = (T.at || 0) + 1 / 30) < 3) { g.cars.drive(c, BTN.JUMP); return; } T.at = 0; const go = (t) => { T.to = t; T.t = 0; T.tries = 0; T.lane = newLane(); setOrder(n, 'truck', t); };
  if (R.leg === 0) { const k = R.from.owner === n.fac ? fill(g, c, R.from, 1, 10, R.c > 2 ? [5, 4, 3] : [R.c]) : 0; g.cars.told(c); if (k && R.to.owner === n.fac) { R.leg = 1; go(R.to); } else { R.leg = 2; go(g.hq[n.fac]); } } else if (R.leg === 1) { if (R.to.owner === n.fac) unload(g, c, R.to); g.cars.told(c); R.leg = 2; go(g.hq[n.fac]); }
  else { unload(g, c, g.hq[n.fac]); g.cars.told(c); c.run = null; out(g, c); setOrder(n, 'patrol', g.hq[n.fac]); }
}
export { fit, off };
