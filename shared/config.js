// Every number that shapes the game and is needed on both sides of the wire.
import { WAR, BLADE, SANDBOX } from './mode.js';
export const VERSION = '0.6.21'; // written by tools/release.js; the server turns away any other version
export const TICK = 30, DT = 1 / TICK, SNAP_EVERY = 2, INTERP_MS = 130, REWIND_MAX_MS = 400;
export const MAX_PLAYERS = 64, MAX_POLICE = 12, TEAM_GAP = 3;
export const VIEW_IN = 170, VIEW_OUT = 190; // metres: when another person starts and stops being sent to you

// ---- the war ---------------------------------------------------------------
export const CREW_MIN = 10;        // AI crew, besides its guards, that a gang always has or is getting back; replacing these is free
export const WIN_SHARE = 0.65;     // share of the businesses a gang must hold...
export const WIN_HOLD = 15 * 60;   // ...without a break, for this many seconds, to win the city
export const TEAM_GOAL = 250000;   // or the gang that has this much in the bank first
export const JOB_CUT = 0.6;        // of what a gang member is paid for kills, captures and patching people up, the share that is theirs; the rest is the gang's
export const RESPAWN_COST = 50;    // what a gang pays each time one of its players comes back
export const INTERMISSION = 60;
export const LOCK_TIME = 40;
export const BAG_EVERY = 60, BAG_CAP = 300, BAG_CUT = 0.3; // a business's takings become a bag in its back room this often (seconds), holding at most this many seconds of income; the share its carrier keeps
export const BASE_R = 13; // how close to your headquarters counts as home

// ---- people ----------------------------------------------------------------
export const RESPAWN = 6, SPAWN_SHIELD = 3, AID_TIME = 3.5, BANDAGE_TIME = 2.6, MAX_BANDAGES = 5, VEST_HP = 160;
export const SPEED = { run: 5.0, sprint: 7.7, gun: 6.6, aim: 2.6, crouch: 2.5, hop: 2.3, crawl: 0.9, cover: 2.9 };

export const BTN = { FWD: 1, BACK: 2, LEFT: 4, RIGHT: 8, SPRINT: 16, AIM: 32, FIRE: 64, CROUCH: 128, USE: 256, BANDAGE: 512, GIVEUP: 1024, JUMP: 2048, COVER: 4096, KICK: 8192 };
export const CAPS = ['stand', 'hop', 'kneel', 'floored', 'groundfire', 'rising', 'crawl', 'helpless', 'out', 'dead'];
export const capIdx = Object.fromEntries(CAPS.map((c, i) => [c, i]));

