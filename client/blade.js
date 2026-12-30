// Sword and Bow in the game window: which way the next blow comes from, your own sword and bow answered at once (the server still
// decides what lands), the arrows in the air, and the few marks on the screen that go with them.
import * as THREE from 'three';
import { DT, FAC } from '../shared/config.js';
import { PH, DIR, SWORD, BOW, STAM, newBlade, stepBlade, stagger, withDir, overdraw, arrowStep } from '../shared/blade.js';
import { BOW_BRACE } from '../shared/rig.js';
import { shift } from '../shared/city.js';
import { scene } from './world.js';
import { arrowModel, ARROW_L } from './guns.js';

let api = null, B = newBlade(), dir = DIR.RIGHT, mx = 0, my = 0, note = '', noteT = 0, el = null, part = {};
const arrows = new Map(), HEAD = ARROW_L - BOW_BRACE; // how far ahead of where the model is put its point is

// ---- your own hands ---------------------------------------------------------------------------------------------------
// the mouse says where the blow comes from: moved left or right, from that side; pushed away, overhead; pulled back, a thrust
export function mouse(dx, dy) { mx = mx * 0.8 + dx; my = my * 0.8 + dy; if (Math.hypot(mx, my) < 12) return; dir = Math.abs(mx) > Math.abs(my) ? (mx < 0 ? DIR.LEFT : DIR.RIGHT) : my < 0 ? DIR.OVER : DIR.THRUST; }
export const dirButtons = (b) => withDir(b, dir);
// one step of it, with each command sent. can: on your feet with nothing else in hand
export function step(b, weapon, can) { const st = api.S.self?.stam; if (st !== undefined && Math.abs(st - B.st) > 12) B.st = st; /* the server's count is the true one */ return stepBlade(B, DT, b, weapon === 'sword' || weapon === 'bow' ? weapon : null, can); }
// your own body shows what your hands are doing now, not what the server last heard. frac: how far into the next step this picture is
export function own(p, frac) { const s = (p.bs ||= { ph: 0, dir: 1, k: 0, t: 0, w: 0 }); s.ph = B.ph; s.dir = B.dir; s.k = B.k; s.t = B.t + frac * DT; p.nkT = B.nk; }
const say = (s) => { note = s; noteT = 0.9; }, idle = () => { B.ph = PH.IDLE; B.t = 0; B.k = 0; };

// ---- what the server says happened ------------------------------------------------------------------------------------
// [, what, who struck, who was struck]: 1 stopped by a guard, 2 turned aside, 3 a guard beaten down, 4 an arrow knocked away
function clash([, k, a, d]) {
  const me = api.myId(); if (!me) return;
  if (a === me) { if (k === 2) { stagger(B, SWORD.parryStun); say('Parried'); api.shake(0.5); } else if (k === 1) say('Blocked'); else if (k === 3) say('Guard broken'); }
  else if (d === me) { if (k === 2) say('Parry'); else if (k === 1) { say('Blocked'); api.shake(0.35); } else if (k === 3) { stagger(B, SWORD.broke); say('Guard broken'); api.shake(0.6); } else if (k === 4) say('Arrow parried'); }
}
function arrow([, id, , x, y, z, vx, vy, vz]) { drop(id); const o = arrowModel(); scene.add(o); arrows.set(id, { x, y, z, vx, vy, vz, o, stuck: 0, life: BOW.life + 1 }); place(arrows.get(id)); }
// [, id, how, where, which way]: 0 gone, 1 standing in whatever stopped it, 2 in somebody
function arrowEnd([, id, k, x, y, z, dx, dy, dz]) { const t = arrows.get(id); if (!t) return; if (k !== 1) { drop(id); return; } Object.assign(t, { x: x + dx * 0.1, y: y + dy * 0.1, z: z + dz * 0.1, vx: dx, vy: dy, vz: dz, stuck: 25 }); place(t); }
function arrowOff([, id, x, y, z, vx, vy, vz]) { const t = arrows.get(id); if (t) Object.assign(t, { x, y, z, vx, vy, vz }); } // knocked away: from here it tumbles off the way it was sent
function drop(id) { const t = arrows.get(id); if (!t) return; scene.remove(t.o); arrows.delete(id); }
// the model is put so that its point is where the arrow is, lying the way it flies. Heights are above the ground under each place
function place(t) { const l = Math.hypot(t.vx, t.vy, t.vz) || 1, dx = t.vx / l, dy = t.vy / l, dz = t.vz / l, px = t.x - dx * HEAD, pz = t.z - dz * HEAD, py = t.y - dy * HEAD + shift(t.x, t.z, px, pz); t.o.position.set(px, py, pz); t.o.lookAt(px + dx, py + dy, pz + dz); }

