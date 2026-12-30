// The war itself: income, captures, the AI commanders, and who has won.
import { payWar } from './progress.js';
import { WEAPONS, FAC, CREW_MIN, LOCK_TIME, BAG_EVERY, BAG_CAP, WIN_SHARE, WIN_HOLD, TEAM_GOAL, INTERMISSION, rivalOf, clamp } from '../shared/config.js';
import { collide, roomOf, roomSpot, spot, ROOM } from '../shared/city.js';
import { rand, d2 } from './util.js';
import { fit, fighting } from './actor.js';
import { setOrder } from './ai.js';
import { driveOut, vanOut, fleetTick } from './convoy.js';
import { bankTick } from './heist.js';
import { supplyTick, BOOST } from './supply.js';
export const jit = (t, r) => { const p = { x: t.outX + rand(-r, r), z: t.outZ + rand(-r, r) }; collide(p, 0.6); return p; };
export const own = (g, f) => g.biz.reduce((c, t) => c + (t.owner === f ? 1 : 0), 0);
export const needToWin = (g) => Math.ceil(g.biz.length * WIN_SHARE);
// a gang can only take what touches ground it already holds
export const reach = (g, t, f) => t.near.some((i) => g.tiles[i].owner === f);
export function setOwner(g, t, f) { t.owner = f; t.prog = 0; t.progFac = null; }

function bagUp(g, t) {
  const p = g.pickups.find((k) => k.tile === t.i), v = Math.round(t.safe); if (v < 1) return; t.safe = 0;
  if (p) { p.v = Math.min(t.income * BAG_CAP, p.v + v); g.all(['pv', p.id, p.v]); } else { const s = spot(t, ...ROOM.DROP); g.addPickup('cash', s.x, s.z, v, t.i); }
}
export function tileTick(g) { // twice a second
  fleetTick(g, 0.5);
  for (const t of g.biz) { t.present = { A: 0, B: 0, P: 0, C: 0 }; t.men = { A: [], B: [], P: [], C: [] }; t.heat = Math.max(0, t.heat - 0.35); }
  for (const n of g.actors) { if (n.fac === 'C' || !fit(n) || n.y > 3) continue; /* the ground floor is what counts */ const rm = roomOf(n.x, n.z), t = rm && g.tiles[rm.i]; if (t && t.kind !== 'hq') { /* you have to be inside */ t.present[n.fac]++; if (n.human) t.men[n.fac].push(n.human); } }
  for (const t of g.biz) {
    if (t.bank) { bankTick(g, t); continue; } supplyTick(g, t);
    if (t.lockT > 0) { t.lockT -= 0.5; t.contested = false; continue; }
    const c = t.present; if (t.owner) { // the takings pile up in the safe, and every so often someone bags them
      t.safe = Math.min(t.income * BAG_CAP, t.safe + t.income * 0.5 * (t.boostT > 0 ? BOOST : 1)); t.bagT -= 0.5; if (t.bagT <= 0) { t.bagT = BAG_EVERY; bagUp(g, t); }
    }
    // an officer who stands in there with none of its gang left shuts it down: it belongs to nobody, and stays closed for a while
    if (t.men.P.length && !c.A && !c.B && (t.owner || t.prog > 0)) {
      t.contested = false; if (t.progFac !== 'P') { if (!t.owner || t.prog <= 6) { t.progFac = 'P'; t.prog = 0; if (t.owner) g.team(t.owner, ['fd', `Police are shutting down the ${t.name}`, 'gone']); } else { t.prog -= 6; continue; } }
      t.prog += Math.min(8, 4 + 1.5 * (c.P - 1)); if (t.prog >= 100) { const was = t.owner; setOwner(g, t, null); t.lockT = LOCK_TIME; t.heat = 0; t.called = false; g.all(['fd', `Police have shut down the ${t.name}${was ? `. The ${FAC[was].name} have lost it` : ''}`, 'P']); for (const h of t.men.P) { g.award(h, 80, h.fx.has('double2') ? 200 : 100, 'Business shut down', true, false, h.squad.length ? ['boss'] : null); h.stats.caps++; } g.saveSoon(); } continue;
    }
    const f = c.P > 0 ? null : (c.A > 0 && c.B === 0) ? 'A' : (c.B > 0 && c.A === 0) ? 'B' : null; t.contested = (c.A > 0 && c.B > 0) || (!!t.owner && c[rivalOf(t.owner)] > 0);
    if (f && f !== t.owner && reach(g, t, f)) {
      if (t.progFac !== f) { t.progFac = f; t.prog = 0; } t.prog += Math.min(6, 2 + 0.8 * (c[f] - 1));
      if (t.prog >= 100) { const was = t.owner; setOwner(g, t, f); t.bagT = 20; g.gang[f].taken++; g.all(['fd', `${FAC[f].name} took the ${t.name}${was ? ' from the ' + FAC[was].name : ''}`, f]); for (const h of t.men[f]) { g.award(h, 80, h.fx.has('double2') ? 200 : 100, 'Business taken', true, false, h.squad.length ? ['boss'] : null); h.stats.caps++; } g.saveSoon(); }
    } else if (!f || t.progFac !== f) t.prog = Math.max(0, t.prog - 2);
  }
  checkWin(g);
}
function checkWin(g) {
  const W = g.war; if (W.over > 0) { W.over -= 0.5; if (W.over <= 0) g.newWar(); return; }
  return; /* nobody wins the city any more: it goes on, and what follows is the old race for it */
  const rich = ['A', 'B'].filter((q) => g.gang[q].money >= TEAM_GOAL).sort((a, b) => g.gang[b].money - g.gang[a].money)[0]; if (rich) { won(g, rich, 'cash'); return; }
  const need = needToWin(g), f = own(g, 'A') >= need ? 'A' : own(g, 'B') >= need ? 'B' : null;
  if (f !== W.leader) { if (f) g.all(['fd', `${FAC[f].name} control the city. Break them within ${Math.round(WIN_HOLD / 60)} minutes or they win the war`, f]); else if (W.leader) g.all(['fd', `${FAC[W.leader].name} have lost their grip on the city`, 'dead']); W.leader = f; W.hold = 0; }
  if (f) { W.hold += 0.5; if (W.hold >= WIN_HOLD) won(g, f, 'turf'); }
}
function won(g, f, how) { const W = g.war; W.over = INTERMISSION; W.winner = f; W.how = how; g.all(['win', f, W.no, how]); payWar(g, f); g.saveSoon(); }