// lvl: the character level that unlocks it for good. Until then it cannot be bought, picked up or traded for
export const WEAPONS = {
  pistol:  { id: 1, name: 'Pistol',  slot: 1, dmg: 26, pellets: 1, mag: 12, reserve: 60,  rate: 0.17, auto: false, spread: 0.004, bloom: 0.004, pen: 1, hole: 0.03,  recoil: 0.014, reload: 1.2, knock: 0.6, long: false, burst: [1, 2], gap: [0.5, 1.0], emag: 9,  lvl: 1, price: 100, pref: 13 },
  smg:     { id: 2, name: 'SMG',     slot: 2, dmg: 17, pellets: 1, mag: 28, reserve: 140, rate: 0.07, auto: true,  spread: 0.013, bloom: 0.004, pen: 1, hole: 0.026, recoil: 0.009, reload: 1.6, knock: 0.35, long: false, burst: [4, 7], gap: [0.7, 1.2], emag: 24, lvl: 3, price: 220, pref: 11 },
  shotgun: { id: 3, name: 'Shotgun', slot: 3, dmg: 13, pellets: 9, mag: 6,  reserve: 30,  rate: 0.9,  auto: false, spread: 0.05,  bloom: 0,     pen: 1, hole: 0.024, recoil: 0.06,  reload: 2.2, knock: 0.9, long: true,  burst: [1, 1], gap: [1.3, 1.9], emag: 5,  lvl: 6, price: 250, pref: 8 },
  ak47:    { id: 4, name: 'AK-47',   slot: 4, dmg: 24, pellets: 1, mag: 30, reserve: 120, rate: 0.1,  auto: true,  spread: 0.006, bloom: 0.005, pen: 2, pierce: true, hole: 0.03,  recoil: 0.013, reload: 1.9, knock: 0.5, long: true,  burst: [3, 5], gap: [0.8, 1.4], emag: 24, lvl: 10, price: 400, pref: 19 },
  revolver:{ id: 5, name: 'Revolver', slot: 1, dmg: 54, pellets: 1, mag: 6, reserve: 36, rate: 0.36, auto: false, spread: 0.003, bloom: 0.012, pen: 2, hole: 0.036, recoil: 0.04, reload: 2.2, knock: 1.0, long: false, emag: 6, lvl: 4, price: 190, about: 'Six heavy rounds' },
  mpistol: { id: 6, name: 'Machine pistol', slot: 2, dmg: 15, pellets: 1, mag: 20, reserve: 120, rate: 0.055, auto: true, spread: 0.02, bloom: 0.006, pen: 1, hole: 0.026, recoil: 0.011, reload: 1.3, knock: 0.3, long: false, emag: 20, lvl: 5, price: 210, about: 'Very fast fire' },
  sawed:   { id: 7, name: 'Sawed-off', slot: 3, dmg: 14, pellets: 10, mag: 2, reserve: 20, rate: 0.3, auto: false, spread: 0.095, bloom: 0, pen: 1, hole: 0.024, recoil: 0.08, reload: 1.9, knock: 1.1, long: false, emag: 2, lvl: 8, price: 230, about: 'Two shells. One-handed' },
  hunting: { id: 8, name: 'Hunting rifle', slot: 4, dmg: 98, pellets: 1, mag: 5, reserve: 25, rate: 1.35, auto: false, spread: 0.001, bloom: 0, pen: 3, pierce: true, hole: 0.036, recoil: 0.07, reload: 2.4, knock: 1.2, long: true, emag: 5, lvl: 14, price: 580, scope: 14, about: 'Scoped. Slow, high damage' },
  lmg:     { id: 9, name: 'LMG', slot: 4, dmg: 22, pellets: 1, mag: 80, reserve: 160, rate: 0.085, auto: true, spread: 0.014, bloom: 0.004, pen: 2, pierce: true, hole: 0.03, recoil: 0.012, reload: 4.4, knock: 0.6, long: true, emag: 80, lvl: 18, price: 950, slow: 0.82, about: 'Eighty rounds. Slows you down' },
  silenced:{ id: 10, name: 'Silenced pistol', slot: 1, dmg: 27, pellets: 1, mag: 12, reserve: 48, rate: 0.19, auto: false, spread: 0.003, bloom: 0.004, pen: 1, hole: 0.03, recoil: 0.012, reload: 1.3, knock: 0.5, long: false, emag: 12, lvl: 9, price: 280, quiet: true, about: 'Silent' },
  crossbow:{ id: 11, name: 'Crossbow', slot: 3, dmg: 120, pellets: 1, mag: 1, reserve: 10, rate: 0.4, auto: false, spread: 0.002, bloom: 0, pen: 1, hole: 0.03, recoil: 0.02, reload: 1.9, knock: 0.9, long: true, emag: 1, lvl: 12, price: 380, quiet: true, bolt: true, about: 'Silent. Bolts can be picked up again' },
  taser:   { id: 12, name: 'Taser', slot: 1, dmg: 1, pellets: 1, mag: 1, reserve: 8, rate: 0.5, auto: false, spread: 0.002, bloom: 0, pen: 1, hole: 0.01, recoil: 0.01, reload: 1.6, knock: 0, long: false, emag: 1, lvl: 2, price: 120, quiet: true, range: 10, taser: true, about: 'Drops someone alive, up close' },
  bat:     { id: 13, name: 'Baseball bat', slot: 5, dmg: 58, pellets: 1, mag: 1, reserve: 0, rate: 0.6, auto: true, spread: 0, bloom: 0, pen: 1, hole: 0.04, recoil: 0, reload: 1, knock: 1.4, long: false, emag: 1, lvl: 2, price: 60, melee: true, reach: 2, about: 'Knocks people down' },
  knife:   { id: 14, name: 'Knife', slot: 5, dmg: 46, pellets: 1, mag: 1, reserve: 0, rate: 0.42, auto: true, spread: 0, bloom: 0, pen: 1, hole: 0.03, recoil: 0, reload: 1, knock: 0.2, long: false, emag: 1, lvl: 5, price: 80, melee: true, stab: true, reach: 1.8, about: 'Silent, and deadly from behind' },
  crowbar: { id: 15, name: 'Crowbar', slot: 5, dmg: 50, pellets: 1, mag: 1, reserve: 0, rate: 0.65, auto: true, spread: 0, bloom: 0, pen: 1, hole: 0.04, recoil: 0, reload: 1, knock: 1.1, long: false, emag: 1, lvl: 3, price: 70, melee: true, pry: true, reach: 1.9, about: 'Also breaks into safes, loudly' },
  bazooka: { id: 16, name: 'Bazooka', slot: 6, dmg: 0, pellets: 1, mag: 1, reserve: 0, rate: 1, auto: false, spread: 0.004, bloom: 0, pen: 1, hole: 0.04, recoil: 0.09, reload: 2.5, knock: 0, long: true, emag: 1, lvl: 20, price: 1800, rocket: true, slow: 0.88, about: 'One shot. Destroys any car' },
};
// At the front there are fewer guns, and they are older. no: not to be had in this game. made: only what the factory turns out
if (WAR) {
  for (const w in WEAPONS) WEAPONS[w].no = 1; const F = (w, o) => Object.assign(WEAPONS[w], { no: 0, about: '' }, o);
  // v: how fast the bullet leaves, zero: where it crosses the line of sight again, ais: how wide the AI shoots with it
  F('pistol', { name: 'Service pistol', lvl: 1, price: 0, v: 130, zero: 20, spread: 0.0025, ais: 0.004, range: 120 }); F('hunting', { name: 'Bolt-action rifle', lvl: 1, price: 0, dmg: 88, rate: 1.15, scope: 0, reserve: 30, spread: 0.0006, ais: 0.002, v: 330, zero: 60, range: 200, burst: [1, 1], gap: [1.5, 2.6], pref: 32, about: 'Bolt action. High damage' }); F('knife', { name: 'Trench knife', lvl: 1, price: 5 });
  F('smg', { v: 150, zero: 25, spread: 0.006, ais: 0.013, range: 130, lvl: 3, price: 15, name: 'Submachine gun', rate: 0.095, dmg: 20, reload: 1.9, pref: 13 }); F('shotgun', { v: 110, zero: 15, range: 80, name: 'Trench gun', lvl: 4, price: 15 }); F('ak47', { v: 240, zero: 40, spread: 0.003, ais: 0.006, range: 180, name: 'Storm rifle', lvl: 5, price: 35, made: 1, pref: 24, about: 'Automatic. High damage' });
  F('lmg', { v: 290, zero: 40, spread: 0.007, ais: 0.014, range: 190, name: 'Machine gun', lvl: 7, price: 45, made: 1, burst: [7, 13], gap: [0.9, 1.7], pref: 30 }); F('bazooka', { name: 'Rocket tube', lvl: 8, price: 40, made: 1, about: 'One shot. Destroys any vehicle' });
}
// Sword and Bow: these two and nothing else, and everybody has both. How they are used is in blade.js
if (BLADE) {
  for (const w in WEAPONS) WEAPONS[w].no = 1; const base = { pellets: 1, mag: 1, reserve: 0, rate: 0.6, auto: true, spread: 0, bloom: 0, pen: 1, recoil: 0, reload: 1, emag: 1, lvl: 1, price: 0, no: 0, about: '' };
  WEAPONS.sword = { ...base, id: 17, name: 'Bastard sword', dmg: 64, hole: 0.05, knock: 0.6, long: false, melee: true, blade: true, reach: 2.35, pref: 1.9 };
  WEAPONS.bow = { ...base, id: 18, name: 'Longbow', dmg: 70, hole: 0.03, knock: 0.5, long: true, bow: true, quiet: true, pref: 30 };
}
// everybody has room for one two-handed weapon (slot 1) and one sidearm (slot 2). ammo: what it is loaded from, out of the pockets
export const dropAt = (W, d) => (W.v ? 4.9 * d * (d - W.zero) / (W.v * W.v) : 0); // how far below the line of sight a bullet is, this far out
export const SIDES = ['pistol', 'revolver', 'silenced', 'taser', 'mpistol', 'sawed', 'knife'], LONGS = Object.keys(WEAPONS).filter((w) => !SIDES.includes(w));
for (const w in WEAPONS) Object.assign(WEAPONS[w], { side: SIDES.includes(w), slot: SIDES.includes(w) ? 2 : 1, ammo: { pistol: 'a9', silenced: 'a9', smg: 'a9', mpistol: 'a9', revolver: 'amag', shotgun: 'ashell', sawed: 'ashell', ak47: 'arifle', hunting: 'arifle', lmg: 'arifle', crossbow: 'abolt', taser: 'adart' }[w] });
if (BLADE) WEAPONS.bow.slot = 2; // 1 for the sword and 2 for the bow
// what hangs on somebody and what fills their arms, in one byte
export const stowCode = (owned, hand, crate) => { let c = crate ? 128 : 0; for (const w in owned) if (w !== hand) c |= WEAPONS[w].side ? (SIDES.indexOf(w) + 1) << 4 : LONGS.indexOf(w) + 1; return c; };
export const stowRead = (c) => ({ long: LONGS[(c & 15) - 1] || null, side: SIDES[(c >> 4 & 7) - 1] || null, crate: c > 127 });
export const WEAPON_BY_ID = [null, ...Object.keys(WEAPONS)];
export const PRICE = WAR ? { vest: 25, bandage: 2, patch: 5, helm: 5 } : { vest: 300, bandage: 25, patch: 60 };
// bought once with your own money and yours until the war ends
export const UPGRADES = {
  shoes:  { name: 'Running shoes', about: 'Move 8% faster', price: 350 },
  mags:   { name: 'Extended mags', about: 'Half as many rounds again', price: 450 },
  hands:  { name: 'Quick hands', about: 'Reload a third faster', price: 400 },
  grip:   { name: 'Steady grip', about: 'A third less spread and kick', price: 500 },
  medic:  { name: 'Medic kit', about: 'Bandage and patch up twice as fast', price: 300 },
};
export const magOf = (w, up) => Math.round(WEAPONS[w].mag * (up?.mags && WEAPONS[w].mag > 2 ? 1.5 : 1));

