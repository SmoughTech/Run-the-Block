// Your character: a level that never resets, eight classes that each have a level of their own, and outfits.
// Every class can be worked all the way up, but only the one you are wearing works.
import { WAR } from './mode.js';
import { intoUniform } from './frontperks.js';
import { PERKS, LEVELS, SPLIT } from './perks.js';
export const XP_RATE = 0.2, XP_SPEEDS = [0.25, 0.5, 1, 2, 5]; // everything that earns XP is multiplied by the first; an admin picks one of the others on top of it
export const xpFor = (l) => 100 * (l - 1) + 10 * (l - 1) * (l - 2); // XP it takes to reach level l
export const levelOf = (xp) => { let l = Math.max(1, Math.floor((-80 + Math.sqrt(6400 + 40 * Math.max(0, xp))) / 20) + 1); while (xpFor(l + 1) <= xp) l++; while (l > 1 && xpFor(l) > xp) l--; return l; };

// ---- classes: everybody can work in any of them, one at a time, and each keeps its own level.
// A class has an outfit to start in, and two for each of the paths it splits into at level 10: one there and one at level 20.
const N = (id, need, name, pol) => ({ id, need, name, pol });
export const NODES = [
  N('runner', null, 'Runner', 'Detective'), N('scout', 'runner', 'Scout', 'Undercover'), N('ghost', 'scout', 'Ghost', 'Deep Cover'), N('bagman', 'runner', 'Bagman', 'Bailiff'), N('courier', 'bagman', "Kingpin's Courier", 'Asset Recovery'),
  N('medic', null, 'Medic', 'Paramedic'), N('doctor', 'medic', 'Gang Doctor', 'Police Surgeon'), N('surgeon', 'doctor', 'Surgeon', 'Chief Surgeon'), N('combat', 'medic', 'Combat Medic', 'Tactical Medic'), N('guardian', 'combat', 'Guardian', 'Guardian'),
  N('driver', null, 'Driver', 'Pursuit'), N('wheelman', 'driver', 'Wheelman', 'Interceptor'), N('getaway', 'wheelman', 'Getaway King', 'Pursuit Ace'), N('warrior', 'driver', 'Road Warrior', 'Riot Driver'), N('jugger', 'warrior', 'Juggernaut', 'Armored Unit'),
  N('chemist', null, 'Chemist', 'Forensics'), N('cook', 'chemist', 'Cook', 'Narcotics'), N('mastermind', 'cook', 'Mastermind', 'Narcotics Chief'), N('bomber', 'chemist', 'Bomb Maker', 'Bomb Squad'), N('demo', 'bomber', 'Demolitionist', 'Breacher'),
  N('enforcer', null, 'Enforcer', 'Riot Officer'), N('fighter', 'enforcer', 'Street Fighter', 'Close Combat'), N('master', 'fighter', 'Kung Fu Master', 'Combat Instructor'), N('heavy', 'enforcer', 'Heavy', 'Shield Unit'), N('bulldozer', 'heavy', 'Bulldozer', 'Riot Commander'),
  N('marksman', null, 'Marksman', 'Spotter'), N('sharp', 'marksman', 'Sharpshooter', 'Marksman'), N('sniper', 'sharp', 'Sniper', 'Police Sniper'), N('gunner', 'marksman', 'Gunner', 'Rapid Response'), N('onearmy', 'gunner', 'One-Man Army', 'Special Tactics'),
  N('thief', null, 'Thief', 'Repo Officer'), N('carthief', 'thief', 'Car Thief', 'Bait Car Unit'), N('boost', 'carthief', 'Master Thief', 'Auto Theft Chief'), N('burglar', 'thief', 'Burglar', 'Entry Team'), N('phantom', 'burglar', 'Phantom', 'Covert Entry'),
  N('boss', null, 'Boss', 'Sergeant'), N('captain', 'boss', 'Street Captain', 'Captain'), N('warlord', 'captain', 'Warlord', 'Commander'), N('tycoon', 'boss', 'Money Man', 'Inspector'), N('kingpin', 'tycoon', 'Kingpin', 'Commissioner'),
];
export { PERKS, LEVELS, SPLIT }; if (WAR) intoUniform(PERKS, NODES);
export const NODE = Object.fromEntries(NODES.map((n) => [n.id, n])), CLASSES = Object.keys(PERKS);
export const chain = (id) => { const L = []; for (let n = NODE[id]; n; n = NODE[n.need]) L.unshift(n.id); return L; };
const kids = (id) => NODES.filter((n) => n.need === id).map((n) => n.id);
export const PATHS = Object.fromEntries(CLASSES.map((c) => [c, kids(c)])); // the first outfit of each path
export const isClass = (c) => typeof c === 'string' && Object.hasOwn(PERKS, c);
// XP a class takes to reach level l. It earns whatever you earn while you wear it, and twice that for its own work
export const cxFor = (l) => 80 * (l - 1) + 20 * (l - 1) * (l - 2), CLASS_JOB = 2;
export const clevel = (x) => { let l = 1; while (l < LEVELS && cxFor(l + 1) <= (x || 0)) l++; return l; };
export const classOf = (p, c) => { const q = p.cl && p.cl[c]; return { x: q?.x || 0, l: clevel(q?.x), p: q?.p ?? -1 }; };
// the lines that are in force at a level: [{ l, about, st, fx }]. path: 0, 1 or -1 for not chosen yet
export const linesAt = (c, l, path) => { const P = PERKS[c]; return P.all[l] ? [P.all[l]] : [...(P.both?.[l] ? [P.both[l]] : []), ...(path >= 0 && P.paths[path][l] ? [P.paths[path][l]] : [])]; };
const made = new Map(), NONE = { fx: new Set(), st: {} };
export function perksOf(c, l, path) { // { fx: what is switched on, st: what the numbers add up to }
  if (!isClass(c)) return NONE; const k = `${c}${l},${path}`; let o = made.get(k); if (o) return o; o = { fx: new Set(), st: {} }; for (let i = 1; i <= l; i++) for (const q of linesAt(c, i, path)) { for (const f of q.fx) o.fx.add(f); for (const s in q.st) o.st[s] = Math.round(((o.st[s] || 0) + q.st[s]) * 1000) / 1000; } made.set(k, o); return o;
}
export const outfitOf = (c, l, path) => (!isClass(c) ? '' : l < SPLIT || path < 0 ? c : l < LEVELS ? PATHS[c][path] : kids(PATHS[c][path])[0]);
// what a character wears: { c, l, p, fit }
export const worn = (p) => { const c = isClass(p.o) ? p.o : '', q = c ? classOf(p, c) : { l: 0, p: -1 }; return { c, l: q.l, p: q.p, fit: outfitOf(c, q.l, q.p) }; };
// characters from before classes had levels: each unlock is worth the level where it is now, and points never spent go to the class being worn
export function upgrade(p) {
  if (p.cl) return p; p.cl = {}; const u = (p.u || []).filter((id) => Object.hasOwn(NODE, id)); if (typeof p.o === 'string' && Object.hasOwn(NODE, p.o)) for (const id of chain(p.o)) if (!u.includes(id)) u.push(id);
  for (const id of u) { const C = chain(id), c = C[0], x = cxFor([4, SPLIT, LEVELS][C.length - 1]), q = (p.cl[c] ||= { x: 0, p: -1 }); if (x >= q.x) { q.x = x; if (C.length > 1) q.p = PATHS[c].indexOf(C[1]); } }
  if (p.o) { const C = Object.hasOwn(NODE, p.o) ? chain(p.o) : []; p.o = C[0] || ''; if (C.length > 1) p.cl[p.o].p = PATHS[p.o].indexOf(C[1]); }
  const left = levelOf(p.xp || 0) - 1 - u.reduce((s, id) => s + [2, 5, 10][chain(id).length - 1], 0), to = p.o || (u.length ? chain(u[0])[0] : ''); if (left > 0 && to) p.cl[to].x += left * 60; delete p.u; return p;
}
export const fitName = (id, fac) => (id ? (fac === 'P' ? NODE[id].pol : NODE[id].name) : fac === 'P' ? 'Patrol uniform' : WAR ? 'Plain uniform' : 'Street clothes');

