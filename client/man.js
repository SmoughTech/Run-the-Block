// Builds a person out of people.bin: one skinned body for drawing, and the same triangles cut into the game's fourteen parts for wounds.
import * as THREE from 'three';
import { PART_NAMES } from '../shared/config.js';
import { buildSkeleton, giveHands } from '../shared/rig.js';
import { wearing } from './wardrobe.js';
import { WAR } from '../shared/mode.js';
const raw = await (await fetch('/people.bin')).arrayBuffer(), view = new DataView(raw), hl = view.getUint32(0, true), HEAD = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, hl))), N = HEAD.n; let at = 4 + hl;
const u8 = (n) => { const a = new Uint8Array(raw, at, n); at += n; return a; }, POS = new Int16Array(raw, at, N * 9); at += N * 18; const WT = u8(N * 12), BONE = u8(N * 12), COL = u8(N * 3), SLOT = u8(N), OWN = u8(N);
// the ankles and the toes come after the hands in the list of bones
export const FEET = (rig) => [rig.foot.L, rig.toe.L, rig.foot.R, rig.toe.R]; const rest = buildSkeleton(), fingers = giveHands(rest); rest.body.position.y = 0.9; rest.root.updateMatrixWorld(true);
export const INV = [...PART_NAMES.map((n) => rest.parts[n].node), ...fingers, ...FEET(rest)].map((o) => o.matrixWorld.clone().invert()), HAND_OF = { 7: 14, 9: 21 }; // a left and a right hand draw themselves until the forearm is gone
const lin = (hex, k = 1, m = 1) => { const c = new THREE.Color(hex), l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; return [l + (c.r - l) * k, l + (c.g - l) * k, l + (c.b - l) * k].map((v) => v * m); }, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const A = (g, k, a, s, n) => g.setAttribute(k, new THREE.BufferAttribute(a, s, n));
function build(L, W) { // L: which triangles. W: whose colours
  const S = lin(W.skin, 0.85), H = lin(W.hair, 0.85), T = lin(W.top, 0.85, 0.74), D = T.map((v) => v * 0.52), P = lin(W.pants, 0.8).map((v) => 0.012 + v * 1.15), M = lin(W.trim, 0.9, 0.85), stub = W.stubble ? mix(S.map((v) => v * 0.55), H, 0.3) : S, glove = [0.03, 0.031, 0.034];
  const C = [S, W.bald ? S : W.buzz ? mix(S.map((v) => v * 0.6), H, 0.55) : H.map((v) => v * 0.8), stub, W.bald ? stub : mix(S, H, 0.22), stub, stub, H, T, P, M, W.collar || [0.58, 0.565, 0.52], D, W.gloves ? glove : S, lin(W.shoe, 0.9), null, [1, 1, 1], lin(W.mark || 0xd9b04a)];
  const n = L.length, pos = new Float32Array(n * 9), wt = new Uint8Array(n * 12), bone = new Uint8Array(n * 12), col = new Float32Array(n * 9), own = new Uint8Array(n), more = PART_NAMES.map(() => []);
  L.forEach((i, o) => {
    for (let k = 0; k < 9; k++) pos[o * 9 + k] = POS[i * 9 + k] / 16000; wt.set(WT.subarray(i * 12, i * 12 + 12), o * 12); bone.set(BONE.subarray(i * 12, i * 12 + 12), o * 12); own[o] = OWN[i]; const c = C[SLOT[i]], skin = SLOT[i] < 6 && (SLOT[i] !== 1 || W.bald); let r = [0, 1, 2].map((k) => (COL[i * 3 + k] / 127.5) ** 2);
    if (skin) { const l = r[0] * 0.3 + r[1] * 0.59 + r[2] * 0.11; const lip = r[0] > r[1] * 1.45; r = lip ? [0.8, 0.68, 0.66] : r.map((v) => 0.42 + 0.58 * (v * 0.15 + 0.85 * l)); } for (let k = 0; k < 3; k++) { const v = c ? c[k] * r[k] : 0.012 + r[k] * 2.1; col[o * 9 + k] = col[o * 9 + 3 + k] = col[o * 9 + 6 + k] = v; }
    // a part that draws itself takes a little of its neighbours along, so that no gap opens where they meet
    if (own[o] < 14) for (let q = 0; q < 14; q++) { let w = 0; for (let k = 0; k < 12; k++) if (bone[o * 12 + k] === q) w = Math.max(w, wt[o * 12 + k]); if (q === own[o] || w > 26) more[q].push(o); }
  });
  // the shoes go with the ankle and not with the shin, and their fronts with the toes
  for (let v = 0; v < n * 3; v++) { const y = pos[v * 3 + 1], z = pos[v * 3 + 2]; if (y > 0.17) continue; const f = 1 - THREE.MathUtils.smoothstep(y, 0.085, 0.17), t = y < 0.12 ? THREE.MathUtils.smoothstep(z, 0.115, 0.155) : 0; for (let k = 0; k < 4; k++) { const b = bone[v * 4 + k], w = wt[v * 4 + k]; if (!w || (b !== 11 && b !== 13)) continue; const at = b === 11 ? 28 : 30, free = [0, 1, 2, 3].filter((q) => !wt[v * 4 + q] && q !== k); if (free.length < 2) { bone[v * 4 + k] = f > 0.5 ? at : b; break; } const F = Math.round(w * f), O = Math.round(F * t); wt[v * 4 + k] = w - F; wt[v * 4 + free[0]] = F - O; bone[v * 4 + free[0]] = at; wt[v * 4 + free[1]] = O; bone[v * 4 + free[1]] = at + 1; break; } }
  const body = new THREE.BufferGeometry(); A(body, 'position', pos, 3); A(body, 'color', col, 3); A(body, 'skinIndex', bone, 4); A(body, 'skinWeight', wt, 4, true); body.computeVertexNormals();
  return { body, own, more, pos, col };
}
function part(X, L, q) { const p = new Float32Array(L.length * 9), c = new Float32Array(L.length * 9); L.forEach((i, o) => { p.set(X.pos.subarray(i * 9, i * 9 + 9), o * 9); c.set(X.col.subarray(i * 9, i * 9 + 9), o * 9); }); const g = new THREE.BufferGeometry(); A(g, 'position', p, 3); A(g, 'color', c, 3); g.applyMatrix4(INV[q]); g.computeVertexNormals(); return g; }
const tris = (names, keep) => { const L = []; for (const n of names) { const s = HEAD.p[n]; if (!s) { console.warn('no piece', n); continue; } for (let i = s[0]; i < s[0] + s[1]; i++) if (!keep || keep(i, n)) L.push(i); } return L; };
// the same man from far off: a few flat colours
function far(W) { const c = (a) => new THREE.Color(...a), T = lin(W.top, 0.85, 0.74), hat = W.head.find((n) => ['cap', 'beanie', 'scarf', 'scrub', 'peaked', 'helmet', 'fedora', 'hood'].includes(n)), S = lin(W.skin, 0.85, 0.62); return { top: c(T), arm: c(W.body.includes('arms') ? S : T), pants: c(lin(W.pants, 0.8).map((v) => 0.012 + v * 1.15)), skin: c(W.head.includes('bandana') ? lin(W.trim, 0.9, 0.7) : S), vest: W.vested, cap: W.helm ? c(W.helm) : c(!hat ? (W.bald ? S : lin(W.hair, 0.85, 0.8)) : hat === 'helmet' ? [0.06, 0.065, 0.07] : hat === 'peaked' ? [0.012, 0.018, 0.045] : hat === 'hood' || hat === 'scrub' || hat === 'fedora' ? T : lin(W.trim, 0.9, 0.85)) }; }
const men = new Map();
export function man(d) { // d: what the server says about somebody
  const K = d.l ? d : null, v = d.s % 28, key = (d.u || '') + (K ? d.f + JSON.stringify([d.o, d.l, d.w, d.m]) : d.f + (d.h || '') + v); let m = men.get(key); if (m) return m;
  const W = wearing(d.f, v, d.h || 0, K, d.u || ''), h = 'h' + W.face + '/', names = [...W.head.map((n) => h + n), ...W.body], L = tris(names, W.longHat ? (i, n) => !n.endsWith('/scarf') || Math.min(POS[i * 9 + 1], POS[i * 9 + 4], POS[i * 9 + 7]) > 1.722 * 16000 : null); /* no knot sticking out through the hair */ if (W.longHat) L.push(...tris([h + 'under'])); // long hair shows below a hat
  const X = build(L, W); m = { body: X.body, own: X.own, geo: {}, top: W.top, pants: W.pants, skin: W.skin, vested: W.vested, fat: W.fat, tag: W.tag, far: far(W) };
  for (const q in HAND_OF) { let g; Object.defineProperty(m, 'hand' + q, { get: () => (g ??= part(X, [...X.more[q], ...[...X.own.keys()].filter((i) => X.own[i] === HAND_OF[q])], q)) }); }
  PART_NAMES.forEach((n, q) => { let g; Object.defineProperty(m.geo, n, { enumerable: true, get: () => (g ??= part(X, X.more[q], q)) }); }); men.set(key, m); if (men.size > 220) men.delete(men.keys().next().value); return m;
}
// the shared body without the parts that now draw themselves
export function without(look, gone) { const g = new THREE.BufferGeometry(), I = []; for (const k in look.body.attributes) g.setAttribute(k, look.body.attributes[k]); look.own.forEach((p, i) => { if (!gone.has(p)) I.push(i * 3, i * 3 + 1, i * 3 + 2); }); g.setIndex(I); return g; }
// the vest you can buy, worn over whatever he has on
const vests = {}; export const vestGeo = (big) => (vests[big ? 1 : 0] ??= (() => { const L = tris(big ? ['vestfat', 'pouchesfat'] : ['vest', 'pouches']), X = build(L, { skin: 0, hair: 0, top: 0, pants: 0, trim: 0, shoe: 0 }); return part(X, L.map((_, i) => i), 2); })());