export const FAC = {
  A: { name: 'CINDERS', one: 'Cinder',      color: 0xe8402f, css: '#ff6a55', spread: 0.058 },
  B: { name: 'MAMBAS', one: 'Mamba',    color: 0x2fc66a, css: '#5fe08e', spread: 0.058 },
  P: { name: 'FIRST RESPONDERS', one: 'First Responder',  color: 0x4d8dff, css: '#86b4ff', spread: 0.042 },
  C: { name: 'CIVILIANS', one: 'Civilian', color: 0xf2f2f2, css: '#e6e6e6', spread: 0.1 },
};
if (WAR) { Object.assign(FAC.A, { name: 'KOMMANDANT', one: 'Kommandant\'s soldier', color: 0xc22f2f, css: '#d98a7e', spread: 0.012 }); Object.assign(FAC.B, { name: 'BLOODHOUNDS', one: 'Bloodhound', color: 0x7f9a3c, css: '#b7c17c', spread: 0.012 }); }
if (SANDBOX) { Object.assign(FAC.A, { name: 'THE PARTY', one: 'Party member', color: 0x4d8dff, css: '#86b4ff' }); Object.assign(FAC.B, { name: 'STRANGERS', one: 'Stranger', color: 0xc9a227, css: '#e6c75a' }); } /* the Base: the players, and whoever is not with them */
if (BLADE) { Object.assign(FAC.A, { name: 'RAVENS', one: 'Raven', color: 0x3d4f7a, css: '#93a6d8', spread: 0.02 }); Object.assign(FAC.B, { name: 'STAGS', one: 'Stag', color: 0x9a4a2a, css: '#dba07e', spread: 0.02 }); }
export const rivalOf = (f) => (f === 'A' ? 'B' : f === 'B' ? 'A' : null);

