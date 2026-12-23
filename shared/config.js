// Every number that shapes the game and is needed on both sides of the wire.
export const VERSION = '0.4.1'; // written by tools/release.js; the server turns away any other version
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

export const BTN = { FWD: 1, BACK: 2, LEFT: 4, RIGHT: 8, SPRINT: 16, AIM: 32, FIRE: 64, CROUCH: 128, USE: 256, BANDAGE: 512, GIVEUP: 1024, JUMP: 2048, COVER: 4096 };
export const CAPS = ['stand', 'hop', 'kneel', 'floored', 'groundfire', 'rising', 'crawl', 'helpless', 'out', 'dead'];
export const capIdx = Object.fromEntries(CAPS.map((c, i) => [c, i]));

export const WEAPONS = {
  pistol:  { id: 1, name: 'Pistol',  slot: 1, dmg: 26, pellets: 1, mag: 12, reserve: 60,  rate: 0.17, auto: false, spread: 0.004, bloom: 0.004, pen: 1, hole: 0.03,  recoil: 0.014, reload: 1.2, knock: 0.6, long: false, burst: [1, 2], gap: [0.5, 1.0], emag: 9,  price: 100, pref: 13 },
  smg:     { id: 2, name: 'SMG',     slot: 2, dmg: 17, pellets: 1, mag: 28, reserve: 140, rate: 0.07, auto: true,  spread: 0.013, bloom: 0.004, pen: 1, hole: 0.026, recoil: 0.009, reload: 1.6, knock: 0.35, long: false, burst: [4, 7], gap: [0.7, 1.2], emag: 24, price: 220, pref: 11 },
  shotgun: { id: 3, name: 'Shotgun', slot: 3, dmg: 13, pellets: 9, mag: 6,  reserve: 30,  rate: 0.9,  auto: false, spread: 0.05,  bloom: 0,     pen: 1, hole: 0.024, recoil: 0.06,  reload: 2.2, knock: 0.9, long: true,  burst: [1, 1], gap: [1.3, 1.9], emag: 5,  price: 250, pref: 8 },
  ak47:    { id: 4, name: 'AK-47',   slot: 4, dmg: 24, pellets: 1, mag: 30, reserve: 120, rate: 0.1,  auto: true,  spread: 0.006, bloom: 0.005, pen: 2, pierce: true, hole: 0.03,  recoil: 0.013, reload: 1.9, knock: 0.5, long: true,  burst: [3, 5], gap: [0.8, 1.4], emag: 24, price: 400, pref: 19 },
};
export const WEAPON_BY_ID = [null, ...Object.keys(WEAPONS)];
export const PRICE = { vest: 300, bandage: 25, ammo: 40, patch: 60 };
// bought once with your own money and yours until the war ends
export const UPGRADES = {
  shoes:  { name: 'Running shoes', about: 'Move 8% faster', price: 350 },
  mags:   { name: 'Extended mags', about: 'Half as many rounds again', price: 450 },
  hands:  { name: 'Quick hands', about: 'Reload a third faster', price: 400 },
  grip:   { name: 'Steady grip', about: 'A third less spread and kick', price: 500 },
  medic:  { name: 'Medic kit', about: 'Bandage and patch up twice as fast', price: 300 },
};
export const magOf = (w, up) => Math.round(WEAPONS[w].mag * (up?.mags ? 1.5 : 1));

export const FAC = {
  A: { name: 'REDS',   one: 'Red',      color: 0xe8402f, css: '#ff6a55', spread: 0.058 },
  B: { name: 'GREENS', one: 'Green',    color: 0x2fc66a, css: '#5fe08e', spread: 0.058 },
  P: { name: 'POLICE', one: 'Officer',  color: 0x4d8dff, css: '#86b4ff', spread: 0.042 },
  C: { name: 'CIVILIANS', one: 'Civilian', color: 0xf2f2f2, css: '#e6e6e6', spread: 0.1 },
};
export const rivalOf = (f) => (f === 'A' ? 'B' : f === 'B' ? 'A' : null);

// ---- rank: kept between wars. It is for show: no stronger guns, no bigger crew -----
export const RANK_XP = [0, 300, 900, 2000, 4000, 7500, 13000];
export const RANKS = {
  gang: ['Corner Kid', 'Runner', 'Soldier', 'Enforcer', 'Lieutenant', 'Underboss', 'Boss'],
  P: ['Cadet', 'Patrolman', 'Detective', 'Sergeant', 'Lieutenant', 'Captain', 'Commissioner'],
};
export const rankOf = (xp) => { let r = 0; for (let i = 0; i < RANK_XP.length; i++) if (xp >= RANK_XP[i]) r = i; return r; };
export const rankName = (fac, r) => (fac === 'P' ? RANKS.P : RANKS.gang)[r];
// one AI recruit at a time. Gang members pay for theirs; an officer's partner is on the city.
export const SQUAD_MAX = 1, RECRUIT_COST = { A: 100, B: 100, P: 0 };

// ---- anatomy ---------------------------------------------------------------
// size: width, height, depth of the part. Hits are tested against these boxes
// on the server; the client dresses each one in its own shaped mesh.
export const PARTS = {
  pelvis:  { size: [0.33, 0.17, 0.2],   hp: 200, label: 'pelvis' },
  abdomen: { size: [0.32, 0.18, 0.19],  hp: 200, label: 'abdomen' },
  chest:   { size: [0.4, 0.32, 0.23],   hp: 260, label: 'chest' },
  neck:    { size: [0.1, 0.07, 0.1],    hp: 55,  label: 'neck' },
  head:    { size: [0.19, 0.19, 0.21],  hp: 85,  label: 'skull' },
  jaw:     { size: [0.15, 0.065, 0.16], hp: 26,  label: 'jaw' },
  armLU: { size: [0.105, 0.3, 0.105], hp: 90,  label: 'left upper arm',  limb: 'armL', upper: true },
  armLL: { size: [0.09, 0.36, 0.09],  hp: 70,  label: 'left forearm',    limb: 'armL' },
  armRU: { size: [0.105, 0.3, 0.105], hp: 90,  label: 'right upper arm', limb: 'armR', upper: true },
  armRL: { size: [0.09, 0.36, 0.09],  hp: 70,  label: 'right forearm',   limb: 'armR' },
  legLU: { size: [0.155, 0.45, 0.155], hp: 130, label: 'left thigh',  limb: 'legL', upper: true },
  legLL: { size: [0.12, 0.45, 0.13],   hp: 100, label: 'left shin',   limb: 'legL' },
  legRU: { size: [0.155, 0.45, 0.155], hp: 130, label: 'right thigh', limb: 'legR', upper: true },
  legRL: { size: [0.12, 0.45, 0.13],   hp: 100, label: 'right shin',  limb: 'legR' },
};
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
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const angDiff = (a, b) => { const d = a - b; return Math.atan2(Math.sin(d), Math.cos(d)); };
// the beam over a business: whose colour, and whether it pulses. While it is being taken it pulses in the old colour up to half way, then in the new one.
export const beamOf = (owner, prog, by) => { const on = prog > 0 && !!by && by !== owner; return { f: (on && prog >= 50 ? by : owner) || null, pulse: on }; };
