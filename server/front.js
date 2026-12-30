// Total Domination: the ground, the stores on it, the factories, the guns, and the director each army has.
import { CRATES, CRATE_OF, STORE_K, STORE_MAX, MAKES, DUMP_T, GUN, inField, WHEELS_, REPAIR_SUP, GEAR_SUP, DEPLOY_SUP, HELM_HP, WIN_SHARE_F, WIN_HOLD_F, ARMY, FLAG_R, STORE_R } from '../shared/frontgame.js';
import { WEAPONS, FAC, PRICE, VEST_HP, INTERMISSION, rivalOf, clamp } from '../shared/config.js';
import { ITEMS } from '../shared/items.js';
import { TILES, roomSpot, collide, los2D } from '../shared/city.js';
import { shapeOf, ownLabel, KIND } from '../shared/car.js';
import { rand, d2, r2, pick } from './util.js';
import { fit, fighting, patchUp } from './actor.js';
import { setOrder } from './ai.js';
import { boom, put, count, job } from './items.js';
import { load, roomFor } from './trunk.js';
import { payWar } from './progress.js';
import { send, driving } from './roads.js';
import { SANDBOX, BARE } from '../shared/mode.js';

const F2 = ['A', 'B'], dist = (n, t) => Math.hypot(n.x - t.capX, n.z - t.capZ), blankStore = () => ({ sup: 0, shells: 0, ak47: 0, lmg: 0, bazooka: 0 });
export const held = (g, f) => g.biz.reduce((c, t) => c + (t.owner === f ? 1 : 0), 0), needF = (g) => Math.ceil(g.biz.length * WIN_SHARE_F);
const touches = (g, t, f) => t.near.some((i) => g.tiles[i].owner === f), edgeOf = (g, t) => t.near.some((i) => g.tiles[i].owner !== t.owner);
const add = (g, t, k, n) => { t.store[k] = clamp(t.store[k] + n, 0, STORE_MAX[k]); g.worldDirty = true; };
export const crateRoom = (t, c) => t.store[CRATES[c].k] < STORE_MAX[CRATES[c].k];

// ---- a new war: everybody on his own half, the town belongs to nobody
export function frontReset(g) {
  g.shells = []; g.guns = {}; g.plan = { A: {}, B: {} };
  for (const t of g.tiles) { Object.assign(t, { owner: t.home, prog: 0, progFac: null, lockT: 0, heat: 0, contested: false, present: null, men: null, store: blankStore(), making: null, dumpT: rand(3, DUMP_T) }); if (t.home) t.store.sup = t.type === 'hq' ? 60 : t.type === 'factory' ? 50 : t.type === 'dump' ? 40 : 20; if (t.type === 'guns') t.store.shells = 12; if (t.type === 'hq') Object.assign(t.store, { ak47: 2, lmg: 1, bazooka: 1 }); }
  if (!BARE) for (const f of F2) for (let i = 0; i < 24; i++) recruitTo(g, f);
}
const GUNS_AI = [['hunting', 0.5], ['smg', 0.34], ['shotgun', 0.16]], basic = () => { let r = Math.random(); for (const [w, p] of GUNS_AI) if ((r -= p) < 0) return w; return 'hunting'; };
function recruitTo(g, f, at = g.hq[f]) { const n = g.spawnAI(f, (() => { const p = { x: at.outX + rand(-8, 8), z: at.outZ + rand(-8, 8) }; collide(p, 0.6); return p; })(), basic()); n.helm = HELM_HP; setOrder(n, 'patrol', at); return n; }