// ---- rank: kept between wars. It is for show: no stronger guns, no bigger crew -----
export const RANK_XP = [0, 300, 900, 2000, 4000, 7500, 13000];
export const RANKS = {
  gang: ['Corner Kid', 'Runner', 'Soldier', 'Enforcer', 'Lieutenant', 'Underboss', 'Boss'],
  P: ['Cadet', 'Patrolman', 'Detective', 'Sergeant', 'Lieutenant', 'Captain', 'Commissioner'],
};
if (WAR && !SANDBOX) Object.assign(RANKS, { A: ['Boot Polisher', 'Goose Stepper', 'Shouter', 'Senior Shouter', 'Medal Collector', 'Mustache Inspector', 'Supreme Overdoer'], B: ['Pup', 'Potato Peeler', 'Corporal', 'Sarge', 'Lieutenant', 'The Old Man', 'Brass Hat'] });
if (BLADE) { const R = ['Levy', 'Footman', 'Man-at-arms', 'Sergeant', 'Knight', 'Captain', 'Marshal']; Object.assign(RANKS, { A: R, B: R }); }
export const rankOf = (xp) => { let r = 0; for (let i = 0; i < RANK_XP.length; i++) if (xp >= RANK_XP[i]) r = i; return r; };
export const rankName = (fac, r) => (RANKS[fac] || RANKS.gang)[r];
// one AI recruit at a time. Gang members pay for theirs; an officer's partner is on the city.
export const SQUAD_MAX = 1, RECRUIT_COST = WAR ? { A: 15, B: 15, P: 0 } : { A: 100, B: 100, P: 0 };

