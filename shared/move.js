// Movement and camera maths run identically on the server and in the player's
// own browser, so moving feels instant and the two agree afterwards. Everything
// that decides the next step lives in the state s, which the server sends back.
import { BTN, SPEED, WEAPONS, clamp } from './config.js';
import { land, levelAt, shift, collide, castBoxes, castCover, cast3D, groundAt, roomOf, inside, ledge, storey, depthIn, FH, ROOM } from './city.js';
import { ROOF } from './carshape.js';
import { WAR } from './mode.js';

export const GRAVITY = 16, JUMP_V = 5.7, ROLL_T = 0.86, ROLL_REST = 0.25, DIR_TAP = 0.26, DOUBLE_TAP = 0.32, HUG = 0.43, PEEK = 0.8;
const GRAB = 3.4, SLIDE = 9;
// cov: 0 none, 1 tall cover, 2 low cover. ca: the way the cover faces. cs: -1/1 at its end on that side.
// et: how long you have been trying to leave. pk: how far you are leaning out. roll > 0 rolling, < 0 getting over it.
export const newMove = (x = 0, z = 0) => ({ x, y: 0, z, vx: 0, vy: 0, vz: 0, aim: 0, cov: 0, ca: 0, cs: 0, et: 0, pk: 0, roll: 0, ra: 0, tap: 0, tt: 0, tb: 0, pb: 0, sh: 1, sd: 1, dk: 0, ch: 0, mt: 0, mk: 0, mh: 0, nt: 0, ox: 0, oy: 0, oz: 0, tx: 0, ty: 0, tz: 0 });
export const copyMove = (s) => ({ x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, aim: s.aim, cov: s.cov, ca: s.ca, cs: s.cs, et: s.et, pk: s.pk, roll: s.roll, ra: s.ra, tap: s.tap, tt: s.tt, tb: s.tb, pb: s.pb, sh: s.sh, sd: s.sd, dk: s.dk, ch: s.ch, mt: s.mt, mk: s.mk, mh: s.mh, nt: s.nt, ox: s.ox, oy: s.oy, oz: s.oz, tx: s.tx, ty: s.ty, tz: s.tz });
export const isSprint = (b) => !!(b & BTN.SPRINT) && !!(b & BTN.FWD) && !(b & (BTN.AIM | BTN.CROUCH | BTN.BANDAGE | BTN.USE | BTN.FIRE));
// dk: ducked while in cover, which Ctrl switches. Out of cover he is down for as long as Ctrl or C is held; a tap of Ctrl is too short to count, so a roll does not start with a dip.
const DUCK_AFTER = 0.12, held = (s, b) => !!(b & BTN.COVER) && s.roll <= 0 && (WAR || s.tap < DOUBLE_TAP - DUCK_AFTER); // at the front there is no taking cover: Ctrl only keeps him down
export const ducked = (s, b, cap) => cap === 'stand' && (s.cov ? !!s.dk : !!(b & BTN.CROUCH) || held(s, b));
export const tucked = (s) => !!s.cov && (s.cov === 1 || !!s.dk); // behind it and out of sight; standing up behind something low is not
export const airborne = (s) => s.vy !== 0 || s.y > groundAt(s.x, s.z, s.y) + 0.02;

