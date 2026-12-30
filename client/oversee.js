// The Lab's overseer: a camera that flies about the test room and is stopped by whatever is solid, a list of things to put
// down where it is looking, and orders for whoever has been picked out. The server does all of it; this only asks.
import * as THREE from 'three';
import { SANDBOX } from '../shared/mode.js';
import { WEAPONS, FAC } from '../shared/config.js';
import { CRATES } from '../shared/frontgame.js';
import { collide, groundAt, cast3D, land } from '../shared/city.js';
import { shapeOf } from '../shared/carshape.js';

let api = null, was = false, menu = false, armed = null, fight = false, sendT = 0; const G = { x: 0, z: 0, h: 6, yaw: 0, pitch: -0.3 }, sel = new Set(), marks = [];
const el = (tag, css, html = '') => { const e = document.createElement(tag); e.style.cssText = css; e.innerHTML = html; return e; };
const BOX = 'position:fixed;z-index:30;font:13px/1.5 system-ui,sans-serif;color:#e8e6df;background:rgba(14,15,13,.78);border:1px solid rgba(255,255,255,.14);border-radius:4px;';
const info = el('div', BOX + 'right:14px;top:14px;padding:8px 12px;min-width:190px;pointer-events:none'), help = el('div', BOX + 'left:50%;bottom:12px;transform:translateX(-50%);padding:6px 12px;white-space:nowrap;pointer-events:none;font-size:12px'),
  dot = el('div', 'position:fixed;z-index:30;left:50%;top:50%;width:6px;height:6px;margin:-3px;border-radius:50%;background:#fff;box-shadow:0 0 0 1px #000;pointer-events:none'),
  panel = el('div', BOX + 'left:50%;top:50%;transform:translate(-50%,-50%);padding:14px 18px;width:560px;max-height:80vh;overflow:auto');
const GUNS = Object.keys(WEAPONS).filter((w) => !WEAPONS[w].no && !WEAPONS[w].melee), CARS = ['jeep', 'lorry', 'track'], pickState = { f: 'A', n: 1 };
const btn = (label, data) => `<button data-o='${JSON.stringify(data)}' style="margin:2px 4px 2px 0;padding:4px 9px;font:inherit;color:inherit;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.2);border-radius:3px;cursor:pointer">${label}</button>`;
function drawPanel() {
  const side = (f) => FAC[f].name[0] + FAC[f].name.slice(1).toLowerCase(), on = 'outline:1px solid #fff;';
  const pickBtn = (label, k, v) => `<button data-p="${k}:${v}" style="margin:2px 4px 2px 0;padding:4px 9px;font:inherit;color:inherit;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.2);border-radius:3px;cursor:pointer;${String(pickState[k]) === String(v) ? on : ''}">${label}</button>`;
  panel.innerHTML = `<b>Side</b><br>${pickBtn(side('A'), 'f', 'A')}${pickBtn(side('B'), 'f', 'B')} &nbsp; <b>How many</b> ${[1, 5, 10, 20].map((n) => pickBtn(n, 'n', n)).join('')}
  <p style="margin:10px 0 2px"><b>People</b></p>${btn('Unarmed', { a: 'man', w: '' })}${GUNS.filter((w) => !WEAPONS[w].rocket).map((w) => btn(WEAPONS[w].name, { a: 'man', w })).join('')}
  <p style="margin:10px 0 2px"><b>Guns on the ground</b></p>${GUNS.map((w) => btn(WEAPONS[w].name, { a: 'gun', w })).join('')}
  <p style="margin:10px 0 2px"><b>Goods to carry</b></p>${CRATES.filter((c) => c && (!c.turf || c.room)).map((c) => btn(c.name, { a: 'item', i: c.item })).join('')}
  <p style="margin:10px 0 2px"><b>Vehicles</b></p>${CARS.map((k) => btn(shapeOf({ mod: k }).name, { a: 'car', k })).join('')}
  <p style="margin:12px 0 0">${btn('Clear the room', { a: 'clear' })}${btn('Close', { a: 'close' })}</p>`;
}
panel.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; if (b.dataset.p) { const [k, v] = b.dataset.p.split(':'); pickState[k] = k === 'n' ? +v : v; drawPanel(); return; }
  const o = JSON.parse(b.dataset.o); if (o.a === 'clear') { api.send({ t: 'ov', a: 'clear' }); sel.clear(); } else if (o.a !== 'close') { armed = { ...o, f: pickState.f, n: o.a === 'man' ? pickState.n : 1 }; } openMenu(false);
});
function openMenu(on) { menu = on; panel.hidden = !on; if (on) { drawPanel(); document.exitPointerLock?.(); } else api.renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); }
const label = (o) => (o.a === 'man' ? `${o.n} × ${FAC[o.f].one}, ${o.w ? WEAPONS[o.w].name : 'unarmed'}` : o.a === 'gun' ? WEAPONS[o.w].name : o.a === 'item' ? CRATES.find((c) => c && c.item === o.i).name : `${shapeOf({ mod: o.k }).name} (${FAC[o.f].name})`);

