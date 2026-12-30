// Sword and Bow: how a bastard sword and a longbow are used. The same rules run in the game window, so that what somebody does
// with his own hands is seen at once, and on the server, which alone decides what lands.
// Left button held: the sword is drawn back, and the longer it is held the harder the blow (to a limit). Let go and it is swung.
// Where the mouse was last moved says where it comes from: his left, his right, over his head, or straight in as a thrust.
// Right button held: a guard. A blow that meets a guard put up only a moment before is turned (a parry); one that meets an older
// guard is stopped, at a cost. Nothing behind him is stopped. With the bow, the left button draws it and letting go looses it.
import { BTN, clamp } from './config.js';

export const DIR = { LEFT: 0, RIGHT: 1, OVER: 2, THRUST: 3 }, DIR_NAME = ['From the left', 'From the right', 'Overhead', 'Thrust'];
// the two spare bits of a command's buttons say which way the next blow comes from
export const dirOf = (b) => (b >> 14) & 3, withDir = (b, d) => (b & 0x3fff) | ((d & 3) << 14);
export const PH = { IDLE: 0, CHARGE: 1, SWING: 2, RECOVER: 3, BLOCK: 4, STAGGER: 5, DRAW: 6 };
// windup: the least time it is drawn back, however short the press. full: when it is as hard as it gets. hit: when in the swing it lands
// dmg: [a tap, a full blow] in blood, of which everybody has 100 and nobody stands on less than 40
export const SWORD = {
  windup: 0.22, full: 0.8, swing: 0.3, hit: 0.15, recover: 0.34, reach: 2.35, parry: 0.24, cost: [9, 18], hold: 5,
  dmg: [[30, 64], [30, 64], [36, 82], [33, 72]], cone: [0.4, 0.4, 0.62, 0.72], // how nearly in front of him somebody must be, for each blow
  blockCost: [15, 32], blockPush: [5, 10], parryCost: 34, parryPush: 12, late: 0.1, /* late: what a player is allowed for what he sees being a little behind */ parryStun: 0.9, broke: 1.0, back: -0.2, // back: a guard covers what is in front of him, and a little round each side
};
// draw: seconds to full draw. hold: how long it stays there for nothing. over: how long after that before it goes by itself, and it costs (drain a second)
export const BOW = { draw: 0.85, hold: 1.5, over: 1.5, drain: 14, min: 0.22, cost: 6, nock: 0.6, v: [20, 62], dmg: [22, 70], g: 9.81, drag: 0.12, parry: 0.3, life: 7, sway: 0.03 };
export const STAM = { max: 100, regen: 17, wait: 0.9, guard: 0.4 };
export const DOWN = 40; // blood below which he does not get up again

export const newBlade = () => ({ ph: 0, t: 0, dir: DIR.RIGHT, k: 0, st: STAM.max, sw: 0, nk: 0, stag: 0, rel: 0 });
export const lerp2 = (r, k) => r[0] + (r[1] - r[0]) * k;
const spend = (B, n) => { B.st = Math.max(0, B.st - n); B.sw = STAM.wait; };
export const stagger = (B, secs) => { B.ph = PH.STAGGER; B.t = 0; B.k = 0; B.stag = secs; };
// how far past full draw, 0 to 1: the time left before it goes by itself
export const overdraw = (B) => (B.ph === PH.DRAW ? clamp((B.t - BOW.draw - BOW.hold) / BOW.over, 0, 1) : 0);