// ---- getting over things. mk: 1 vaulting, 2 climbing on top, 3 sliding over a car. mt: time left; mh: how high it is; nt: how far ahead of him its near edge was; o and t: from where to where.
// y is where his feet would be if he stood with his hips where they are now: his hips are what goes over, and his hands and feet find the thing themselves (rig.js).
export const HIPS = 0.88, mantleT = (kind, rise) => (kind === 1 ? 0.6 : kind === 3 ? (rise > 1.2 ? 31 / 30 : 25 / 30) : 0.72 + 0.24 * clamp(rise, 1, 2.75));
const PAST = 0.5, ONTO = 0.45; // how far beyond the far edge he lands, and how far in from the near edge he ends up standing
const ease = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, _mo = { x: 0, y: 0, z: 0 }, _md = { x: 0, y: 0, z: 0 }, _mq = { x: 0, y: 0, z: 0 };
// dragging: where the left hand holds the collar, in the dragger's own space, and how far behind it the hips trail. Stamping: how long it takes, and when the foot lands.
export const HAND = { x: 0.36, y: 0.56, z: -0.06 }, HAUL = 0.5, STOMP_T = 1.7, STOMP_HIT = 1.02;
// firing a long gun with one hand: how much harder it kicks, and how far it throws the shots
export const WILD = { kick: 4.2, bloom: 0.035, max: 0.14 };
export const bloomAfter = (b, W, one) => (W.long && one ? Math.min(WILD.max, b + WILD.bloom) : Math.min(Math.max(0.03, b), b + W.bloom));
export const bloomRest = (b, dt) => Math.max(0, b - dt * (b > 0.03 ? 0.13 : 0.04));
function mantle(s, dx, dz, reach, auto, fast) {
  let L = ledge(s.x, s.z, dx, dz, reach, s.y); if (!L || -(dx * L.nx + dz * L.nz) < 0.6) return false; dx = -L.nx; dz = -L.nz; L = ledge(s.x, s.z, dx, dz, reach, s.y); if (!L) return false; // straight across it
  const rise = L.h - s.y, deep = L.out - L.t, over = L.car ? L.side && (L.hood || !auto) : rise <= 1.4 && deep <= 1.7, on = !L.car && !auto && rise <= 2.75 && deep >= 0.6 && !(rise > 1.2 && inside(s.x, s.z, s.y));
  const go = (kind) => {
    const d = kind === 2 ? L.t + ONTO : L.out + PAST, x = s.x + dx * d, z = s.z + dz * d, low = groundAt(x, z, s.y), y = kind === 2 ? L.h : s.y > 3 && s.y - low > 1 ? s.y : low; /* out of an upstairs window: over the sill, and then down */ _mq.x = x; _mq.z = z; _mq.y = y; if (auto && inside(x, z, s.y) !== inside(s.x, s.z, s.y)) return false; /* a window takes a jump */ collide(_mq, 0.36); if (Math.hypot(_mq.x - x, _mq.z - z) > 0.05) return false;
    _mo.x = s.x; _mo.y = L.h + 0.5; _mo.z = s.z; _md.x = dx; _md.z = dz; if (cast3D(_mo, _md, d + 0.3).t < d + 0.2) return false; // room for him above it
    s.mk = kind; s.mt = mantleT(kind, L.h - s.y); s.mh = L.h; s.nt = L.t; s.ox = s.x; s.oy = s.y; s.oz = s.z; s.tx = x; s.ty = y; s.tz = z; s.cov = 0; s.pk = 0; s.et = 0; s.vy = 0; return true;
  };
  if (L.car) return over && go(3);
  return over && (auto || fast || deep < 1) && go(1) || on && go(2) || over && go(1);
}
function overIt(s, dt) {
  const rise = s.mh - s.oy, T = mantleT(s.mk, rise), X = s.tx - s.ox, Z = s.tz - s.oz, D = Math.hypot(X, Z) || 1, n = s.nt, f = D - PAST; s.mt = s.mt - dt < 0.002 ? 0 : s.mt - dt; const k = 1 - s.mt / T; let d, y, out = D / T;
  if (s.mk === 2) { // hang close to the wall, pull up until the arms are straight, get a foot on top, stand
    const press = Math.max(HIPS, rise + 0.05), a = n - 0.32; d = a * ease(0, 0.2, k) + 0.44 * ease(0.5, 0.78, k) + (D - a - 0.44) * ease(0.74, 1, k);
    y = s.oy + (press - HIPS) * ease(0.1, 0.55, k) + (rise + 0.5 - press) * ease(0.48, 0.8, k) + (HIPS - 0.5) * ease(0.72, 1, k);
  } else if (s.mk === 1) { d = D * (k + 0.045 * Math.sin(k * Math.PI * 2)); out *= 1.28; /* fast in, slower while his hands take the weight, fast out */ y = s.oy + Math.max(0, rise + 0.24 - HIPS) * ease(0, Math.max(0.2, n - 0.05), d) * (1 - ease(f + 0.05, D, d)) + (s.ty - s.oy) * ease(f, D, d); } // his hips clear it by a hand's breadth
  else { const ku = rise > 1.2 ? 0.28 : 0.16, a = Math.max(0, n - 0.16), q = Math.max(0, (k - ku) / (1 - ku)); d = k < ku ? a * k / ku : a + (D - a) * q * (1.25 - 0.25 * q); out = (D - a) * 0.75 / (T * (1 - ku)); /* the metal drags at him */ y = s.oy + (rise + 0.13 - HIPS) * ease(0, ku + 0.03, k) * (1 - ease(f + 0.02, D - 0.02, d)) + (s.ty - s.oy) * ease(f, D, d); } // sitting on the metal from one side to the other
  s.x = s.ox + X * d / D; s.z = s.oz + Z * d / D; s.y = y; s.vx = s.mk === 2 ? 0 : X / D * out; s.vz = s.mk === 2 ? 0 : Z / D * out; s.vy = 0;
  if (!s.mt) { s.x = s.tx; s.y = s.ty; s.z = s.tz; s.mk = 0; }
}
// for drawing him: how far through it he is, and how far ahead of him the near and the far edge are now
export function overNow(s, out, late = 0) { const D = Math.hypot(s.tx - s.ox, s.tz - s.oz), d = Math.hypot(s.x - s.ox, s.z - s.oz); out.mant = clamp(1 - (s.mt - late) / mantleT(s.mk, s.mh - s.oy), 0, 0.99); out.na = s.nt - d; out.fa = s.mk === 2 ? s.nt - d + 1.2 : D - PAST - d; out.g0 = s.oy; return out; }

