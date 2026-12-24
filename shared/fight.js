// Hand to hand: what the moves are, how presses turn into them, and how a body goes through each one.
// how: the presses that lead to it, P a punch and K a kick; or the state it starts from; or a grab ('g...').
// T: seconds; hit: when it lands; rock: how hard it is on somebody's balance (95 puts a player down); free ones everybody knows.
const M = (name, how, lvl, price, T, hit, dmg, rock, part, about, more = {}) => ({ name, how, lvl, price, T, hit, dmg, rock, part, about, reach: 1.45, ...more });
export const MOVES = {
  jab:    M('Jab', 'P', 1, 0, 0.3, 0.11, 5, 14, 'head', 'Quick, with the left'),
  cross:  M('Cross', 'PP', 1, 0, 0.38, 0.15, 8, 22, 'head', 'The right hand after it'),
  hook:   M('Hook', 'PPP', 1, 0, 0.44, 0.18, 11, 34, 'head', 'Round the side'),
  front:  M('Front kick', 'K', 1, 0, 0.55, 0.22, 12, 42, 'abdomen', 'Pushes them back. Also works with a gun in your hand', { reach: 1.75, push: 1.6 }),
  round:  M('Roundhouse', 'KK', 2, 200, 0.62, 0.28, 20, 60, 'head', 'A second kick, to the head', { reach: 1.75 }),
  upper:  M('Uppercut', 'PPPP', 3, 250, 0.52, 0.2, 18, 72, 'head', 'The fourth punch, from underneath'),
  spin:   M('Spinning back kick', 'PPK', 4, 400, 0.74, 0.38, 28, 112, 'chest', 'All the way round and straight through them', { reach: 1.9, push: 7 }),
  sweep:  M('Leg sweep', 'low', 5, 450, 0.72, 0.36, 8, 0, 'legLL', 'Kick while crouched. Takes their feet away', { reach: 1.75, down: 1.2 }),
  elbow:  M('Spinning elbow', 'KP', 6, 500, 0.56, 0.28, 22, 78, 'head', 'Punch after a kick'),
  axe:    M('Axe kick', 'KKK', 8, 700, 0.78, 0.42, 30, 104, 'head', 'The third kick comes down on top of them', { reach: 1.7 }),
  fly:    M('Flying kick', 'run', 10, 1000, 0.8, 0.34, 30, 130, 'chest', 'Kick at a sprint', { reach: 2.3, push: 8 }),
  disarm: M('Disarm', 'gs', 7, 600, 0.9, 0.42, 4, 0, 'armRL', 'Grab while moving sideways. Their gun ends up in your hand', { grab: 1 }),
  toss:   M('Hip throw', 'gb', 9, 800, 1.15, 0.86, 18, 0, 'chest', 'Grab while moving back. Over your hip and on to the ground', { grab: 1, down: 2 }),
  arm:    M('Shoulder arm break', 'gf', 12, 1500, 1.9, 0.86, 14, 0, 'armRL', 'Grab from the front. Turn under the arm, break it over your shoulder, throw them', { grab: 1, down: 2.4, land: 1.6 }),
  neck:   M('Neck break', 'gn', 15, 2500, 1.05, 0.56, 0, 0, 'neck', 'Grab from behind. Silent, and final', { grab: 1 }),
};
Object.keys(MOVES).forEach((k, i) => { MOVES[k].n = i + 1; });
export const MOVE_BY_N = [null, ...Object.keys(MOVES)], GRAB_GAP = 0.7, GRAB_WAIT = 5, CHAIN = 0.5;
export const HOW = { low: 'Crouch + kick', run: 'Sprint + kick', gs: 'Grab, moving sideways', gb: 'Grab, moving back', gf: 'Grab from the front', gn: 'Grab from behind' };
export const howTo = (k) => HOW[MOVES[k].how] || [...MOVES[k].how].map((c) => (c === 'P' ? 'Punch' : 'Kick')).join(', ');
export const knows = (list, k) => !!MOVES[k] && (!MOVES[k].price || (list || []).includes(k));
const CHAINS = Object.keys(MOVES).filter((k) => /^[PK]+$/.test(MOVES[k].how)).sort((a, b) => MOVES[b].how.length - MOVES[a].how.length);
export const newFight = () => ({ k: null, t: 0, seq: '', rest: 0, q: '' });
// which move a press leads to, after the ones before it
export function pickMove(seq, c, x) { if (c === 'K' && x.sprint && knows(x.list, 'fly')) return 'fly'; if (c === 'K' && x.crouch && knows(x.list, 'sweep')) return 'sweep'; const s = seq + c; return CHAINS.find((k) => s.endsWith(MOVES[k].how) && knows(x.list, k)) || (c === 'P' ? 'jab' : 'front'); }
// one step, the same on both sides of the wire. c: 'P', 'K' or ''. Returns the move that starts now, if one does
export function stepFight(f, dt, c, x) {
  if (f.k) { f.t += dt; if (f.t >= MOVES[f.k].T) { f.k = null; f.rest = CHAIN; } } else if (f.rest > 0) { f.rest -= dt; if (f.rest <= 0) f.seq = ''; }
  if (!x.can) { f.q = ''; if (!f.k) f.seq = ''; return null; } if (c) f.q = c; if (!f.q || (f.k && (MOVES[f.k].grab || f.t < MOVES[f.k].T * 0.72))) return null;
  const k = pickMove(f.seq, f.q, x); f.seq = MOVES[k].how.length > 3 || k === 'spin' || k === 'axe' || k === 'fly' ? '' : (f.seq + f.q).slice(-3); f.q = ''; f.k = k; f.t = 0; return k;
}
export const moveSlow = (k) => (!k ? 1 : MOVES[k].grab ? 0 : k === 'fly' ? 1 : /K/.test(MOVES[k].how) || k === 'sweep' ? 0.3 : 0.6);