// ---- twice a second -------------------------------------------------------------------------------------------------
export function frontTick(g) {
  for (const t of g.tiles) { t.present = { A: 0, B: 0, P: 0 }; t.men = { A: [], B: [], P: [] }; }
  for (const n of g.actors) { if (!fit(n) || n.car) continue; const t = g.tileOf(n); if (dist(n, t) > FLAG_R || !t.present[n.fac] && t.present[n.fac] !== 0) continue; t.present[n.fac]++; if (n.human) t.men[n.fac].push(n.human); }
  for (const t of g.biz) {
    const c = t.present, f = c.A > 0 && !c.B ? 'A' : c.B > 0 && !c.A ? 'B' : null, was = t.contested; t.contested = (c.A > 0 && c.B > 0) || (!!t.owner && c[rivalOf(t.owner)] > 0); if (t.contested !== was) g.worldDirty = true;
    if (f && f !== t.owner && touches(g, t, f)) {
      if (t.progFac !== f) { if (t.prog > 0) { t.prog = Math.max(0, t.prog - 4); continue; } t.progFac = f; if (t.owner) g.team(t.owner, ['fd', `The flag at ${t.name} is coming down`, 'gone']); }
      t.prog += Math.min(5, 1.8 + 0.6 * (c[f] - 1)); if (t.prog >= 100) taken(g, t, f);
    } else if (!f || f === t.owner) t.prog = Math.max(0, t.prog - 2);
  }
  works(g); checkWin(g);
}
// The flag is down and the other one is up. Whatever was in the stores is theirs now
function taken(g, t, f) {
  const was = t.owner; t.owner = f; t.prog = 0; t.progFac = null; t.contested = false; g.all(['fd', `${FAC[f].name} took ${t.name}`, f]); g.worldDirty = true;
  for (const h of t.men[f]) { g.award(h, 80, h.fx.has('double2') ? 200 : 100, 'Ground taken', false, false, h.squad.length ? ['boss'] : null); h.stats.caps++; } if (was) for (const n of g.actors) if (n.fac === was && n.guard && t.posts.includes(n.guard)) n.guard = null; g.saveSoon();
}
// dumps fill crates, factories turn them into something better
function works(g) {
  for (const t of g.tiles) {
    if (!t.owner || t.contested) continue; if (t.type === 'dump' || t.type === 'hq') { t.dumpT -= t.type === 'hq' ? 0.25 : 0.5; if (t.dumpT <= 0) { t.dumpT = DUMP_T; add(g, t, 'sup', CRATES[1].n); } }
    if (t.type !== 'factory') continue; const M = t.making; if (!M) { const want = t.order ?? g.plan[t.owner].make ?? 0; start(g, t, want); continue; }
    M.t += 0.5 * (1 + Math.min(4, g.actors.filter((n) => n.fac === t.owner && !n.dead && n.order?.type === 'work' && n.arrived && n.order.tile === t).length) * 0.25); if (M.t >= MAKES[M.i].T) { const C = CRATES[MAKES[M.i].c]; add(g, t, C.k, C.n); t.making = null; g.worldDirty = true; }
  }
}
function start(g, t, i) { const M = MAKES[i], C = CRATES[M.c]; if (t.store.sup < M.sup || t.store[C.k] + C.n > STORE_MAX[C.k]) return false; add(g, t, 'sup', -M.sup); t.making = { i, t: 0 }; return true; }
function checkWin(g) {
  const W = g.war; if (W.over > 0) { W.over -= 0.5; if (W.over <= 0) g.newWar(); return; } const all = F2.find((f) => held(g, f) === g.biz.length), need = needF(g), f = all || F2.find((q) => held(g, q) >= need) || null; if (all) return won(g, all, 'all');
  if (f !== W.leader) { g.all(['fd', f ? `Most of the ground belongs to ${FAC[f].name}. ${Math.round(WIN_HOLD_F / 60)} minutes to take some back, or it is over` : `${FAC[W.leader].name} lost the lead`, f || 'dead']); W.leader = f; W.hold = 0; } if (f && (W.hold += 0.5) >= WIN_HOLD_F) won(g, f, 'turf');
}
function won(g, f, how) { const W = g.war; W.over = INTERMISSION; W.winner = f; W.how = how; g.all(['win', f, W.no, how]); payWar(g, f); g.saveSoon(); }