// Somebody finding his own way about: his feet follow the ground, and if a trench wall stops him he goes over the top.
// got: how far he came, of the v * dt he was trying for
export function footing(n, got, v, dt) {
  const f = groundAt(n.x, n.z, n.y); if (n.y < -0.6 && v > 0.3 && got < v * dt * 0.4) n.held2 = (n.held2 || 0) + dt; else if (!(n.over > 0)) n.held2 = 0;
  if (n.held2 > 0.3) { n.over = 1; n.held2 = 0; } if (n.over > 0) { n.over -= dt; if (f < -0.3 && n.y < 0.05) { n.y = Math.min(0.05, n.y + 2.4 * dt); return; } if (f > -0.3) n.over = 0; }
  if (land.on && Math.abs(f - n.y) < 1 && levelAt(n.x, n.z, f)) { n.y = f; return; } // on a bridge the ground falls away under the deck: he stays on the deck, he does not climb after it
  n.y = f > n.y ? Math.min(f, n.y + 4 * dt) : Math.max(f, n.y - 6 * dt);
}
// how fast the ground lets anybody go: slower uphill, and slower through water
// Ground steeper than this (1 is 45 degrees) cannot be walked up, and a car gives up sooner: whatever was gained uphill on it is taken back.
// o: who or what moved. ox, oz: where it was before.
export const STEEP = 1, STEEP_CAR = 0.8;
export function noClimb(o, ox, oz, lim = STEEP) { if (!land.on || (lim === STEEP && levelAt(o.x, o.z, o.y || 0))) return false; /* on a bridge he is on its deck, not on the bank that climbs under it */ const at = lim === STEEP ? land.at : land.ride, d = 0.5, gx = at(o.x + d, o.z) - at(o.x - d, o.z), gz = at(o.x, o.z + d) - at(o.x, o.z - d), g = Math.hypot(gx, gz); if (g < lim) return false; const ux = gx / g, uz = gz / g, up = (o.x - ox) * ux + (o.z - oz) * uz; if (up <= 0) return false; o.x -= up * ux; o.z -= up * uz; return true; }
export const going = (x, z, dx, dz) => { const up = land.at(x + dx * 1.2, z + dz * 1.2) - land.at(x, z), w = land.wet(x, z); return (up > 0 ? 1 / (1 + up * 0.75) : 1) * (1 - 0.5 * clamp(w / 0.8, 0, 1)); };
// c: { b, yaw }  body: { cap, slow, armed, busy }
export function stepMove(s, c, body, dt) {
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), cap = body.cap, stand = cap === 'stand', pressed = c.b & ~s.pb; let b = c.b; s.pb = b;
  let mx = 0, mz = 0;
  if (b & BTN.FWD) { mx += fx; mz += fz; } if (b & BTN.BACK) { mx -= fx; mz -= fz; }
  if (b & BTN.RIGHT) { mx -= fz; mz += fx; } if (b & BTN.LEFT) { mx += fz; mz -= fx; }
  const l = Math.hypot(mx, mz); if (l > 0) { mx /= l; mz /= l; }
  const floor = groundAt(s.x, s.z, s.y), ground = s.vy <= 0 && s.y <= floor + 0.02, able = stand && ground && !body.busy;
  s.tap = Math.max(0, s.tap - dt); s.tt = Math.max(0, s.tt - dt); if (s.roll < 0) s.roll = Math.min(0, s.roll + dt);
  if (!stand) { s.cov = 0; s.pk = 0; s.roll = Math.min(0, s.roll); }
  if (s.mt > 0) { if (stand) { overIt(s, dt); s.aim += -s.aim * Math.min(1, dt * 11); return; } s.mt = s.mk = 0; }
  // ---- one key: a tap takes cover, or ducks and stands up in it; held in the open, it keeps you down. Moving away leaves cover.
  // the same direction tapped twice: he dives that way, and rolls
  const way = pressed & (BTN.FWD | BTN.BACK | BTN.LEFT | BTN.RIGHT);
  if (way) { if (s.tt > 0 && s.tb === way && able && s.roll === 0 && l > 0) { s.ra = Math.atan2(mx, mz); s.roll = ROLL_T; s.cov = 0; s.pk = 0; s.tt = 0; } else { s.tt = DIR_TAP; s.tb = way; } }
  if (!WAR && (pressed & BTN.COVER) && able && s.roll <= 0) {
    {
      s.tap = DOUBLE_TAP;
      if (s.cov) s.dk = s.dk ? 0 : 1;
      else { const h = castCover(s.x, s.z, fx, fz, GRAB, s.y) || (l > 0 && castCover(s.x, s.z, mx, mz, GRAB, s.y)); if (h) { s.cov = h.low ? 2 : 1; s.dk = h.low ? 1 : 0; s.ch = h.h; s.ca = Math.atan2(h.nx, h.nz); s.cs = 0; s.et = -0.35; s.pk = 0; } }
    }
  }
  if ((pressed & BTN.CROUCH) && s.cov) s.dk = s.dk ? 0 : 1; if (!s.cov && held(s, b)) b |= BTN.CROUCH;
  if ((pressed & BTN.JUMP) && able && s.roll <= 0 && (s.cov ? mantle(s, -Math.sin(s.ca), -Math.cos(s.ca), 1, false, false) : mantle(s, l > 0 ? mx : fx, l > 0 ? mz : fz, 1.1, false, isSprint(b)))) { overIt(s, dt); return; }
  if ((pressed & BTN.JUMP) && s.roll <= 0 && ground && !body.busy && (stand || cap === 'hop')) { s.vy = JUMP_V * (stand ? 1 : 0.6) * Math.min(1, 0.4 + 0.6 * body.slow); s.cov = 0; s.pk = 0; }
  const aiming = !!(b & BTN.AIM) && body.armed && s.roll <= 0;
  // running at something low takes you over it; so does walking into it for a moment
  if (able && s.roll <= 0 && !s.cov && s.vy === 0) {
    if (l > 0 && body.slow > 0.65 && !(b & (BTN.AIM | BTN.FIRE | BTN.CROUCH | BTN.USE | BTN.BANDAGE))) {
      const sp = isSprint(b) && s.vx * mx + s.vz * mz > SPEED.run * 0.8; if (sp) s.et = 0; else if (ledge(s.x, s.z, mx, mz, 0.5, s.y)) s.et = Math.max(0, s.et) + dt; else s.et = 0;
      if ((sp || s.et > 0.26) && mantle(s, mx, mz, sp ? 0.85 : 0.6, true, true)) { overIt(s, dt); return; } if (s.et > 0.26) s.et = 0;
    } else s.et = 0;
  }
  let top = 0;
  if (stand) top = (b & BTN.CROUCH) ? SPEED.crouch : aiming ? SPEED.aim : isSprint(b) ? SPEED.sprint : (b & BTN.SPRINT) && (b & BTN.FWD) && (b & BTN.FIRE) ? SPEED.gun : SPEED.run; // only aiming down the sights slows you; firing from the hip does not
  else if (cap === 'hop') top = SPEED.hop; else if (cap === 'crawl') top = SPEED.crawl;
  top *= body.slow; if (land.on) top *= going(s.x, s.z, mx, mz);
  if (s.roll > 0) {
    s.roll = s.roll - dt; const v = (4.4 + 3.6 * Math.min(1, Math.max(0, s.roll / ROLL_T * 2.2 - 0.5))) * Math.max(0.6, body.slow); s.vx = Math.sin(s.ra) * v; s.vz = Math.cos(s.ra) * v; if (s.roll <= 0) s.roll = -ROLL_REST;
  } else if (s.cov) hug(s, mx, mz, l > 0, aiming, body.slow, dt);
  else { const k = Math.min(1, dt * (ground ? (cap === 'floored' ? 3.2 : l > 0 ? 9.5 : 12) : cap === 'floored' ? 0.6 : 2.2)); s.vx += (mx * top - s.vx) * k; s.vz += (mz * top - s.vz) * k; }
  const ox = s.x, oz = s.z; s.x += s.vx * dt; s.z += s.vz * dt; collide(s, 0.38); if (land.on && Math.abs(s.y) < 0.3 && noClimb(s, ox, oz)) { s.vx = (s.x - ox) / dt; s.vz = (s.z - oz) / dt; }
  if (!ground || s.vy > 0) { s.vy -= GRAVITY * dt; s.y += s.vy * dt; }
  const g = groundAt(s.x, s.z, s.y); if (s.vy <= 0 && s.y <= g + 0.02) { s.y = g; s.vy = 0; } else if (ground && s.vy === 0 && s.y - g < 0.34) s.y = g; /* down stairs */ else if (s.vy === 0) s.vy = -0.01;
  s.aim += ((aiming ? 1 : 0) - s.aim) * Math.min(1, dt * 11);
  s.sh += ((s.cov && s.sd < 0 ? -1 : 1) - s.sh) * Math.min(1, dt * 9);
}
// Held against something solid. n points out of it, t runs along it to the right of somebody facing it.
function hug(s, mx, mz, moving, aiming, slow, dt) {
  const nx = Math.sin(s.ca), nz = Math.cos(s.ca), tx = nz, tz = -nx, out = s.pk * PEEK * s.cs, bx = s.x - tx * out, bz = s.z - tz * out;
  const h = castCover(bx, bz, -nx, -nz, s.et < 0 ? GRAB + 0.6 : 1.2, s.y); if (!h) { s.cov = 0; s.pk = 0; return; }
  s.ca = Math.atan2(h.nx, h.nz); const kind = h.low ? 2 : 1; if (kind !== s.cov) s.dk = h.low ? 1 : 0; s.cov = kind; s.ch = h.h;
  const gap = h.t - HUG, near = Math.abs(gap) < 0.12, push = clamp(gap / dt, -SLIDE, SLIDE); if (near && s.et < 0) s.et = 0;
  let along = near && moving ? mx * tx + mz * tz : 0; const away = moving ? mx * nx + mz * nz : 0, side = Math.abs(along) > 0.3 ? Math.sign(along) : 0;
  if (side) s.sd = side;
  // is there any more of it that way?
  const more = (k) => { const q = castCover(bx + tx * k * 0.44, bz + tz * k * 0.44, -nx, -nz, 1.1, s.y); return q && Math.abs(q.t - h.t) < 0.5; };
  s.cs = near ? (!more(s.sd) ? s.sd : !more(-s.sd) ? -s.sd : 0) : 0; if (s.cs && !side) s.sd = s.cs;
  const lean = aiming && s.cov === 1 && s.cs && near ? 1 : 0, pk = lean ? Math.min(1, s.pk + dt * 5.5) : Math.max(0, s.pk - dt * 6), shift = (pk - s.pk) * PEEK * (s.cs || s.sd); s.pk = pk;
  const slip = aiming && s.cov === 1 && near && !s.cs && !side && !(more(s.sd * 2) && more(s.sd * 3) && more(s.sd * 4)); if (slip) along = s.sd; // the corner is a step or two away: aiming takes him to it
  const stuck = side && s.cs === side; if (stuck) along = 0;
  if (near && !aiming && (away > 0.55 || stuck)) { s.et += dt; if (s.et > (stuck ? 0.18 : 0.1)) { s.cov = 0; s.pk = 0; s.et = 0; return; } } else if (s.et > 0) s.et = 0;
  const v = SPEED.cover * slow * (aiming && !slip ? 0.55 : 1); s.vx = tx * along * v - nx * push; s.vz = tz * along * v - nz * push; s.x += tx * shift; s.z += tz * shift;
}

