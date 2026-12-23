// Before the city: the studio card with somebody running across it, then the start page with
// your character on the pavement beside it. The same page opens from the pause menu.
import * as THREE from 'three';
import { $, esc } from './hud.js';
import { Person, gunModel } from './people.js';
import { scene } from './world.js';
import { FAC, SPEED, WEAPONS, PART_NAMES } from '../shared/config.js';
import { aveX, stZ, AVE_W, ST_W, SW, paved } from '../shared/city.js';
import { flash, tracer, spray, splat, rand, V } from './fx.js';
import { F } from '../shared/protocol.js';
import { phaseStep } from '../shared/rig.js';
import { NODES, NODE, LOOK, levelOf, xpFor, pointsLeft, canUnlock, chain, fitName, winTier, WIN_TIERS } from '../shared/classes.js';
import { play, unlock } from './audio.js';
const X = aveX(5) + AVE_W / 2 + 1.5, Z = (stZ(8) + stZ(9)) / 2, STAND = [X, Z + 4]; let send, P = null, tab = 'play', fac = 'A', doll = null, runner = null, t = 0, spin = 0, drag = null, inCity = () => false;
export const profile = () => P;
const hex = (c) => '#' + c.toString(16).padStart(6, '0'), desc = (f) => ({ i: 0, f, s: 3, n: 'you', r: 0, p: '0'.repeat(14), e: [], d: 0, b: 0, h: 0, o: P?.o || '', l: P?.l || [2, 0, 0, 0, 0, 0, 0], w: winTier(P?.wins), m: 0 });
const drop = (p) => { if (p) p.dispose(); return null; };
export function setup(o) {
  send = o.send; inCity = o.inCity; for (const b of document.querySelectorAll('#tabs button')) b.addEventListener('click', () => { o.sound(); open(b.dataset.t); });
  $('tree').addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (!b || !P) return; const id = b.dataset.i, own = !id || P.u.includes(id); send({ t: own ? 'wr' : 'ul', i: id }); if (!own) send({ t: 'wr', i: id }); play(own ? 'click' : 'good'); });
  $('looks').addEventListener('click', (e) => { const b = e.target.closest('button[data-k]'); if (!b || !P) return; const l = [...P.l]; l[+b.dataset.k] = +b.dataset.v; P.l = l; send({ t: 'lk', l }); play('click'); draw(); });
  $('sidesee').addEventListener('click', (e) => { const b = e.target.closest('button[data-f]'); if (b) { fac = b.dataset.f; draw(); } });
  $('menu').addEventListener('pointerdown', (e) => { if (e.target === $('menu') || e.target.classList.contains('stage')) drag = e.clientX; }); addEventListener('pointermove', (e) => { if (drag !== null) { spin += (e.clientX - drag) * 0.01; drag = e.clientX; } }); addEventListener('pointerup', () => { drag = null; });
}
export function got(m) { P = m; draw(); }
export function xp(v) { if (P && P.xp !== v) { P.xp = v; draw(); } }
export function open(to = tab) { tab = to; for (const b of document.querySelectorAll('#tabs button')) b.setAttribute('aria-selected', b.dataset.t === tab); for (const k of ['play', 'char', 'skills', 'settings']) $('t-' + k).hidden = k !== tab; $('menu').dataset.t = tab; $('setbox').append(document.querySelector('.opts'), document.querySelector('.keys')); draw(); }
function draw() {
  doll = drop(doll); $('gofirst').textContent = inCity() ? 'Back to the street' : 'Start'; $('gofirst').disabled = !P; if (!P) { $('level').innerHTML = ''; $('tree').innerHTML = $('looks').innerHTML = '<p class="hint">Waiting for the server…</p>'; return; }
  const L = levelOf(P.xp), a = xpFor(L), b = xpFor(L + 1), left = pointsLeft(P), next = WIN_TIERS.find((n) => n > P.wins);
  $('level').innerHTML = `<div><b>Level ${L}</b><span>${P.xp - a} of ${b - a} XP</span></div><div class="meter"><i style="width:${(P.xp - a) / (b - a) * 100}%"></i></div><p>${esc(fitName(P.o, fac))}${left ? `. <em>${left} point${left === 1 ? '' : 's'} to spend</em>` : ''}${P.wins ? `. ${P.wins} war${P.wins === 1 ? '' : 's'} won` : ''}${P.title ? `. ${esc(P.title)}` : ''}</p>`;
  $('guns').innerHTML = Object.values(WEAPONS).map((w) => `<span class="${L >= w.lvl ? 'got' : ''}">${w.name}${L >= w.lvl ? '' : ` <i>level ${w.lvl}</i>`}</span>`).join(''); $('points2').textContent = `${left} point${left === 1 ? '' : 's'} to spend. You get one every level, and what you unlock is yours for good. Only what you are wearing works.`;
  const card = (n) => { const own = P.u.includes(n.id), on = P.o === n.id, can = canUnlock(P, n.id), via = P.o && chain(P.o).includes(n.id); return `<button data-i="${n.id}" class="node t${n.tier}${on ? ' on' : own ? ' own' : ''}${via && !on ? ' via' : ''}" ${own || can ? '' : 'disabled'}><b>${esc(fac === 'P' ? n.pol : n.name)}</b><span>${esc(n.about)}</span><em>${on ? 'Wearing' : own ? 'Wear' : n.need && !P.u.includes(n.need) ? `After ${esc(fac === 'P' ? NODE[n.need].pol : NODE[n.need].name)}, ${n.cost} points` : `${can ? 'Unlock' : 'Needs'} ${n.cost} points`}</em></button>`; };
  $('tree').innerHTML = NODES.filter((n) => !n.need).map((c) => `<div class="branch"><div class="twigs">${NODES.filter((n) => n.need === c.id).map((s) => `<div>${NODES.filter((n) => n.need === s.id).map(card).join('')}${card(s)}</div>`).join('')}</div>${card(c)}</div>`).join('') + `<button data-i="" class="ghost plain${P.o ? '' : ' on'}">${P.o ? 'Change back into ' + fitName('', fac).toLowerCase() : 'You are in ' + fitName('', fac).toLowerCase()}</button>`;
  $('looks').innerHTML = LOOK.map((k, i) => `<fieldset><legend>${k.name}</legend>${Array.from({ length: k.n }, (_, v) => `<button type="button" data-k="${i}" data-v="${v}" aria-pressed="${P.l[i] === v}" ${k.swatch ? `class="sw" style="background:${hex(k.swatch[v])}" aria-label="${k.name} ${v + 1}"` : ''}>${k.swatch ? '' : k.names[v]}</button>`).join('')}</fieldset>`).join('');
  $('sidesee').innerHTML = ['A', 'B', 'P'].map((f) => `<button type="button" data-f="${f}" aria-pressed="${f === fac}">${FAC[f].name[0] + FAC[f].name.slice(1).toLowerCase()}</button>`).join(''); $('wins').textContent = next ? `Your next winner's patch comes at ${next} war${next === 1 ? '' : 's'} won. You have ${P.wins}.` : 'You have every winner\'s patch.';
}
// ---- the studio card: he runs for it, and somebody is waiting round the corner ----
const FACE = X + 2, CORNER = stZ(9) - ST_W / 2 - SW, RUN = SPEED.sprint * 0.82, CUT = 3.2, HIT = CORNER - 2.5, BLAST = CUT + 2.1, OVER = BLAST + 3.1, at = new THREE.Vector3(), to = new THREE.Vector3(); let killer = null, fell = null, loose = null;
const ease = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
// he is heard as if the microphone were a few steps from him, and closer as he comes
const near = (p, c) => { const dx = p.x - c.position.x, dz = p.z - c.position.z, d = Math.hypot(dx, dz) || 1, r = Math.min(d, 1.5 + d * 0.12); return { x: c.position.x + dx / d * r, z: c.position.z + dz / d * r }; };
export function intro(dt, camera, done) {
  if (!runner) { const who = (f, o, l) => new Person({ ...desc(f), i: 0, n: '', o, l }, false, null); runner = who('A', 'runner', [1, 0, 0, 0, 0, 2, 0]); killer = who('B', '', [3, 2, 0, 1, 0, 0, 0]); killer.wid = WEAPONS.shotgun.id; runner.wid = WEAPONS.pistol.id; runner.flags = F.CARRY; unlock(); }
  t += dt; $('intro').firstElementChild.style.opacity = ease((t - 0.6) / 0.6) * (1 - ease((t - 3.9) / 0.6)); const slow = t > BLAST && t < BLAST + 0.35 ? 0.55 : 1, d = dt * slow, R = runner, K = killer;
  if (t < BLAST) { R.x = X; R.y = 0; R.z = HIT - (BLAST - t) * RUN; R.yaw = R.md = 0; R.speed = RUN; R.ph += phaseStep(RUN, dt); R.cap = 'stand'; if (t > BLAST - 0.75 && !R.told) { R.told = true; play('pump', K, 1.4); } const b = Math.floor(t / 0.62); if (b !== R.puff) { R.puff = b; play('breath', near(R, camera), 1.2); } const f = Math.floor(R.ph / Math.PI); if (f !== R.foot) { R.foot = f; play('step', near(R, camera), 1.3); } }
  else {
    if (!fell) { // both barrels from two steps away
      fell = { vz: -4.6 }; K.muzzle(at); flash(at, true, true); play('shotgun', at, 1.2); K.shot('shotgun'); to.set(X, 1.25, HIT); for (let i = 0; i < 4; i++) tracer(at, to.clone().add(V(rand(-0.3, 0.3), rand(-0.2, 0.3), -7)), 200);
      const part = (n) => PART_NAMES.indexOf(n); for (let i = 0; i < 3; i++) R.hit([0, 0, part('chest'), (i - 1) * 0.08, 0.02 + (i % 2) * 0.05, 0.11, 0, 0, -1, 0.05, 1, 1]); for (const k in R.rig.j) R.rig.j[k].v.set(0, 0, 0); R.rig.j.spine.v.x = -7; R.rig.j.neck.v.x = 6; spray(to, 0, 0.12, -1, 16, 4.2, 1.2); play('splat', to); R.muzzle(at); R.wid = 0; loose = gunModel('pistol'); loose.position.copy(at); loose.rotation.set(0, R.yaw, 0); loose.children[0].castShadow = true; loose.v = V(-0.75, 2.1, 0.1); scene.add(loose);
    }
    R.cap = 'dead'; R.speed = 0; if (t > BLAST + 0.55 && !fell.down) { fell.down = true; play('land', R); splat(R.x, R.z, 0.45); } fell.vz *= Math.exp(-d * (fell.down ? 9 : 2.6)); R.z += fell.vz * d;
    if (loose && loose.v) { // his pistol: up out of his hand, a bounce, and flat on its side
      const g = loose, v = g.v; v.y -= 9.8 * d; g.position.addScaledVector(v, d); g.rotation.x += 9 * d; g.rotation.z += 6 * d; const floor = paved(g.position.x, g.position.z) + 0.02;
      if (g.position.y < floor) { g.position.y = floor; play('clatter', near(g.position, camera), v.y < -1.5 ? 1 : 0.5); if (v.y < -1.5) { v.y *= -0.28; v.x *= 0.5; v.z *= 0.5; } else { g.v = null; g.rotation.set(0, g.rotation.y + 0.8, Math.PI / 2); } }
    }
  }
  // he waits with his back to the side wall, then takes two steps out
  const out = ease((t - (BLAST - 0.62)) / 0.5), was = K.x; K.x = FACE + 1.15 - out * 2.35; K.z = CORNER + 0.55; K.yaw = -Math.PI / 2 - out * Math.PI / 2; K.md = -Math.PI / 2 - K.yaw; K.speed = dt > 0 ? Math.min(5, Math.abs(K.x - was) / dt) : 0; K.ph += phaseStep(K.speed, dt); K.flags = out > 0.05 ? F.READY : F.HALF; K.pitch = 0; if (out > 0) K.ready = Math.max(K.ready, out);
  for (const p of [R, K]) { p.update(p === R ? d : dt, 5); p.ring.visible = false; }
  if (t < CUT) { const z = Math.max(CORNER - 27, R.z + 0.6); camera.position.set(X - 6.2, 1.2, z); camera.lookAt(X, 1.75, z); fov(camera, 52); }
  else { const k = Math.max(0, t - CUT), j = t > BLAST ? Math.max(0, 0.28 - (t - BLAST)) * 0.5 : 0; camera.position.set(X - 1.7 + rand(-j, j) * 0.4, 1.5 + rand(-j, j) * 0.4, CORNER + 4.7 - k * 0.12); const z = ease((t - BLAST) / 1.6); camera.lookAt(X + 0.85 - z * 0.6, 1.2 - z * 0.35, CORNER - 1.5 - z * 2); fov(camera, 50 - 13 * z); }
  if (t > OVER) done();
}
export const introT = () => t;
export function introOver() { runner = drop(runner); killer = drop(killer); if (loose) scene.remove(loose); loose = null; fell = null; t = 0; }
// ---- the start page's street, with you on it ----
export function stage(dt, camera) {
  const wide = tab === 'skills' || tab === 'settings'; t += dt; camera.position.set(STAND[0] - 4.1, 1.35, STAND[1] - 0.2); camera.lookAt(STAND[0], 1.12, STAND[1] - (wide ? 2.2 : 1.05)); fov(camera, 44);
  if (!doll) doll = new Person(desc(fac), false, null); doll.x = STAND[0]; doll.z = STAND[1]; doll.y = 0; doll.yaw = -Math.PI / 2 - 0.25 + spin; doll.speed = 0; doll.cap = 'stand'; doll.update(dt, 4); doll.ring.visible = false; if (doll.plate) doll.plate.visible = false;
}
export function offStage() { doll = drop(doll); }
const fov = (c, v) => { if (c.fov !== v) { c.fov = v; c.updateProjectionMatrix(); } };