// ---- anatomy ---------------------------------------------------------------
// size: width, height, depth of the part; at: where the middle of that box is from the part's own middle. Hits are tested against these boxes
// on the server; the client dresses each one in its own shaped mesh.
export const PARTS = {
  pelvis:  { size: [0.32, 0.18, 0.225],  at: [0, 0.01, 0.024],  hp: 200, label: 'pelvis' },
  abdomen: { size: [0.32, 0.21, 0.23],  at: [0, 0.013, 0.027], hp: 200, label: 'abdomen' },
  chest:   { size: [0.35, 0.33, 0.24],  at: [0, 0.028, 0.017], hp: 260, label: 'chest' },
  neck:    { size: [0.115, 0.1, 0.105],  at: [0, 0.052, 0.03],  hp: 55,  label: 'neck' },
  head:    { size: [0.155, 0.18, 0.2], at: [0, 0.014, 0.058], hp: 85,  label: 'skull' },
  jaw:     { size: [0.11, 0.07, 0.11], at: [0, 0.02, 0.08],   hp: 26,  label: 'jaw' },
  armLU: { size: [0.105, 0.31, 0.12],  at: [-0.004, 0.026, 0.002], hp: 90,  label: 'left upper arm',  limb: 'armL', upper: true },
  armLL: { size: [0.08, 0.33, 0.095],  at: [-0.008, -0.016, 0.006], hp: 70, label: 'left forearm',    limb: 'armL' },
  armRU: { size: [0.105, 0.31, 0.12],  at: [0.004, 0.026, 0.002], hp: 90,   label: 'right upper arm', limb: 'armR', upper: true },
  armRL: { size: [0.08, 0.33, 0.095],  at: [0.008, -0.016, 0.006], hp: 70,  label: 'right forearm',   limb: 'armR' },
  legLU: { size: [0.155, 0.45, 0.17],   at: [-0.006, 0, 0.024], hp: 130, label: 'left thigh',  limb: 'legL', upper: true },
  legLL: { size: [0.115, 0.5, 0.135],   at: [0.009, -0.005, -0.008], hp: 100, label: 'left shin',   limb: 'legL' },
  legRU: { size: [0.155, 0.45, 0.17],   at: [0.006, 0, 0.024], hp: 130, label: 'right thigh', limb: 'legR', upper: true },
  legRL: { size: [0.115, 0.5, 0.135],   at: [-0.009, -0.005, -0.008], hp: 100, label: 'right shin',  limb: 'legR' },
};
/* the war is first person and quick: a rifle round through the chest or belly kills, a few from anything lighter do */
if (WAR) for (const [n, hp] of Object.entries({ pelvis: 110, abdomen: 85, chest: 85, neck: 40, head: 60, armLU: 60, armLL: 45, armRU: 60, armRL: 45, legLU: 90, legLL: 70, legRU: 90, legRL: 70 })) PARTS[n].hp = hp;
export const PART_NAMES = Object.keys(PARTS), partIdx = Object.fromEntries(PART_NAMES.map((n, i) => [n, i]));
const col = (n, x, z, r, ys) => ys.map((y) => ({ n, c: [x, y, z], r }));
// organs are spheres in the part's own space (+x = his left, +z = front)
export const ORGANS = {
  head: [{ n: 'brain', c: [0, 0.02, -0.015], r: 0.068 }],
  neck: [{ n: 'carotid', c: [0.035, 0, 0.012], r: 0.02 }, { n: 'carotid', c: [-0.035, 0, 0.012], r: 0.02 }, { n: 'cspine', c: [0, 0, -0.03], r: 0.022 }],
  chest: [{ n: 'heart', c: [0.025, 0, 0.03], r: 0.046 }, { n: 'lungL', c: [0.1, 0.035, 0], r: 0.066 }, { n: 'lungR', c: [-0.1, 0.035, 0], r: 0.066 },
    { n: 'aorta', c: [0, -0.1, -0.04], r: 0.018 }, ...col('spine', 0, -0.085, 0.021, [-0.12, -0.06, 0, 0.06, 0.12])],
  abdomen: [{ n: 'liver', c: [-0.07, 0.035, 0.02], r: 0.048 }, { n: 'aorta', c: [0, 0, -0.035], r: 0.018 }, ...col('spine', 0, -0.07, 0.021, [-0.06, 0, 0.06])],
  pelvis: [{ n: 'iliac', c: [0.07, 0, 0], r: 0.022 }, { n: 'iliac', c: [-0.07, 0, 0], r: 0.022 }],
  legLU: col('femoral', -0.035, 0.02, 0.02, [0.16, 0.06, -0.04, -0.14]), legRU: col('femoral', 0.035, 0.02, 0.02, [0.16, 0.06, -0.04, -0.14]),
  armLU: col('brachial', -0.03, 0, 0.016, [0.08, 0, -0.08]), armRU: col('brachial', 0.03, 0, 0.016, [0.08, 0, -0.08]),
};
for (const n in ORGANS) for (const o of ORGANS[n]) o.c = o.c.map((v, i) => v + PARTS[n].at[i]); // they sit in the middle of the body too
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const angDiff = (a, b) => { const d = a - b; return Math.atan2(Math.sin(d), Math.cos(d)); };
// the beam over a business: whose colour, and whether it pulses. While it is being taken it pulses in the old colour up to half way, then in the new one.
export const beamOf = (owner, prog, by) => { const on = prog > 0 && !!by && by !== owner; return { f: (on && prog >= 50 ? by : owner) || null, pulse: on }; };