// ---- every picture ----------------------------------------------------------------------------------------------------
export function frame(dt, show) {
  for (const [id, t] of arrows) { if (t.stuck > 0) { t.stuck -= dt; if (t.stuck <= 0) drop(id); continue; } t.life -= dt; if (t.life <= 0) { drop(id); continue; } arrowStep(t, dt, shift); place(t); }
  if (!el) return; const S = api.S, w = S.gun, sc = S.world?.sc; el.hidden = !show; if (!show) return; noteT = Math.max(0, noteT - dt);
  part.score.textContent = sc ? `${FAC.A.name} ${sc[0]}   ${FAC.B.name} ${sc[1]}   First to ${sc[2]}` : '';
  part.stam.style.width = B.st / STAM.max * 100 + '%'; part.note.textContent = noteT > 0 ? note : ''; part.note.style.opacity = Math.min(1, noteT * 3);
  part.ticks.hidden = w !== 'sword'; if (w === 'sword') for (let i = 0; i < 4; i++) part.tick[i].style.opacity = i === (B.ph === PH.CHARGE || B.ph === PH.SWING ? B.dir : dir) ? 1 : 0.22;
  const ov = overdraw(B), on = B.ph === PH.DRAW || B.ph === PH.CHARGE; part.draw.hidden = !on;
  if (on) { part.fill.style.width = (ov > 0 ? 1 - ov : B.k) * 100 + '%'; part.fill.style.background = ov > 0 ? '#d9694f' : B.k >= 1 ? '#8fd18a' : '#e8e4d8'; } // filling as it is drawn, green at full draw, then red and running out before it goes by itself
}

export function init(o) {
  api = o; const { EV, ON } = o; Object.assign(EV, { ba: arrow, be: arrowEnd, bd: arrowOff, bk: clash });
  const ht = EV.ht; if (ht) EV.ht = (e) => { ht(e); if (e[1] === api.myId() && (B.ph === PH.CHARGE || B.ph === PH.DRAW || B.ph === PH.BLOCK)) idle(); }; // hit: whatever you were about to do is off
  const go = ON.go; if (go) ON.go = (m) => { go(m); B = newBlade(); }; const war = ON.war; if (war) ON.war = (m) => { war(m); for (const id of [...arrows.keys()]) drop(id); };
  el = document.createElement('div'); el.hidden = true; el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;font:600 13px system-ui,sans-serif;color:#e8e4d8;text-shadow:0 1px 2px #000';
  const bar = 'position:absolute;background:#e8e4d8;box-shadow:0 0 2px #000', T = [`left:calc(50% - 34px);top:calc(50% - 7px);width:3px;height:14px`, `left:calc(50% + 31px);top:calc(50% - 7px);width:3px;height:14px`, `left:calc(50% - 7px);top:calc(50% - 34px);width:14px;height:3px`, `left:calc(50% - 2px);top:calc(50% + 29px);width:5px;height:5px;border-radius:50%`];
  el.innerHTML = '<div data-k="score" style="position:absolute;top:56px;left:0;right:0;text-align:center;white-space:pre"></div><div data-k="ticks">' + T.map((s) => `<i style="${bar};${s}"></i>`).join('') + '</div>'
    + '<div data-k="draw" style="position:absolute;left:calc(50% - 60px);top:calc(50% + 46px);width:120px;height:5px;background:rgba(0,0,0,.55)"><i data-k="fill" style="display:block;height:100%;width:0"></i></div>'
    + '<div data-k="note" style="position:absolute;left:0;right:0;top:calc(50% + 60px);text-align:center"></div>'
    + '<div style="position:absolute;left:calc(50% - 120px);bottom:26px;width:240px;height:7px;background:rgba(0,0,0,.55)"><i data-k="stam" style="display:block;height:100%;background:#d9c46a"></i></div>';
  for (const n of el.querySelectorAll('[data-k]')) part[n.dataset.k] = n; part.tick = [...part.ticks.children]; document.body.append(el);
}