// ---- how it looks. A stance is 26 numbers; each move is a few of them with the time they are reached.
// h height of the hips, p pitch, l lean, s turn of the whole body; spine, chest and neck; feet (x, y, z, tilt, toe) and hands (x, y, z), all measured from
// between his feet: +x is his left, +z ahead of him.
const G = { h: 0.84, p: 0.03, l: 0, s: 0, sx: 0.1, sy: -0.12, cx: 0.1, cy: -0.14, nx: -0.06, ny: 0.24, LF: [0.13, 0.075, 0.2, 0, 0.1], RF: [-0.15, 0.085, -0.18, 0.3, -0.5], LH: [0.1, 1.4, 0.42], RH: [-0.11, 1.35, 0.3] };
const flat = (o) => { const q = { ...G, ...o }; return [q.h, q.p, q.l, q.s, q.sx, q.sy, q.cx, q.cy, q.nx, q.ny, ...q.LF, ...q.RF, ...q.LH, ...q.RH]; };
export const GUARD = flat({}), PI = Math.PI;
const seq = (L) => L.map(([t, o]) => [t, flat(o)]), up = { RF: [-0.12, 0.62, 0.22, 0.5, -0.1] };
const FRAMES = {
  jab: [[0, {}], [0.11, { sy: -0.3, cy: -0.3, ny: 0.45, p: 0.08, LH: [0.02, 1.46, 0.8], RH: [-0.1, 1.42, 0.24], LF: [0.12, 0.075, 0.3, 0, 0.1] }], [0.3, {}]],
  cross: [[0, {}], [0.15, { sy: 0.36, cy: 0.42, ny: -0.5, p: 0.12, h: 0.82, RH: [0.02, 1.45, 0.86], LH: [0.12, 1.43, 0.24], RF: [-0.13, 0.13, -0.16, 0.7, 0.1] }], [0.38, {}]],
  hook: [[0, {}], [0.08, { sy: 0.2, cy: 0.3, LH: [0.42, 1.36, 0.26] }], [0.18, { sy: -0.4, cy: -0.55, ny: 0.6, p: 0.08, LH: [-0.08, 1.46, 0.56], RH: [-0.14, 1.42, 0.2], LF: [0.13, 0.12, 0.2, 0.6, -0.6] }], [0.44, {}]],
  upper: [[0, {}], [0.1, { h: 0.7, sy: -0.1, cy: -0.3, sx: 0.2, RH: [-0.2, 1.0, 0.24] }], [0.2, { h: 0.93, sx: -0.1, cx: -0.08, sy: 0.35, cy: 0.35, nx: 0.1, RH: [-0.02, 1.74, 0.46], LH: [0.13, 1.36, 0.22], RF: [-0.14, 0.15, -0.14, 0.8, 0] }], [0.32, { h: 0.9, sy: 0.3, cy: 0.3, RH: [-0.02, 1.7, 0.4] }], [0.52, {}]],
  elbow: [[0, {}], [0.14, { s: -2.2, RH: [-0.12, 1.42, 0.2], LH: [0.12, 1.42, 0.2], LF: [0.1, 0.1, 0.1, 0.4, 0] }], [0.28, { s: -PI * 1.72, sy: -0.35, cy: -0.4, p: 0.08, RH: [0.1, 1.5, 0.22], LH: [0.16, 1.4, 0.24] }], [0.36, { s: -PI * 1.85, RH: [0.1, 1.48, 0.22] }], [0.56, { s: -PI * 2 }]],
  front: [[0, {}], [0.13, { ...up, h: 0.88, p: -0.1, sx: 0.18 }], [0.22, { h: 0.9, p: -0.38, sx: 0.16, cx: 0.16, nx: 0.12, RF: [-0.06, 1.0, 0.92, -0.35, 0], LF: [0.09, 0.085, 0, 0.1, 0.3] }], [0.3, { h: 0.89, p: -0.32, sx: 0.16, cx: 0.14, RF: [-0.06, 0.95, 0.85, -0.35, 0], LF: [0.09, 0.085, 0, 0.1, 0.3] }], [0.4, { ...up, h: 0.88 }], [0.55, {}]],
  round: [[0, {}], [0.14, { s: 0.5, h: 0.89, l: 0.2, RF: [-0.42, 0.7, -0.05, 0.6, -0.6], LF: [0.05, 0.1, 0.05, 0.2, 0.9] }], [0.28, { s: 1.15, h: 0.92, l: 0.62, p: -0.05, cy: -0.4, nx: 0, ny: -0.5, RF: [-0.86, 1.46, 0.12, 0.9, -0.3], LF: [0, 0.1, 0, 0.25, 1], LH: [0.16, 1.42, 0.3], RH: [-0.36, 1.05, -0.1] }], [0.36, { s: 1.4, h: 0.91, l: 0.55, RF: [-0.72, 1.3, 0.3, 0.8, -0.3], LF: [0, 0.1, 0, 0.25, 1] }], [0.62, {}]],
  spin: [[0, {}], [0.14, { s: -1.5, h: 0.84, ny: -0.5, LF: [0.08, 0.1, 0.08, 0.5, -0.2], RF: [-0.1, 0.12, 0, 0.4, 0] }], [0.27, { s: -2.75, h: 0.88, p: 0.35, ny: -0.8, RF: [-0.1, 0.62, 0.1, 0.6, 0], LF: [0.05, 0.1, 0, 0.3, 0] }], [0.38, { s: -PI, h: 0.91, p: 0.95, sx: -0.1, cx: -0.12, nx: -0.4, ny: -0.7, RF: [-0.08, 1.12, -0.86, 1.4, 0], LF: [0.03, 0.09, 0.04, 0.2, 0], LH: [0.16, 1.15, 0.5], RH: [-0.16, 1.1, 0.42] }], [0.46, { s: -PI * 1.02, h: 0.9, p: 0.85, nx: -0.4, ny: -0.7, RF: [-0.08, 1.05, -0.78, 1.3, 0], LF: [0.03, 0.09, 0.04, 0.2, 0], LH: [0.16, 1.15, 0.45], RH: [-0.16, 1.1, 0.4] }], [0.6, { s: -PI * 1.65, RF: [-0.16, 0.3, -0.1, 0.4, -0.3] }], [0.74, { s: -PI * 2 }]],
  sweep: [[0, { h: 0.58, sx: 0.35 }], [0.16, { h: 0.36, s: -1.6, sx: 0.5, p: 0.2, LF: [0.1, 0.12, 0.08, 0.7, 0.1], RF: [-0.4, 0.09, -0.1, 0, -0.8], LH: [0.25, 0.32, 0.42], RH: [-0.2, 0.7, 0.4] }], [0.36, { h: 0.34, s: -4.2, sx: 0.5, p: 0.2, LF: [0.08, 0.12, 0.06, 0.7, 0.1], RF: [-0.86, 0.09, 0.1, 0, -1.3], LH: [0.25, 0.3, 0.42], RH: [-0.25, 0.7, 0.3] }], [0.5, { h: 0.38, s: -5.6, sx: 0.45, p: 0.15, LF: [0.1, 0.1, 0.1, 0.5, 0.1], RF: [-0.5, 0.09, -0.1, 0, -0.8], LH: [0.25, 0.5, 0.4], RH: [-0.2, 0.8, 0.35] }], [0.72, { s: -PI * 2, h: 0.62, sx: 0.35 }]],
  axe: [[0, {}], [0.2, { h: 0.9, p: -0.2, RF: [-0.12, 1.1, 0.5, 0.2, 0] }], [0.32, { h: 0.94, p: -0.3, sx: 0.1, RF: [-0.06, 1.72, 0.46, -0.4, 0], LF: [0.08, 0.12, 0, 0.5, 0.2], LH: [0.35, 1.3, 0.2], RH: [-0.4, 1.25, 0.1] }], [0.42, { h: 0.88, p: 0.05, sx: 0.25, RF: [-0.06, 1.15, 0.86, -0.5, 0], LF: [0.08, 0.09, 0, 0.1, 0.2], LH: [0.3, 1.2, 0.25], RH: [-0.36, 1.1, 0.05] }], [0.52, { h: 0.78, p: 0.2, sx: 0.3, RF: [-0.1, 0.09, 0.5, 0, 0], LF: [0.1, 0.14, -0.1, 0.7, 0.1] }], [0.78, {}]],
  fly: [[0, {}], [0.14, { h: 1.1, p: -0.05, LF: [0.1, 0.62, 0.3, 0.5, 0], RF: [-0.1, 0.45, -0.3, 0.9, 0] }], [0.3, { h: 1.28, p: -0.42, sy: -0.4, cy: -0.4, ny: 0.7, RF: [-0.05, 1.24, 0.86, -0.4, 0], LF: [0.12, 0.86, 0, 0.9, 0], LH: [0.3, 1.75, 0.3], RH: [-0.4, 1.55, -0.1] }], [0.46, { h: 1.18, p: -0.35, sy: -0.4, cy: -0.4, ny: 0.7, RF: [-0.05, 1.12, 0.84, -0.4, 0], LF: [0.12, 0.76, 0, 0.9, 0], LH: [0.3, 1.6, 0.3], RH: [-0.4, 1.45, -0.1] }], [0.62, { h: 0.7, p: 0.12, sx: 0.25, RF: [-0.12, 0.085, 0.3, 0, 0], LF: [0.12, 0.14, -0.2, 0.7, 0] }], [0.8, {}]],
  disarm: [[0, {}], [0.16, { LH: [0.02, 1.25, 0.62], RH: [-0.16, 1.22, 0.4] }], [0.3, { sy: 0.3, cy: 0.3, LH: [0.1, 1.2, 0.6], RH: [0.08, 1.24, 0.62] }], [0.42, { sy: -0.5, cy: -0.5, p: -0.05, LH: [0.16, 1.15, 0.5], RH: [-0.28, 1.2, 0.3] }], [0.62, { sy: -0.2, cy: -0.2, LH: [0.1, 1.36, 0.72], RH: [-0.2, 1.2, 0.25] }], [0.9, {}]],
  toss: [[0, {}], [0.2, { LH: [0.2, 1.2, 0.5], RH: [-0.2, 1.38, 0.5] }], [0.5, { s: PI * 0.95, h: 0.72, sx: 0.2, LH: [-0.05, 1.2, 0.25], RH: [-0.3, 1.32, 0.05], LF: [0.17, 0.08, 0.1, 0, 0.1], RF: [-0.17, 0.08, 0.05, 0, -0.1] }], [0.74, { s: PI, h: 0.86, p: 0.8, sx: 0.3, cx: 0.2, LH: [0.05, 0.9, 0.6], RH: [-0.1, 0.95, 0.5], LF: [0.17, 0.08, 0.1, 0, 0.1], RF: [-0.17, 0.08, 0.05, 0, -0.1] }], [0.9, { s: PI, h: 0.8, p: 0.7, sx: 0.4, cx: 0.2, LH: [0.1, 0.62, 0.68], RH: [-0.1, 0.66, 0.62], LF: [0.17, 0.08, 0.12, 0, 0.1], RF: [-0.17, 0.08, 0, 0, -0.1] }], [1.15, { s: PI }]],
  // take the wrist, turn under it so that he stands with his back to them, pull the elbow down over the shoulder, then bow and throw
  arm: [[0, {}], [0.18, { LH: [0.17, 1.22, 0.56], RH: [0.08, 1.22, 0.58] }], [0.36, { s: PI * 0.45, h: 0.76, sx: 0.14, LH: [0.3, 1.5, 0.3], RH: [0.12, 1.5, 0.36], RF: [-0.14, 0.12, 0.02, 0.5, -0.2] }], [0.56, { s: PI, h: 0.77, sx: 0.02, LH: [-0.12, 1.44, 0.34], RH: [-0.2, 1.42, 0.32], LF: [0.17, 0.08, 0.12, 0, 0.1], RF: [-0.17, 0.08, 0.02, 0, -0.1] }], [0.74, { s: PI, h: 0.86, sx: -0.06, LH: [-0.12, 1.5, 0.36], RH: [-0.2, 1.48, 0.34], LF: [0.17, 0.08, 0.12, 0, 0.1], RF: [-0.17, 0.08, 0.02, 0, -0.1] }], [0.86, { s: PI, h: 0.7, sx: 0.26, cx: 0.12, LH: [-0.12, 1.0, 0.38], RH: [-0.2, 0.98, 0.36], LF: [0.17, 0.08, 0.12, 0, 0.1], RF: [-0.17, 0.08, 0.02, 0, -0.1] }], [1.12, { s: PI, h: 0.7, sx: 0.24, cx: 0.1, LH: [-0.12, 1.04, 0.36], RH: [-0.2, 1.02, 0.34], LF: [0.17, 0.08, 0.12, 0, 0.1], RF: [-0.17, 0.08, 0.02, 0, -0.1] }], [1.36, { s: PI, h: 0.88, p: 0.85, sx: 0.3, cx: 0.2, LH: [-0.04, 0.85, 0.6], RH: [-0.14, 0.85, 0.58], LF: [0.17, 0.08, 0.12, 0, 0.1], RF: [-0.17, 0.08, 0, 0, -0.1] }], [1.6, { s: PI, h: 0.8, p: 0.7, sx: 0.4, cx: 0.2, LH: [0.05, 0.55, 0.65], RH: [-0.1, 0.55, 0.62], LF: [0.17, 0.08, 0.14, 0, 0.1], RF: [-0.17, 0.08, 0, 0, -0.1] }], [1.9, { s: PI }]],
  neck: [[0, {}], [0.22, { LH: [0.12, 1.5, 0.42], RH: [-0.1, 1.56, 0.44] }], [0.44, { sy: -0.2, cy: -0.25, LH: [0.14, 1.5, 0.36], RH: [-0.1, 1.6, 0.42] }], [0.56, { sy: 0.45, cy: 0.5, LH: [-0.14, 1.56, 0.4], RH: [0.16, 1.5, 0.36] }], [0.78, { sy: 0.2, cy: 0.2, LH: [0.0, 1.3, 0.4], RH: [0.05, 1.25, 0.36] }], [1.05, {}]],
}, LOOSE = { h: 0.88, sx: 0.04, sy: 0, cx: 0.02, cy: 0, nx: 0, ny: 0, LF: [0.13, 0.075, 0.04, 0, 0.15], RF: [-0.13, 0.075, -0.04, 0, -0.15], LH: [0.27, 0.95, 0.1], RH: [-0.27, 0.95, 0.1] };
// whoever it is done to
const over = (t0, t1, t2) => [[t0, { ...LOOSE, h: 0.92, p: 0.5, LF: [0.12, 0.16, -0.2, 0.8, 0.1], RF: [-0.12, 0.16, -0.2, 0.8, -0.1], RH: [-0.16, 1.0, 0.6], LH: [0.36, 1.1, 0.3] }], [t1, { ...LOOSE, h: 1.22, p: 2.5, sx: 0.3, LF: [0.15, 1.8, -0.4, 0.5, 0], RF: [-0.15, 1.9, -0.2, 0.5, 0], RH: [-0.16, 0.7, 0.4], LH: [0.45, 0.9, 0.3] }], [t2, { ...LOOSE, h: 0.24, p: PI * 1.5, sx: 0.1, LF: [0.18, 0.25, 0.86, -1, 0], RF: [-0.18, 0.3, 0.8, -1, 0], RH: [-0.4, 0.2, -0.4], LH: [0.5, 0.2, -0.3] }]];
const DONE = {
  disarm: [[0, LOOSE], [0.16, { ...LOOSE, RH: [-0.14, 1.22, 0.36] }], [0.3, { ...LOOSE, sy: 0.3, RH: [-0.2, 1.24, 0.36] }], [0.42, { ...LOOSE, p: -0.12, sy: -0.4, cy: -0.3, nx: 0.2, RH: [-0.36, 1.1, 0.2], LH: [0.36, 1.2, 0.2], RF: [-0.15, 0.1, -0.3, 0.4, -0.2] }], [0.9, LOOSE]],
  toss: [[0, LOOSE], [0.2, { ...LOOSE, LH: [0.3, 1.2, 0.3] }], ...over(0.52, 0.7, 0.88), [1.15, { ...LOOSE, h: 0.24, p: PI * 1.5 }]],
  arm: [[0, LOOSE], [0.18, { ...LOOSE, sx: 0.12, RH: [-0.16, 1.22, 0.4] }], [0.36, { ...LOOSE, l: -0.08, RH: [-0.24, 1.55, 0.44] }], [0.56, { ...LOOSE, h: 0.9, RH: [-0.17, 1.42, 0.62], LH: [0.32, 1.2, 0.2] }], [0.74, { ...LOOSE, h: 0.92, nx: -0.2, RH: [-0.17, 1.46, 0.64], LH: [0.36, 1.25, 0.2], LF: [0.13, 0.12, 0, 0.5, 0.1], RF: [-0.13, 0.12, -0.06, 0.5, -0.1] }], [0.86, { ...LOOSE, h: 0.8, p: 0.2, sx: 0.3, nx: -0.6, RH: [-0.17, 1.05, 0.6], LH: [0.42, 1.5, 0.25] }], [1.1, { ...LOOSE, h: 0.8, p: 0.2, sx: 0.35, nx: 0.3, RH: [-0.17, 1.05, 0.58], LH: [0.3, 1.2, 0.35] }], ...over(1.22, 1.42, 1.6), [1.9, { ...LOOSE, h: 0.24, p: PI * 1.5 }]],
  neck: [[0, LOOSE], [0.22, { ...LOOSE, h: 0.86, p: -0.08, nx: -0.1, LH: [0.12, 1.45, 0.16], RH: [-0.12, 1.45, 0.16] }], [0.44, { ...LOOSE, h: 0.86, p: -0.1, ny: 0.3, LH: [0.12, 1.45, 0.16], RH: [-0.12, 1.45, 0.16] }], [0.56, { ...LOOSE, h: 0.84, ny: -1.35, nx: 0.2, LH: [0.3, 1.1, 0.1], RH: [-0.3, 1.1, 0.1] }], [1.05, { ...LOOSE, h: 0.6, ny: -1.3, nx: 0.4, sx: 0.3 }]],
};
for (const k in FRAMES) FRAMES[k] = seq(FRAMES[k]); for (const k in DONE) DONE[k] = seq(DONE[k]);
// the stance t seconds into move k. done: of the one it happens to
export function stanceAt(k, t, out, done = false) {
  const L = (done ? DONE : FRAMES)[k]; if (!L) return GUARD; let i = 1; while (i < L.length - 1 && L[i][0] < t) i++; const [t0, a] = L[i - 1], [t1, b] = L[i], u = Math.max(0, Math.min(1, (t - t0) / (t1 - t0))), e = u * u * (3 - 2 * u); for (let n = 0; n < a.length; n++) out[n] = a[n] + (b[n] - a[n]) * e; return out;
}
// how far in front of the one who does it the other one is, t seconds in. Less than nothing: he has gone over the top
export function gapAt(k, t) { const s = (a, b) => { const u = Math.max(0, Math.min(1, (t - a) / (b - a))); return u * u * (3 - 2 * u); }; if (k === 'arm') return GRAB_GAP - 0.36 * s(0.2, 0.56) - 1.5 * s(1.2, 1.6); if (k === 'toss') return GRAB_GAP - 0.36 * s(0.15, 0.45) - 1.4 * s(0.52, 0.88); return k === 'neck' ? GRAB_GAP - 0.3 * s(0, 0.22) : GRAB_GAP + 0.35 * s(0.42, 0.7); }