// ---- artillery ------------------------------------------------------------------------------------------------------
const pitAt = (g, a) => { const t = g.tileOf(a); if (t.type !== 'guns' || t.owner !== a.fac) return null; let b = null, bd = 4.5; t.pits.forEach((p, i) => { const d = Math.hypot(a.x - p.x, a.z - p.z); if (d < bd) { bd = d; b = { t, i, p }; } }); return b; };
export function shell(g, a, x, z) {
  const P = pitAt(g, a); if (!P) return 'Stand at one of your guns'; const key = P.t.i * 3 + P.i, D = Math.hypot(x - P.p.gx, z - P.p.gz); if (g.time < (g.guns[key] || 0)) return 'It is being loaded'; if (P.t.store.shells < 1) return 'There are no shells here. The factory makes them'; if (!inField(a.fac, x, z)) return 'The guns only fire on the enemy trenches';
  add(g, P.t, 'shells', -1); g.guns[key] = g.time + GUN.reload; const s = GUN.spread * (0.6 + D / GUN.max), q = rand(0, 6.283), r = Math.sqrt(Math.random()) * s, fly = D / GUN.speed + 1; const S = { x: x + Math.sin(q) * r, z: z + Math.cos(q) * r, at: g.time + fly, by: a }; g.shells.push(S);
  g.all(['arty', P.t.i, P.i, r2(S.x), r2(S.z), r2(fly), a.fac]); g.noise(P.p.gx, P.p.gz); return null;
}
export function shellTick(g) { for (let i = g.shells.length - 1; i >= 0; i--) { const s = g.shells[i]; if (g.time < s.at) continue; g.shells.splice(i, 1); boom(g, { x: s.x, y: 0.3, z: s.z }, s.by.gone ? null : s.by, GUN.r, GUN.power, 'Artillery'); } }