export const ghost = G;
export const on = () => !!api && SANDBOX && api.mode() === 'play' && !!api.S.fac && !api.S.alive;
const free = () => on() && !api.screen() && !menu, dir = new THREE.Vector3(), _o = { x: 0, y: 0, z: 0 };
const look = () => dir.set(Math.sin(G.yaw) * Math.cos(G.pitch), Math.sin(G.pitch), Math.cos(G.yaw) * Math.cos(G.pitch));
// what the middle of the screen is on: somebody, or a place on the ground
function aim() {
  look(); const ox = G.x, oy = land.at(G.x, G.z) + G.h, oz = G.z; _o.x = G.x; _o.y = G.h; _o.z = G.z; const wall = cast3D(_o, dir, 400).t; let who = null, best = Math.min(wall + 0.6, 400);
  for (const p of api.people.values()) { const base = land.at(p.x, p.z) + (p.y || 0), t = (p.x - ox) * dir.x + (base + 1 - oy) * dir.y + (p.z - oz) * dir.z; if (t < 0.5 || t > best) continue; const y = Math.max(base + 0.1, Math.min(base + 1.85, oy + dir.y * t)); if (Math.hypot(ox + dir.x * t - p.x, oz + dir.z * t - p.z, oy + dir.y * t - y) < 0.5 + t * 0.006) { best = t; who = p; } }
  return { who, at: Number.isFinite(wall) ? { x: ox + dir.x * wall, z: oz + dir.z * wall } : null };
}
const ids = () => [...sel].filter((i) => api.people.has(i));
export function setup(o) {
  api = o; if (!SANDBOX) return; document.body.append(info, help, dot, panel, el('style', '', '#war,#where,#mini{display:none!important}body.ghost #me,body.ghost #gun,body.ghost #crew,body.ghost #prompt,body.ghost #who,body.ghost #down{display:none!important}')); panel.hidden = true; for (const e of [info, help, dot]) e.hidden = true;
  addEventListener('mousemove', (e) => { if (!free() || !document.pointerLockElement) return; G.yaw -= e.movementX * 0.0022; G.pitch = Math.max(-1.5, Math.min(1.5, G.pitch - e.movementY * 0.0022)); });
  api.renderer.domElement.addEventListener('mousedown', (e) => {
    if (!free()) return; if (!document.pointerLockElement) { api.renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); return; } const a = aim();
    if (e.button === 0 && armed) { if (a.at) api.send({ t: 'ov', ...armed, x: a.at.x, z: a.at.z, yaw: G.yaw + Math.PI }); return; }
    if (e.button === 0) { if (!e.shiftKey) sel.clear(); if (a.who && a.who.cap !== 'dead') sel.has(a.who.id) && e.shiftKey ? sel.delete(a.who.id) : sel.add(a.who.id); return; }
    if (e.button !== 2) return; if (armed) { armed = null; return; } const L = ids(); if (!L.length) return;
    if (a.who && a.who.cap !== 'dead' && !sel.has(a.who.id)) { api.send({ t: 'ov', a: 'hit', ids: L, id: a.who.id }); return; } if (!a.at) return;
    let near = false; for (const p of api.pickups.values()) if (Math.hypot(p.o.position.x - a.at.x, p.o.position.z - a.at.z) < 1.6) near = true;
    api.send({ t: 'ov', a: near ? 'take' : 'move', ids: L, x: a.at.x, z: a.at.z });
  });
  addEventListener('contextmenu', (e) => { if (on()) e.preventDefault(); });
  addEventListener('keydown', (e) => {
    if (!SANDBOX || api.mode() !== 'play' || e.repeat || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (e.code === 'KeyP' && !api.screen() && api.S.fac) { if (api.S.alive) { api.send({ t: 'ov', a: 'ghost' }); api.unbody(); } else if (!menu) api.send({ t: 'ov', a: 'body', x: G.x, z: G.z, yaw: G.yaw }); return; }
    if (!on() || api.screen()) return; if (e.code === 'KeyQ') { openMenu(!menu); return; } if (e.code === 'Escape') { if (menu) openMenu(false); else if (armed) armed = null; else api.show('pause'); return; } if (menu) return;
    const L = ids(), ask = (a) => { if (L.length) api.send({ t: 'ov', a, ids: L }); };
    if (e.code === 'KeyZ') { const all = [...api.people.values()].filter((p) => p.cap !== 'dead' && !p.name), mine = all.filter((p) => p.fac === api.S.fac), n = sel.size; sel.clear(); for (const p of n === mine.length && n ? all : mine.length ? mine : all) sel.add(p.id); }
    else if (e.code === 'KeyX') ask('stop'); else if (e.code === 'KeyH') ask('heal'); else if (e.code === 'KeyK') ask('kill'); else if (e.code === 'Delete' || e.code === 'Backspace') { ask('del'); sel.clear(); }
    else if (e.code === 'KeyF') { fight = !fight; api.send({ t: 'ov', a: 'fight', on: fight ? 1 : 0 }); }
  });
}
const geo = new THREE.OctahedronGeometry(0.1), mat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.9, fog: false });
function showMarks() { let n = 0; for (const i of sel) { const p = api.people.get(i); if (!p || p.cap === 'dead') { if (!p) sel.delete(i); continue; } const m = marks[n] || (marks[n] = new THREE.Mesh(geo, mat)); if (!m.parent) { m.renderOrder = 999; m.frustumCulled = false; api.scene.add(m); } m.visible = true; m.position.set(p.x, (p.y || 0) + 2.15, p.z); m.rotation.y += 0.03; n++; } for (; n < marks.length; n++) marks[n].visible = false; }
// every frame the lab is the game: true when the camera is the overseer's
export function frame(dt) {
  const now = on(); if (!SANDBOX) return false; const cam = api.camera;
  if (now && !was) { /* take over from wherever the picture was */ const p = cam.position; G.x = Math.max(-128, Math.min(128, p.x)); G.z = Math.max(-98, Math.min(98, p.z)); G.h = Math.max(1.6, Math.min(40, p.y - land.at(G.x, G.z) + 1.5)); cam.getWorldDirection(dir); G.yaw = Math.atan2(dir.x, dir.z); G.pitch = Math.asin(Math.max(-1, Math.min(1, dir.y))); document.getElementById('cross')?.classList.add('off'); }
  if (now !== was) document.body.classList.toggle('ghost', now);
  if (!now && was) { sel.clear(); armed = null; if (menu) { menu = false; panel.hidden = true; } api.send({ t: 'ov', a: 'eye', on: 0 }); } was = now;
  info.hidden = help.hidden = !SANDBOX || api.mode() !== 'play' || !api.S.fac || !!api.screen(); dot.hidden = !now || !!api.screen() || menu; for (const m of marks) if (!now) m.visible = false;
  if (!now) { if (!help.hidden) { info.hidden = true; help.textContent = 'P  Leave your body and oversee the room'; } return false; }
  if (free()) { const k = api.keys, v = (k.has('ShiftLeft') ? 26 : 9) * dt, f = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0), s = (k.has('KeyA') ? 1 : 0) - (k.has('KeyD') ? 1 : 0), u = (k.has('Space') ? 1 : 0) - (k.has('KeyC') || k.has('ControlLeft') ? 1 : 0);
    look(); const p = { x: G.x + (dir.x * f + Math.cos(G.yaw) * s) * v, z: G.z + (dir.z * f - Math.sin(G.yaw) * s) * v, y: 0 }; let h = G.h + (dir.y * f + u) * v;
    /* in short steps, so that nothing thin is stepped through */ const n = Math.max(1, Math.ceil(Math.hypot(p.x - G.x, p.z - G.z) / 0.25)), sx = (p.x - G.x) / n, sz = (p.z - G.z) / n; for (let i = 0; i < n; i++) { p.x = G.x + sx; p.z = G.z + sz; p.y = Math.max(0, G.h - 0.5); collide(p, 0.4); G.x = Math.max(-129, Math.min(129, p.x)); G.z = Math.max(-99, Math.min(99, p.z)); }
    G.h = Math.max(groundAt(G.x, G.z, Math.max(h, G.h) + 0.3) + 0.5, Math.min(45, h)); }
  look(); const y = land.at(G.x, G.z) + G.h; cam.position.set(G.x, y, G.z); cam.up.set(0, 1, 0); cam.lookAt(G.x + dir.x, y + dir.y, G.z + dir.z); if (cam.fov !== 64 || cam.near !== 0.07) { cam.fov = 64; cam.near = 0.07; cam.updateProjectionMatrix(); }
  if ((sendT -= dt) <= 0) { sendT = 0.25; api.send({ t: 'ov', a: 'eye', on: 1, x: G.x, z: G.z }); }
  showMarks(); const n = ids().length; info.innerHTML = `<b>Base</b><br>Selected: ${n}<br>Placing: ${armed ? label(armed) : 'nothing'}<br>Fighting: ${fight ? 'on' : 'off'}`;
  help.textContent = armed ? 'Click  Put it down      Right click  Stop placing      Q  Spawn list' : 'Q  Spawn list      Click  Select      Shift click  Add      Z  Select all      Right click  Move, attack or pick up      X  Stop      H  Heal      K  Kill      Del  Remove      F  Fighting      P  Step in      WASD Space C  Fly';
  return true;
}
