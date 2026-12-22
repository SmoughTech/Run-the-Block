// Ties it together: connection, input, prediction, camera and the frame loop.
import * as THREE from 'three';
import { VERSION, DT, TICK, INTERP_MS, BTN, WEAPONS, WEAPON_BY_ID, FAC, clamp, angDiff, rankName, rankOf } from '../shared/config.js';
import { TILES, tileAt, cast3D } from '../shared/city.js';
import { M_SNAP, ENT_BYTES, SELF_BYTES, writeCmd, readEnt, readSelf, F } from '../shared/protocol.js';
import { stepMove, cameraAt, eyeHeight, shotSpread, isSprint, canUseGun, clampPitch } from '../shared/move.js';
import { scene, camera, updateWorld, render, tintShop, setQuality, renderer } from './world.js';
import { Person, crowdStart, crowdEnd, gunModel } from './people.js';
import { updateFX, tracer, flash, impact, gibs } from './fx.js';
import * as snd from './audio.js';
import * as hud from './hud.js';
const { $ } = hud, store = { get(k, d) { try { return localStorage.getItem('rtb.' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('rtb.' + k, v); } catch { /* private window: settings last until it closes */ } } };

const S = { name: '', fac: null, world: null, me: null, self: null, roster: [], blips: [], marks: [], alive: false, pos: { x: 0, z: 0 }, yaw: 0, pitch: 0, gun: null, ammo: 0, reloading: false, hurtFlash: 0, partsDirty: true };
const people = new Map(), pickups = new Map(), keys = new Set(); let ws = null, myId = 0, mode = 'menu', offset = null, ping = 0, lastMsg = 0;
// ---- screens ---------------------------------------------------------------
const SCREENS = ['menu', 'sides', 'map', 'shop', 'pause']; let screen = 'menu', shopTile = null, swallowLock = 0;
function show(s) { screen = s; for (const k of SCREENS) $(k).hidden = k !== s; $('hud').hidden = !(mode === 'play' && s !== 'map'); if (s) document.exitPointerLock?.(); if (s === 'map') { hud.select(deploying() ? defaultStart() : -1); drawMap(); } if (s === 'sides') sideCounts(); }
const locked = () => document.pointerLockElement === renderer.domElement || window.rtb.force, deploying = () => !S.alive;
function play() { show(null); $('hud').hidden = false; renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); }
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && mode === 'play' && !screen && S.alive && $('chat').hidden && performance.now() > swallowLock) show('pause'); keys.clear(); mouse.l = mouse.r = false; });
renderer.domElement.addEventListener('click', () => { if (mode === 'play' && !screen && S.alive) renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); });
const defaultStart = () => TILES.find((t) => t.fac === S.fac)?.i ?? -1, canStart = (i) => { const t = TILES[i], q = t && S.world?.tiles[i]; return !!q && (t.kind === 'hq' ? t.fac === S.fac : S.fac !== 'P' && q[0] === S.fac && !q[3] && !q[5]); };
function drawMap() { hud.big(S); hud.mapPanel(S, deploying(), canStart(hud.selected)); }
function sideCounts() { for (const b of document.querySelectorAll('#sides button')) { const f = b.dataset.f, n = S.roster.filter((p) => p[1] === f).length, w = S.world; b.querySelector('em').textContent = `${n} ${n === 1 ? 'player' : 'players'}${w && f !== 'P' ? `, ${w.g[f].h} businesses` : ''}`; } }
$('name').value = store.get('name', ''); $('enter').addEventListener('submit', (e) => { e.preventDefault(); const n = $('name').value.trim(); if (!n) { $('err').textContent = 'Give yourself a street name first.'; return; } store.set('name', n); snd.unlock(); connect(n); });
for (const b of document.querySelectorAll('#sides button')) b.addEventListener('click', () => { snd.unlock(); $('sideerr').textContent = ''; if (b.dataset.f === S.fac) { S.alive ? play() : show('map'); return; } send({ t: 'side', f: b.dataset.f }); });
$('big').addEventListener('click', (e) => { const i = hud.mapAt(e); hud.select(i); if (!deploying()) send({ t: 'vote', i }); drawMap(); }); $('big').addEventListener('dblclick', () => { if (deploying()) $('deploy').click(); });
$('deploy').addEventListener('click', () => send({ t: 'go', i: hud.selected })); $('mapside').addEventListener('click', () => show('sides')); $('pside').addEventListener('click', () => show('sides')); $('resume').addEventListener('click', play); if (window.rtbDesktop) { $('quit').hidden = false; $('quit').addEventListener('click', () => window.close()); } $('goods').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { send({ t: 'buy', i: b.dataset.i }); snd.play('buy'); } });
$('q').value = store.get('q', 'high'); $('fps').value = store.get('fps', '60'); $('fps').onchange = () => store.set('fps', $('fps').value); $('vol').value = store.get('vol', '0.8'); $('sens').value = store.get('sens', '1'); $('q').onchange = () => { setQuality($('q').value); store.set('q', $('q').value); }; $('vol').oninput = () => { snd.setVolume(+$('vol').value); store.set('vol', $('vol').value); }; $('sens').oninput = () => store.set('sens', $('sens').value); snd.setVolume(+$('vol').value); if ($('q').value !== 'high') setQuality($('q').value);

