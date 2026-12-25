// The bubble craps machine: the cabinet in each hideout, the dice in its dome, and the felt you bet on.
import * as THREE from 'three';
import { TILES, machine } from '../shared/city.js';
import { WAR } from '../shared/mode.js';
import { BETS, PTS, REPEAT, room, stuck, isOff, total } from '../shared/craps.js';
import { FAC } from '../shared/config.js';
import { scene, vcMat } from './world.js';
import { box, cyl, merge, canvasTex } from './geo.js';
import * as snd from './audio.js';
const $ = (id) => document.getElementById(id), money = (n) => '$' + Math.floor(n).toLocaleString('en-US'), FLOOR = 1.0, R = 0.4, H = 0.055, _q = new THREE.Quaternion(), _p = new THREE.Vector3();
const esc = (s) => String(s).replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
// ---- the machine -----------------------------------------------------------
const pips = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
const face = (n) => new THREE.MeshStandardMaterial({ roughness: 0.25, emissive: 0x3a0606, map: canvasTex(128, 128, (c, w) => { c.fillStyle = '#c4161c'; c.fillRect(0, 0, w, w); c.strokeStyle = '#8f0d12'; c.lineWidth = 6; c.strokeRect(0, 0, w, w); c.fillStyle = '#fff'; for (const [x, y] of pips[n]) { c.beginPath(); c.arc(64 + x * 32, 64 + y * 32, 12, 0, 7); c.fill(); } }) });
const dieMat = [2, 5, 1, 6, 3, 4].map(face); // +x -x +y -y +z -z, the same way round as FACES in server/dice.js
const dieGeo = new THREE.BoxGeometry(H * 2, H * 2, H * 2), glass = new THREE.MeshStandardMaterial({ color: 0xcfe4ff, transparent: true, opacity: 0.13, roughness: 0.05, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide });
const M = {}; let pot = 0;
for (const t of TILES) if (t.kind === 'hq' && t.fac !== 'P' && !WAR) {
  const at = machine(t), g = [], DARK = 0x15171d, GOLD = 0xc9a24a, root = new THREE.Group(); root.position.set(at.x, 0, at.z);
  g.push(cyl(0.6, 0.68, 0.12, 0, 0.06, 0, 0x0c0d11), cyl(0.5, 0.56, 0.72, 0, 0.46, 0, DARK), cyl(0.68, 0.52, 0.12, 0, 0.84, 0, 0x22252e), cyl(0.5, 0.68, 0.09, 0, 0.945, 0, DARK), cyl(R + 0.045, R + 0.06, 0.035, 0, FLOOR - 0.005, 0, GOLD, 0, 0, 0, 32), cyl(R + 0.005, R + 0.005, 0.01, 0, FLOOR + 0.0095, 0, 0x14603c, 0, 0, 0, 32));
  for (let i = 0; i < 8; i++) { const p = box(0.32, 0.012, 0.13, 0, 0, 0, i % 2 ? 0x2f78c8 : 0x2aa070); p.rotateX(0.46).translate(0, 0.957, 0.555).rotateY((i + 0.5) * Math.PI / 4); g.push(p); } // a screen for each seat
  const body = new THREE.Mesh(merge(g), vcMat); body.castShadow = body.receiveShadow = true; root.add(body);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R + 0.055, 0.012, 6, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(FAC[t.fac].color).multiplyScalar(2.4) })); ring.position.y = FLOOR + 0.02; root.add(ring); const foot = ring.clone(); foot.scale.setScalar(1.36); foot.position.y = 0.13; root.add(foot);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(R + 0.03, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), glass); dome.position.y = FLOOR; dome.renderOrder = 5; root.add(dome);
  const sign = canvasTex(512, 128, () => {}), screen = new THREE.MeshBasicMaterial({ map: sign }); screen.color.setScalar(1.5);
  for (const s of [1, -1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.32), screen); b.position.set(s * 0.03, 2.35, 0); b.rotation.y = s * Math.PI / 2; root.add(b); }
  root.add(new THREE.Mesh(merge([box(0.05, 0.4, 1.38, 0, 2.35, 0, DARK), box(0.03, 1.05, 0.03, 0, 3.05, 0.5, 0x3a3d45), box(0.03, 1.05, 0.03, 0, 3.05, -0.5, 0x3a3d45)]), vcMat));
  const dice = [-1, 1].map((s) => { const d = new THREE.Mesh(dieGeo, dieMat); d.castShadow = true; d.position.set(s * 0.12, FLOOR + 0.015 + H, 0.02 * s); d.rotation.y = s * 0.6; root.add(d); return d; });
  scene.add(root); M[t.fac] = { at, dice, sign, roll: null, drawn: -1 };
}
function paintSign(m) { const c = m.sign.image.getContext('2d'); c.fillStyle = '#0a0c12'; c.fillRect(0, 0, 512, 128); c.textAlign = 'center'; c.fillStyle = '#ffcf5a'; c.font = '600 34px Bahnschrift, Arial'; c.fillText('BUBBLE CRAPS JACKPOT', 256, 44); c.fillStyle = '#fff'; c.font = '700 64px Bahnschrift, Arial'; c.fillText(money(pot), 256, 108); m.sign.needsUpdate = true; m.drawn = pot; }
export function setPot(v) { pot = v || 0; }
export function rolled([, f, frames, hits]) { const m = M[f]; if (m) m.roll = { frames, hits: [...hits], t: 0 }; }
export const nearMachine = (fac, p) => { const m = M[fac]; return !!m && Math.hypot(m.at.x - p.x, m.at.z - p.z) < 2.4; };
export function updateCraps(dt, eye) {
  for (const f in M) {
    const m = M[f], d = Math.hypot(eye.x - m.at.x, eye.z - m.at.z), r = m.roll; if (d < 30 && m.drawn !== pot) paintSign(m); if (!r) continue;
    r.t += dt * 30; const L = r.frames, i = Math.min(L.length - 1, Math.floor(r.t)), a = L[i], b = L[Math.min(L.length - 1, i + 1)], k = Math.min(1, r.t - i);
    while (r.hits.length && r.hits[0][0] <= r.t) { const h = r.hits.shift(); snd.play('dice', m.at, h[1] / 9); }
    m.dice.forEach((o, n) => { const j = n * 7; o.position.set(a[j] + (b[j] - a[j]) * k, a[j + 1] + (b[j + 1] - a[j + 1]) * k, a[j + 2] + (b[j + 2] - a[j + 2]) * k).multiplyScalar(0.001); o.position.y += FLOOR + 0.015; o.quaternion.set(a[j + 3], a[j + 4], a[j + 5], a[j + 6]).normalize(); _q.set(b[j + 3], b[j + 4], b[j + 5], b[j + 6]).normalize(); o.quaternion.slerp(_q, k); });
    if (i >= L.length - 1) m.roll = null;
  }
}
// where to look from while playing: over the dome from your side of it, with the dome above the felt
export function seatView(fac, p, cam) { const m = M[fac]; if (!m) return; const dx = p.x - m.at.x, dz = p.z - m.at.z, l = Math.hypot(dx, dz) || 1; cam.position.set(m.at.x + dx / l * 0.95, FLOOR + 1.3, m.at.z + dz / l * 0.95); _p.set(m.at.x + dx / l * 0.42, FLOOR - 0.3, m.at.z + dz / l * 0.42); cam.lookAt(_p); }