// ---- how you look: a number for each of these, picked from a list
export const SKIN = [0xe2ae8a, 0xc08a60, 0x86573b, 0xefc6a2, 0x5e3c29, 0xd49a72], HAIR = [0x17130f, 0x3a2516, 0x6b4a2a, 0xa8834f, 0x5a5a5a, 0x7c2f17];
export const LOOK = [
  { id: 'skin', name: 'Skin', n: SKIN.length, swatch: SKIN },
  { id: 'hair', name: 'Hair', n: HAIR.length, swatch: HAIR },
  { id: 'cut', name: 'Hairstyle', names: ['Short', 'Long', 'Swept back', 'Buzz cut', 'Curls', 'Bald'] },
  { id: 'beard', name: 'Beard', names: ['Clean', 'Full beard', 'Stubble', 'Goatee', 'Moustache'] },
  { id: 'hat', name: 'Hat', names: ['None', 'Cap', 'Beanie', 'Headscarf', 'Hood'] },
  { id: 'top', name: 'Jacket', names: ['Hoodie', 'Bomber', 'Tracksuit', 'T-shirt', 'Parka', 'Open jacket', 'Shirt'] },
  { id: 'shade', name: 'Color', names: ['Bright', 'Deep', 'Dark', 'Black'] },
  { id: 'wear', name: 'On the face', names: ['Nothing', 'Bandana', 'Glasses'] },
  { id: 'head', name: 'Face', names: ['One', 'Two', 'Three', 'Four', 'Five', 'Six'] },
];
for (const l of LOOK) l.n ||= l.names.length;
export const goodLook = (l) => Array.isArray(l) && l.length === LOOK.length && l.every((v, i) => Number.isInteger(v) && v >= 0 && v < LOOK[i].n);
export const startLook = (seed) => LOOK.map((l, i) => Math.floor(seed / 7 ** (i % 7) + i) % (l.id === 'wear' ? 1 : l.id === 'hat' ? 2 : l.n));
// what somebody chose before there were six faces: the beard, bandana or glasses used to be one choice
export const lookOf = (p) => (goodLook(p.l) ? p.l : Array.isArray(p.l) && p.l.length === 7 && goodLook([...p.l.slice(0, 3), p.l[3] === 1 ? 1 : 0, ...p.l.slice(4), Math.max(0, p.l[3] - 1), (p.seed || 0) % 6]) ? [...p.l.slice(0, 3), p.l[3] === 1 ? 1 : 0, ...p.l.slice(4), Math.max(0, p.l[3] - 1), (p.seed || 0) % 6] : startLook(p.seed));

// ---- what winning a war is worth. Never money or guns: that would help the same side win again
export const WIN_MIN = 30 * 60, WIN_BONUS = 0.5, STAY_BONUS = 0.1, WIN_TIERS = [1, 5, 10, 25, 50];
export const winTier = (w) => WIN_TIERS.filter((n) => (w || 0) >= n).length;
export const TITLES = { kills: 'Top Gun', money: 'Top Earner', aids: 'Lifesaver', road: 'Road King' };