// over-the-shoulder camera: where it sits and which way it looks. sh: 1 right shoulder, -1 left
export function cameraAt(x, z, yaw, pitch, aim, eye, out, sh = 1, far = 3.1, fy = 0) {
  if (WAR && !out.third) { // the front is seen through his own eyes, which are a little ahead of the middle of him
    const s = Math.sin(yaw), c = Math.cos(yaw), cp = Math.cos(pitch); out.dx = s * cp; out.dy = Math.sin(pitch); out.dz = c * cp; out.x = out.px = x + s * EYE_AHEAD; out.z = out.pz = z + c * EYE_AHEAD; out.y = out.py = eye + shift(x, z, out.x, out.z); out.dist = 0; out.floor = -99; return out;
  }
  const fx = Math.sin(yaw), fz = Math.cos(yaw), sg = sh < 0 ? -1 : 1, rx = -fz * sg, rz = fx * sg, cp = Math.cos(pitch), sp = Math.sin(pitch), base = storey(fy) * FH; let room = inside(x, z, fy); if (room && room.tall && (fy > FH * 3 - 0.5 || (depthIn(room, x) > 11.3 && Math.abs(z - room.shopZ) < ROOM.W))) room = null; // no ceiling over the roof or the stairs
  const top = fy > 3 ? 2 : Math.max(2, fy + 0.3); // what you are standing on, a container say, is not a wall behind you
  const off = Math.min((0.78 - 0.06 * aim) * Math.abs(sh), Math.max(0.1, castBoxes(x, z, rx, rz, 1.05, top, true, fy) - 0.25));
  const px = x + rx * off, pz = z + rz * off; let d = far - 1.25 * aim;
  const back = castBoxes(px, pz, -fx, -fz, d * cp + 0.25, top, true, fy); d = Math.max(0.35, Math.min(d, (back - 0.25) / Math.max(cp, 0.2)));
  if (room && sp < -0.01) d = Math.max(0.35, Math.min(d, (base + 2.85 - eye) / -sp)); // under the ceiling, and under the top of the door
  out.dx = fx * cp; out.dy = sp; out.dz = fz * cp; out.px = px; out.py = eye; out.pz = pz; out.dist = d;
  out.x = px - out.dx * d; out.z = pz - out.dz * d; out.floor = (fy > 1.5 && fy < 3 ? fy : base) + 0.25; if (land.on) { if (fy <= 1.5) out.floor = 0.42 - land.dig(out.x, out.z); out.py += shift(x, z, px, pz); } out.y = Math.max(out.floor, eye - out.dy * d + shift(x, z, out.x, out.z));
  return out;
}
const up = (cap) => cap === 'stand' || cap === 'hop';
const EYE_AHEAD = 0.12;
export const eyeHeight = (cap, crouch, s) => (up(cap) ? (s && s.roll > 0 ? 0.95 : s && s.mt > 0 ? 1.5 : s && s.cov === 2 && crouch ? 1.34 + 0.38 * s.aim : crouch ? 1.24 : 1.68) : cap === 'rising' ? 1.1 : 0.62) + (s ? s.y : 0);
export const gunHeight = (cap, crouch, s) => (WAR ? (up(cap) ? (crouch ? 1.14 : 1.58) : 0.52) : up(cap) ? (s && s.cov === 2 ? 1.56 : crouch ? 1.2 : 1.42) : 0.4) + (s ? s.y : 0);
export function shotSpread(W, aim, speed, bloom, crouch, oneHand, s, grip) {
  const blind = s && s.cov ? (1 - aim) * 0.03 : 0, air = s && s.vy ? 0.04 : 0;
  return (W.spread * (1 - 0.4 * aim) + bloom + (1 - aim) * (0.02 + speed * 0.003) * (crouch || (s && s.cov) ? 0.7 : 1) + (WAR ? aim * speed * 0.0016 : 0) + (oneHand ? (W.long ? 0.04 : 0.015) : 0) + blind + air) * (grip ? 0.67 : 1);
}
// Firing from cover without aiming: 0 an ordinary shot (he faces away from it), 1 blind, over the top or round the end, -1 nothing but wall in front
export const blindMode = (s, yaw) => (!tucked(s) || Math.sin(yaw) * Math.sin(s.ca) + Math.cos(yaw) * Math.cos(s.ca) > 0.1 ? 0 : s.cov === 2 || s.cs ? 1 : -1);
// where the gun is held out while firing blind, from the feet
// how high the gun has to go to clear the cover: beside the cabin of a car that is over its roof, not into its windows
const _bg = {}, _bd = { x: 0, y: 0, z: 0 };
export function blindTop(s) { if (s.cov !== 2) return s.ch; const p = blindGun(2, s.ch, s.ca, s.sd, _bg); p.x += s.x; p.y += s.y || 0; p.z += s.z; _bd.x = -Math.sin(s.ca); _bd.z = -Math.cos(s.ca); const h = cast3D(p, _bd, 1.3); return h.shell || h.husk ? ROOF : s.ch; }
export function blindGun(cov, ch, ca, sd, out, low = false) { const nx = Math.sin(ca), nz = Math.cos(ca), t = cov === 2 ? 0 : sd * 0.62; out.x = nz * t - nx * (cov === 2 ? 0.12 : 0.02); out.z = -nx * t - nz * (cov === 2 ? 0.12 : 0.02); out.y = cov === 2 ? ch + 0.16 : low ? 0.95 : 1.4; return out; }
export const BLIND_SPREAD = 0.13;
export const canUseGun = (cap, s) => (cap === 'stand' || cap === 'hop' || cap === 'groundfire') && !(s && (s.roll > 0 || s.mt > 0));
export const clampPitch = (p) => clamp(p, -1.1, 1.15);
export const CAR_EYE = 1.9, CAR_FAR = 6.2; // the view from inside a car sits behind and above it
export { WEAPONS };