// ---- players: stores, stocks and what they pay in ---------------------------------------------------------------------
export const storeAt = (g, a) => { if (!a || a.dead) return null; const t = g.tileOf(a); return t.owner === a.fac && !t.contested && dist(a, t) <= STORE_R || t.type === 'hq' && t.fac === a.fac && (Math.hypot(a.x - t.bay.x, a.z - t.bay.z) < 9 || t.bunker && Math.hypot(a.x - t.bunker[0], a.z - t.bunker[1]) < 9) || t.type === 'factory' && t.owner === a.fac && Math.hypot(a.x - t.hall[0], a.z - t.hall[1]) < 17 ? t : null; };
// the crate in his arms goes into the stores
export function deposit(h) {
  const g = h.g, a = h.actor, t = storeAt(g, a); if (!t || !a.crate) return false; const C = CRATES[a.crate]; if (!crateRoom(t, a.crate)) { h.say(`There is no room here for more ${C.name.toLowerCase()}`, 'warn'); return true; }
  add(g, t, C.k, C.n * (h.fx.has('threebags') ? 2 : h.fx.has('twobags') ? 1.5 : 1)); const from = a.crateFrom; h.setDown(false); if (from !== t.i) g.award(h, 20, 40 * (1 + h.st('cut')), `Delivered ${C.name.toLowerCase()}`); else h.say('Back in the stores'); return true;
}
export function buyFront(h, item) {
  const g = h.g, a = h.actor, t = storeAt(g, a); if (!t || a.car && !item.startsWith('w:')) return; const no = (s) => { h.say(s, 'warn'); }, hq = t.type === 'hq';
  const pay = (v, sup = 0) => { if (h.cash < v) { no(`That takes ${v} valor`); return false; } if (!hq && t.store.sup < sup) { no('There are no supplies left here. Bring a crate'); return false; } h.cash -= v; if (!hq && sup) add(g, t, 'sup', -sup); h.dirty = true; return true; };
  const [k, id] = item.split(':');
  if (k === 'w') {
    if (id === 'unload' || id === 'load') return trucks(h, t, id); if (id === 'fix') return mend(h, t, pay);
    if (id === 'make') { const i = +item.split(':')[2]; if (t.type !== 'factory' || !MAKES[i]) return; t.order = i; g.worldDirty = true; g.team(a.fac, ['fd', `${h.name} has the ${t.name} making ${CRATES[MAKES[i].c].name.toLowerCase()}`, a.fac]); return; }
    if (id === 'take') { const c = +item.split(':')[2], C = CRATES[c]; if (!C) return; if (t.store[C.k] < C.n) return no(`There is not a full crate of ${C.name.toLowerCase()} here`); if (h.lift(c)) { a.crateFrom = t.i; add(g, t, C.k, -C.n); } return; } return;
  }
  if (k === 'v') { const V = Object.hasOwn(WHEELS_, id) && WHEELS_[id]; if (!V || !hq || a.car) return; if (h.level < V.lvl) return no(`${V.name}: from rank ${V.lvl}`); if (h.cash < V.price) return no(`That takes ${V.price} valor`); if (g.time < (h.wheelT || 0)) return no('The motor pool wants a minute between vehicles'); const c = g.cars.deliver(a.fac, id); if (typeof c === 'string') return no(c); c.gang = a.fac; h.cash -= V.price; h.wheelT = g.time + 45; h.dirty = true; const label = ownLabel(h.name, id); g.cars.name(c, label, h.key); h.say(`${label} is in the motor pool`, 'good'); return; }
  if (k === 'i') {
    const I = Object.hasOwn(ITEMS, id) && ITEMS[id]; if (!I || I.no) return; if (id === 'supplies') return buyFront(h, 'w:take:1'); if (h.level < I.lvl) return no(`${I.name}: from rank ${I.lvl}`); if (I.keep && count(h, id)) return; if (!h.fitsIn(id, I.pack || 1)) return no('Your pockets are full'); if (pay(I.price, GEAR_SUP)) put(h.inv, id, I.pack || 1); return;
  }
  const W = Object.hasOwn(WEAPONS, item) ? WEAPONS[item] : null;
  if (W) {
    if (W.no) return; const o = h.owned[item]; if (o && W.ammo) return buyFront(h, 'i:' + W.ammo); if (o) return; if (h.level < W.lvl) return no(`${W.name}: from rank ${W.lvl}`); if (!a.rightOK && !W.side) return no('Get your arm patched up first');
    if (W.made) { if (t.store[item] < 1) return no(`There are none here. The factory makes them, and somebody has to bring them`); if (!pay(W.price)) return; add(g, t, item, -1); } else if (!pay(W.price, GEAR_SUP)) return;
    h.arm(item, { mag: h.mag(item), res: 0 }); if (W.ammo) put(h.inv, W.ammo, ITEMS[W.ammo].pack); return;
  }
  if (item === 'vest') { if (a.vest < VEST_HP && pay(PRICE.vest, GEAR_SUP)) { a.vest = VEST_HP; h.heavy = false; } } else if (item === 'helm') { if ((a.helm || 0) < HELM_HP && pay(PRICE.helm, GEAR_SUP)) a.helm = HELM_HP; }
  else if (item === 'bandage') { if (h.bandages < h.maxBand() && pay(PRICE.bandage, GEAR_SUP)) h.bandages++; } else if (item === 'patch') { if (pay(PRICE.patch, GEAR_SUP * 2)) { patchUp(g, a); a.helm = a.helm || 0; } }
}
const carBy = (g, a, r = 14) => a.car || [...g.cars.live.values()].filter((c) => c.hp > 0 && d2(c, a) < r).sort((p, q) => d2(p, a) - d2(q, a))[0];
function mend(h, t, pay) { const g = h.g, c = carBy(g, h.actor); if (!c) return h.say('Bring the vehicle up to the flag', 'warn'); if (c.blown || Math.abs(c.ro) > 0.6) return h.say('Nothing can save that one', 'warn'); if (Math.hypot(c.vx, c.vz) > 1) return h.say('Stop it first', 'warn'); if (c.hp >= shapeOf(c).hp && !c.ty.some(Boolean) && !c.dents.length) return h.say('There is nothing wrong with it'); if (pay(0, REPAIR_SUP)) { g.cars.mend(c); h.say('Good as new', 'good'); g.award(h, 10, 10, 'Repaired a vehicle'); } }
function trucks(h, t, what) {
  const g = h.g, c = carBy(g, h.actor); if (!c || dist(c, t) > 26) return h.say('Bring the vehicle up to the flag', 'warn'); if (Math.hypot(c.vx, c.vz) > 1) return h.say('Stop it first', 'warn'); const n = what === 'unload' ? unload(g, c, t) : fill(g, c, t, 1);
  if (!n) return h.say(what === 'unload' ? 'There is nothing in it to unload here' : 'There is nothing to load, or no room for it', 'warn'); g.cars.told(c); if (what === 'load') { c.from = t.i; h.say(`${n} crate${n > 1 ? 's' : ''} aboard`, 'good'); } else if (c.from !== t.i) g.award(h, 15 * n, 30 * n * (1 + h.st('cut')), `Delivered ${n} crate${n > 1 ? 's' : ''}`); else h.say('Back in the stores');
}
export function unload(g, c, t) { let n = 0; c.hold = c.hold.filter((q) => { const i = CRATE_OF[q.type]; if (!i || !crateRoom(t, i)) return true; add(g, t, CRATES[i].k, CRATES[i].n); n++; return false; }); return n; }
// as many full crates as there are and as fit, the best first. keep: crates of supplies that stay behind
export function fill(g, c, t, keep = 0, most = 99, only = null) { let n = 0; for (const i of only || [5, 4, 3, 2, 1]) { const C = CRATES[i]; while (n < most && t.store[C.k] >= C.n * (i === 1 ? 1 + keep : 1) && roomFor(c, 'i:' + C.item)) { load(g, c, 'i:' + C.item, 1); add(g, t, C.k, -C.n); n++; } } return n; }
export const canStart = (g, f, t) => (t.type === 'hq' ? t.fac === f : t.owner === f && !t.contested && t.store.sup >= DEPLOY_SUP && !g.actors.some((m) => fit(m) && m.fac === rivalOf(f) && dist(m, t) < 35));
export const startAt = (g, t) => { if (t.type !== 'hq') add(g, t, 'sup', -DEPLOY_SUP); };

