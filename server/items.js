// Using what you carry: throwing, laying, healing, dosing, breaking in. And everything that then sits or burns in the street.
import { WAR } from '../shared/mode.js';
import { ITEMS, SLOTS, PACK, NEAR, fly, throwFrom, SPEEDS } from '../shared/items.js';
import { hurl, trunkEvent } from './trunk.js';
import { WEAPONS, FAC, DT, VEST_HP, PART_NAMES, BAG_CUT, clamp } from '../shared/config.js';
import { ROOM, FH, high, storey, spot, roomOf, inside, los2D, cast3D, streetPoint, cars as PARKED, land } from '../shared/city.js';
import { mantleT } from '../shared/move.js';
import { labHit } from './labs.js';
import { shapeOf, FLAT, BENT } from '../shared/car.js';
import { rand, d2, r2 } from './util.js';
import { damagePart, knockdown, launch, kill, fieldAid, patchUp, bandage, fighting } from './actor.js';
import { canHurt, hitPart } from './combat.js';
import { setOrder } from './ai.js';
export const DOWN = new Set(['floored', 'crawl', 'helpless', 'out', 'groundfire', 'kneel']);
// ---- pockets ----
export const count = (h, id) => h.inv.reduce((s, x) => s + (x.i === id ? x.n : 0), 0), room = (inv) => (inv.some((x) => x.i === 'pack') ? PACK : SLOTS);
export function put(inv, id, n) { // fills what is started, then empty pockets. Returns what did not fit
  const st = ITEMS[id].stack; for (const s of inv) if (s.i === id && n > 0) { const k = Math.min(n, st - s.n); if (k > 0) { s.n += k; n -= k; } } if (id === 'pack' && inv.some((x) => x.i === 'pack')) return n;
  while (n > 0 && (inv.length < room(inv) || (id === 'pack' && inv.length < PACK))) { const k = Math.min(n, st); inv.push({ i: id, n: k }); n -= k; } return n;
}
export function takeOut(h, id, n = 1) { if (count(h, id) < n) return false; for (let i = h.inv.length - 1; i >= 0 && n > 0; i--) { const s = h.inv[i]; if (s.i !== id) continue; const k = Math.min(n, s.n); s.n -= k; n -= k; if (!s.n) h.inv.splice(i, 1); } if (id === 'shield' && h.actor) h.actor.riot = false; h.dirty = true; return true; }
export const shown = (h) => h.inv.map((s) => [s.i, s.n]); // its owner knows a bad batch when they carry one; nobody they show it to does
export function dropAll(g, h, at) { for (const s of h.inv) g.addPickup('i:' + s.i, at.x + rand(-1, 1), at.z + rand(-1, 1), s.n, -1, at.y); h.inv = []; h.dirty = true; }
export function drop(h, i) { const g = h.g, a = h.actor, s = h.inv[i]; if (!a || a.dead || a.car || !s) return; if (s.i === 'pack' && h.inv.length > SLOTS + 1) { h.say('Empty some pockets first', 'warn'); return; } const id = s.i, n = s.n; h.inv.splice(i, 1); if (id === 'shield') a.riot = false; hurl(a, 'i:' + id, n, 7); h.dirty = true; }
// ---- explosions ----
export const softer = (a) => (a.human ? (1 - a.human.st('soft')) * a.human.takes() : 1);
export function boom(g, p, by, R, power, name) {
  const at = { x: p.x, z: p.z }, y = p.y || 0.3; g.all(['bx', r2(p.x), r2(y), r2(p.z), R]); g.noise(p.x, p.z); if (by && !by.gone) { by.hotT = 9; by.crimT = 60; }
  for (const a of [...g.actors]) {
    const d = Math.hypot(a.x - p.x, a.z - p.z, (a.y + 0.9 - y) * 0.7); if (a.dead || d > R || a.shield > 0 || (by && a !== by && a.fac === by.fac)) continue; if (d > 1.6 && !los2D(p.x, p.z, a.x, a.z, 1.6, land.on ? 0 : a.y, y + 0.5, a.y + 0.7)) continue; if ((a.y > 3 || y > 3.3) && Math.abs(a.y - y) > 2.4 && inside(a.x, a.z, a.y)) continue; // a floor in between
    const k = (1 - d / R) * power * softer(a) * (a.car ? 0.4 : 1), l = Math.hypot(a.x - p.x, a.z - p.z) || 1, dir = { x: (a.x - p.x) / l, y: 0.3, z: (a.z - p.z) / l }; if (by && a !== by) { g.onHit(by, a); a.hitWith = name; } if (!a.car) { knockdown(a, 1.2 + 1.8 * k, dir); launch(a, dir.x * 10 * k, Math.min(8, 6 * k), dir.z * 10 * k); }
    a.blood = Math.max(1, a.blood - 55 * k); if (a.human) a.human.dirty = true; for (const [part, m] of [['chest', 300], ['legLL', 120], ['legRL', 100], ['armLL', 90], ['head', 100]]) if (!a.dead) damagePart(g, a, part, m * k * k, dir);
  }
  for (const c of PARKED) if (!c.box.off && d2(c, at) < R) g.cars.wake(c.i); for (const c of g.cars.live.values()) { const d = d2(c, at); if (d > R + 1) continue; const k = 1 - d / (R + 1), l = d || 1; c.vx += (c.x - p.x) / l * 6 * k; c.vz += (c.z - p.z) / l * 6 * k; c.rv += rand(-1, 1) * 2 * k; g.cars.hurt(c, 520 * k * power, by); if (d < 3.5) for (let i = 0; i < 4; i++) if (Math.random() < 0.5) g.cars.tire(c, i, FLAT); }
  labHit(g, p, R * 0.6, 400 * power, by);
  for (const t of [...g.things]) if (t.laid && t.arm <= 0 && t.k !== 'spikes' && Math.hypot(t.x - p.x, t.z - p.z) < R * 0.7) { t.arm = 0; t.fuse = Math.min(t.fuse ?? 9, 0.25); }
}
let nid = 0; const near = (a, r, ok) => { let b = null; for (const m of a.human.g.actors) if (m !== a && ok(m)) { const d = d2(m, a); if (d < r) { r = d; b = m; } } return b; };
function add(g, t) { t.id = nid = nid % 60000 + 1; g.things.push(t); g.all(wire(t)); if (g.things.length > 120) end(g, g.things.find((q) => q.laid) || g.things[0]); return t; }
export const wire = (t) => ['th', t.id, t.k, r2(t.x), r2(t.y), r2(t.z), r2(t.vx || 0), r2(t.vy || 0), r2(t.vz || 0), t.yaw || 0, t.by && !t.by.gone ? t.by.id : 0, t.f || '', t.ci ?? -1];
function end(g, t) { const i = g.things.indexOf(t); if (i >= 0) { g.things.splice(i, 1); g.all(['tx', t.id]); } }
export function rocket(g, a, from, dir) { add(g, { k: 'rocket', x: from.x + dir.x * 0.9, y: from.y + dir.y * 0.9, z: from.z + dir.z * 0.9, vx: dir.x * SPEEDS.rocket, vy: dir.y * SPEEDS.rocket, vz: dir.z * SPEEDS.rocket, by: a, f: a.fac, fuse: 5 }); a.hotT = 9; a.crimT = 60; g.noise(a.x, a.z); }
function zone(g, k, p, r, secs, by) { const y = p.y > 3 ? storey(p.y) * FH : 0, z = { k, x: p.x, y, z: p.z, r, until: g.time + secs, by }; g.zones.push(z); g.all(['zn', k, r2(p.x), r2(p.z), r, secs, y]); }
export function smoked(g, a, b) { for (const z of g.zones) { if (z.k !== 'smoke') continue; const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1, k = clamp(((z.x - a.x) * dx + (z.z - a.z) * dz) / l2, 0, 1); if (Math.hypot(a.x + dx * k - z.x, a.z + dz * k - z.z) < z.r * 0.9) return true; } return false; }
export function itemsTick(g) {
  for (const t of [...g.things]) {
    if (t.arm > 0) t.arm -= DT; if (t.k === 'drone') { t.left -= DT; const b = t.by; if (t.left <= 0 || b.dead || b.gone) { end(g, t); continue; } t.x = b.x; t.z = b.z; if (g.tickN % 15 === 0) for (const m of g.actors) if (m.fac !== b.fac && m.fac !== 'C' && !m.dead && !m.human?.fx.has('slip') && d2(m, b) < 55) m.spotT = g.time + 3; continue; }
    if (t.car) { const c = t.car, s = Math.sin(c.yaw), k = Math.cos(c.yaw); if (!g.cars.live.has(c.i)) t.car = null; else { t.x = c.x + t.u * k + t.v * s; t.z = c.z - t.u * s + t.v * k; } } else if (!t.laid) {
      const hit = fly(t, DT, t.fuse > 4.7 ? t.by?.car : null); let body = null; if (t.k === 'rocket') for (const m of g.actors) if (m !== t.by && !m.dead && !m.car && m.fac !== t.f && Math.hypot(m.x - t.x, m.z - t.z) < 0.9 && t.y - m.y > -0.2 && t.y - m.y < 2) body = m;
      if ((hit || body) && t.k === 'rocket') { const c = hit?.car || (hit?.shell && hit.ci !== undefined ? g.cars.wake(hit.ci) : null); end(g, t); boom(g, t, t.by, 7.5, 1.7, 'Bazooka'); if (c) g.cars.hurt(c, 9999, t.by); continue; }
      if (hit && ITEMS[t.k]?.breaks) { end(g, t); zone(g, 'fire', t, 3.4, 9, t.by); g.noise(t.x, t.z); continue; }
      if (hit && ITEMS[t.k]?.sticks && !t.still) { t.still = true; const c = hit.car || (hit.shell && hit.ci !== undefined ? g.cars.wake(hit.ci) : null); if (c) { const dx = t.x - c.x, dz = t.z - c.z, s = Math.sin(c.yaw), k = Math.cos(c.yaw); Object.assign(t, { car: c, ci: c.i, u: dx * k - dz * s, v: dx * s + dz * k }); } g.all(['ts', t.id, r2(t.x), r2(t.y), r2(t.z), t.ci ?? -1, r2(t.u || 0), r2(t.v || 0)]); }
    }
    if (t.fuse !== undefined && (t.fuse -= DT) <= 0) { burst(g, t); continue; }
    if (t.k === 'mine' && t.arm <= 0 && g.tickN % 3 === 0 && g.actors.some((m) => m.fac !== t.f && m.fac !== 'C' && !m.dead && !m.car && Math.abs(m.y - t.y) < 1 && Math.hypot(m.x - t.x, m.z - t.z) < 1.7 && m.speed > 0.4)) { burst(g, t); continue; }
    if (t.k === 'spikes') for (const c of g.cars.live.values()) { if (Math.hypot(c.x - t.x, c.z - t.z) > 5 || Math.hypot(c.vx, c.vz) < 1.5) continue; const s = Math.sin(c.yaw), k = Math.cos(c.yaw), sy = Math.sin(t.yaw), cy = Math.cos(t.yaw); for (let i = 0; i < 4; i++) { const [u, v] = shapeOf(c).WHEELS[i], dx = c.x + u * k + v * s - t.x, dz = c.z - u * s + v * k - t.z; if (Math.abs(dx * sy + dz * cy) < 0.45 && Math.abs(dx * cy - dz * sy) < 2.3 && !c.seats[0]?.human?.fx.has('solid')) g.cars.tire(c, i, FLAT); } }
    if (t.k === 'drill' && (t.left -= DT) <= 0) { end(g, t); crack(g, t.by, t.t, true); } else if (t.k === 'drill' && g.tickN % 60 === 0) g.noise(t.x, t.z);
    if (t.laid && g.time > t.until) end(g, t);
  }
  if (g.tickN % 8) return; for (let i = g.zones.length - 1; i >= 0; i--) { const z = g.zones[i]; if (z.until < g.time) { g.zones.splice(i, 1); continue; } if (z.k === 'smoke') continue;
    for (const a of [...g.actors]) { if (a.dead || a.car || Math.abs(a.y - z.y) > 1.6 || Math.hypot(a.x - z.x, a.z - z.z) > z.r) continue; if (z.k === 'gas') { if (a.human && count(a.human, 'mask')) continue; a.stun = Math.max(a.stun, 0.5); a.dazed = Math.max(a.dazed, 1.5); if (a.human) a.human.events.push(['gs']); continue; }
      if (a.shield > 0 || (z.by && a !== z.by && a.fac === z.by.fac)) continue; if (z.by && a !== z.by) { g.onHit(z.by, a); a.hitWith = 'Molotov'; } a.blood -= 4.5 * softer(a); damagePart(g, a, Math.random() < 0.5 ? 'legLL' : 'legRL', 7, { x: 0, y: 1, z: 0 }); if (a.blood <= 0 && !a.dead) { a.blood = 0; kill(g, a, null, 'burned'); } if (a.human) a.human.dirty = true; } }
}
function burst(g, t) {
  end(g, t); const I = ITEMS[t.k]; if (t.k === 'smoke') return zone(g, 'smoke', t, 5.5, 16, t.by); if (t.k === 'gas') return zone(g, 'gas', t, 5, 14, t.by); if (t.k === 'rocket') return boom(g, t, t.by, 7.5, 1.7, 'Bazooka');
  if (t.k === 'flash') { g.all(['fb', r2(t.x), r2(t.y), r2(t.z)]); for (const m of g.actors) { const d = Math.hypot(m.x - t.x, m.z - t.z); if (m.dead || d > 16 || !los2D(t.x, t.z, m.x, m.z, 1.4, land.on ? 0 : m.y, t.y + 0.4, m.y + 1.5) || Math.abs(m.y - t.y) > 2.5) continue; const face = (Math.sin(m.yaw) * (t.x - m.x) + Math.cos(m.yaw) * (t.z - m.z)) / (d || 1), k = (1 - d / 18) * (face > 0.2 ? 1 : 0.35); if (m.human) m.human.events.push(['bl', r2(k)]); else if (!t.by || m.fac !== t.by.fac) { m.tgt = null; m.scanT = 4 * k; m.react = 4 * k; m.dazed = Math.max(m.dazed, 3 * k); } } return; }
  if (I && I.r) boom(g, t, t.by && !t.by.gone ? t.by : null, I.r, I.power, I.name);
}
// ---- safes: the takings that have not been bagged yet. A drill also gets into the owners' bank
function safeNear(g, a) { const rm = roomOf(a.x, a.z), t = rm && g.tiles[rm.i]; if (!t || t.kind === 'hq') return null; const s = spot(t, ...ROOM.SAFE), d = spot(t, ...ROOM.DROP); return Math.min(Math.hypot(a.x - s.x, a.z - s.z), Math.hypot(a.x - d.x, a.z - d.z)) < 2.8 ? t : null; }
export function crack(g, a, t, deep) {
  let v = Math.round(t.safe); t.safe = 0; const G = t.owner && t.owner !== a.fac && g.gang[t.owner]; if (deep && G) { const k = Math.min(600, Math.floor(G.money * 0.04)); G.money -= k; v += k; g.worldDirty = true; } const p = spot(t, ...ROOM.DROP); if (v > 0) g.addPickup('cash', p.x, p.z, v, t.i);
  if (t.owner && t.owner !== a.fac && !a.human?.fx.has('unseen')) g.team(t.owner, ['fd', `Somebody broke into the safe at the ${t.name}`, 'gone']); if (a.human && !a.gone) { a.human.say(v ? `The safe is open: $${v}` : 'The safe is empty', v ? 'good' : 'dead'); if (v) g.award(a.human, 40, 0, 'Safe cracked'); }
}
export function pry(h) { const g = h.g, a = h.actor, t = safeNear(g, a); if (!t || !t.owner || t.owner === a.fac || a.fac === 'P') return false; t.pry = g.time - (t.pryAt || -99) > 8 ? 1 : (t.pry || 0) + 1; t.pryAt = g.time; g.noise(a.x, a.z); if (t.pry >= 9 / (1 + h.st('pry'))) { t.pry = 0; crack(g, a, t); } else if (t.pry % 3 === 0) h.say(`The safe door is giving: ${t.pry} of ${Math.ceil(9 / (1 + h.st('pry')))}`); return true; }
// ---- using one ----
export const job = (h, label, T, fn, ok) => { const a = h.actor; h.job = { label, T, t: 0, x: a.x, z: a.z, car: a.car || null, fn, ok }; h.dirty = true; };
export function jobTick(h) { const j = h.job, a = h.actor; if (!j) return; if (a.dead || (a.car || null) !== j.car || (!j.car && d2(a, j) > 0.8) || a.stun > 0.4 || (j.ok && !j.ok())) { h.job = null; h.act = 0; h.dirty = true; return; } j.t += DT; h.act = j.t / j.T; if (j.t >= j.T) { h.job = null; h.act = 0; h.dirty = true; j.fn(); } }
export function dose(h, k, secs) { h.buff[k] = h.g.time + secs * (k !== 'crash' ? 1 + h.st('dope') : 1); h.dirty = true; }
const legs = ['legLU', 'legLL', 'legRU', 'legRL'], wounds = (g, a) => { g.near(a, ['hl', a.id, PART_NAMES.map((n) => a.parts[n].state).join('')]); if (a.human) a.human.dirty = true; };
export function use(h, i) {
  const g = h.g, a = h.actor, s = h.inv[i]; if (!a || a.dead || !s || g.time < (h.useAt || 0) || h.job || ITEMS[s.i].group === 'Ammo') return; if (a.crate) { h.say('Put the box down first', 'warn'); return; } const id = s.i, I = ITEMS[id], up = a.cap === 'stand' || a.cap === 'hop', no = (t) => { h.say(t, 'warn'); }, spend = () => takeOut(h, id); if (h.level < I.lvl) return no(`${I.name}: unlocks at level ${I.lvl}`); h.useAt = g.time + 0.45;
  const hands = up && !a.drag && a.roll <= 0 && !(a.mt > 0) && !(a.stomp > 0), out = !a.car;
  if (I.thrown) { if (!hands || (a.car && a.seat === 0)) return; spend(); h.expose(); const t = throwFrom(a.x + Math.sin(a.yaw) * 0.45, a.y + (a.crouch ? 1.35 : 1.6), a.z + Math.cos(a.yaw) * 0.45, a.yaw, a.pitch); if (a.car) { t.x += Math.sin(a.yaw) * 1.6; t.z += Math.cos(a.yaw) * 1.6; } a.shield = 0; add(g, { ...t, k: id, by: a, f: a.fac, fuse: I.fuse ?? 9 }); g.near(a, ['sw', a.id]); return; }
  if (id === 'remote') { const mine = g.things.filter((t) => t.k === 'remote' && t.by === a); if (mine.length && !(h.lay > g.time)) { for (const t of mine) burst(g, t); h.expose(); return; } h.lay = g.time + 0.8; }
  if (I.laid) { if (!hands || !out) return; const f = id === 'spikes' ? 1.6 : 0.7, x = a.x + Math.sin(a.yaw) * f, z = a.z + Math.cos(a.yaw) * f; if (!los2D(a.x, a.z, x, z, 0, land.on ? 0 : a.y, a.y + 1, a.y + 0.6)) return no('No room for it here'); if (g.things.filter((t) => t.laid && t.by === a).length >= 4) return no('You have four down already'); spend(); add(g, { k: id, x, y: a.y + 0.04, z, yaw: r2(a.yaw), by: a, f: a.fac, laid: 1, arm: 1.5, until: g.time + 420 }); return; }
  const downed = (r = NEAR) => near(a, r, (m) => m.fac === a.fac && !m.dead && !m.car && (DOWN.has(m.cap) || m.blood < 60)), car = () => { const k = g.cars.near(a); return k === null ? null : g.cars.wake(k); };
  switch (id) {
    case 'tourniquet': { if (a.bleed < 0.1) return no('You are not bleeding'); spend(); a.bleed = a.internal; for (const k of Object.keys(a.w)) if (/femoral|brachial|iliac/.test(k)) delete a.w[k]; bandage(g, a); h.dirty = true; return; }
    case 'splint': { const L = legs.filter((n) => a.parts[n].state === 1); if (!L.length) return no('Your legs are not broken'); return job(h, 'Splinting', 2 * (1 - h.st('treat')), () => { if (!takeOut(h, id)) return; for (const n of L) if (a.parts[n].state === 1) { a.parts[n].state = 0; a.parts[n].hp = a.parts[n].max * 0.6; } wounds(g, a); }); }
    case 'blood': { const m = downed(), who = m && (a.blood > 60 || m.blood < 40) ? m : a; if (who === a && a.blood > 95) return no('You do not need it'); return job(h, 'Giving blood', 2 * (1 - h.st('treat')), () => { if (!takeOut(h, id)) return; who.blood = Math.min(100, who.blood + 50); if (who.human) who.human.dirty = true; if (who !== a) g.award(h, 30, 20, 'Gave blood', true); }, () => who === a || d2(who, a) < NEAR + 1); }
    case 'pain': spend(); dose(h, 'pain', 60); return;
    case 'adrenaline': { const m = downed(), who = m || (DOWN.has(a.cap) ? a : null); if (!who) return no('Nobody near you is down'); return job(h, 'Adrenaline', 1.2 * (1 - h.st('treat')), () => { if (who.dead || !takeOut(h, id)) return; const sp = who.w.spine; fieldAid(g, who); if (sp) delete who.w.spine; who.blood = Math.max(70, who.blood); if (who.human) dose(who.human, 'pain', 20); if (who !== a) { h.stats.aids++; g.award(h, 60, 40, 'Got someone back up', true); } }, () => who === a || d2(who, a) < NEAR + 1); }
    case 'surgery': { if (!h.fx.has('limbs')) return no(WAR ? 'Only a Medic of level 10 can use this' : 'Only a Gang Doctor can use this: a Medic of level 10'); const m = near(a, NEAR, (q) => q.fac === a.fac && !q.dead && !q.car && (PART_NAMES.some((n) => q.parts[n].state) || q.blood < 70 || q.w.spine)), who = m || a; return job(h, 'Operating', 4 * (1 - h.st('treat')), () => { if (who.dead || !takeOut(h, id)) return; patchUp(g, who); if (who !== a) { h.stats.aids++; g.award(h, 80, 60, 'Surgery', true); } }, () => who === a || d2(who, a) < NEAR + 1); }
    case 'weed': spend(); dose(h, 'weed', 60); return; case 'amph': spend(); dose(h, 'amph', 20); h.crash = 1; return; case 'downers': spend(); dose(h, 'downers', 45); return; case 'mix': spend(); dose(h, 'mix', 25); return;
    case 'bad': spend(); a.blood = Math.max(12, a.blood - 45); a.dazed = 8; a.stun = 1; dose(h, 'sick', 12); h.say('That was a bad batch', 'gone'); return;
    case 'pick': { const t = safeNear(g, a); if (!t || !t.owner || t.owner === a.fac) return no('Use it at a rival\'s safe, in the back of a business'); return job(h, 'Picking the lock', 8 / (1 + h.st('pry')), () => { if (takeOut(h, id)) crack(g, a, t); }); }
    case 'drill': { const t = safeNear(g, a); if (!t || !t.owner || t.owner === a.fac) return no('Use it at a rival\'s safe, in the back of a business'); if (g.things.some((q) => q.k === 'drill' && q.t === t)) return; const p = spot(t, ROOM.SAFE[0] - 1, ROOM.SAFE[1]); spend(); add(g, { k: 'drill', x: p.x, y: 0.9, z: p.z, by: a, f: a.fac, t, left: 25, laid: 1, until: 1e12, arm: 0 }); g.team(t.owner, ['fd', `Somebody is drilling the safe at the ${t.name}`, 'gone']); h.say('The drill needs 25 seconds'); return; }
    case 'binos': { h.useAt = g.time + 0.3; const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw); for (const m of g.actors) { if (m.fac === a.fac || m.fac === 'C' || m.dead) continue; const dx = m.x - a.x, dz = m.z - a.z, d = Math.hypot(dx, dz); if (d < 190 && dx * fx + dz * fz > d * 0.99 && !m.human?.fx.has('slip') && los2D(a.x, a.z, m.x, m.z, 0, 0, a.y + 1.5, m.y + 1)) m.spotT = g.time + 15; } return; }
    case 'phone': { if (g.gang[a.fac] === undefined && a.fac !== 'P') return; if (g.time < (h.callAt || 0)) return no('Nobody is picking up yet. Try again in a minute'); h.callAt = g.time + 90; if (!h.fx.has('phone')) spend(); const p = streetPoint(a.x, a.z, 35, 70); for (let k = 0; k < 2; k++) setOrder(g.spawnAI(a.fac, { x: p.x + k, z: p.z }, k ? 'smg' : 'shotgun'), 'defend', g.tileOf(a)); h.say('Two of yours are on their way', 'good'); return; }
    case 'drone': if (!out) return; spend(); add(g, { k: 'drone', x: a.x, y: 9, z: a.z, by: a, f: a.fac, left: 45 }); return;
    case 'hook': if (!hands || !out) return; return hook(h, spend, no);
    case 'cuffs': { const m = near(a, 2.3, (q) => q.fac !== a.fac && q.fac !== 'C' && !q.dead && !q.car && DOWN.has(q.cap) && q.cap !== 'groundfire' && q.shield <= 0); if (!m || !hands) return no('Get close to an enemy who is down'); return job(h, 'Cuffing', 1.4, () => { if (m.dead || !DOWN.has(m.cap) || !takeOut(h, id)) return; m.lastHitBy = null; m.lastHitT = -99; g.award(h, a.fac === 'P' ? 70 : 45, a.fac === 'P' ? 120 : 60, a.fac === 'P' ? 'Arrested' : 'Taken alive', true); h.stats.kills++; kill(g, m, null, a.fac === 'P' ? 'arrested' : 'taken alive'); m.deadT = 30; }, () => d2(m, a) < 2.8); }
    case 'disguise': if (!out) return; if (a.hotT > 0 || a.wantedT > 0) return no('Not while people are looking for you'); return job(h, 'Changing', 3, () => { if (takeOut(h, id)) { h.disg = true; h.again(); h.say('You pass for a civilian until you attack', 'good'); } });
    case 'carbomb': { const c = car(); if (!c || !out) return no('Stand beside a car'); if (c.bomb) return no('There is one in there already'); return job(h, 'Wiring', 3, () => { if (!c.bomb && takeOut(h, id)) { c.bomb = { by: a, f: a.fac }; h.say('It goes off when an enemy starts the car'); } }, () => d2(c, a) < 5); }
    // one part at a time, out of the pockets or out of that car's own trunk: the worst tire first, then the engine
    case 'repair': {
      const c = car(); if (!c || !out) return no('Stand beside a car'); if (c.blown || c.burn > 0 || c.hp <= 0) return no('Nothing can save that one'); if (!h.fx.has('fix')) return no('Only a Driver can repair cars');
      const ill = (i) => c.ty[i] || (c.bent[i] > BENT ? 0.5 : 0), W = [0, 1, 2, 3], bad = W.reduce((b, i) => (ill(i) > ill(b) ? i : b), 0), flat = ill(bad) > 0, sick = c.hp < shapeOf(c).hp || c.pull, held = (k) => c.hold.find((q) => q.type === 'i:' + k), have = (k) => count(h, k) || held(k); if (!flat && !sick) return no('There is nothing wrong with it');
      const part = flat && (have('tire') || h.fx.has('spare')) ? 'tire' : sick && have('parts') ? 'parts' : null; if (!part) return no(flat ? 'You need a spare tire, on you or in its trunk' : 'You need engine parts, on you or in its trunk');
      return job(h, part === 'tire' ? 'Changing the tire' : 'Fixing the engine', (part === 'tire' ? 5 : 7) * (1 - h.st('repair')), () => {
        if (c.blown || c.hp <= 0) return; if (!(part === 'tire' && h.fx.has('spare')) && !takeOut(h, part)) { const q = held(part); if (!q) return; if (q.v > 1) q.v--; else c.hold.splice(c.hold.indexOf(q), 1); g.all(trunkEvent(g, c)); } g.award(h, 20, 0, 'Repaired a car'); if (part === 'tire') { g.cars.rewheel(c, bad); } else { c.hp = shapeOf(c).hp; c.pull = 0; } const n = W.filter(ill).length, eng = c.hp < shapeOf(c).hp || c.pull, left = [n && `${n} more wheel${n > 1 ? 's' : ''}`, eng && 'the engine'].filter(Boolean).join(' and '); h.say((part === 'tire' ? 'New wheel on' : 'The engine runs like new') + (left ? `. Still to do: ${left}` : ''), 'good');
      }, () => d2(c, a) < 5 && Math.hypot(c.vx, c.vz) < 1);
    }
    case 'tools': if (!a.car || a.seat !== 0) return no('Get in behind the wheel of a car first'); if (a.car.eng) return no('It is running already'); return g.cars.start(a, a.car);
    case 'tire': case 'parts': return no('Use repair tools beside the car');
    case 'plates': { const c = car(); if (!c || !out) return no('Stand beside a car'); if (c.plated) return no('It has plates already'); return job(h, 'Fitting plates', 4, () => { if (takeOut(h, id)) { c.plated = 1; h.say('That car takes half damage now', 'good'); } }, () => d2(c, a) < 5); }
    case 'nitrous': if (!a.car || a.seat !== 0 || a.car.hp <= 0) return no('Use it at the wheel'); if (a.car.nos > 0) return; spend(); a.car.nos = h.fx.has('nos') ? 10 : 5; g.near(a, ['ns', a.car.i]); return;
    case 'heavy': if (a.vest >= 240) return no('Yours is still good'); spend(); a.vest = 250; h.heavy = true; h.dirty = true; return;
    case 'shield': a.riot = !a.riot; h.dirty = true; return;
    default: return;
  }
}
export function make(h, id) {
  const I = Object.hasOwn(ITEMS, id) && ITEMS[id], a = h.actor; if (!I || !I.make || !a || a.dead || a.car || h.job) return; if (!h.fx.has(I.make)) { h.say(I.make === 'bombs' ? 'Only a Bomb Maker can make that' : 'Only a Chemist can make that', 'warn'); return; } if (h.level < I.lvl) { h.say(`${I.name}: unlocks at level ${I.lvl}`, 'warn'); return; } if (!a.crate) { h.say('You need a box of supplies in your hands', 'warn'); return; }
  job(h, 'Making ' + I.name.toLowerCase(), 3 * (1 - h.st('make')), () => { if (!a.crate) return; h.setDown(false); const n = Math.min(h.fx.has('bulk') ? 3 : 2, I.stack), left = put(h.inv, id, n); if (left) h.g.addPickup('i:' + id, a.x, a.z, left, -1, a.y); h.g.award(h, 8, 0, 'Made ' + I.name.toLowerCase()); });
}
// an enemy's bomb underfoot: a bomb maker pockets it
export function disarm(h) { const g = h.g, a = h.actor; if (!h.fx.has('bombs')) return false; const t = g.things.find((q) => q.laid && ITEMS[q.k] && q.k !== 'drill' && Math.hypot(q.x - a.x, q.z - a.z) < 2.2 && Math.abs(q.y - a.y) < 1.5); if (!t) return false; const own = t.f === a.fac; end(g, t); if (put(h.inv, t.k, 1)) g.addPickup('i:' + t.k, a.x, a.z, 1, -1, a.y); if (!own) g.award(h, 40, 30, 'Disarmed', true); h.dirty = true; return true; }
// up the front of a building with an open roof, or up a wall to any floor of it
function hook(h, spend, no) {
  const g = h.g, a = h.actor, o = { x: a.x, y: a.y + 1.6, z: a.z }, c = Math.cos(a.pitch), d = { x: Math.sin(a.yaw) * c, y: Math.sin(a.pitch), z: Math.cos(a.yaw) * c }, q = cast3D(o, d, 34), x = o.x + d.x * q.t, z = o.z + d.z * q.t, t = high.find((b) => Math.abs(x - b.faceX) < 1.3 && Math.abs(z - b.shopZ) < 8.2); if (!t || roomOf(a.x, a.z) || q.t > 33 || (a.x - t.faceX) * t.side > 22) return no('Aim at the front of a building with an open roof, from the street');
  const p = spot(t, 1.1, clamp(z - t.shopZ, -7.4, 7.4)); spend(); Object.assign(a, { ox: a.x, oy: a.y, oz: a.z, tx: p.x, ty: FH * 3, tz: p.z, mh: FH * 3 + 0.95, nt: Math.max(0.4, Math.hypot(p.x - a.x, p.z - a.z) - 1.1), mk: 2, mt: mantleT(2, 9), cov: 0, pk: 0, vy: 0 }); g.near(a, ['gh', a.id, r2(p.x), r2(FH * 3 + 1), r2(p.z)], 120);
}
// ---- hand to hand ----
export function melee(h, W) {
  const g = h.g, a = h.actor; g.near(a, ['sw', a.id]); if (W.pry && pry(h)) return; const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw); let m = null, r = W.reach; for (const q of g.actors) { if (!canHurt(a, q) || q.car) continue; const dx = q.x - a.x, dz = q.z - a.z, d = Math.hypot(dx, dz); if (d < r && Math.abs(q.y - a.y) < 1 && (dx * fx + dz * fz > d * 0.6 || d < 0.6)) { r = d; m = q; } } if (!m) return;
  h.expose(); const flat = m.cap !== 'stand' && m.cap !== 'hop', back = Math.sin(m.yaw) * fx + Math.cos(m.yaw) * fz > 0.35 && !flat, part = flat ? 'chest' : a.pitch > 0.06 ? 'head' : a.pitch < -0.45 ? (Math.random() < 0.5 ? 'legLU' : 'legRU') : ['chest', 'abdomen', 'armLU', 'head'][Math.random() * 4 | 0], dir = { x: fx, y: 0, z: fz }; h.events.push(['mk']); a.crimT = 60; if (!W.stab) a.hotT = Math.max(a.hotT, 4);
  m.how = W.stab ? 'stabbed' : 'beaten to death'; hitPart(g, { a: m, part, lp: { x: 0, y: 0, z: back ? -0.1 : 0.1 }, ld: { x: 0, y: 0, z: back ? 1 : -1 } }, dir, W, 1, a); if (W.stab && back && !m.dead) kill(g, m, dir, 'stabbed'); m.how = null;
}
// what somebody has taken, and what wears off
export function buffs(h) { const g = h.g, a = h.actor, B = h.buff; for (const k in B) if (B[k] <= g.time) { delete B[k]; h.dirty = true; if (k === 'amph') { dose(h, 'crash', 12); } if (k === 'mix' && Math.random() < 0.22) { a.dazed = 6; knockdown(a, 6, { x: 0, y: 0, z: 1 }); h.say('The mix knocks you out', 'gone'); } } }
// ---- one more blip for whoever carries a scanner
export const scan = (g) => g.actors.filter((n) => n.fac === 'P' && !n.dead).map((n) => [Math.round(n.x), Math.round(n.z), 'P', n.human ? 1 : 0, 0]);
export { WEAPONS, FAC, VEST_HP, BAG_CUT, fighting };
