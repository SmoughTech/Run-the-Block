// Sockets. Clients send intentions; nothing they say about results is believed.
import { gateBits } from './gates.js';
import { looseDown } from './loose.js';
import { WebSocketServer } from 'ws';
import { VERSION, MAX_PLAYERS, SNAP_EVERY, VIEW_IN, VIEW_OUT, WEAPONS, stowCode } from '../shared/config.js';
import { M_CMD, M_SNAP, ENT_BYTES, SELF_BYTES, CAR_BYTES, readCmd, writeEnt, writeSelf, writeCar } from '../shared/protocol.js';
import { describe, flagsOf, xfOf } from './actor.js';
import { Human } from './player.js';
import { profileMsg, change } from './progress.js';
import { trunkEvent, useTrunk, tossKey, stash } from './trunk.js';
import { stomp } from './drag.js';
import { use, drop, make, wire, scan, count } from './items.js';
import { meet, trade } from './party.js';
import { newMove } from '../shared/move.js';
import { carSpeed, shapeOf } from '../shared/car.js';
import { WAR, SANDBOX, BLADE } from '../shared/mode.js';
import { bladeCode } from '../shared/blade.js';
import { oversee } from './oversee.js';
import { GUN } from '../shared/frontgame.js';
import { shell } from './front.js';
const REST = newMove(), x3 = (a) => !!a.dragger || a.stomp > 0 || a.stomped > 0; // held, stamping or being stamped on
const clean = (s, n) => String(s ?? '').replace(/[\p{C}<>&]/gu, '').replace(/\s+/g, ' ').trim().slice(0, n);

