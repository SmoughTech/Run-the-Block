// Total Domination: the numbers and names of the war, for both ends of the wire.
import { WAR } from './mode.js';
export const START_VALOR = 60, VALOR_K = 0.2; // what a soldier starts a war with; how much of a street reward is worth in valor
export const WIN_SHARE_F = 0.8, WIN_HOLD_F = 10 * 60; // hold this much of the ground for this long, or take all of it, to win
export const ARMY = 50; // soldiers the director keeps in the field for a side, fewer as real players join
export const FLAG_R = 15, STORE_R = 11; // how close to a flag counts as standing on the ground, and as standing at its stores
// ---- crates: carried in both arms or in the back of a vehicle. What each is worth once it is set down at a flag
export const CRATES = [null,
  { item: 'supplies', k: 'sup', n: 10, name: 'Supplies' }, { item: 'shells', k: 'shells', n: 6, name: 'Artillery shells' },
  { item: 'crifle', k: 'ak47', n: 3, name: 'Storm rifles' }, { item: 'cmg', k: 'lmg', n: 2, name: 'Machine guns' }, { item: 'ctube', k: 'bazooka', n: 2, name: 'Rocket tubes' },
  { item: 'liquor', k: 'liquor', n: 1, name: 'Case of liquor', turf: true },
  { item: 'flour', k: 'flour', n: 1, name: 'Sack of flour', turf: true, room: true }, { item: 'water', k: 'water', n: 1, name: 'Barrel of water', turf: true, room: true }]; /* room: goods that mean nothing yet, for the Base */ /* turf: carried in the city only, and no flag has stores of it */
export const CRATE_OF = Object.fromEntries(CRATES.map((c, i) => c && ['i:' + c.item, i]).filter(Boolean)), isCrate = (type) => type in CRATE_OF;
export const STORE_K = ['sup', 'shells', 'ak47', 'lmg', 'bazooka'], STORE_MAX = { sup: 100, shells: 36, ak47: 12, lmg: 8, bazooka: 8 };
// ---- the factory: what it can make, how many supplies one crate of it takes and how long
export const MAKES = [{ c: 2, sup: 10, T: 30 }, { c: 3, sup: 20, T: 50 }, { c: 4, sup: 20, T: 60 }, { c: 5, sup: 30, T: 70 }];
export const DUMP_T = 14; // seconds for a dump to fill another crate of supplies
// ---- artillery
// they only fire on the other side's trenches: from in front of its wire to behind its second line of pillboxes
export const FIELD = { u0: 145, u1: 285, v: 385 }, inField = (f, x, z) => { const u = f === 'A' ? x : -x; return u >= FIELD.u0 && u <= FIELD.u1 && Math.abs(z) <= FIELD.v; };
export const GUN = { reload: 9, speed: 95, max: 940, r: 9, power: 1.5, spread: 7 };
// ---- vehicles from headquarters: valor, and the rank it takes
export const WHEELS_ = { jeep: { price: 0, lvl: 1, name: 'Jeep', about: 'Four seats. Fast, no armor' }, lorry: { price: 15, lvl: 2, name: 'Supply truck', about: 'Carries twenty crates' }, track: { price: 60, lvl: 6, name: 'Half-track', about: 'Armored, eight seats. Slow' } };
export const REPAIR_SUP = 10, GEAR_SUP = 1, DEPLOY_SUP = 2;
export const HELM_HP = 90;
export { WAR };
