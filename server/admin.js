// The dev tool: who is on and where, kick, ban, restart. Everything is checked here; the client only asks.
// The password is never in the code: it comes from ADMIN_PASSWORD, or from admin.txt in the data folder.
import { WAR } from '../shared/mode.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, timingSafeEqual } from 'node:crypto';
import { VERSION, WEAPONS } from '../shared/config.js';
import { XP_SPEEDS, levelOf } from '../shared/classes.js';
import { wipe, maxOut, startOver, MAX_LEVEL } from './progress.js';
import { setOrder } from './ai.js';
import { streetPoint } from '../shared/city.js';
import { MODE, MODES } from '../shared/mode.js';
const EXTRA = WAR ? { B: 'Bloodhound', A: 'Kommandant\'s soldier' } : { B: 'Mamba', A: 'Cinder', P: 'police officer' }, CROWD = 260;
const sha = (s) => createHash('sha256').update(s).digest(), TRIES = 5, LOCK = 3600e3;
const home = (ip) => (ip.includes(':') && !ip.startsWith('::ffff:') ? ip.split(':').slice(0, 4).join(':') : ip) || 'local'; // an IPv6 household holds a whole range
export class Admin {
  constructor(game, store, { restart, perf = () => ({}) }) { Object.assign(this, { game, store, restart, perf, bans: store.read('bans.json') || [], wrong: new Map(), n: 0, going: false, now: Date.now }); }
  password() { if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD; try { return readFileSync(join(this.store.dir, 'admin.txt'), 'utf8').trim(); } catch { return ''; } }
  banned(key, ip) { const a = sha(home(ip)).toString('hex'); return this.bans.some((b) => b.key === key || (b.addr && b.addr === a)); }
  login(h, c, p) {
    const say = (why) => c.json({ t: 'ad', in: 0, why }), who = home(c.ip), now = this.now(); if (this.wrong.size > 5000) for (const [k, w] of this.wrong) if (w.until < now) this.wrong.delete(k);
    let w = this.wrong.get(who); if (w && w.until < now) { this.wrong.delete(who); w = null; } if (w && w.n >= TRIES) return say(`Too many wrong passwords. Try again in ${Math.ceil((w.until - now) / 60e3)} min.`);
    const real = this.password(); if (!real) return say('This server has no admin password yet. See "Admin tool" in the README.');
    if (typeof p !== 'string' || !timingSafeEqual(sha(p), sha(real))) { if (!w) this.wrong.set(who, (w = { n: 0 })); w.n++; w.until = now + LOCK; console.log(`Admin: wrong password from ${h.name}`); return say(w.n >= TRIES ? 'Too many wrong passwords. Try again in an hour.' : `Wrong password. ${TRIES - w.n} left.`); }
    this.wrong.delete(who); c.admin = true; console.log(`Admin: ${h.name} signed in`); this.list(h, c);
  }
  list(h, c, note) {
    const g = this.game, P = [...g.humans.values()].map((q) => { q.no ||= ++this.n; const a = q.actor, on = a && !a.dead; return { i: q.no, n: q.name, f: q.fac, r: q.rank, k: q.conn.ping | 0, me: q === h ? 1 : 0, ad: q.conn.admin ? 1 : 0, at: on ? g.tileOf(a).name : '', x: on ? Math.round(a.x) : null, z: on ? Math.round(a.z) : null, c: on && a.car ? 1 : 0 }; });
    c.json({ t: 'ad', in: 1, p: P, b: this.bans.map((b) => ({ i: b.id, n: b.name, d: b.at })), s: { v: VERSION, up: Math.round(process.uptime()), people: g.actors.length, going: this.going ? 1 : 0, xp: g.xpSpeed, mode: MODE, ...this.perf() }, note });
  }
  save() { try { this.store.write('bans.json', this.bans); return true; } catch (e) { console.error('Could not save bans:', e.message); return false; } }
  put(q, why) { q.conn.json({ t: 'no', why }); q.conn.ws.close(); }
  handle(h, c, m) {
    if (m.a === 'in') return this.login(h, c, m.p); if (!c.admin) return c.json({ t: 'ad', in: 0, why: '' }); if (m.a === 'ls') return this.list(h, c);
    if (m.a === 'kick' || m.a === 'ban') {
      const q = [...this.game.humans.values()].find((x) => x.no === m.i); if (!q) return this.list(h, c, 'They have already left.'); if (q === h) return this.list(h, c, 'That is you.');
      if (m.a === 'kick') { this.put(q, 'You were kicked by an admin.'); console.log(`Admin: ${h.name} kicked ${q.name}`); return this.list(h, c, `${q.name} was kicked. They can join again.`); }
      const at = home(q.conn.ip), shared = at === 'local' || [...this.game.humans.values()].some((x) => x.conn.admin && home(x.conn.ip) === at); // never lock an admin out of their own house
      this.bans.push({ id: Math.max(0, ...this.bans.map((b) => b.id)) + 1, key: q.key, addr: shared ? '' : sha(at).toString('hex'), name: q.name, at: this.now() }); const ok = this.save(); this.put(q, 'You are banned from this server.'); console.log(`Admin: ${h.name} banned ${q.name}`); return this.list(h, c, ok ? `${q.name} is banned.` : `${q.name} is banned, but it could not be saved and will be forgotten after a restart.`);
    }
    if (m.a === 'unban') { const b = this.bans.find((x) => x.id === m.i); if (b) { this.bans.splice(this.bans.indexOf(b), 1); this.save(); console.log(`Admin: ${h.name} lifted the ban on ${b.name}`); } return this.list(h, c, b ? `${b.name} can join again.` : ''); }
    if (m.a === 'war') { this.game.all(['fd', 'An admin started a new war', 'gone']); this.game.newWar(); this.game.worldDirty = true; console.log(`Admin: ${h.name} started war ${this.game.war.no}`); return this.list(h, c, `War ${this.game.war.no} has started. Businesses and money are back to the start.`); }
    if (m.a === 'xp') { const v = XP_SPEEDS[m.i]; if (!v) return this.list(h, c); this.game.xpSpeed = this.store.settings.xp = v; let ok = true; try { this.store.write('settings.json', this.store.settings); } catch (e) { ok = false; console.error('Could not save settings:', e.message); } console.log(`Admin: ${h.name} set the experience speed to ${v}`); return this.list(h, c, `Experience speed is now ${v}×.${ok ? '' : ' It could not be saved and goes back after a restart.'}`); }
    if (m.a === 'wipe') { let f; try { f = this.store.backup(); } catch (e) { console.error('Could not back up:', e.message); return this.list(h, c, 'A backup could not be saved first, so nothing was wiped.'); } const n = wipe(this.game); this.store.flush(this.game); this.game.all(['fd', 'An admin reset everyone to level 1', 'gone']); console.log(`Admin: ${h.name} wiped the progress of ${n} characters. Backup: ${f}`); return this.list(h, c, `${n} character${n === 1 ? ' is' : 's are'} back at level 1. The old progress is kept in ${f}.`); }
    if (m.a === 'max') { maxOut(this.game, h); console.log(`Admin: ${h.name} went to level ${MAX_LEVEL}`); return this.list(h, c, `You are level ${levelOf(h.profile.xp)} with everything unlocked and $${Math.floor(h.cash)}.`); }
    if (m.a === 'mine') { startOver(this.game, h); console.log(`Admin: ${h.name} reset their own character`); return this.list(h, c, 'Your character is back at level 1 with $200. Nobody else was changed.'); }
    if (m.a === 'spawn') {
      const g = this.game, f = Object.keys(EXTRA)[m.i], a = h.actor; if (!f) return this.list(h, c); if (!a || a.dead) return this.list(h, c, WAR ? 'You have to be out there: they appear near you.' : 'You have to be in the city: they appear near you.'); if (g.actors.length >= CROWD) return this.list(h, c, 'The city is full. Wait for some of them to go.');
      const far = (p) => { const d = Math.hypot(p.x - a.x, p.z - a.z); return d < 9 ? 99 : d; }, at = Array.from({ length: 40 }, () => streetPoint(a.x, a.z, 9, 18)).sort((p, q) => far(p) - far(q))[0], w = ['pistol', 'smg', 'shotgun', 'ak47'][Math.random() * 4 | 0]; setOrder(g.spawnAI(f, { x: at.x, z: at.z }, w), 'defend', g.tileOf(a)); console.log(`Admin: ${h.name} spawned a ${EXTRA[f]}`); return this.list(h, c, `A ${EXTRA[f]} is ${Math.round(Math.hypot(at.x - a.x, at.z - a.z))} m from you, carrying: ${WEAPONS[w].name}.`);
    }
    if (m.a === 'mode') { const to = Object.keys(MODES)[m.i]; if (!to || this.going) return; if (to === MODE) return this.list(h, c, `${MODES[to]} is already being played.`); const was = this.store.settings.mode; this.store.settings.mode = to; try { this.store.write('settings.json', this.store.settings); } catch (e) { this.store.settings.mode = was; console.error('Could not save settings:', e.message); return this.list(h, c, 'That could not be saved, so nothing was changed.'); } console.log(`Admin: ${h.name} switched the game to ${MODES[to]}`); this.game.all(['fd', `The next game is ${MODES[to]}`, 'gone']); m.a = 'restart'; }
    if (m.a === 'restart') { if (this.going) return; if (!this.restart()) return this.list(h, c, 'The war could not be saved, so the server was not restarted.'); this.going = true; console.log(`Admin: ${h.name} restarted the server`); this.game.all(['fd', 'The server restarts in 5 seconds', 'gone']); this.list(h, c, 'Restarting in 5 seconds.'); }
  }
}