// ---- the felt ----------------------------------------------------------------
const NAME = { 4: '4', 5: '5', 6: 'SIX', 8: '8', 9: 'NINE', 10: '10' }, CHIPS = [1, 5, 25, 100, 500]; let S = null, chip = 5, send = null, cells = {}, flashT = 0;
const cell = (k, label, sub = BETS[k][1], cls = '') => `<button class="bet ${cls}" data-b="${k}"><b>${label}</b><small>${sub}</small><i hidden></i></button>`;
const dieSvg = (n) => `<svg viewBox="-2 -2 4 4">${pips[n].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".42"/>`).join('')}</svg>`, pair = (a, b) => `<span class="dd">${dieSvg(a)}${dieSvg(b)}</span>`;
export function build(sender, leave) {
  send = sender; const hops = []; for (let a = 1; a < 7; a++) for (let b = a; b < 7; b++) hops.push(`hop${a}${b}`);
  $('felt').innerHTML = `
  <div class="col"><div class="nums">${PTS.map((n) => `<div class="num" data-n="${n}"><h4>${NAME[n]}</h4>${cell('l' + n, 'Lay', '')}${cell('b' + n, 'Buy', '')}${cell('p' + n, 'Place')}${cell('co' + n, 'Come', '')}${cell('do' + n, "Don't", '')}</div>`).join('')}</div>
    <div class="r2">${cell('come', 'COME')}${cell('dcome', "Don't come")}</div><div class="r3">${cell('field', 'FIELD', '3 4 9 10 11, 2 pays double, 12 triple')}${cell('big6', 'Big 6')}${cell('big8', 'Big 8')}</div><div class="r2">${cell('pass', 'PASS LINE')}${cell('passo', 'Odds')}</div><div class="r2">${cell('dpass', "DON'T PASS")}${cell('dpasso', 'Odds')}</div></div>
  <div class="col"><h5>Hardways</h5><div class="g4">${[4, 6, 8, 10].map((n) => cell('h' + n, pair(n / 2, n / 2))).join('')}</div><h5>One roll</h5><div class="g3">${['any7', 'anyc', 'yo', 'acedeuce', 'aces', 'boxcars', 'ce', 'horn', 'world'].map((k) => cell(k, BETS[k][0])).join('')}</div><h5>Hops: pairs pay 30 to 1, the rest 15 to 1</h5><div class="g7">${hops.map((k) => cell(k, pair(+k[3], +k[4]), '', 'hop')).join('')}</div></div>
  <div class="col"><h5>Before a seven</h5><div class="g3">${['small', 'tall', 'all'].map((k) => cell(k, BETS[k][0], `<em></em> ${BETS[k][1]}`)).join('')}</div><div class="g2">${cell('dd', BETS.dd[0], '<em></em> 3 to 6 pairs: 4, 8, 15, 100')}${cell('fire', BETS.fire[0], '<em></em> 4 or more points: 24, 249, 999')}</div><h5>Repeaters</h5><div class="g5">${Object.keys(REPEAT).map((n) => cell('r' + n, n, `<em></em> ${REPEAT[n][1]} to 1`)).join('')}</div>${cell('jack', 'JACKPOT <span id="crpot"></span>', '<em></em> $5 a shooter. Six different points takes it all, five 10%, four 2%', 'jack')}</div>`;
  cells = {}; for (const b of $('felt').querySelectorAll('.bet')) { cells[b.dataset.b] = b; const D = BETS[b.dataset.b]; b.title = `${D[0]}: ${D[1]}. Right click takes it down`; }
  $('felt').addEventListener('click', (e) => { const b = e.target.closest('.bet'); if (b) { send({ t: 'cb', k: b.dataset.b, a: b.dataset.b === 'jack' ? 5 : chip }); b.blur(); } });
  $('felt').addEventListener('contextmenu', (e) => { e.preventDefault(); const b = e.target.closest('.bet'); if (b) send({ t: 'cb', k: b.dataset.b, a: -1 }); });
  $('chips').innerHTML = CHIPS.map((c) => `<button class="chip c${c}" data-c="${c}">${c}</button>`).join(''); const pick = (c) => { chip = c; for (const b of $('chips').children) b.classList.toggle('on', +b.dataset.c === c); }; pick(5);
  $('chips').addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (c) { pick(+c.dataset.c); snd.play('chip'); c.blur(); } });
  for (const [id, f] of [['crroll', roll], ['cragain', () => send({ t: 'ca' })], ['crclear', () => send({ t: 'cc' })], ['crleave', leave]]) $(id).addEventListener('click', () => { $(id).blur(); f(); });
}
export const roll = () => send({ t: 'cg' });
export function refuse(why) { $('crsay').textContent = why; $('crsay').className = 'warn'; clearTimeout(flashT); flashT = setTimeout(() => S && say(), 2200); }
function say() { const o = S.out, e = $('crsay'); e.className = o && o.pay > 0 ? 'good' : ''; e.textContent = S.busy ? 'No more bets' : S.go ? `Dice go in ${S.go}` : S.last && o ? `${S.last[0] + S.last[1]}. ${S.said}.${o.pay > 0 ? ` You get ${money(o.pay)}` : o.lost ? ` You lose ${money(o.lost)}` : ''}` : S.said; }
export function state(m) {
  const old = S; S = m; const B = m.bets, T = { point: m.pt, made: m.made, rolls: m.rolls, seen: m.seen }; if (old && total(old.bets) !== total(B) && !m.out) snd.play('chip'); if (m.out && m.out.pay > 0) snd.play('cash');
  const won = new Set((m.out ? m.out.won : []).map((w) => w[0])), fell = new Set(m.out ? m.out.fell : []);
  for (const k in cells) {
    const e = cells[k], trav = /^[cd]o\d/.test(k), n = k.replace(/^\D+/, ''), base = trav ? k[0] + n : '', flat = trav ? B[base] || 0 : 0, v = (B[k] || 0) + flat, r = room(T, B, k), i = e.querySelector('i');
    e.disabled = m.busy; e.classList.toggle('shut', !v && typeof r === 'string'); e.classList.toggle('off', v > 0 && isOff(T, k)); e.classList.toggle('lock', v > 0 && stuck(T, k)); i.textContent = v || ''; i.hidden = !v;
    if (trav) e.querySelector('small').textContent = v ? `+${B[k] || 0} odds` : '';
    if (m.out) { const hit = won.has(k) || won.has(base), out = !hit && (fell.has(k) || fell.has(base)); e.classList.remove('won', 'fell'); if (hit || out) { void e.offsetWidth; e.classList.add(hit ? 'won' : 'fell'); } }
  }
  for (const e of $('felt').querySelectorAll('.num')) e.classList.toggle('on', +e.dataset.n === m.pt);
  const got = (k, s) => { cells[k].querySelector('em').textContent = s; }, has = (L) => L.map((x) => (m.seen.includes(x) ? x : '·')).join(' ');
  got('small', has([2, 3, 4, 5, 6])); got('tall', has([8, 9, 10, 11, 12])); got('all', `${m.seen.length} of 10`); got('dd', m.pairs.length ? `${m.pairs.length} so far.` : ''); got('fire', m.made.length ? `${m.made.length} made.` : ''); got('jack', m.made.length ? `Points made: ${m.made.join(' ')}.` : ''); for (const n in REPEAT) got('r' + n, `${m.count[n] || 0}/${REPEAT[n][0]}`);
  $('crpot').textContent = money(m.pot); $('crcash').textContent = money(m.cash); $('crbets').textContent = money(total(B)); $('crpt').textContent = m.pt ? `ON ${m.pt}` : 'OFF'; $('crpt').classList.toggle('on', !!m.pt); $('crhist').innerHTML = m.hist.map(([a, b]) => `<span class="${a + b === 7 ? 'gone' : a === b ? 'warn' : ''}">${a + b}</span>`).join('');
  $('crwith').innerHTML = m.with.map(([n, v]) => `${esc(n)} ${v ? money(v) : ''}`).join(', '); $('crroll').disabled = m.busy || m.go > 0 || !total(B); say();
}