// One step. b: the buttons held; weapon: 'sword', 'bow' or nothing; can: on his feet with a hand to use.
// Returns what happened: 'swing' (let go), 'hit' (the moment in a swing when it lands), 'loose' (an arrow gone, B.rel how far it was drawn), 'block' (a guard put up)
export function stepBlade(B, dt, b, weapon, can) {
  let ev = null; const fire = can && !!(b & BTN.FIRE), guard = can && !!(b & BTN.AIM), was = B.t; B.t += dt; B.sw = Math.max(0, B.sw - dt); B.nk = Math.max(0, B.nk - dt);
  if (B.ph === PH.STAGGER) { if (B.t >= B.stag) { B.ph = PH.IDLE; B.t = 0; } }
  else if (B.ph === PH.SWING) { if (was < SWORD.hit && B.t >= SWORD.hit) ev = 'hit'; if (B.t >= SWORD.swing) { B.ph = PH.RECOVER; B.t = 0; } }
  else if (B.ph === PH.RECOVER) { if (B.t >= SWORD.recover) { B.ph = PH.IDLE; B.t = 0; B.k = 0; } }
  else if (!can || !weapon) { B.ph = PH.IDLE; B.t = 0; B.k = 0; }
  else if (B.ph === PH.CHARGE) {
    B.dir = dirOf(b); B.k = clamp((B.t - SWORD.windup) / (SWORD.full - SWORD.windup), 0, 1); let go = !fire && B.t >= SWORD.windup;
    if (weapon !== 'sword') { B.ph = PH.IDLE; B.t = 0; B.k = 0; }
    else if (guard) { B.ph = PH.BLOCK; B.t = 0; B.k = 0; ev = 'block'; } // a blow not struck: the guard comes up instead
    else { if (B.k >= 1 && fire) { spend(B, SWORD.hold * dt); if (B.st <= 0) go = true; } if (go) { spend(B, lerp2(SWORD.cost, B.k)); B.ph = PH.SWING; B.t = 0; ev = 'swing'; } }
  }
  else if (B.ph === PH.DRAW) {
    B.k = Math.min(1, B.t / BOW.draw); const over = B.t - BOW.draw - BOW.hold;
    if (weapon !== 'bow') { B.ph = PH.IDLE; B.t = 0; B.k = 0; }
    else if (guard) { B.ph = PH.BLOCK; B.t = 0; B.k = 0; ev = 'block'; } // let down, and the arrow kept
    else { if (over > 0) spend(B, BOW.drain * dt); if (!fire || over >= BOW.over || (over > 0 && B.st <= 0)) { if (B.k >= BOW.min) { B.rel = B.k; B.ov = clamp(over / BOW.over, 0, 1); B.nk = BOW.nock; spend(B, BOW.cost * B.k); ev = 'loose'; } B.ph = PH.IDLE; B.t = 0; B.k = 0; } }
  }
  else if (B.ph === PH.BLOCK) { if (!guard) { B.ph = PH.IDLE; B.t = 0; } }
  else if (guard) { B.ph = PH.BLOCK; B.t = 0; ev = 'block'; }
  else if (fire && weapon === 'sword' && B.st >= 5) { B.ph = PH.CHARGE; B.t = 0; B.k = 0; B.dir = dirOf(b); }
  else if (fire && weapon === 'bow' && B.nk <= 0 && B.st >= 3) { B.ph = PH.DRAW; B.t = 0; B.k = 0; }
  if (B.sw <= 0 && B.ph !== PH.CHARGE && B.ph !== PH.DRAW && B.ph !== PH.SWING) B.st = Math.min(STAM.max, B.st + STAM.regen * (B.ph === PH.BLOCK ? STAM.guard : 1) * dt);
  return ev;
}
// what everybody else is told about it, in one byte: what he is doing, where the blow comes from, how far back it is
export const bladeCode = (B) => (B ? B.ph | (B.dir << 3) | (Math.round(clamp(B.k, 0, 1) * 7) << 5) : 0);
export const bladeRead = (c) => ({ ph: c & 7, dir: (c >> 3) & 3, k: (c >> 5) / 7 });
// how fast he can move with it: slower with a guard up, a blow held back or a bow drawn
export const bladeSlow = (B) => (!B ? 1 : B.ph === PH.BLOCK ? 1 /* a guard is already at a walk */ : B.ph === PH.DRAW ? 0.5 : B.ph === PH.CHARGE ? 0.8 : B.ph === PH.STAGGER ? 0.3 : B.ph === PH.SWING ? 0.7 : 1);

// ---- arrows. One step of an arrow's flight, before anything is in its way. y is its height above the ground under it, as everything's is;
// lift(ax, az, bx, bz) is how much higher the ground is at a than at b
export function arrowStep(t, dt, lift) {
  const k = Math.max(0, 1 - BOW.drag * dt), ox = t.x, oz = t.z; t.vy -= BOW.g * dt; t.vx *= k; t.vy *= k; t.vz *= k; t.x += t.vx * dt; t.z += t.vz * dt; t.y += t.vy * dt + lift(ox, oz, t.x, t.z);
}
export const arrowSpeed = (k) => lerp2(BOW.v, clamp((k - BOW.min) / (1 - BOW.min), 0, 1)), arrowDmg = (k) => lerp2(BOW.dmg, clamp((k - BOW.min) / (1 - BOW.min), 0, 1));
