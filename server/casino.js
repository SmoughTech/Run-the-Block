// The bubble craps machine in each hideout: who has a seat, what they have staked, and when the dice go. One jackpot runs across both.
import { DT } from '../shared/config.js';
import { machine, SEAT_R } from '../shared/city.js';
import { BETS, JACK_SEED, newTable, room, stuck, settle, advance, total } from '../shared/craps.js';
import { throwDice } from './dice.js';
const HOLD = 5; // seconds the others at the machine get before the dice go
export class Casino {
  constructor(g, pot) { this.g = g; this.pot = Math.max(JACK_SEED, +pot || 0); this.clear(); }
  clear() { this.tables = {}; for (const f of ['A', 'B']) this.tables[f] = { f, at: machine(this.g.hq[f]), T: newTable(), seats: new Map(), go: 0, roll: null, end: null, said: 'Place your bets', no: 0 }; for (const h of this.g.humans.values()) h.seat = null; }
  near(h, t) { const a = h.actor; return !!a && !a.dead && !a.car && Math.hypot(a.x - t.at.x, a.z - t.at.z) < SEAT_R; }
  sit(h) { const t = this.tables[h.fac]; if (!t || !this.near(h, t)) return; let s = t.seats.get(h); if (!s) t.seats.set(h, (s = { bets: {}, last: {}, open: false })); if (!t.roll && ![...t.seats.values()].some((q) => total(q.bets))) { t.T = newTable(); t.said = 'Place your bets'; } s.open = true; h.seat = t; this.tell(t); }
  stand(h) { const t = h.seat; h.seat = null; const s = t && t.seats.get(h); if (!s) return; s.open = false; if (!total(s.bets)) t.seats.delete(h); this.tell(t); } // money already down stays down
  gone(h) { for (const f in this.tables) this.tables[f].seats.delete(h); h.seat = null; }
  bet(h, k, amt) {
    const t = h.seat, s = t && t.seats.get(h); if (!s || !s.open || typeof k !== 'string' || !Object.hasOwn(BETS, k)) return; if (t.roll) return this.no(h, 'The dice are rolling');
    if (amt < 0) { if (stuck(t.T, k)) return this.no(h, 'That bet stays until the dice settle it'); const v = s.bets[k] || 0; if (!v) return; delete s.bets[k]; h.cash += v; this.orphans(h, t, s); }
    else { const r = room(t.T, s.bets, k); if (typeof r === 'string') return this.no(h, r); amt = Math.min(Math.floor(amt) || 0, r, Math.floor(h.cash)); if (amt < 1) return this.no(h, 'You are out of money'); h.cash -= amt; s.bets[k] = (s.bets[k] || 0) + amt; }
    h.dirty = true; this.tell(t);
  }
  // odds cannot outlive the bet they stand behind
  orphans(h, t, s) { const B = s.bets, drop = (k) => { if (B[k]) { h.cash += B[k]; delete B[k]; } }; if (!B.dpass) drop('dpasso'); for (const n of [4, 5, 6, 8, 9, 10]) if (!B['d' + n]) drop('do' + n); }
  clearBets(h) { const t = h.seat, s = t && t.seats.get(h); if (!s || t.roll) return; for (const k of Object.keys(s.bets)) if (!stuck(t.T, k)) { h.cash += s.bets[k]; delete s.bets[k]; } this.orphans(h, t, s); h.dirty = true; this.tell(t); }
  again(h) { const t = h.seat, s = t && t.seats.get(h); if (!s || t.roll) return; for (const k in s.last) { const r = room(t.T, s.bets, k), v = Math.min(s.last[k] - (s.bets[k] || 0), typeof r === 'number' ? r : 0, Math.floor(h.cash)); if (v > 0) { h.cash -= v; s.bets[k] = (s.bets[k] || 0) + v; } } h.dirty = true; this.tell(t); }
  no(h, why) { h.conn.json({ t: 'crn', why }); }
  roll(h) { const t = h.seat, s = t && t.seats.get(h); if (!s || t.roll || t.go > 0) return; if (!total(s.bets)) return this.no(h, 'Put a bet down first'); t.go = [...t.seats].some(([o, q]) => o !== h && q.open) ? HOLD : 0.01; this.tell(t); }
  throwNow(t) {
    t.go = 0; if (![...t.seats.values()].some((s) => total(s.bets))) return this.tell(t); const r = throwDice(t.end); t.roll = r; t.end = r.end; t.left = r.frames.length / 30 + 0.35; t.no++; for (const s of t.seats.values()) if (total(s.bets)) s.last = { ...s.bets };
    this.g.near(t.at, ['dice', t.f, r.frames, r.hits], 40); this.tell(t);
  }
  pay(t) {
    const [a, b] = t.roll.dice, T = t.T, jacks = []; t.roll = null;
    for (const [h, s] of t.seats) { if (!total(s.bets)) { s.out = null; continue; } const o = settle(T, s.bets, a, b); h.cash += o.pay; h.dirty = true; s.out = { won: o.won, fell: o.fell, pay: o.pay, lost: o.lost }; this.pot += o.fell.reduce((x, k) => x + (k === 'jack' ? 3 : 0), 0) + (o.lost ? Math.max(0, o.lost) * 0.05 : 0); if (o.jack) jacks.push([h, s, o.jack]); }
    if (jacks.length) { const share = jacks[0][2], cut = Math.floor(this.pot * share / jacks.length); for (const [h, s] of jacks) { h.cash += cut; s.out.pay += cut; s.out.won.push(['jack', cut]); this.g.all(['fd', `${h.name} hit the craps jackpot for $${cut.toLocaleString('en-US')}`, 'good']); } this.pot = Math.max(JACK_SEED, this.pot - cut * jacks.length); }
    t.said = advance(T, a, b); this.g.saveSoon(); this.g.worldDirty = true; this.tell(t); for (const [h, s] of t.seats) if (!s.open && !total(s.bets)) t.seats.delete(h); for (const s of t.seats.values()) s.out = null;
  }
  tick() {
    for (const f in this.tables) { const t = this.tables[f]; for (const [h, s] of t.seats) if (s.open && !this.near(h, t)) { this.stand(h); h.conn.json({ t: 'crx' }); } if (t.go > 0 && (t.go -= DT) <= 0) this.throwNow(t); else if (t.roll && (t.left -= DT) <= 0) this.pay(t); }
  }
  tell(t) {
    const T = t.T, base = { t: 'cr', f: t.f, pt: T.point, seen: T.seen, made: T.made, pairs: T.pairs, count: T.count, rolls: T.rolls, last: T.last, hist: T.hist, said: t.said, go: t.go > 0.1 ? Math.ceil(t.go) : 0, busy: !!t.roll, pot: Math.floor(this.pot) };
    for (const [h, s] of t.seats) if (s.open) h.conn.json({ ...base, bets: s.bets, cash: h.cash, out: s.out || null, with: [...t.seats].filter(([o]) => o !== h).map(([o, q]) => [o.name, total(q.bets)]) });
  }
}