// ---- connection ------------------------------------------------------------
const send = (m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
function key() { let k = store.get('key', ''); if (k.length < 16) { k = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join(''); store.set('key', k); } return k; }
function connect(name) {
  if (ws) return; $('err').textContent = 'Connecting…'; let wasIn = false; let said = false; const at = new URL(window.rtbDesktop?.server || location.href); // the desktop game is told where its server is
  ws = new WebSocket(`${at.protocol === 'https:' ? 'wss' : 'ws'}://${at.host}/ws`); ws.binaryType = 'arraybuffer';
  ws.onopen = () => send({ t: 'hi', v: VERSION, name, key: window.rtb.key || key() });
  ws.onmessage = (e) => { lastMsg = performance.now(); if (typeof e.data === 'string') { const m = JSON.parse(e.data); if (m.t === 'no') said = m.why; ON[m.t]?.(m); } else snapshot(new DataView(e.data)); };
  ws.onclose = () => { wasIn = mode === 'play'; ws = null; reset(); mode = 'menu'; show('menu'); $('err').textContent = said || (mode === 'menu' && !wasIn ? 'The server is not answering. It may be down or restarting.' : 'Lost the connection to the server. Try again.'); wasIn = false; };
}
function reset() { for (const p of people.values()) p.dispose(); people.clear(); for (const p of pickups.values()) scene.remove(p.o); pickups.clear(); myId = 0; offset = null; pending.length = 0; Object.assign(S, { fac: null, alive: false, me: null, self: null, blips: [], marks: [] }); }
setInterval(() => { send({ t: 'pi', c: performance.now(), p: Math.round(ping) }); }, 2000);
const ON = {
  hi(m) { S.name = m.name; mode = 'play'; $('err').textContent = ''; show('sides'); },
  no(m) { $('err').textContent = m.why; }, full(m) { $('sideerr').textContent = m.f === 'P' ? 'The precinct is full. Pick a gang.' : `The ${FAC[m.f].name} already have more players. Help the other side.`; },
  side(m) { S.fac = m.f; S.alive = false; for (const p of people.values()) p.dispose(); const old = [...people.values()]; people.clear(); for (const p of old) people.set(p.id, redo(p)); show('map'); },
  go(m) { myId = m.id; S.alive = true; S.yaw = m.yaw; S.pitch = 0; pending.length = 0; pred = null; localGun = null; S.partsDirty = true; const p = people.get(myId); if (p) p.me = true; play(); },
  dead(m) { S.alive = false; S.death = m; hideAt = performance.now() + 3800; snd.play('hurt'); },
  war() { S.alive = false; myId = 0; if (S.fac) show('map'); hud.log('A new war has started', 'good'); }, w(m) { const o = S.world; S.world = m; m.tiles.forEach((q, i) => { if (!o || o.tiles[i][0] !== q[0]) tintShop(i, q[0] || null); }); hud.war(S); if (screen === 'map') drawMap(); if (screen === 'sides') sideCounts(); $('over').hidden = !(m.war.over > 0); if (m.war.over > 0) { $('over').querySelector('h1').textContent = `${FAC[m.war.win].name} own the city`; $('over').querySelector('p').textContent = `War ${m.war.no} is over. The next one starts in ${m.war.over}s.`; } },
  ro(m) { S.roster = m.p; if (!$('board').hidden) hud.board(S); if (screen === 'sides') sideCounts(); }, mp(m) { S.blips = m.u; }, me(m) { const r = S.me ? rankOf(S.me.xp) : null; S.me = m; S.partsDirty = true; if (r !== null && rankOf(m.xp) > r) { hud.award('You are now ' + rankName(S.fac, rankOf(m.xp)), 0, 0); snd.play('good'); } if (screen === 'shop' && shopTile) hud.shop(S, shopTile); if (screen === 'map') drawMap(); },
  po(m) { ping = ping ? ping * 0.7 + (performance.now() - m.c) * 0.3 : performance.now() - m.c; },
  e(m) { for (const d of m.a) { people.get(d.i)?.dispose(); people.set(d.i, make(d)); } for (const i of m.d) { people.get(i)?.dispose(); people.delete(i); } for (const v of m.e) { try { EV[v[0]]?.(v); } catch (err) { console.error('event', v[0], err); } } } ,
};
const make = (d) => Object.assign(new Person(d, d.i === myId, S.fac), { desc: d }), redo = (p) => { const n = make(p.desc); n.buf = p.buf; return n; };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();
const EV = { // things that happened, in the order they happened
  sh([, id, wid, ends]) {
    const p = people.get(id), type = WEAPON_BY_ID[wid]; if (!p) return; const mine = id === myId; p.muzzle(_a); if (!mine) { p.shot(type); const d = Math.hypot(p.x - S.pos.x, p.z - S.pos.z); if (d < 120) flash(_a, type === 'shotgun', d < 45); snd.play(type, p); }
    ends.forEach((e, i) => { _b.set(e[0], e[1], e[2]); if (i % 3 === 0) tracer(_a, _b); if (e[3] > 0 && e[3] < 4 && Math.hypot(e[0] - S.pos.x, e[2] - S.pos.z) < 90) { impact(_b, e[3], e[4]); if (i < 2) snd.play(e[3] === 3 ? 'ping' : 'thunk', { x: e[0], z: e[2] }); } });
    if (!mine && S.alive) for (const e of ends.slice(0, 1)) { const vx = e[0] - _a.x, vz = e[2] - _a.z, l = Math.hypot(vx, vz) || 1, t = ((S.pos.x - _a.x) * vx + (S.pos.z - _a.z) * vz) / l; if (t > 3 && t < l && Math.abs((S.pos.x - _a.x) * vz - (S.pos.z - _a.z) * vx) / l < 1.6) snd.play('click', { x: _a.x + vx / l * t, z: _a.z + vz / l * t }, 1.6); }
  },
  ht(e) { people.get(e[1])?.hit(e); }, pt([, id, i, s, x, z]) { const p = people.get(id); if (p) p.setPart(i, s, x, z); }, die([, id]) { const p = people.get(id); if (p) { p.cap = 'dead'; for (const k in p.rig.j) { p.rig.j[k].v.x += Math.random() * 8 - 4; p.rig.j[k].v.z += Math.random() * 8 - 4; } } },
  em([, id, e]) { const p = people.get(id); if (p) p.bandaged([...(p.desc.e = [...p.desc.e, e])]); }, bn([, id, e]) { const p = people.get(id); if (p) { p.desc.e = e; p.bandaged(e); } }, hl([, id, s]) { const p = people.get(id); if (p) { p.desc.e = []; p.desc.p = s; p.heal(s); } }, bs([, id, b]) { const p = people.get(id); if (p) p.boss = b; },
  pk([, id, w, x, z]) { if (pickups.has(id)) return; const o = gunModel(WEAPON_BY_ID[w]); o.position.set(x, 0.13, z); o.rotation.set(0, id * 2.4, Math.PI / 2); scene.add(o); pickups.set(id, { o, w: WEAPON_BY_ID[w], x, z }); }, pg([, id]) { const p = pickups.get(id); if (p) { scene.remove(p.o); pickups.delete(id); } },
  fd([, t, c]) { hud.log(t, c); }, aw([, w, x, c]) { hud.award(w, x, c); if (x > 20) snd.play('kill'); }, kl([, k, kf, v, vf, w]) { hud.killLine(k, kf, v, vf, w); }, mk() { hud.hitmark(); snd.play('tick'); }, ow([, a]) { hud.damageFrom(a, S.yaw); S.hurtFlash = 0.18; snd.play('hurt'); }, ch([, n, f, s, all]) { hud.chatLine(n, f, s, all); }, siren() { snd.play('siren', TILES.find((t) => t.fac === 'P') && { x: S.pos.x + 30, z: S.pos.z }, 0.7); },
  mark([, n, x, z]) { S.marks = S.marks.filter((m) => m.n !== n); S.marks.push({ n, x, z, t: performance.now() + 9000 }); snd.play('tick'); }, win([, f, no]) { hud.log(`${FAC[f].name} won war ${no}`, f); snd.play('good'); },
};
function snapshot(d) {
  if (d.getUint8(0) !== M_SNAP) return; const ms = d.getUint32(1), id = d.getUint16(5), o = ms - performance.now(); offset = offset === null ? o : o > offset ? o : offset + (o - offset) * 0.01; // follow the fastest packets
  S.self = readSelf(d, 7); let p = 7 + SELF_BYTES, n = d.getUint16(p); p += 2; for (let i = 0; i < n; i++, p += ENT_BYTES) { const e = readEnt(d, p), q = people.get(e.id); if (q) { q.sample(ms, e); if (e.id === id) mine = e; } } if (id && id === myId && S.alive) reconcile(); else if (!S.alive && id) { S.pos.x = S.self.x; S.pos.z = S.self.z; }
}
// ---- you: predicted here, corrected by the server ----------------------------
let mine = null, pred = null, prev = null, seq = 0, acc = 0, localGun = null, cool = 0, bloom = 0, hip = 0, lastB = 0, reloadAt = 0, shotAt = 0, hideAt = 0; const pending = [], err = { x: 0, z: 0 }, mouse = { l: false, r: false }, cam = {};
const bodyNow = () => ({ cap: mine?.cap || 'stand', slow: S.self?.slow ?? 1, armed: !!(mine && mine.wid) });
function reconcile() {
  const s = S.self; while (pending.length && pending[0].seq <= s.ack) pending.shift(); const n = { x: s.x, z: s.z, vx: s.vx, vz: s.vz, aim: s.aim }, b = bodyNow(); for (const c of pending) stepMove(n, c, b, DT);
  if (pred) { const dx = pred.x - n.x, dz = pred.z - n.z; if (Math.hypot(dx, dz) < 3) { err.x += dx; err.z += dz; prev.x -= dx; prev.z -= dz; } else { prev = { ...n }; err.x = err.z = 0; } } else prev = { ...n }; pred = n;
  const g = WEAPON_BY_ID[mine?.wid || 0]; if (!localGun || performance.now() > localGun.until) { S.gun = g; localGun = null; } if (performance.now() - shotAt > 250 || s.ammo < S.ammo) S.ammo = s.ammo; S.reloading = (mine?.reloadK ?? -1) >= 0;
}
function buttons() { let b = 0; const k = (c) => keys.has(c); if (!locked() || !$('chat').hidden) return 0; if (k('KeyW')) b |= BTN.FWD; if (k('KeyS')) b |= BTN.BACK; if (k('KeyA')) b |= BTN.LEFT; if (k('KeyD')) b |= BTN.RIGHT; if (k('ShiftLeft')) b |= BTN.SPRINT; if (k('KeyC')) b |= BTN.CROUCH; if (k('KeyE')) b |= BTN.USE; if (k('KeyH')) b |= BTN.BANDAGE; if (k('KeyX')) b |= BTN.GIVEUP; if (mouse.r) b |= BTN.AIM; if (mouse.l) b |= BTN.FIRE; return b; }
const now = () => performance.now() + (offset || 0) - INTERP_MS;
function command() {
  const b = buttons(), c = { seq: ++seq, b, yaw: S.yaw, pitch: S.pitch, view: Math.round(now()) }, body = bodyNow(), pressed = b & ~lastB; lastB = b; if (ws?.readyState === 1) ws.send(writeCmd(c)); pending.push(c); if (pending.length > 90) pending.shift(); if (!pred) return; prev = { ...pred }; stepMove(pred, c, body, DT);
  // your own shots are heard and felt at once; what they hit is the server's business
  const W = WEAPONS[S.gun], sp = Math.hypot(pred.vx, pred.vz); cool -= DT; hip = Math.max(0, hip - DT); bloom = Math.max(0, bloom - DT * 0.04); if (!(b & BTN.FIRE) || !W || S.reloading || cool > 0 || !canUseGun(body.cap) || (isSprint(b) && sp > 4.6) || (mine.flags & F.BUSY) || !(W.auto || (pressed & BTN.FIRE))) return;
  if (S.ammo <= 0) { snd.play('click'); cool = 0.25; send({ t: 'rl' }); return; } S.ammo--; shotAt = performance.now(); cool = W.rate; hip = 0.8; bloom = Math.min(0.03, bloom + W.bloom); snd.play(S.gun, null, 0.75); if (S.gun === 'shotgun') snd.play('pump'); const p = people.get(myId); if (p) { p.shot(S.gun); p.muzzle(_a); flash(_a, S.gun === 'shotgun', true); } S.pitch = clampPitch(S.pitch + W.recoil * (1 - 0.3 * pred.aim)); S.yaw += (Math.random() * 2 - 1) * W.recoil * 0.5;
}
// ---- keys --------------------------------------------------------------------
addEventListener('mousemove', (e) => { if (!document.pointerLockElement) return; const s = 0.0022 * +$('sens').value * (1 - 0.45 * (pred?.aim || 0)); S.yaw -= e.movementX * s; S.pitch = clampPitch(S.pitch - e.movementY * s); });
addEventListener('mousedown', (e) => { if (!locked() || screen) return; if (e.button === 0) mouse.l = true; if (e.button === 2) mouse.r = true; }); addEventListener('mouseup', (e) => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; }); addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('blur', () => { keys.clear(); mouse.l = mouse.r = false; });
const equip = (w) => { if (w && w !== S.gun && S.me?.guns[w] && S.alive) { send({ t: 'eq', w }); S.gun = w; S.ammo = S.me.guns[w].mag; localGun = { until: performance.now() + 400 }; cool = 0.35; snd.play('click'); } }; addEventListener('wheel', (e) => { if (!locked() || screen || !S.me) return; const L = Object.keys(WEAPONS).filter((w) => S.me.guns[w]); equip(L[(L.indexOf(S.gun) + (e.deltaY > 0 ? 1 : L.length - 1)) % L.length]); }, { passive: true });
let chatAll = false; function openChat(all) { chatAll = all; $('chat').hidden = false; $('chat').querySelector('label').textContent = all ? 'To everyone' : 'To your side'; $('say').value = ''; $('say').focus(); keys.clear(); } const closeChat = () => { $('chat').hidden = true; $('say').blur(); }; $('chat').addEventListener('submit', (e) => { e.preventDefault(); const s = $('say').value.trim(); if (s) send({ t: 'chat', s, all: chatAll }); closeChat(); }); $('say').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { swallowLock = performance.now() + 500; closeChat(); } });
addEventListener('keydown', (e) => {
  if (mode !== 'play' || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return; if (e.code === 'Tab') { e.preventDefault(); if ($('board').hidden) { $('board').hidden = false; hud.board(S); } return; } if (e.repeat) return;
  if (e.code === 'KeyM' && S.fac && (!screen || (screen === 'map' && S.alive))) { screen === 'map' ? play() : show('map'); return; } if (e.code === 'KeyB' && S.alive) { if (screen === 'shop') play(); else if (!screen && nearShop()) { shopTile = nearShop(); hud.shop(S, shopTile); show('shop'); $('hud').hidden = false; } return; }
  if (e.code === 'Escape' && screen && screen !== 'menu' && S.alive) { play(); return; } if (screen) return; if (e.code === 'Escape' && document.pointerLockElement) { document.exitPointerLock(); return; } if (e.code === 'Enter' || e.code === 'KeyT') { e.preventDefault(); openChat(e.code === 'KeyT'); return; } keys.add(e.code); if (!S.alive) return;
  const n = /^Digit([1-4])$/.exec(e.code); if (n) equip(WEAPON_BY_ID[+n[1]]); if (e.code === 'KeyR') { send({ t: 'rl' }); } if (e.code === 'KeyE' && nearPickup()) send({ t: 'tk' }); if (e.code === 'KeyF' && hover) { send({ t: 'rc', i: hover.id }); } if (e.code === 'KeyQ') { const h = cast3D(cam, { x: cam.dx, y: cam.dy, z: cam.dz }, 300), t = Math.min(300, h.t); send({ t: 'mark', x: cam.x + cam.dx * t, z: cam.z + cam.dz * t }); }
}); addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Tab') $('board').hidden = true; });
function nearPickup() { let b = null, r = 2; for (const p of pickups.values()) { const d = Math.hypot(p.x - S.pos.x, p.z - S.pos.z); if (d < r) { r = d; b = p; } } return b; }
function nearShop() { const t = TILES[tileAt(S.pos.x, S.pos.z)], q = S.world?.tiles[t.i]; if (!q || Math.hypot(S.pos.x - t.capX, S.pos.z - t.capZ) > 12) return null; return (t.kind === 'hq' && t.fac === S.fac) || (t.kind === 'gun' && (!q[0] || q[0] === S.fac)) ? t : null; }
// ---- what you are looking at, and what you could do about it -------------------
let hover = null, lookT = 0, wasReload = false; const ray = new THREE.Raycaster();
function look() {
  _a.set(cam.x, cam.y, cam.z); _d.set(cam.dx, cam.dy, cam.dz); const max = Math.min(60, cast3D(cam, _d, 60).t), L = []; for (const p of people.values()) if (p.shown && p.id !== myId) { const dx = p.x - cam.x, dz = p.z - cam.z, al = dx * cam.dx + dz * cam.dz; if (al > 0 && Math.abs(dx * cam.dz - dz * cam.dx) < 1.6) p.rig.root.traverse((o) => { if (o.userData.part && o.parent.visible) L.push(o); }); } ray.set(_a, _d); ray.near = cam.dist - 0.3; ray.far = max; hover = ray.intersectObjects(L, false)[0]?.object.userData.person || null;
  let h = ''; if (hover) { const p = hover, st = p.cap === 'dead' ? 'dead' : p.cap === 'out' ? 'unconscious' : p.cap === 'crawl' || p.cap === 'helpless' ? 'down' : p.flags & F.BLEED ? 'bleeding' : ''; h = `<span class="${p.fac}">${hud.esc(p.name || FAC[p.fac].one)}</span>${p.name ? ` ${rankName(p.fac, p.rank)}` : ''}${st ? `, ${st}` : ''}`; if (!p.name && p.fac === S.fac && p.cap === 'stand' && (p.boss === myId || !p.boss) && Math.hypot(p.x - S.pos.x, p.z - S.pos.z) < 22) h += `<br><kbd>F</kbd> ${p.boss === myId ? 'Dismiss' : 'Recruit'}`; } $('who').innerHTML = h;
  let pr = ''; if (S.alive) { const pk = nearPickup(), mate = [...people.values()].find((p) => p.id !== myId && p.fac === S.fac && p.cap !== 'dead' && (p.cap === 'crawl' || p.cap === 'helpless' || p.cap === 'out' || p.flags & (F.BLEED | F.LUNGS)) && Math.hypot(p.x - S.pos.x, p.z - S.pos.z) < 2.4), sh = nearShop(); if (mate) pr = `<kbd>E</kbd> Hold to patch up ${hud.esc(mate.name || 'your teammate')}`; else if (pk) pr = `<kbd>E</kbd> ${S.me?.guns[pk.w] ? 'Take ammo' : 'Take the ' + WEAPONS[pk.w].name}`; else if (S.self.bleed > 0.3 && S.me?.band > 0) pr = '<kbd>H</kbd> Hold to bandage'; else if (sh) pr = '<kbd>B</kbd> Buy weapons and armour'; } if ($('prompt')._h !== pr) { $('prompt')._h = pr; $('prompt').innerHTML = pr; }
}
const ptEls = []; function points() { const L = [], w = S.world, f = w && S.fac ? w.focus[S.fac] : -1; if (f >= 0) L.push({ x: TILES[f].capX, y: 7, z: TILES[f].capZ, s: 'Target', c: '#ffb454' }); S.marks = S.marks.filter((m) => m.t > performance.now()); for (const m of S.marks) L.push({ x: m.x, y: 2, z: m.z, s: m.n, c: '#fff' }); while (ptEls.length < L.length) { const e = document.createElement('div'); $('points').append(e); ptEls.push(e); } ptEls.forEach((e, i) => { const p = L[i]; if (!p) { e.hidden = true; return; } _a.set(p.x, p.y, p.z).project(camera); const off = _a.z > 1 || Math.abs(_a.x) > 1 || Math.abs(_a.y) > 1; e.hidden = off; if (off) return; e.style.left = (_a.x + 1) * 50 + '%'; e.style.top = (1 - _a.y) * 50 + '%'; e.style.color = p.c; e.textContent = `${p.s} ${Math.round(Math.hypot(p.x - S.pos.x, p.z - S.pos.z))} m`; }); }

// ---- the frame -----------------------------------------------------------------
let crossGap = '', last = performance.now(), due = 0, slow = 0, fps = 60, beatT = 0; const intro = { a: 0 };
function frame(t) {
  requestAnimationFrame(frame);
  // never draw faster than asked, and slow down behind menus or when another window is in use
  const max = +$('fps').value, rest = screen || !document.hasFocus() ? Math.min(max || 30, 30) : max; if (rest) { if (t < due - 1) return; due = Math.max(due + 1000 / rest, t); }
  const dt = Math.min(0.1, (t - last) / 1000); last = t; step(dt); render();
}
function step(dt) {
  fps += (1 / Math.max(dt, 0.001) - fps) * 0.05; const ms = now(); acc += dt; if (S.alive && myId) { let n = 0; while (acc >= DT && n++ < 6) { acc -= DT; command(); } if (acc > DT) acc = 0; } else acc = 0; S.hurtFlash -= dt;
  const me = people.get(myId); crowdStart();
  for (const p of people.values()) {
    if (p.id === myId && S.alive && pred && prev) { const k = clamp(acc / DT, 0, 1), e = Math.exp(-dt * 12); err.x *= e; err.z *= e; if (p.buf.length) p.apply(p.buf[p.buf.length - 1]); p.x = prev.x + (pred.x - prev.x) * k + err.x; p.z = prev.z + (pred.z - prev.z) * k + err.z; p.yaw = S.yaw; p.pitch = S.pitch; const v = Math.hypot(pred.vx, pred.vz), back = pred.vx * Math.sin(S.yaw) + pred.vz * Math.cos(S.yaw) < -0.3 ? -1 : 1; p.speed = v; p.ph += dt * back * (p.cap === 'hop' ? (v > 0.3 ? 8.5 : 0) : p.cap === 'crawl' ? v * 5.5 : 3 + v * 2); const b = lastB, rd = isSprint(b) && v > 4.6 ? 0 : b & BTN.AIM || hip > 0 || p.cap === 'groundfire' ? 1 : 0.5; p.ready += (rd - p.ready) * Math.min(1, dt * 12); if (b & BTN.CROUCH && p.cap === 'stand') p.flags |= F.CROUCH; else p.flags &= ~F.CROUCH; p.wid = S.gun ? WEAPONS[S.gun].id : 0; S.pos.x = p.x; S.pos.z = p.z; }
    else if (!p.interpolate(ms)) continue; const d = Math.hypot(p.x - camera.position.x, p.z - camera.position.z); p.hide = p.id === myId && S.alive && cam.dist < 0.75; p.update(dt, d);
  } crowdEnd();
  // camera
  if (me && (S.alive || performance.now() < hideAt)) {
    const crouch = me.flags & F.CROUCH, eye = S.alive ? eyeHeight(me.cap, crouch) : 1.4; me.eye = (me.eye ?? eye) + (eye - (me.eye ?? eye)) * Math.min(1, dt * 10); const aim = S.alive ? pred?.aim || 0 : 0; cameraAt(me.x, me.z, S.yaw, S.pitch, aim, me.eye, cam); if (!S.alive) { cam.x -= cam.dx * 1.2; cam.z -= cam.dz * 1.2; cam.y += 0.8; } me.cd = cam.dist < (me.cd ?? 9) ? cam.dist : (me.cd ?? cam.dist) + (cam.dist - me.cd) * Math.min(1, dt * 8); if (S.alive) { cam.x = cam.px - cam.dx * me.cd; cam.y = Math.max(0.25, cam.py - cam.dy * me.cd); cam.z = cam.pz - cam.dz * me.cd; }
    camera.position.set(cam.x, cam.y, cam.z); _a.set(cam.x + cam.dx, cam.y + cam.dy, cam.z + cam.dz); camera.lookAt(_a); const fov = 64 - 20 * aim; if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
    if (S.alive) { const W = WEAPONS[S.gun], sp = W ? shotSpread(W, aim, me.speed, bloom, crouch, !(me.leftOK && me.rightOK)) : 0.02; const gap = (3 + sp / Math.tan(fov * Math.PI / 360) * innerHeight / 2).toFixed(1) + 'px'; if (gap !== crossGap) $('cross').style.setProperty('--g', (crossGap = gap)); } $('cross').classList.toggle('off', !S.alive || !S.gun);
  } else { // drifting over the avenue behind the menus
    intro.a += dt; const z = -150 + Math.sin(intro.a * 0.03) * 120; camera.position.set(aveNear + Math.sin(intro.a * 0.05) * 3, 3.4, z); camera.lookAt(aveNear + 1.5, 4.6, z + 40); if (camera.fov !== 58) { camera.fov = 58; camera.updateProjectionMatrix(); } if (!S.alive && mode === 'play' && !screen && S.fac) show('map');
  }
  snd.listen(camera.position.x, camera.position.z, S.alive ? S.yaw : 0); updateFX(dt); updateWorld(dt, S.alive ? S.pos : camera.position); hudStep(dt);
}
const aveNear = TILES.find((t) => t.fac === 'P').capX;
function hudStep(dt) {
  if (mode !== 'play') return; slow -= dt; lookT -= dt; points(); if (S.self && S.me) hud.me(S); if (lookT <= 0 && S.self) { lookT = 0.09; if (S.alive && !screen) look(); else { $('who').innerHTML = ''; $('prompt').innerHTML = ''; $('prompt')._h = ''; } }
  if (slow <= 0) { slow = 0.12; hud.mini(S); hud.where(S); if (screen === 'map') { drawMap(); } $('net').textContent = performance.now() - lastMsg > 1500 ? 'Connection problems' : `${Math.round(fps)} fps, ${Math.round(ping)} ms`; }
  if (S.reloading && !wasReload) snd.play('reload'); wasReload = S.reloading; const act = S.alive ? S.self?.act || 0 : 0, W = $('work'); W.style.opacity = act > 0 ? 1 : 0; if (act > 0) { W.querySelector('i').style.width = act * 100 + '%'; W.querySelector('span').textContent = lastB & BTN.GIVEUP ? 'Giving up' : lastB & BTN.BANDAGE ? 'Bandaging' : 'Patching up'; }
  const D = $('down'), c = mine?.cap; let a = '', b = ''; if (!S.alive && S.death && performance.now() < hideAt) { a = 'You are dead'; b = S.death.by ? `${S.death.by}: ${S.death.why}` : S.death.why; } else if (S.alive && (c === 'crawl' || c === 'helpless' || c === 'groundfire' || c === 'out')) { a = c === 'out' ? 'You are blacking out' : 'You are down'; b = 'A teammate can patch you up. Hold X to give up.' + (c === 'crawl' ? ' Aim to fight from the ground.' : ''); } D.style.opacity = a ? 1 : 0; if (a) { D.querySelector('b').textContent = a; D.querySelector('span').textContent = b; }
  if (S.alive && S.self?.blood < 45) { beatT -= dt; if (beatT <= 0) { beatT = 0.5 + S.self.blood / 90; snd.play('beat'); } }
}
// handles for testing from the console; the server does not trust any of it
window.rtb = { S, people, camera, scene, renderer, step, render, send, show, play, keys, mouse, setQuality, connect, gibs, angDiff, TICK, force: false, get pred() { return pred; }, get screen() { return screen; } };
show('menu'); requestAnimationFrame(frame);