export function attach(server, game, store, admin) {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048, perMessageDeflate: false }), stats = { bytes: 0 };
  const perIp = new Map(); // one address may hold a household's worth of connections, not a flood
  wss.on('connection', (ws, req) => {
    const peer = req.socket.remoteAddress || '', local = /^(::1|127\.|::ffff:127\.)/.test(peer), ip = local ? String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() : peer; // a proxy on this machine says who is behind it
    if (ip) { const n = (perIp.get(ip) || 0) + 1; if (n > 8 || wss.clients.size > MAX_PLAYERS * 3) { ws.close(1013); return; } perIp.set(ip, n); ws.on('close', () => { const k = perIp.get(ip) - 1; k > 0 ? perIp.set(ip, k) : perIp.delete(ip); }); }
    ws.binaryType = 'arraybuffer'; let h = null, acc = null, budget = 60, last = Date.now(), chatAt = 0; const conn = { ws, ip, admin: false, ping: 0, json(m) { if (ws.readyState === 1) { const s = JSON.stringify(m); stats.bytes += s.length; ws.send(s); } } };
    const quit = setTimeout(() => { if (!h && !acc) ws.close(); }, 60000); ws.on('error', () => {});
    ws.on('close', () => { clearTimeout(quit); if (h && game.humans.get(h.key) === h) { game.removeHuman(h); game.all(['fd', `${h.name} left`, 'dead']); } });
    ws.on('message', (data, bin) => {
      if (bin) { if (!h) return; const c = readCmd(new DataView(data)); if (c && c.seq > h.lastSeq && h.cmds.length < 12) { h.lastSeq = c.seq; h.cmds.push(c); } return; }
      const now = Date.now(); budget = Math.min(60, budget + (now - last) * 0.03); last = now; if (--budget < 0) return; // thirty messages a second, with some slack
      let m; try { m = JSON.parse(Buffer.from(data).toString()); } catch { return; } if (!m || typeof m !== 'object') return;
      if (m.t === 'pf' && !h) { // the start page: who you are, before you are in the city
        if (m.v !== VERSION) return conn.json({ t: 'no', why: `This server runs version ${VERSION}. Close the game and open the launcher again to update, or reload the page. If you just did, wait five minutes and try again.` }); if (typeof m.key !== 'string' || m.key.length < 16 || m.key.length > 80) return conn.json({ t: 'no', why: 'Your saved identity is unreadable. Reload the page.' });
        acc = store.profile(m.key); if (admin?.banned(acc.key, ip)) { conn.json({ t: 'no', why: 'You are banned from this server.' }); ws.close(); return; } return conn.json(profileMsg(acc.profile, game));
      }
      if (m.t === 'cp' || m.t === 'wr' || m.t === 'lk') { if (h) h.character(m); else if (acc && change(acc.profile, m)) { store.touch(); conn.json(profileMsg(acc.profile, game)); } return; }
      if (m.t === 'hi') {
        if (h) return; if (m.v !== VERSION) return conn.json({ t: 'no', why: `This server runs version ${VERSION}. Close the game and open the launcher again to update, or reload the page. If you just did, wait five minutes and try again.` });
        if (typeof m.key !== 'string' || m.key.length < 16 || m.key.length > 80) return conn.json({ t: 'no', why: 'Your saved identity is unreadable. Reload the page.' });
        const { key, profile } = store.profile(m.key); if (admin?.banned(key, ip)) { conn.json({ t: 'no', why: 'You are banned from this server.' }); ws.close(); return; } const old = game.humans.get(key); if (old) { game.removeHuman(old); old.conn.json({ t: 'no', why: 'You joined from another window.' }); old.conn.ws.close(); }
        if (game.humans.size >= MAX_PLAYERS) return conn.json({ t: 'no', why: 'The server is full (64 players). Try again in a minute.' });
        let name = clean(m.name, 16) || 'Nobody'; const names = new Set([...game.humans.values()].map((x) => x.name)); if (names.has(name)) { let i = 2; while (names.has(`${name.slice(0, 13)} ${i}`)) i++; name = `${name.slice(0, 13)} ${i}`; }
        h = new Human(game, conn, name, profile, key); h.lastSeq = 0; game.humans.set(key, h); store.touch(); conn.json({ t: 'hi', name, xp: profile.xp, ms: game.ms }); conn.json(game.world()); conn.json(game.roster()); if (!WAR) h.arrive(); else if (SANDBOX) h.join('A'); /* the Base has no sides to pick: everybody is together */ /* nobody picks a side in the city: they come back as what they were, or as a civilian */ h.events.push(...game.pickups.map((p) => game.pickupEvent(p)), game.cars.here(), ['cs', [...game.cars.live.values()].map((c) => [c.i, c.dents, c.blown ? 1 : 0, c.bent])], ...[...game.cars.live.values()].filter((c) => c.open || c.hold.length).map((c) => trunkEvent(game, c)), ...[...game.cars.live.values()].filter((c) => c.label).map((c) => ['vn', c.i, c.label]), ['gt', gateBits()], looseDown(), ...game.things.map(wire)); if (game.humans.size <= 12) game.all(['fd', `${name} joined`, 'dead']); return;
      }
      if (!h) return;
      switch (m.t) {
        case 'side': h.join(m.f); break; case 'enl': h.enlist(m.f); break; case 'duty': h.setDuty(m.d); break; case 'go': h.deploy(m.i | 0); break; case 'rs': h.giveUp(); break; case 'eq': if (m.w === '') h.holster(); else if (Object.hasOwn(WEAPONS, m.w)) h.equip(m.w); break; case 'rl': h.reload(); break; case 'tk': h.take(); break; case 'car': h.car(); break; case 'pl': if (h.actor && !h.actor.dead && (m.k === 1 || m.k === 2)) game.cars.lights(h.actor, m.k); else if (h.actor && !h.actor.dead && m.k === 3) game.cars.engine(h.actor); break;
        case 'buy': if (typeof m.i === 'string') h.buy(m.i); break; case 'gr': h.grab(); break; case 'co': m.o ? game.casino.sit(h) : game.casino.stand(h); break; case 'cb': game.casino.bet(h, m.k, Math.max(-1, Math.min(10000, m.a | 0))); break; case 'cc': game.casino.clearBets(h); break; case 'ca': game.casino.again(h); break; case 'cg': game.casino.roll(h); break; case 'cs': if (h.actor && !h.actor.dead) stomp(game, h.actor); break; case 'rc': h.recruit(m.i | 0); break; case 'pi': conn.json({ t: 'po', c: +m.c || 0 }); conn.ping = Math.min(999, Math.max(0, m.p | 0)); break;
        case 'vote': { const t = game.tiles[m.i | 0]; h.vote = t && t.kind !== 'hq' && h.vote !== t.i ? t.i : -1; h.dirty = true; game.tallyVotes(); break; }
        case 'ar': if (WAR && h.actor && !h.actor.dead && Number.isFinite(m.x) && Number.isFinite(m.z)) { const no = shell(game, h.actor, m.x, m.z); if (no) h.say(no, 'warn'); else { h.actor.hotT = 9; h.events.push(['gn', GUN.reload]); } } break;
        case 'mark': if (h.fac && Number.isFinite(m.x) && Number.isFinite(m.z) && now - (h.markAt || 0) > 800) { h.markAt = now; game.team(h.fac, ['mark', h.name, Math.max(-500, Math.min(500, m.x)), Math.max(-500, Math.min(500, m.z))]); } break;
        case 'us': { const i = m.s | 0; if (h.inv[i] && h.inv[i].i === m.i) use(h, i); break; } case 'dp': { const i = m.s | 0; if (h.inv[i] && h.inv[i].i === m.i) drop(h, i); break; } case 'tn': useTrunk(h, m.n | 0, m.w); break; case 'tp': stash(h, m.k, m.i, m.s | 0); break; case 'ts': tossKey(h, m.k, m.s | 0, m.i, drop); break; case 'mk': if (typeof m.i === 'string') make(h, m.i); break; case 'pt': meet(h, m); break; case 'tr': trade(h, m); break;
        case 'ad': admin?.handle(h, conn, m); break;
        case 'ov': if (SANDBOX && typeof m.a === 'string') oversee(game, h, m); break;
        case 'chat': { const s = clean(m.s, 140); if (!s || now - chatAt < 700) break; chatAt = now; const e = ['ch', h.name, h.fac, s, m.all ? 1 : 0]; if (m.all || !h.fac) game.all(e); else game.team(h.fac, e); break; }
      }
    });
  });
  const buf = new DataView(new ArrayBuffer(16 + SELF_BYTES + ENT_BYTES * 400 + CAR_BYTES * 60)); let snapN = 0, slowN = 0;
  function broadcast() {
    if (game.tickN % SNAP_EVERY) return; snapN++; const ev = game.events; game.events = []; const second = snapN % 15 === 0, maps = {}; let world = null, roster = null;
    if (game.worldDirty) { game.worldDirty = false; world = JSON.stringify(game.world()); } if (second && ++slowN % 2 === 0) roster = JSON.stringify(game.roster());
    const recs = new Map(), rec = (a) => { let r = recs.get(a); if (!r) recs.set(a, (r = { id: a.id, x: a.x, z: a.z, yaw: a.yaw, pitch: a.pitch, speed: a.speed, ph: a.ph, cap: a.cap, wid: a.weapon && !a.crate ? WEAPONS[a.weapon].id : 0, sl: !a.human && a.crate ? 128 : a.human ? stowCode(a.human.owned, a.weapon, a.crate) : 0, flags: flagsOf(a), xf: xfOf(a), reloadK: a.reloadK, y: a.y, md: a.md, ch: a.mt > 0 ? a.mh : a.blind && a.top || a.ch, mk: a.mt > 0 ? a.mk : 0, blind: a.blind, cov: x3(a) ? 3 : a.cov, sd: a.sd, roll: a.roll, air: a.vy !== 0, ca: x3(a) ? a.hd : a.ca, car: a.car ? a.car.i + 1 : 0, seat: a.car ? a.seat : 0, bl: BLADE && !a.dead ? bladeCode(a.bl) : 0 })); return r; };
    for (const h of game.humans.values()) {
      const ws = h.conn.ws; if (ws.readyState !== 1) continue; const send = (d) => { stats.bytes += d.length ?? d.byteLength; ws.send(d); }, me = h.actor, eye = (SANDBOX && h.eyeP) || me || (h.fac && game.hq[h.fac] ? { x: game.hq[h.fac].capX, z: game.hq[h.fac].capZ } : { x: 0, z: 0 });
      if (ws.bufferedAmount > 4e6) { ws.close(); continue; } const slow = ws.bufferedAmount > 200000; // a drowning connection gets no more pictures until it catches up
      const add = [], drop = [], seen = [];
      for (const a of game.actors) { const d = Math.hypot(a.x - eye.x, a.z - eye.z), k = h.known.has(a.id); if (a === me || d < (k ? VIEW_OUT : VIEW_IN)) { if (!k) { h.known.set(a.id, a); add.push(describe(a)); } seen.push(a, d); } else if (k) { h.known.delete(a.id); drop.push(a.id); } }
      for (const [id, a] of h.known) if (game.byId.get(id) !== a) { h.known.delete(id); drop.push(id); }
      const E = h.events; h.events = []; const fresh = new Set(add.map((x) => x.i)); for (const v of ev) if (v.id ? h.known.has(v.id) && !fresh.has(v.id) : Math.hypot(v.x - eye.x, v.z - eye.z) < v.r) E.push(v.e);
      if (add.length || drop.length || E.length) send(JSON.stringify({ t: 'e', a: add, d: drop, e: E })); if (h.dirty) { h.dirty = false; h.conn.json(h.mine()); } if (world) send(world); if (roster) send(roster);
      if (second && h.fac) send(maps[h.fac] ||= JSON.stringify(game.mapFor(h.fac))); if (second && h.fac && h.fac !== 'P' && count(h, 'scanner')) h.conn.json({ t: 'sc', u: scan(game) });
      if (slow) continue; let o = 0, n = 0; buf.setUint8(0, M_SNAP); buf.setUint32(1, game.ms); buf.setUint16(5, me ? me.id : 0); const gun = me && h.owned[me.weapon];
      if (!me) { REST.x = eye.x; REST.z = eye.z; } writeSelf(buf, 7, { ack: h.ack, m: me || REST, drive: me && me.seat === 0 ? me.car : null, car: me && me.car ? me.car.i + 1 : 0, seat: me && me.car ? me.seat : 0, bag: me ? me.bag : 0, carHp: me && me.car ? me.car.hp / shapeOf(me.car).hp : 0, blood: me ? me.blood : 0, bleed: me ? me.bleed : 0, act: Math.min(1, h.act), ammo: gun ? gun.mag : 0, reserve: gun ? h.res(me.weapon) : 0, vest: me ? me.vest : 0, wait: h.wait, slow: me && !me.dead ? h.slow() : 1, stam: me && me.bl ? me.bl.st : 100 });
      o = 7 + SELF_BYTES + 2; for (let i = 0; i < seen.length && n < 400; i += 2) { const a = seen[i], d = seen[i + 1]; if (a.capWas !== a.cap) { a.capWas = a.cap; a.capAt = game.tickN; } if (d > (WAR ? 100 : 70) && a !== me && !fresh.has(a.id) && (a.id + snapN) % 3 && game.tickN - a.capAt > 60) continue; writeEnt(buf, o, rec(a)); o += ENT_BYTES; n++; } // far people update a third as often
      buf.setUint16(7 + SELF_BYTES, n); let cn = 0; const co = o; o += 1; for (const c of game.cars.live.values()) if (Math.hypot(c.x - eye.x, c.z - eye.z) < VIEW_OUT + 20) { writeCar(buf, o, c, carSpeed(c)); o += CAR_BYTES; cn++; } buf.setUint8(co, cn);
      send(new Uint8Array(buf.buffer, 0, o).slice());
    }
  }
  return { broadcast, stats, wss };
}
