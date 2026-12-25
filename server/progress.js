// What a player keeps for good: level, unlocks, outfit, looks, wars won. And what winning or staying to the end of a war pays.
import { CLASSES, SPLIT, LEVELS, cxFor, classOf, isClass, worn, upgrade, xpFor, goodLook, lookOf, winTier, WIN_MIN, WIN_BONUS, STAY_BONUS, TITLES } from '../shared/classes.js';
import { MOVES } from '../shared/fight.js';
import { WAR } from '../shared/mode.js';
import { START_VALOR } from '../shared/frontgame.js';
export const profileMsg = (p, g) => ({ t: 'pf', xp: p.xp, cl: upgrade(p).cl, o: p.o || '', mv: p.mv || [], l: lookOf(p), wins: p.wins || 0, title: titleOf(g, p), n: g.humans.size, no: g.war.no });
export const titleOf = (g, p) => (p.title && p.title.no === g.war.no ? p.title.t : '');
// what counts as a class's own work, by what the award is called
const WORK = { runner: /^(Delivered|Ground|Takings|Business|Dirty money)/, medic: /^(Patched|Gave blood|Got someone|Surgery)/, driver: /^(Repaired|Miles)/, chemist: /^(Made |Supplies|Facility|Sold \$|Disarmed)/, thief: /^(Stole|Sold a |Safe|Picked)/, boss: /^Your crew/ };
export const ownWork = (c, why) => !!WORK[c]?.test(why);
export const dressed = (g, p, fit) => ({ o: fit, l: lookOf(p), w: winTier(p.wins), m: p.mark === g.war.no ? 1 : 0, y: titleOf(g, p) }); // for whoever sees them
// one change to a character. Returns true if something changed
export function change(p, m) {
  upgrade(p); if (m.t === 'cp' && isClass(m.i) && (m.p === 0 || m.p === 1) && classOf(p, m.i).l >= SPLIT && classOf(p, m.i).p !== m.p) { p.cl[m.i].p = m.p; return true; }
  if (m.t === 'wr' && (m.i === '' || isClass(m.i)) && (p.o || '') !== m.i) { p.o = m.i; return true; }
  if (m.t === 'lk' && goodLook(m.l)) { p.l = m.l; return true; } return false;
}
const blank = (p) => { p.xp = 0; p.cl = {}; delete p.u; p.mv = []; p.o = ''; p.wins = 0; delete p.mark; delete p.title; }, show = (g, h) => { h.xpRest = 0; h.dress(); h.known.clear(); h.dirty = true; h.conn.json(profileMsg(h.profile, g)); g.store?.touch(); };
// for trying things out: one character with everything, or back at the start
export const MAX_LEVEL = 129;
export function maxOut(g, h) { const p = h.profile; p.xp = Math.max(p.xp, xpFor(MAX_LEVEL)); upgrade(p); for (const c of CLASSES) p.cl[c] = { x: Math.max(cxFor(LEVELS), classOf(p, c).x), p: Math.max(0, classOf(p, c).p) }; p.mv = Object.keys(MOVES).filter((k) => MOVES[k].price); h.cash = Math.max(h.cash, 9999); show(g, h); }
export function startOver(g, h) { blank(h.profile); h.cash = WAR ? START_VALOR : 200; g.recs.delete(h.key); show(g, h); }
// everyone back to level 1, whether they are on now or not. Names, looks and bans stay
export function wipe(g) {
  const all = new Set([...Object.values(g.store?.profiles || {}), ...[...g.humans.values()].map((h) => h.profile)]); all.forEach(blank); g.recs.clear();
  for (const h of g.humans.values()) show(g, h); g.store?.touch(); return all.size;
}
// ---- one record for each player and war: how long they have been on this side, and what they did for it
const fresh = (f, name) => ({ f, name, t: 0, x: 0, kills: 0, money: 0, aids: 0, road: 0 });
export function rec(g, h) { let r = g.recs.get(h.key); if (!r || r.f !== h.fac) g.recs.set(h.key, (r = fresh(h.fac, h.name))); r.name = h.name; return r; } // changing sides starts it again
export function clockIn(g, s) { for (const h of g.humans.values()) if (h.fac) { const r = rec(g, h), a = h.actor; if (a && !a.dead) { r.t += s; if (a.car && a.seat === 0) { const m = Math.hypot(a.car.vx, a.car.vz) * s; r.road += m; if (h.cls.c === 'driver' && (h.miles = (h.miles || 0) + m * (1 + a.car.seats.filter((q) => q && q !== a && q.fac === a.fac).length * 0.5)) > 500) { h.miles -= 500; g.award(h, 10, 0, 'Miles on the road', false, false, 'driver'); } } } } }
export function payWar(g, f) {
  const next = g.war.no + 1;
  for (const [key, r] of g.recs) {
    const h = g.humans.get(key), p = h ? h.profile : g.store?.profiles[key]; if (!p) continue; const won = r.f === f && r.t >= WIN_MIN, xp = Math.round(r.x * (won ? WIN_BONUS : h && h.fac ? STAY_BONUS : 0));
    if (won) { p.wins = (p.wins || 0) + 1; p.mark = next; } if (h && xp > 0) g.award(h, xp, 0, won ? 'War won: half as much XP again' : 'Stayed to the end', false, true); else p.xp += xp;
    if (h && r.f === f && !won) g.feed(h, `Your side won, but the win bonus needs ${WIN_MIN / 60} minutes on it`, 'dead'); if (h) h.dirty = true;
  }
  for (const s of ['A', 'B', 'P']) for (const k in TITLES) { let b = null; for (const [key, r] of g.recs) if (r.f === s && r[k] > 0 && (!b || r[k] > b[1][k])) b = [key, r]; if (!b) continue; const h = g.humans.get(b[0]), p = h ? h.profile : g.store?.profiles[b[0]]; if (p) p.title = { no: next, t: TITLES[k] }; if (h) g.feed(h, `${TITLES[k]}: yours for the next war`, 'good'); }
}
