// Before the city: the studio card and the title over a fight outside a shop, then the start page with
// the fight still going behind it, and your character on the pavement when you dress them. The same page opens from the pause menu.
import { $, esc } from './hud.js';
import { Person } from './people.js';
import { fight, clearFight, overlook } from './skirmish.js';
import { FAC, WEAPONS } from '../shared/config.js';
import { aveX, stZ, AVE_W } from '../shared/city.js';
import { NODES, NODE, LOOK, levelOf, xpFor, pointsLeft, canUnlock, chain, fitName, winTier, WIN_TIERS } from '../shared/classes.js';
import { play, unlock } from './audio.js';
const X = aveX(5) + AVE_W / 2 + 1.5, Z = (stZ(8) + stZ(9)) / 2, STAND = [X, Z + 4]; let send, P = null, tab = 'play', fac = 'A', doll = null, t = 0, aside = 0, spin = 0, drag = null, inCity = () => false;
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
// ---- the opening: an empty shop front, the studio's name, both sides running in as it fades, then the title ----
const RUN_IN = 2, OVER = 8.6, ease = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }, card = (from, to) => ease((t - from) / 0.7) * (1 - ease((t - to) / 0.7));
export function intro(dt, camera, done) {
  if (!t) unlock(); t += dt; $('studio').style.opacity = card(0.7, 3); $('title').style.opacity = card(4.4, 7.7); fov(camera, 46); overlook(t, camera, aside = 0); if (t > RUN_IN) fight(dt, camera, 0.75); if (t > OVER) done();
}
export const introT = () => t;
// ---- behind the start page ----
export function stage(dt, camera) {
  t += dt; if (tab === 'char' || inCity()) { // the street, with you on it
    const wide = tab === 'skills' || tab === 'settings'; camera.position.set(STAND[0] - 4.1, 1.35, STAND[1] - 0.2); camera.lookAt(STAND[0], 1.12, STAND[1] - (wide ? 2.2 : 1.05)); fov(camera, 44);
    if (!doll) doll = new Person(desc(fac), false, null); doll.x = STAND[0]; doll.z = STAND[1]; doll.y = 0; doll.yaw = -Math.PI / 2 - 0.25 + spin; doll.speed = 0; doll.cap = 'stand'; doll.update(dt, 4); doll.ring.visible = false; if (doll.plate) doll.plate.visible = false; return;
  }
  aside += (1 - aside) * (1 - Math.exp(-dt * 1.6)); fov(camera, 46 + 10 * aside); overlook(t, camera, aside); fight(dt, camera, tab === 'play' ? 0.4 : 0.15);
}
export function offStage() { doll = drop(doll); clearFight(); }
const fov = (c, v) => { if (c.fov !== v) { c.fov = v; c.updateProjectionMatrix(); } };
