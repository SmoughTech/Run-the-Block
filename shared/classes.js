// Your character: one level that never resets, a tree of twenty unlocks, and outfits.
// Everything can be unlocked in time, but only what you are wearing works.
export const XP_RATE = 0.2, XP_SPEEDS = [0.25, 0.5, 1, 2, 5]; // everything that earns XP is multiplied by the first; an admin picks one of the others on top of it
export const xpFor = (l) => 100 * (l - 1) + 10 * (l - 1) * (l - 2); // XP it takes to reach level l
export const levelOf = (xp) => { let l = Math.max(1, Math.floor((-80 + Math.sqrt(6400 + 40 * Math.max(0, xp))) / 20) + 1); while (xpFor(l + 1) <= xp) l++; while (l > 1 && xpFor(l) > xp) l--; return l; };

// pol: what the police call it. fx: what wearing it, or anything further along its branch, does.
const N = (id, need, name, pol, about, fx) => ({ id, need, name, pol, about, fx, tier: need ? 2 : 1, cost: need ? 5 : 2 });
export const NODES = [
  N('runner', null, 'Runner', 'Detective', 'Moves 5% faster', ['fast']),
  N('scout', 'runner', 'Scout', 'Undercover', 'Aim at enemies to show them on your side\'s map. Quiet footsteps', ['spot', 'quiet']),
  N('ghost', 'scout', 'Ghost', 'Deep Cover', 'Never shows on the enemy map, even after shooting', ['ghost']),
  N('bagman', 'runner', 'Bagman', 'Bailiff', 'Money bags do not slow you down. Keeps 40% of what you bring in', ['haul']),
  N('courier', 'bagman', "Kingpin's Courier", 'Asset Recovery', 'Carries two bags at once and keeps half', ['twobags']),
  N('medic', null, 'Medic', 'Paramedic', 'Bandages and patches up twice as fast. Carries 8 bandages', ['aid']),
  N('doctor', 'medic', 'Gang Doctor', 'Police Surgeon', 'Patching someone up also mends their limbs', ['limbs']),
  N('surgeon', 'doctor', 'Surgeon', 'Chief Surgeon', 'Brings back teammates who died in the last 25 seconds', ['revive']),
  N('combat', 'medic', 'Combat Medic', 'Tactical Medic', 'Patches up in under a second. Drags people at full speed', ['rush']),
  N('guardian', 'combat', 'Guardian', 'Guardian', 'Teammates within 9 metres slowly heal and stop bleeding', ['aura']),
  N('driver', null, 'Driver', 'Pursuit', 'Cars pull away harder and go faster. Can repair cars with tools and parts', ['tune', 'fix']),
  N('wheelman', 'driver', 'Wheelman', 'Interceptor', 'Any car you drive slowly mends itself', ['mend']),
  N('getaway', 'wheelman', 'Getaway King', 'Pursuit Ace', 'Your tires cannot be shot out', ['solid']),
  N('warrior', 'driver', 'Road Warrior', 'Riot Driver', 'Your car takes half damage. Fire rifles and shotguns from the wheel', ['plate', 'heavy']),
  N('jugger', 'warrior', 'Juggernaut', 'Armored Unit', 'Your car takes a quarter of the damage, and its glass stops bullets', ['armor']),
  N('chemist', null, 'Chemist', 'Forensics', 'Makes meds from supplies, and can set up a pill press', ['craft']),
  N('cook', 'chemist', 'Cook', 'Narcotics', 'Can set up an amphetamine lab. Drugs work longer on you', ['cook']),
  N('mastermind', 'cook', 'Mastermind', 'Narcotics Chief', 'Facilities you set up make twice as much', ['double']),
  N('bomber', 'chemist', 'Bomb Maker', 'Bomb Squad', 'Makes explosives from supplies, and disarms them', ['bombs']),
  N('demo', 'bomber', 'Demolitionist', 'Breacher', 'Carries two bazookas. Explosions hurt you half as much', ['demo']),
];
export const NODE = Object.fromEntries(NODES.map((n) => [n.id, n]));
for (const n of NODES) if (n.need && NODE[n.need].need) { n.tier = 3; n.cost = 10; }
export const chain = (id) => { const L = []; for (let n = NODE[id]; n; n = NODE[n.need]) L.unshift(n.id); return L; };
export const fxOf = (id) => new Set(chain(id).flatMap((k) => NODE[k].fx));
export const spent = (u) => u.reduce((s, id) => s + (NODE[id]?.cost || 0), 0);
export const pointsLeft = (p) => levelOf(p.xp) - 1 - spent(p.u || []);
export const canUnlock = (p, id) => { const n = NODE[id], u = p.u || []; return !!n && !u.includes(id) && (!n.need || u.includes(n.need)) && pointsLeft(p) >= n.cost; };
export const fitName = (id, fac) => (id ? (fac === 'P' ? NODE[id].pol : NODE[id].name) : fac === 'P' ? 'Patrol uniform' : 'Street clothes');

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
