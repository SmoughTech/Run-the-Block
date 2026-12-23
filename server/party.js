// People working together: parties that split what they bring home, and trades both sides have to agree to.
import { ITEMS, NEAR, PARTY_MAX } from '../shared/items.js';
import { WEAPONS } from '../shared/config.js';
import { put } from './items.js';
import { d2 } from './util.js';
const seen = (id) => ITEMS[id].looks || id, byActor = (g, i) => { const a = g.byId.get(i | 0); return a && a.human && !a.dead ? a.human : null; };
export const mates = (h) => (h.party ? [...h.party].filter((m) => m.fac === h.fac) : [h]);
export function partyMsg(g, P) { for (const h of P) h.conn.json({ t: 'pa', m: [...P].map((m) => [m.name, m.actor?.id || 0, m.actor && !m.actor.dead ? Math.round(m.actor.blood) : 0]) }); }
export function leave(h) { const P = h.party; h.party = null; if (!P) return; P.delete(h); h.conn.json({ t: 'pa', m: [] }); for (const m of P) m.say(`${h.name} left the party`); if (P.size < 2) { for (const m of P) { m.party = null; m.conn.json({ t: 'pa', m: [] }); } } else partyMsg(h.g, P); }
// one thing asked of somebody at a time; it lapses after twenty seconds
function ask(h, to, kind) { const g = h.g; if (g.time < (h.askAt || 0)) return; h.askAt = g.time + 1.5; to.asked = { by: h, kind, until: g.time + 20 }; to.events.push(['ak', kind, h.name]); h.say(kind === 'party' ? `You asked ${to.name} to join your party` : `You asked ${to.name} to trade`); }
export function meet(h, m) {
  const g = h.g, a = h.actor; if (m.k === 'leave') return leave(h); if (!a || a.dead) return;
  if (m.k === 'party' || m.k === 'trade') { const o = byActor(g, m.i); if (!o || o === h || d2(o.actor, a) > NEAR + 1.5) return; if (o.fac !== h.fac) { h.say('Only with people on your side', 'warn'); return; } if (m.k === 'party') { if (h.party?.has(o)) return; if (o.party) { h.say(`${o.name} is already in a party`, 'warn'); return; } if ((h.party?.size || 1) >= PARTY_MAX) { h.say('Your party is full', 'warn'); return; } } else if (o.trade || h.trade) { h.say('They are busy', 'warn'); return; } ask(h, o, m.k); return; }
  const q = h.asked; if (!q || (m.k !== 'yes' && m.k !== 'no')) return; h.asked = null; const o = q.by; if (q.until < g.time || g.humans.get(o.key) !== o || o.fac !== h.fac) return; if (m.k === 'no') { o.say(`${h.name} said no`); return; }
  if (q.kind === 'party') { if (h.party || (o.party?.size || 1) >= PARTY_MAX) return; const P = o.party || (o.party = new Set([o])); P.add(h); h.party = P; for (const p of P) p.say(p === h ? `You are in ${o.name}'s party. Money you bring home is split` : `${h.name} joined the party`, 'good'); partyMsg(g, P); }
  else { if (o.trade || h.trade || !o.actor || o.actor.dead || d2(o.actor, a) > NEAR + 1.5) return; const T = { p: [o, h], give: [[], []], cash: [0, 0], ok: [false, false] }; o.trade = h.trade = T; show(T); }
}
// give: ['i', item, n] or ['g', gun]. A bad batch is shown to the other side as what it looks like
function show(T) { for (const me of [0, 1]) { const you = 1 - me; T.p[me].conn.json({ t: 'tr', who: T.p[you].name, mine: T.give[me], theirs: T.give[you].map(([k, id, n]) => [k, k === 'i' ? seen(id) : id, n]), cash: [T.cash[me], T.cash[you]], ok: [T.ok[me], T.ok[you]] }); } }
export function endTrade(h, why = '') { const T = h.trade; if (!T) return; for (const p of T.p) { p.trade = null; p.conn.json({ t: 'tr', off: 1, why }); } }
const has = (h, k, id) => (k === 'g' ? (h.owned[id] ? 1 : 0) : h.inv.reduce((s, x) => s + (x.i === id ? x.n : 0), 0));
function fits(from, to, give, back) { // would it all go into the other's pockets, and are they allowed it?
  const inv = from.inv.map((s) => ({ ...s })); return { inv, bad: give.map(([k, id]) => (k === 'g' ? (to.level < WEAPONS[id].lvl ? `${to.name} unlocks the ${WEAPONS[id].name} at level ${WEAPONS[id].lvl}` : '') : to.level < ITEMS[id].lvl ? `${to.name} unlocks that at level ${ITEMS[id].lvl}` : '')).find(Boolean) };
}
export function trade(h, m) {
  const T = h.trade; if (!T) return; const me = T.p.indexOf(h), g = h.g; if (m.k === 'x') return endTrade(h, `${h.name} closed the trade`);
  if (m.k === 'put' && (m.w === 'i' ? Object.hasOwn(ITEMS, m.i) : m.w === 'g' && Object.hasOwn(WEAPONS, m.i) && m.i !== 'pistol')) { const L = T.give[me], e = L.find((x) => x[0] === m.w && x[1] === m.i), n = Math.max(0, Math.min(has(h, m.w, m.i), (e ? e[2] : 0) + (m.d < 0 ? -1 : 1))); if (e) e[2] = n; else if (n && L.length < 14) L.push([m.w, m.i, n]); T.give[me] = L.filter((x) => x[2] > 0); T.ok = [false, false]; }
  else if (m.k === 'cash' && Number.isFinite(m.v)) { T.cash[me] = Math.max(0, Math.min(Math.floor(h.cash), Math.floor(m.v))); T.ok = [false, false]; }
  else if (m.k === 'ok') { T.ok[me] = !T.ok[me]; if (T.ok[0] && T.ok[1]) { settle(g, T); return; } } else return; show(T);
}
function settle(g, T) {
  const [a, b] = T.p, stop = (why) => { T.ok = [false, false]; for (const p of T.p) p.say(why, 'warn'); show(T); }; for (const s of [0, 1]) { if (T.cash[s] > T.p[s].cash) return stop('There is not that much money'); for (const [k, id, n] of T.give[s]) if (has(T.p[s], k, id) < n) return stop('Something on the table is gone'); }
  const A = fits(a, b, T.give[0], T.give[1]), B = fits(b, a, T.give[1], T.give[0]); if (A.bad || B.bad) return stop(A.bad || B.bad); const out = (inv, L) => { for (const [k, id, n] of L) if (k === 'i') { let c = n; for (let i = inv.length - 1; i >= 0 && c > 0; i--) if (inv[i].i === id) { const q = Math.min(c, inv[i].n); inv[i].n -= q; c -= q; if (!inv[i].n) inv.splice(i, 1); } } }; out(A.inv, T.give[0]); out(B.inv, T.give[1]);
  for (const [inv, L, p] of [[B.inv, T.give[0], b], [A.inv, T.give[1], a]]) { for (const [k, id, n] of [...L].sort((x, y) => (y[1] === 'pack') - (x[1] === 'pack'))) if (k === 'i' && put(inv, id, n)) return stop(`${p.name} has no room for that`); if (inv.length > (inv.some((s) => s.i === 'pack') ? 14 : 8)) return stop(`${p.name} has no room for that`); }
  a.inv = A.inv; b.inv = B.inv; const guns = [0, 1].map((s) => T.give[s].filter((x) => x[0] === 'g').map(([, id]) => { const o = T.p[s].owned[id]; delete T.p[s].owned[id]; return [id, o]; })); for (const [s, p, q] of [[0, a, b], [1, b, a]]) { p.cash += T.cash[1 - s] - T.cash[s]; for (const [id, o] of guns[s]) { for (const k of Object.keys(q.owned)) if (WEAPONS[k].slot === WEAPONS[id].slot) { g.addPickup(k, q.actor.x, q.actor.z, q.owned[k].mag + 1, -1, q.actor.y); delete q.owned[k]; if (q.actor.weapon === k) q.actor.weapon = null; } q.owned[id] = o; if (p.actor.weapon === id) p.actor.weapon = null; } if (!p.inv.some((x) => x.i === 'shield')) p.actor.riot = false; p.dirty = true; } for (const p of T.p) { if (!p.actor.crate) p.actor.weapon ||= Object.keys(p.owned)[0] || null; p.trade = null; p.conn.json({ t: 'tr', off: 1, done: 1 }); p.say('Trade done', 'good'); }
}
export function partyTick(g) { // twice a second
  const seenP = new Set(); for (const h of g.humans.values()) { if (h.trade && h.trade.p[0] === h) { const [a, b] = h.trade.p; if (!a.actor || !b.actor || a.actor.dead || b.actor.dead || a.actor.car || b.actor.car || d2(a.actor, b.actor) > NEAR + 3) endTrade(h, 'You are too far apart'); } if (h.party && !seenP.has(h.party)) { seenP.add(h.party); partyMsg(g, h.party); } }
}