export function gangCommander(g, f) {
  const G = g.gang[f], hq = g.hq[f], rival = rivalOf(f), mine = g.actors.filter((n) => n.fac === f && !n.dead && !n.human && !n.guard && !n.jail && !n.cuff), ownN = own(g, f), behind = Math.max(0, own(g, rival) - ownN), WAGE = 1.25;
  const takings = g.biz.reduce((c, t) => c + (t.owner === f && t.lockT <= 0 ? t.income : 0), 0) + 10 + behind * 3; guards(g, hq); for (const t of g.biz) if ((t.kind === 'gun' || t.bank) && t.owner === f) guards(g, t, f); G.money = Math.max(0, G.money - mine.filter(fit).length * WAGE * 2) + 20;
  const dist = (n, t) => Math.hypot(n.x - t.capX, n.z - t.capZ);
  for (const n of mine) { if (n.weapon || n.order.type !== 'hold' || dist(n, hq) > 12) continue; if (n.cap === 'stand' && n.rightOK && n.blood > 50 && !n.w.gut && n.bleed < 0.5) { if (G.money >= 100) { G.money -= 100; n.weapon = 'pistol'; n.mag = 9; n.holdT = rand(6, 12); } } else if (n.order.t > 25) n.gone = true; }
  // never fewer than CREW_MIN; beyond that the AI crew is as big as the takings can pay for, and makes room as real players join
  const humans = [...g.humans.values()].filter((h) => h.fac === f).length, crew = mine.filter(fit).length, max = Math.max(CREW_MIN, Math.min(26 - humans * 0.5, Math.floor(takings / 2.5))), off = crew < CREW_MIN ? WEAPONS.pistol.price : 0, armoury = g.biz.some((t) => t.kind === 'gun' && t.owner === f);
  if (crew < max && g.time - G.lastBuy > 4) { const r = Math.random(); let w = armoury ? (r < 0.3 ? 'ak47' : r < 0.55 ? 'shotgun' : r < 0.75 ? 'smg' : 'pistol') : r < 0.15 ? 'smg' : 'pistol'; if (G.money < WEAPONS[w].price - off) w = 'pistol'; if (G.money >= WEAPONS[w].price - off) { G.money -= WEAPONS[w].price - off; /* one of the minimum brings his own pistol, and a better gun costs the difference */ G.lastBuy = g.time; setOrder(g.spawnAI(f, jit(hq, 5), w), 'patrol', hq); } }
  const free = mine.filter((n) => !n.boss && fit(n) && n.blood > 60 && n.holdT <= 0 && (n.order.type === 'patrol' || n.order.type === 'hold')), nearest = (t, k) => free.sort((a, b) => dist(a, t) - dist(b, t)).splice(0, k);
  for (const t of g.biz) { // someone is standing in one of ours
    if (t.owner !== f || (t.lockT > 0 && !t.bank) || !t.present || !t.present[rival]) continue; const need = Math.min(t.bank ? 8 : 6, t.present[rival] + (t.bank ? 4 : 2)) - mine.filter((n) => n.order.tile === t && n.order.type === 'defend').length;
    if (need > 0) { for (const n of nearest(t, need)) if (dist(n, t) < 420) setOrder(n, 'defend', t); if (!t.warned) { t.warned = true; g.team(f, ['fd', `${FAC[rival].name} are in the ${t.name}`, 'warn']); } }
  }
  vanOut(g, f, free);
  // somebody has to carry the money home
  const runs = mine.filter((n) => n.order.type === 'collect' || n.order.type === 'deliver' || n.order.type === 'stow'); if (runs.length < Math.min(5, 1 + Math.ceil(ownN / 3))) {
    const bags = g.pickups.filter((p) => p.type === 'cash' && p.tile >= 0 && g.time - p.t > 25 && g.tiles[p.tile].owner === f && g.tiles[p.tile].lockT <= 0 && !g.tiles[p.tile].contested && !runs.some((n) => n.order.tile.i === p.tile)).sort((a, b) => b.v - a.v);
    if (bags.length) for (const n of nearest(g.tiles[bags[0].tile], 1)) setOrder(n, 'collect', g.tiles[bags[0].tile]);
  }
  if (mine.filter((n) => n.order.type === 'capture').length < Math.min(6, 2 + Math.floor(ownN / 2) * 2) && g.time - G.last > 6) {
    const front = g.biz.filter((t) => t.owner !== f && !t.bank && t.lockT <= 0 && reach(g, t, f)), w = (t) => d2(t, hq) * 0.35 + Math.hypot(t.x, t.z), open = front.filter((t) => !t.owner).sort((a, b) => w(a) - w(b)), theirs = front.filter((t) => t.owner === rival).sort((a, b) => d2(a, hq) - d2(b, hq));
    const called = front.find((t) => t.i === g.focus[f]); // the players' vote comes first
    const target = called || ((theirs.length && free.length >= 4 && (!open.length || Math.random() < 0.3)) ? theirs[0] : open[0]), size = target ? (target.owner ? Math.min(5, free.length - 1) : 2) : 0;
    if (target && size > 0 && free.length >= size && driveOut(g, f, free, target, size + 2)) G.last = g.time; else if (target && size > 0 && free.length >= size + (ownN > 0 && !called ? 1 : 0)) { for (const n of nearest(target, size)) setOrder(n, 'capture', target); G.last = g.time; }
  }
  for (const n of mine) { const O = n.order; if (O.type === 'collect' && (O.t > 200 || O.tile.owner !== f)) setOrder(n, 'patrol', hq); else if (O.type === 'capture' && O.tile.owner === f && n.arrived && O.t > 8 && !n.tgt) setOrder(n, mine.some((m) => m.order.tile === O.tile && m.order.type === 'defend') ? 'patrol' : 'defend', O.tile); else if (O.type === 'capture' && O.t > 150) setOrder(n, 'patrol', hq); else if (O.type === 'defend' && O.t > 50 && !n.tgt && !O.tile.contested) { O.tile.warned = false; setOrder(n, 'patrol', O.tile); } }
}
// four men who never leave the barricades. They cost nothing and are replaced.
function guards(g, hq, f = hq.fac) {
  const at = (hq.postAt ||= []);
  for (const n of g.actors) if (n.guard && n.fac !== f && hq.posts.includes(n.guard)) n.guard = null; // it changed hands: they go back to the crew
  hq.posts.forEach((p, i) => { const n = g.actors.find((m) => m.guard === p && !m.dead); if (n) { at[i] = g.time; return; } if (g.time - (at[i] ?? -99) < 18) return; at[i] = g.time; const m = g.spawnAI(f, hq.fac ? { x: p.x, z: p.z } : roomSpot(hq, true), i % 2 ? 'smg' : 'ak47'); m.yaw = p.yaw; m.guard = p; m.order = { type: 'guard', tile: hq, t: 0 }; m.dest = { x: p.x, z: p.z }; m.grit = 0.9; });
}
export function policeCommander(g) {
  guards(g, g.hq.P);
  const st = g.hq.P, all = g.actors.filter((n) => n.fac === 'P' && !n.human && !n.guard && !n.emt), force = all.filter((n) => fit(n) && !n.boss), humans = [...g.humans.values()].filter((h) => h.fac === 'P').length, dist = (n, t) => Math.hypot(n.x - t.capX, n.z - t.capZ);
  if (force.length < Math.max(6, 12 - humans) && g.time - g.lastCop > 7) { g.lastCop = g.time; const r = Math.random(); setOrder(g.spawnAI('P', jit(st, 5), r < 0.5 ? 'pistol' : r < 0.7 ? 'smg' : r < 0.88 ? 'shotgun' : 'ak47'), 'patrol', st); }
  for (const t of g.biz.filter((t) => t.heat >= 6 && t.lockT <= 0).sort((a, b) => b.heat - a.heat).slice(0, 3)) {
    const on = force.filter((n) => n.order.tile === t && n.order.type === 'respond').length, free = force.filter((n) => n.order.type === 'patrol' || n.order.type === 'hold').sort((a, b) => dist(a, t) - dist(b, t)); for (let i = 0; i < 5 - on && i < free.length; i++) setOrder(free[i], 'respond', t);
    if (!t.called) { t.called = true; g.team('P', ['fd', `Shots fired at the ${t.name}`, 'warn']); }
  }
  for (const t of g.biz) {
    const on = force.filter((n) => n.order.tile === t && n.order.type === 'respond'), cops = t.present ? t.present.P : 0; if (t.lockT > 0 || (!on.length && !(t.heat > 0 && t.men && t.men.P.length))) { t.calmT = 0; if (t.heat <= 0) t.called = false; continue; }
    const trouble = g.actors.some((n) => n.fac !== 'P' && n.fac !== 'C' && fighting(n) && n.hotT > 0 && dist(n, t) < 22); t.calmT = cops >= 2 && !trouble ? t.calmT + 2 : 0;
    if (t.calmT >= 6) { t.lockT = LOCK_TIME; t.heat = t.prog = t.calmT = 0; t.progFac = null; t.called = false; g.all(['fd', `Police have shut down the ${t.name}`, 'P']); for (const h of t.men.P) g.award(h, 80, 100, 'Business shut down'); on.forEach((n, i) => setOrder(n, i < 2 ? 'secure' : 'patrol', i < 2 ? t : st)); }
    else if (t.heat < 1 && !trouble && on.every((n) => n.order.t > 60)) { t.called = false; on.forEach((n) => setOrder(n, 'patrol', st)); }
  }
  for (const n of force) if (n.order.type === 'secure' && n.order.tile.lockT <= 0) setOrder(n, 'patrol', st);
  for (const n of all) if (!n.dead && !n.weapon && n.order.type === 'hold' && n.order.t > 25) n.gone = true;
}
