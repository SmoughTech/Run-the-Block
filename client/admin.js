// The dev tool's window. It opens with the ~ key and shows nothing until the server has accepted the password.
import { $, esc, big } from './hud.js';
import { FAC, rankName } from '../shared/config.js';
import { XP_SPEEDS } from '../shared/classes.js';
import { MODES } from '../shared/mode.js';
let send, S, on = false, data = null, sure = '', sureT = 0, held = false, timer = 0; const ago = (s) => (s < 3600 ? Math.floor(s / 60) + ' min' : Math.floor(s / 3600) + ' h ' + Math.floor(s / 60) % 60 + ' min');
export function setup(s, state) {
  send = s; S = state; $('adin').addEventListener('submit', (e) => { e.preventDefault(); send({ t: 'ad', a: 'in', p: $('adpw').value }); $('adpw').value = ''; });
  $('admin').addEventListener('pointerdown', () => { held = true; }); for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, () => { setTimeout(() => { held = false; draw(); }, 0); });
  $('adbody').addEventListener('click', (e) => { const b = e.target.closest('button[data-a]'); if (!b) return; const { a, i } = b.dataset, k = a + i; if (!['unban', 'xp', 'max', 'spawn'].includes(a) && (sure !== k || performance.now() > sureT)) { sure = k; sureT = performance.now() + 4000; draw(); return; } sure = ''; send({ t: 'ad', a, i: +i }); });
}
export function open() { on = true; held = false; $('aderr').textContent = ''; draw(); if (data) send({ t: 'ad', a: 'ls' }); else $('adpw').focus(); clearInterval(timer); timer = setInterval(() => { if (data) send({ t: 'ad', a: 'ls' }); }, 1000); }
export function close() { on = false; sure = ''; clearInterval(timer); $('adpw').value = ''; $('adpw').blur(); }
export function forget() { data = null; close(); }
export function got(m) { if (!m.in) { data = null; $('aderr').textContent = m.why; if (on) { draw(); $('adpw').focus(); } return; } const note = m.note ?? data?.note; data = m; data.note = note; draw(); }
const btn = (a, i, text, ask) => { const s = sure === a + i && performance.now() < sureT; return `<button data-a="${a}" data-i="${i}" class="${s ? 'sure' : 'ghost'}">${s ? ask : text}</button>`; };
function draw() {
  if (!on || held) return; $('adin').hidden = !!data; $('adbody').hidden = !data; if (!data) return; const { p, b, s } = data;
  $('adstat').textContent = `Version ${s.v} · up ${ago(s.up)} · ${p.length} player${p.length === 1 ? '' : 's'}, ${s.people} people in the city · updates take ${s.avg} ms, ${s.max} at worst`;
  $('adlist').innerHTML = '<tr><th>Player</th><th>Side</th><th>Where</th><th>Ping</th><th></th></tr>' + p.map((q) => `<tr><td>${esc(q.n)}${q.me ? ' <i>you</i>' : q.ad ? ' <i>admin</i>' : ''}</td><td class="${q.f || 'C'}">${q.f ? FAC[q.f].name + ', ' + esc(rankName(q.f, q.r)) : 'Choosing'}</td><td>${q.x === null ? 'Not in the city' : `${esc(q.at)}${q.c ? ', in a car' : ''} <i>${q.x}, ${q.z}</i>`}</td><td>${q.k} ms</td><td>${q.me ? '' : btn('kick', q.i, 'Kick', 'Sure?') + btn('ban', q.i, 'Ban', 'Sure?')}</td></tr>`).join('');
  $('adbans').innerHTML = b.length ? '<tr><th>Banned</th><th>Since</th><th></th></tr>' + b.map((q) => `<tr><td>${esc(q.n)}</td><td>${new Date(q.d).toLocaleDateString()}</td><td>${btn('unban', q.i, 'Lift ban')}</td></tr>`).join('') : ''; $('adnote').textContent = data.note || '';
  $('adxp').innerHTML = 'Experience speed' + XP_SPEEDS.map((v, i) => `<button data-a="xp" data-i="${i}" class="${v === s.xp ? 'on' : 'ghost'}">${v}×</button>`).join('');
  $('adme').innerHTML = 'You' + btn('max', 0, 'Max level and $9,999') + btn('mine', 0, 'Reset my character', 'Back to level 1. Reset?'); $('adsp').innerHTML = 'Spawn near you' + btn('spawn', 0, 'Mamba') + btn('spawn', 1, 'Cinder') + btn('spawn', 2, 'Police');
  $('adre').innerHTML = s.going ? '<button disabled>Restarting…</button>' : Object.entries(MODES).map(([k, name], i) => (k === s.mode ? `<button class="on" disabled>Playing ${name}</button>` : btn('mode', i, `Switch to ${name}`, 'The server restarts. Switch?'))).join('') + btn('war', 0, 'Start a new war', 'This wipes businesses and money. Start?') + btn('wipe', 0, 'Wipe all progress', 'Everyone goes back to level 1. Wipe?') + btn('restart', 0, 'Restart server', 'Everyone is dropped. Restart?');
  const c = $('admap'), g = c.getContext('2d'); if (!S.world) return; big({ world: S.world, blips: [], bags: [], fac: null, alive: false }, c); g.textAlign = 'center'; g.font = '700 30px Bahnschrift, Arial'; g.lineWidth = 7; g.strokeStyle = '#05070c';
  for (const q of p) if (q.x !== null) { const x = (500 - q.x) * 1.4, y = (500 - q.z) * 1.4; g.beginPath(); g.arc(x, y, 12, 0, 7); g.fillStyle = FAC[q.f].css; g.fill(); g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 7; g.strokeStyle = '#05070c'; g.strokeText(q.n, x, y - 20); g.fillStyle = '#fff'; g.fillText(q.n, x, y - 20); }
}