// ---- the director: every two seconds it looks at the map and hands out work -------------------------------------------
export function director(g, f) {
  const P = g.plan[f], hq = g.hq[f], foe = rivalOf(f), all = g.actors.filter((n) => n.fac === f && !n.dead && !n.human), humans = [...g.humans.values()].filter((h) => h.fac === f).length, max = Math.max(14, Math.round(ARMY - humans * 0.6));
  if (all.length < max && g.time - (P.last ?? -9) > 1.5) { P.last = g.time; recruitTo(g, f); }
  const mine = all.filter((n) => !n.guard), free = mine.filter((n) => !n.boss && fit(n) && !n.car && !n.ride && !n.crate && n.blood > 55 && n.holdT <= 0 && (n.order.type === 'patrol' || n.order.type === 'hold')), near = (t, k, r = 1e9) => { const L = free.filter((n) => dist(n, t) < r).sort((a, b) => dist(a, t) - dist(b, t)).slice(0, k); for (const n of L) free.splice(free.indexOf(n), 1); return L; }, on = (type, t) => mine.filter((n) => n.order.type === type && (!t || n.order.tile === t)).length;
  const own = g.tiles.filter((t) => t.owner === f), edge = own.filter((t) => edgeOf(g, t));
  // 1. whatever is under attack
  for (const t of edge.filter((q) => q.present && q.present[foe])) { const need = Math.min(9, t.present[foe] + 2) - on('defend', t); if (need > 0) for (const n of near(t, need, 260)) setOrder(n, 'defend', t); if (!(t.warnT > g.time)) { t.warnT = g.time + 45; g.team(f, ['fd', `${FAC[foe].name} are attacking ${t.name}`, 'warn']); } }
  // 2. the pillboxes and trenches along the edge, and headquarters
  posts(g, f, edge, near);
  // 3. what the factory makes: whatever the side is shortest of
  const fac = own.find((t) => t.type === 'factory'), sum = (k) => own.reduce((s, t) => s + t.store[k], 0); P.make = sum('shells') < 12 ? 0 : [['ak47', 1, 1], ['lmg', 2, 1.6], ['bazooka', 3, 1.6]].sort((a, b) => sum(a[0]) * a[2] - sum(b[0]) * b[2])[0][1];
  if (fac && on('work') < 2) for (const n of near(fac, 2 - on('work'))) { setOrder(n, 'work', fac); n.dest = { x: fac.bench.x + rand(-2, 2), z: fac.bench.z }; }
  // 4. the guns
  const G = own.find((t) => t.type === 'guns'); if (G && on('gunner') < 2) for (const n of near(G, 2 - on('gunner'))) { const i = G.pits.findIndex((p) => !mine.some((m) => m.order.type === 'gunner' && m.pit === p)); if (i < 0) continue; setOrder(n, 'gunner', G); n.pit = G.pits[i]; n.dest = { x: n.pit.x, z: n.pit.z }; }
  if (G) barrage(g, f, G, mine);
  // 5. carrying: by the truckload down the road, and by hand over the last stretch
  supply(g, f, own, edge, mine, near, on);
  // 6. the attack: one piece of ground at a time, two when there are men for it, and never by ones and twos
  const front = g.biz.filter((t) => t.owner !== f && touches(g, t, f)), called = front.find((t) => t.i === g.focus[f]); for (const s of ['main', 'second']) {
    let t = P[s]; if (t && (t.owner === f || !touches(g, t, f) || g.time > P[s + 'T'])) t = P[s] = null; if (s === 'main' && called && t !== called) { t = P.main = called; P.mainT = g.time + 200; }
    if (!t) { const L = front.filter((q) => q !== P.main && q !== P.second && q !== P[s + 'No']); if (!L.length) continue; const cost = (q) => (q.owner ? 60 : 0) + (q.present ? q.present[foe] * 22 : 0) + g.actors.filter((n) => n.fac === foe && !n.dead && dist(n, q) < 45).length * 12 + d2({ x: q.capX, z: q.capZ }, { x: hq.capX, z: hq.capZ }) * 0.12 - q.near.filter((i) => g.tiles[i].owner === f).length * 25 + (q.type === 'factory' || q.type === 'guns' ? -40 : 0) + rand(0, 45); P[s + 'No'] = P[s]; t = P[s] = L.sort((a, b) => cost(a) - cost(b))[0]; P[s + 'T'] = g.time + rand(130, 200); }
    const size = s === 'main' ? 11 : 6, have = on('capture', t), group = free.filter((n) => dist(n, t) < 760); if (have < size && group.length >= (have ? 1 : s === 'main' ? 4 : 5)) { const L = near(t, size - have, 760); ride(g, f, L, t); for (const n of L) setOrder(n, 'capture', t); }
  }
  // 7. nobody stands about: whoever has done his job waits at the edge, not at the back
  for (const n of mine) { const O = n.order; if (O.type === 'capture' && O.tile.owner === f && O.t > 5 && !n.tgt) setOrder(n, on('defend', O.tile) < 3 ? 'defend' : 'patrol', O.tile); else if (O.type === 'capture' && O.t > 220) setOrder(n, 'patrol', O.tile.near.map((i) => g.tiles[i]).find((q) => q.owner === f) || hq); else if (O.type === 'defend' && O.t > 40 && !n.tgt && !O.tile.contested) setOrder(n, 'patrol', O.tile); else if ((O.type === 'work' || O.type === 'gunner') && O.tile.owner !== f) setOrder(n, 'patrol', hq); else if (O.type === 'patrol' && O.t > 25 && !n.tgt && !edge.includes(O.tile) && edge.length) setOrder(n, 'patrol', pick(edge)); else if (O.type === 'haul' && O.t > 240) { if (n.crate) g.dropBag(n); setOrder(n, 'patrol', hq); }
    // something better out of the stores he is standing at, and a helmet that still has some use in it
    if (O.type !== 'haul' && !n.boss && fit(n) && !n.tgt) { const t = g.tileOf(n); if (t.owner === f && dist(n, t) < STORE_R + 4 && t.store.sup > 0) { if ((n.helm || 0) < HELM_HP * 0.4) { n.helm = HELM_HP; add(g, t, 'sup', -GEAR_SUP); } if (!WEAPONS[n.weapon]?.made) { const w = t.store.lmg > 1 ? 'lmg' : t.store.ak47 > 1 ? 'ak47' : null; if (w && Math.random() < 0.3) { add(g, t, w, -1); n.weapon = w; n.mag = WEAPONS[w].emag; } } } } }
  for (const n of all) if (!n.dead && !n.weapon && n.order.type === 'hold' && !n.crate) { if (n.rightOK && n.blood > 50) { n.weapon = basic(); n.mag = WEAPONS[n.weapon].emag; } else if (n.order.t > 25) n.gone = true; }
}
// one man to each post. A machine gun goes there first if the stores have one
function posts(g, f, edge, near) {
  for (const t of [...edge, g.hq[f]]) for (const p of t.posts) { if (p.f !== f) { p.f = f; p.t = 0; } const n = g.actors.find((m) => m.guard === p && !m.dead); if (n) { p.t = g.time + 20; continue; } if (g.time < p.t) continue; const m = near(t, 1, 200)[0]; if (!m) continue; m.guard = p; m.order = { type: 'guard', tile: t, t: 0 }; m.dest = { x: p.x, z: p.z }; m.grit = 0.95; if (t.store.lmg > 0 && m.weapon !== 'lmg') { add(g, t, 'lmg', -1); m.weapon = 'lmg'; m.mag = WEAPONS.lmg.emag; } }
  for (const n of g.actors) if (n.guard && n.fac === f && !n.dead && n.order.tile.type !== 'hq' && !edge.includes(n.order.tile)) { n.guard = null; setOrder(n, 'patrol', n.order.tile); } // the line has moved on
}
// the guns fire at whatever the attack is on, or at whoever is attacking, as long as none of their own are near
function barrage(g, f, G, mine) {
  if (G.store.shells < 1) return; const foe = rivalOf(f), crew = mine.filter((n) => n.order.type === 'gunner' && n.arrived && n.pit && fit(n) && !n.tgt); if (!crew.length) return; const P = g.plan[f]; let best = null, bs = 1.5;
  for (const t of g.biz) { const at = t === P.main || t === P.second ? 1.5 : t.owner === f && t.present?.[foe] ? 2.5 : t.owner === foe && edgeOf(g, t) ? 0.4 : 0; if (!at) continue; const E = g.actors.filter((n) => n.fac === foe && !n.dead && dist(n, t) < 45 && inField(f, n.x, n.z)); if (!E.length) continue; const c = pick(E); if (g.actors.some((n) => n.fac === f && !n.dead && d2(n, c) < 24)) continue; const s = at + E.length * 0.4 + rand(0, 0.6); if (s > bs) { bs = s; best = c; } }
  if (best) for (const n of crew) if (Math.random() < 0.5) shell(g, n, best.x + rand(-3, 3), best.z + rand(-3, 3));
}
function supply(g, f, own, edge, mine, near, on) {
  const src = own.filter((t) => t.type === 'dump' || t.type === 'factory' || t.type === 'hq'), G = own.find((t) => t.type === 'guns'), fac = own.find((t) => t.type === 'factory'); if (!src.length) return; const jobs = [];
  if (fac && fac.store.sup < 70) jobs.push([1, src.filter((t) => t !== fac && t.type === 'dump' && t.store.sup >= 20), fac, 3]); if (G && fac && fac.store.shells >= 6 && G.store.shells < 24) jobs.push([2, [fac], G, 4]);
  for (const t of edge) { if (t.store.sup < 30) jobs.push([1, src.filter((q) => q.store.sup >= 20), t, 2 - t.store.sup / 30]); if (fac) for (const [c, k, n] of [[3, 'ak47', 3], [4, 'lmg', 2], [5, 'bazooka', 1]]) if (t.store[k] < n && fac.store[k] >= CRATES[c].n) jobs.push([c, [fac], t, 2.4]); }
  jobs.sort((a, b) => b[3] - a[3]); const trucks = [...g.cars.live.values()].filter((c) => c.gang === f && c.run && c.hp > 0).length; let hands = on('haul');
  for (const [c, from, to] of jobs) {
    if (mine.filter((n) => n.order.type === 'haul' && n.order.to === to && n.order.c === c).length >= (to === fac ? 3 : 1) || [...g.cars.live.values()].some((q) => q.run && q.gang === f && q.run.to === to)) continue; const a = from.sort((p, q) => d2({ x: p.x, z: p.z }, to) - d2({ x: q.x, z: q.z }, to))[0]; if (!a) continue;
    if (trucks < 3 && a.type !== 'hq' && d2({ x: a.x, z: a.z }, to) > 120 && g.time > (g.plan[f].truckT || 0)) { const n = near(g.hq[f], 1, 90)[0], V = n && motor(g, f, 'lorry'); if (V) { g.plan[f].truckT = g.time + 20; V.run = { from: a, to, leg: 0, t: g.time, c }; setOrder(n, 'truck', a); send(g, n, V, a, 0); return; } }
    if (hands >= 6) return; const n = near(a, 1)[0]; if (!n) return; setOrder(n, 'haul', a); n.order.to = to; n.order.c = c; n.dest = roomSpot(a); hands++; return;
  }
}
// one that is standing idle in the motor pool, or a new one
export function motor(g, f, mod) { const hq = g.hq[f], old = [...g.cars.live.values()].find((c) => c.gang === f && c.mod === mod && c.hp > shapeOf(c).hp * 0.5 && !c.ride && !c.run && !c.seats.some(Boolean) && !c.hold.length && !c.owner && d2(c, hq.bay) < 60 && c.ty.every((t) => !t) && Math.abs(c.ro) < 0.3); if (old) return old; if ([...g.cars.live.values()].filter((c) => c.gang === f && c.mod === mod && !c.owner && c.hp > 0).length >= 2) return null; const c = g.cars.deliver(f, mod); if (typeof c === 'string') return null; c.gang = f; return c; }
// four or more going a long way from headquarters go in a half-track, or a jeep
function ride(g, f, L, t) { const hq = g.hq[f], here = L.filter((n) => d2(n, hq.bay) < 80); if (here.length < 3 || Math.hypot(t.capX - hq.capX, t.capZ - hq.capZ) < 190) return; const c = here.length > 4 ? motor(g, f, 'track') || motor(g, f, 'jeep') : motor(g, f, 'jeep'); if (!c) return; here.slice(0, shapeOf(c).SEATS.length).forEach((n, i) => send(g, n, c, t, i)); }
// what somebody does on reaching the place he was sent. Called while he stands there
export function arrive(g, n) {
  const O = n.order; if (O.type === 'haul') {
    if (!n.crate) { const C = CRATES[O.c]; if (O.tile.owner !== n.fac || O.tile.store[C.k] < C.n) { setOrder(n, 'patrol', O.tile); return; } add(g, O.tile, C.k, -C.n); n.crate = O.c; const to = O.to, c = O.c; setOrder(n, 'haul', to); n.order.to = to; n.order.c = c; return; }
    if (O.tile.owner === n.fac) { add(g, O.tile, CRATES[n.crate].k, CRATES[n.crate].n); n.crate = 0; } else g.dropBag(n); setOrder(n, 'patrol', O.tile);
  }
}
export function saveFront(g) { return g.tiles.map((t) => [t.owner || 0, STORE_K.map((k) => Math.floor(t.store[k]))]); }
export function restoreFront(g, L) { if (Array.isArray(L)) L.forEach((q, i) => { const t = g.tiles[i]; if (!t) return; if (t.type !== 'hq' && (q[0] === 'A' || q[0] === 'B')) t.owner = q[0]; STORE_K.forEach((k, j) => { if (Number.isFinite(q[1]?.[j])) t.store[k] = clamp(q[1][j], 0, STORE_MAX[k]); }); }); }
export const storeWire = (g, t) => [...STORE_K.map((k) => Math.floor(t.store[k])), t.making ? t.making.i : -1, t.making ? Math.round(100 * t.making.t / MAKES[t.making.i].T) : 0, t.order ?? -1];
export { WHEELS_, driving, los2D, fighting, job, KIND, TILES };
