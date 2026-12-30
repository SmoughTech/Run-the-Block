// What people carry besides guns. lvl: the level that unlocks it, as with guns. make: what a chemist turns one box of supplies into.
import { cast3D, shift } from './city.js';
import { WAR } from './mode.js';
import { MODELS, FLEET } from './carshape.js';
export const SLOTS = 8, PACK = 14, NEAR = 3.4, PARTY_MAX = 4;
const CRATE_ITEMS = [], I = (name, group, lvl, price, stack, about, more = {}) => ({ name, group, lvl, price, stack, about, ...more });
export const ITEMS = {
  frag:     I('Frag grenade', 'Explosives', 6, 120, 3, 'Goes off after three seconds', { make: 'bombs', thrown: 1, fuse: 3, r: 6.5, power: 1 }),
  molotov:  I('Molotov', 'Explosives', 4, 80, 3, 'Sets the ground on fire where it lands', { make: 'bombs', thrown: 1, breaks: 1 }),
  pipe:     I('Pipe bomb', 'Explosives', 11, 160, 3, 'Bigger than a grenade, with a longer fuse', { make: 'bombs', thrown: 1, fuse: 4.5, r: 8.5, power: 1.4 }),
  sticky:   I('Sticky bomb', 'Explosives', 15, 220, 3, 'Sticks to what it hits, cars too', { make: 'bombs', thrown: 1, sticks: 1, fuse: 3.5, r: 6.5, power: 1.3 }),
  remote:   I('Remote charge', 'Explosives', 13, 250, 2, 'Put it down, then use it again to set it off', { make: 'bombs', laid: 1, r: 8, power: 1.4 }),
  mine:     I('Trip mine', 'Explosives', 9, 180, 2, 'Goes off when an enemy walks past', { make: 'bombs', laid: 1, r: 5, power: 1.1 }),
  carbomb:  I('Car bomb', 'Explosives', 17, 350, 1, 'Use beside a car. Goes off when an enemy starts it', { make: 'bombs' }),
  smoke:    I('Smoke grenade', 'Explosives', 3, 50, 3, 'Nobody can see through it', { thrown: 1, fuse: 1.6 }),
  flash:    I('Flashbang', 'Explosives', 7, 90, 3, 'Blinds anyone looking its way', { thrown: 1, fuse: 1.7 }),
  gas:      I('Tear gas', 'Explosives', 8, 90, 3, 'Slows and blurs everyone without a gas mask', { thrown: 1, fuse: 1.6 }),
  tourniquet: I('Tourniquet', 'Medical', 1, 30, 4, 'Stops bleeding from arms and legs at once', { make: 'craft' }),
  splint:   I('Splint', 'Medical', 2, 40, 3, 'Walk on a broken leg again', { make: 'craft' }),
  blood:    I('Blood bag', 'Medical', 4, 70, 3, 'Half your blood back, or a downed friend\'s', { make: 'craft' }),
  pain:     I('Painkillers', 'Medical', 2, 35, 4, 'Wounds do not slow you for a minute', { make: 'craft' }),
  adrenaline: I('Adrenaline shot', 'Medical', 8, 150, 2, 'Gets a downed friend, or you, back up', { make: 'craft' }),
  surgery:  I('Surgery kit', 'Medical', 10, 260, 1, 'Heals everything, lost limbs too. Gang Doctors only', { fx: 'limbs' }),
  weed:     I('Weed', 'Drugs', 1, 0, 10, 'Steadier aim for a minute, slightly slower', { sell: 45 }),
  amph:     I('Amphetamines', 'Drugs', 1, 0, 10, 'Run faster for 20 seconds, then crash', { sell: 140 }),
  downers:  I('Downers', 'Drugs', 1, 0, 10, 'Take less damage, see less clearly', { sell: 80 }),
  mix:      I('Combat mix', 'Drugs', 1, 0, 5, 'Fast and hard to hurt. It may knock you out', { sell: 190 }),
  bad:      I('Bad batch', 'Drugs', 1, 0, 10, 'Looks like amphetamines to everyone else. Hurts whoever takes it', { make: 'craft', looks: 'amph' }),
  pick:     I('Lockpick', 'Tools', 3, 60, 3, 'Opens a rival\'s safe without a sound'),
  drill:    I('Safe drill', 'Tools', 12, 300, 1, 'Loud and slow, but also robs the gang\'s bank'),
  binos:    I('Binoculars', 'Tools', 2, 80, 1, 'Hold to look far away and mark enemies', { keep: 1 }),
  scanner:  I('Police scanner', 'Tools', 7, 220, 1, 'Carry it to see the police on your map', { keep: 1, worn: 1 }),
  phone:    I('Burner phone', 'Tools', 10, 250, 1, 'Calls two of your gang to where you are'),
  drone:    I('Drone', 'Tools', 14, 280, 1, 'Follows you for 45 seconds and marks enemies'),
  hook:     I('Grappling hook', 'Tools', 11, 180, 2, 'Aim at a roof edge and climb'),
  cuffs:    I('Handcuffs', 'Tools', 3, 40, 3, 'Takes a downed enemy out of the fight alive'),
  disguise: I('Disguise', 'Tools', 13, 240, 1, 'You look like a civilian until you attack'),
  spikes:   I('Spike strip', 'Tools', 5, 110, 2, 'Bursts the tires of any car that crosses it', { laid: 1 }),
  repair:   I('Repair tools', 'Car', 1, 150, 1, 'Use beside a car with the right part. Only for Drivers. Never runs out', { keep: 1 }),
  nitrous:  I('Nitrous', 'Car', 9, 140, 3, 'Use at the wheel for a five second burst'),
  plates:   I('Car armor plates', 'Car', 12, 320, 1, 'Use beside a car: it takes half damage'),
  heavy:    I('Heavy vest', 'Gear', 10, 600, 1, 'Half as strong again as body armor, and heavier'),
  pack:     I('Backpack', 'Gear', 5, 250, 1, 'Carry 14 kinds of thing in place of 8', { keep: 1, worn: 1 }),
  mask:     I('Gas mask', 'Gear', 6, 120, 1, 'Tear gas does nothing to you', { keep: 1, worn: 1 }),
  shield:   I('Riot shield', 'Gear', 16, 500, 1, 'Use to raise or lower. Stops bullets in front, with a one-handed gun', { keep: 1 }),
  supplies: I('Box of supplies', 'Goods', 1, 40, 1, 'Carry it in both hands to a car\'s trunk, then up to a facility'),
  a9:       I('9mm rounds', 'Ammo', 1, 15, 60, 'For pistols, the SMG and the machine pistol', { pack: 30 }),
  amag:     I('Magnum rounds', 'Ammo', 1, 20, 24, 'For the revolver', { pack: 12 }),
  ashell:   I('Shotgun shells', 'Ammo', 1, 25, 24, 'For the shotgun and the sawed-off', { pack: 12 }),
  arifle:   I('Rifle rounds', 'Ammo', 1, 30, 90, 'For the AK-47, the hunting rifle and the LMG', { pack: 30 }),
  abolt:    I('Crossbow bolts', 'Ammo', 1, 20, 10, 'For the crossbow', { pack: 5 }),
  adart:    I('Taser cartridges', 'Ammo', 1, 15, 6, 'For the taser', { pack: 3 }),
  tools:    I('Thieves tools', 'Tools', 1, 120, 1, 'Starts any car without its key, except a police car. Never runs out', { keep: 1 }),
  tire:     I('Spare tire', 'Car', 1, 60, 1, 'Replaces one bad tire. Keep it in the trunk'),
  parts:    I('Engine parts', 'Car', 1, 90, 2, 'Mends the engine. Keep them in the trunk'),
};
for (const [k, name] of [['shells', 'Crate of artillery shells'], ['crifle', 'Crate of storm rifles'], ['cmg', 'Crate of machine guns'], ['ctube', 'Crate of rocket tubes']]) CRATE_ITEMS.push([k, name]);
// a key fits one car, the one in the same place in the list of cars for sale: eight for each gang
export const KEY_COLORS = ['black', 'red', 'green', 'blue', 'white', 'grey', 'purple', 'orange'];
for (let i = 0; i < 16; i++) ITEMS['key' + (i + 1)] = I(`Key to a ${KEY_COLORS[i % 8]} ${MODELS[FLEET[i % 8]].name}`, 'Goods', 1, 0, 1, 'Starts that one car. Whoever holds it can drive it');
for (const [k, name] of CRATE_ITEMS) ITEMS[k] = I(name, 'Goods', 1, 0, 1, 'Carry it in both hands, or in the back of a truck, to a flag of yours');
ITEMS.liquor = I('Case of liquor', 'Goods', 1, 0, 1, 'Carry it in both hands to a bar, a club or a restaurant your gang holds');
ITEMS.flour = I('Sack of flour', 'Goods', 1, 0, 1, 'Carry it in both hands, or in the back of a vehicle'); ITEMS.water = I('Barrel of water', 'Goods', 1, 0, 1, 'Carry it in both hands, or in the back of a vehicle');
Object.keys(ITEMS).forEach((k, i) => { ITEMS[k].n = 100 + i; });
// at the front: what a quartermaster has, at his prices. Everything else stays in the city
if (WAR) {
  for (const k in ITEMS) { ITEMS[k].no = 1; ITEMS[k].price = 0; } const F = (k, lvl, price, o) => Object.assign(ITEMS[k], { no: 0, lvl, price }, o);
  F('frag', 1, 5); F('smoke', 2, 3); F('gas', 5, 6, { name: 'Gas grenade' }); F('sticky', 8, 10, { about: 'Sticks to what it hits, vehicles too' }); F('mine', 6, 8); F('remote', 9, 10, { name: 'Satchel charge' });
  F('tourniquet', 1, 2); F('splint', 1, 2); F('blood', 3, 4); F('pain', 2, 2, { name: 'Morphine' }); F('adrenaline', 5, 8, { name: 'Smelling salts' }); F('surgery', 8, 12, { about: 'Heals everything, lost limbs too. Medics of level 10 only' });
  F('binos', 1, 3); F('phone', 7, 15, { name: 'Field telephone', about: 'Calls two soldiers to where you are' }); F('repair', 1, 5, { group: 'Tools', about: 'Use beside a vehicle. Never runs out' });
  F('heavy', 9, 40, { name: 'Steel breastplate' }); F('pack', 3, 10); F('mask', 4, 5); F('a9', 1, 1, { about: 'For the pistol and the submachine gun' }); F('ashell', 1, 1, { about: 'For the trench gun' }); F('arifle', 1, 1, { about: 'For every rifle, and the machine gun' }); F('supplies', 1, 0);
}
export const ITEM_BY_N = Object.fromEntries(Object.entries(ITEMS).map(([k, v]) => [v.n, k])), BOLT = 98, CASH = 99;
// what can be set up on the second floor of a business with stairs. n: units from each box of supplies, every T seconds
export const LABS = {
  grow:  { name: 'Grow house', cost: 600, lvl: 4, out: 'weed', n: 4, T: 50, cap: 20, about: 'Cheap and steady. Attracts police' },
  press: { name: 'Pill press', cost: 1800, lvl: 8, fx: 'craft', out: 'downers', n: 3, T: 50, cap: 18, about: 'Chemists only. Pays better, but it is loud' },
  amph:  { name: 'Amphetamine lab', cost: 4000, lvl: 12, fx: 'cook', out: 'amph', n: 3, T: 50, cap: 18, about: 'Cooks only. Pays the most, and explodes if it is shot up' },
}, LAB_SUP = 10, DEAL_CUT = 0.4;
export const SPEEDS = { rocket: 48 }, GRAV = 12;
const _d = { x: 0, y: 0, z: 0 };
// one step of anything flying: the server's word goes, and the client draws the same path. Returns what it hit
export function fly(p, dt, skip) {
  if (p.still) return null; if (p.k !== 'rocket') p.vy -= GRAV * dt; const v = Math.hypot(p.vx, p.vy, p.vz); if (v < 0.01) return null; const l = v * dt; _d.x = p.vx / v; _d.y = p.vy / v; _d.z = p.vz / v;
  const h = cast3D(p, _d, l + 0.06, skip), t = Math.min(l, Math.max(0, h.t - 0.05)); p.y += _d.y * t + shift(p.x, p.z, p.x + _d.x * t, p.z + _d.z * t); p.x += _d.x * t; p.z += _d.z * t; let hit = null;
  if (h.t < l + 0.05) { hit = h; const n = [h.nx, h.ny, h.nz], dot = p.vx * n[0] + p.vy * n[1] + p.vz * n[2]; if (dot < 0) { p.vx -= n[0] * dot * 1.4; p.vy -= n[1] * dot * 1.4; p.vz -= n[2] * dot * 1.4; } p.vx *= 0.62; p.vz *= 0.62; }
  if (hit && !hit.ground && hit.ny > 0.7 && Math.abs(p.vy) < 1.3) { p.vy = 0; if (Math.hypot(p.vx, p.vz) < 0.4) p.still = true; } // upstairs, or on top of something
  if (p.y < 0.07) { p.y = 0.07; hit ||= { ground: 1 }; if (p.vy < 0) p.vy *= -0.35; p.vx *= 0.7; p.vz *= 0.7; if (Math.abs(p.vy) < 0.8) { p.vy = 0; if (Math.hypot(p.vx, p.vz) < 0.4) p.still = true; } } return hit;
}
// a gun, an item or a bag in the air. It slides off a car instead of coming to rest on one
export function toss(p, dt, parked) {
  const hit = fly(p, dt); p.on = (hit && (hit.car || (hit.shell && parked[hit.ci]))) || (hit ? null : p.on); const c = p.on;
  if (c && p.y > 0.3 && (p.still || Math.hypot(p.vx, p.vy, p.vz) < 1)) { const dx = p.x - c.x, dz = p.z - c.z, s = Math.sin(c.yaw), k = Math.cos(c.yaw), q = dx * k - dz * s < 0 ? -1 : 1; p.still = false; p.vx = q * k * 2.6; p.vz = -q * s * 2.6; p.vy = 1.6; }
  return hit;
}
export const throwFrom = (x, y, z, yaw, pitch) => { const e = Math.min(1.2, pitch + 0.28), c = Math.cos(e), v = 15.5; return { x, y, z, vx: Math.sin(yaw) * c * v, vy: Math.sin(e) * v, vz: Math.cos(yaw) * c * v }; };
