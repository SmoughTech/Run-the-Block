// Spray paint: how a tag, a throw-up, a wildstyle and a painted-over patch are drawn, and how years of rain wear them off. Nothing here is meant to be read.
import { rng } from './geo.js';
const W = 1024, H = 512, sheet = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
// a letter in one go of the can: points on a square about 50 wide and 100 high
const HAND = {
  A: [[2, 100], [26, 4], [34, 0], [44, 100], [40, 60], [-6, 64]], E: [[48, 14], [20, 2], [6, 22], [30, 44], [8, 56], [4, 88], [30, 102], [56, 86]], K: [[8, 0], [6, 100], [8, 60], [50, 6], [18, 50], [60, 104]], M: [[0, 100], [10, 6], [28, 66], [48, 0], [56, 104]],
  N: [[2, 102], [8, 4], [44, 96], [50, -4]], O: [[30, 6], [4, 40], [16, 94], [46, 80], [48, 24], [22, 2], [40, -8]], R: [[6, 104], [10, 4], [44, 14], [36, 48], [10, 52], [54, 108]], S: [[50, 12], [20, 0], [10, 30], [46, 60], [40, 94], [0, 90]],
  T: [[-8, 12], [60, 0], [28, 6], [24, 106]], V: [[2, 2], [22, 100], [52, -10]], X: [[0, 4], [50, 100], [28, 52], [56, -4], [-2, 104]], Z: [[0, 8], [52, 2], [4, 92], [62, 98]], U: [[4, 0], [6, 80], [26, 100], [46, 76], [48, -4]],
};
const KEYS = Object.keys(HAND), letters = (r, n) => { const o = []; while (o.length < n) { const q = r.pick(KEYS); if (!o.includes(q)) o.push(q); } return o; }; // never the same letter twice, so that chance cannot spell anything ugly
// a smooth line through points, cut into short pieces
function curve(p) { const o = [], at = (i) => p[Math.max(0, Math.min(p.length - 1, i))]; for (let i = 0; i < p.length - 1; i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; for (let k = 0; k < 14; k++) { const t = k / 14, q = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); o.push([q(0), q(1)]); } } o.push(p[p.length - 1]); return o; }
// the can: a line that swells and thins as the hand slows and speeds up, with a soft edge
function line(g, p, w, r) { const c = curve(p), s = r.range(0, 9); g.lineCap = g.lineJoin = 'round'; for (const [k, a] of [[1.55, 0.22], [1, 1]]) { g.globalAlpha = a; for (let i = 1; i < c.length; i++) { g.lineWidth = w * k * (0.86 + 0.24 * Math.sin(i * 0.11 + s) + 0.1 * Math.sin(i * 0.37 + s * 3)); g.beginPath(); g.moveTo(...c[i - 1]); g.lineTo(...c[i]); g.stroke(); } } g.globalAlpha = 1; }
// a tag: tall, slanted, run together, with a long tail, and an underline, arrow or halo thrown on
export function hand(g, r, x, y, h, c, n = 4) {
  g.save(); g.translate(x, y); g.rotate(r.range(-0.13, 0.05)); g.transform(1, 0, -r.range(0.1, 0.42), 1, 0, 0); g.strokeStyle = g.fillStyle = c; const k = h / 100, wide = r.range(0.55, 1.05), w = Math.max(3, h * r.range(0.075, 0.115)); let at = 0, run = [];
  letters(r, n).forEach((q, i) => { const tall = r.range(0.75, 1.15) + (i === 0 || i === n - 1 ? 0.22 : 0), dy = r.range(-9, 9), L = HAND[q].map(([a, b]) => [(at + a * wide + r.range(-4, 4)) * k, ((b - 50) * tall + dy + r.range(-4, 4)) * k]); if (run.length && r.r() < 0.45) { line(g, run, w, r); run = []; } run.push(...L); at += 50 * wide * r.range(0.78, 1.02); });
  const e = run[run.length - 1]; if (r.r() < 0.75) run.push([e[0] + h * r.range(0.2, 0.6), e[1] + h * r.range(-0.3, 0.2)], [e[0] - h * r.range(0.3, 1.1), e[1] + h * r.range(0.12, 0.4)]); line(g, run, w, r); const X = at * k;
  if (r.r() < 0.4) { const u = h * r.range(0.62, 0.8), t = X * r.range(0.95, 1.2); line(g, [[-h * 0.15, u], [X * 0.5, u - h * 0.1], [t, u + h * 0.03]], w * 0.9, r); if (r.r() < 0.6) line(g, [[t - h * 0.17, u - h * 0.15], [t, u + h * 0.03], [t - h * 0.2, u + h * 0.16]], w * 0.9, r); }
  if (r.r() < 0.2) line(g, [[X * 0.25, -h * 0.72], [X * 0.5, -h * 0.84], [X * 0.72, -h * 0.72], [X * 0.5, -h * 0.63], [X * 0.27, -h * 0.71]], w * 0.7, r);
  for (let i = r.r() * 4 | 0; i > 0; i--) { const a = r.range(0, X), b = h * r.range(0.3, 0.5); g.fillRect(a, b, w * 0.24, h * r.range(0.15, 0.6)); } g.restore();
}
// a fat letter run into the next: each one is laid over the last, and its fill lets the wall through
function fat(g, r, n, o) {
  const L = letters(r, n), step = o.step, x0 = W / 2 - (n - 1) * step / 2, path = (q, i, dx, dy, w) => { g.save(); g.translate(x0 + i * step + dx, H / 2 + q.y + dy); g.rotate(q.a); g.transform(1, 0, q.s, 1, 0, 0); const P = q.p; g.beginPath(); g.moveTo(...P[0]); if (o.round) { for (let j = 1; j < P.length - 1; j++) g.quadraticCurveTo(...P[j], (P[j][0] + P[j + 1][0]) / 2, (P[j][1] + P[j + 1][1]) / 2); g.lineTo(...P[P.length - 1]); } else for (let j = 1; j < P.length; j++) g.lineTo(...P[j]); g.lineWidth = w; g.stroke(); g.restore(); };
  g.lineJoin = o.round ? 'round' : 'miter'; g.miterLimit = 3.4; g.lineCap = o.round ? 'round' : 'butt';
  const M = L.map((q, i) => ({ y: r.range(-22, 22), a: r.range(-0.16, 0.16), s: r.range(-0.35, 0.2), p: HAND[q].map(([a, b]) => [(a - 26) * o.wide * r.range(0.8, 1.25), (b - 50) * o.tall * r.range(0.86, 1.14)]) }));
  if (o.shade) { g.strokeStyle = o.shade; for (let k = 14; k > 0; k -= 2) M.forEach((q, i) => path(q, i, -k * 1.5, k * 1.4, o.cap + o.rim)); }
  const lay = (f) => { g.strokeStyle = o.line; f(o.cap + o.rim); g.globalCompositeOperation = 'destination-out'; f(o.cap); g.globalCompositeOperation = 'source-over'; g.globalAlpha = o.thin; g.strokeStyle = o.fill; f(o.cap); g.globalAlpha = 1; };
  const bits = o.round ? 0 : n + 3; M.forEach((q, i) => lay((w) => path(q, i, 0, 0, w)));
  for (let i = 0; i < bits; i++) { // arms and arrows that tie the letters together
    const x = r.range(120, 904), y = r.range(110, 400), a = r.pick([-0.5, 0.35, 2.7, 3.6, -1.1, 1.2]) + r.range(-0.2, 0.2), l = r.range(90, 210), b = a + r.range(-0.9, 0.9), P = [[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l], [x + Math.cos(a) * l + Math.cos(b) * l * 0.5, y + Math.sin(a) * l + Math.sin(b) * l * 0.5]], e = P[2], t = o.cap * 1.15;
    lay((w) => { g.lineWidth = w * 0.6; g.beginPath(); P.forEach((q, j) => j ? g.lineTo(...q) : g.moveTo(...q)); g.stroke(); const m = (w - o.cap) * 0.8; g.fillStyle = g.strokeStyle; g.beginPath(); g.moveTo(e[0] + Math.cos(b) * (t + m), e[1] + Math.sin(b) * (t + m)); g.lineTo(e[0] + Math.cos(b + 2.2) * (t + m), e[1] + Math.sin(b + 2.2) * (t + m)); g.lineTo(e[0] + Math.cos(b - 2.2) * (t + m), e[1] + Math.sin(b - 2.2) * (t + m)); g.closePath(); g.fill(); });
  }
}
export const throwUp = (g, r, line, fill, n = 4) => fat(g, r, n, { round: true, step: 660 / n, wide: 2.1, tall: 2.5, cap: 74, rim: 17, line, fill, thin: 0.42 });
export const wild = (g, r, line, fill, shade, n = 6) => fat(g, r, n, { step: 700 / n, wide: 2.3, tall: 3.1, cap: 34, rim: 13, line, fill, shade, thin: 0.5 });
// where the city, or a shopkeeper, rolled a paint that nearly matched over it
export function buff(g, r, x, y, w, h, c) { g.strokeStyle = c; g.lineCap = 'butt'; const n = Math.max(2, Math.round(h / 34)); for (let i = 0; i < n; i++) { g.globalAlpha = r.range(0.72, 0.95); g.lineWidth = h / n * r.range(1.02, 1.25); const v = y + (i + 0.5) * h / n; g.beginPath(); g.moveTo(x + r.range(-16, 16), v + r.range(-3, 3)); g.lineTo(x + w + r.range(-22, 22), v + r.range(-3, 3)); g.stroke(); } g.globalAlpha = 1; }
// what the weather takes: scabs of paint gone, and streaks where the rain runs
let worn; const wear = () => worn ||= (() => {
  const c = document.createElement('canvas'), w = c.width = 512, h = c.height = 256, g = c.getContext('2d'), d = g.createImageData(w, h), r = rng(71), T = Array.from({ length: 4096 }, () => r.r()), n = (x, y, p, q = p) => { const at = (i, j) => T[(i & (p - 1)) + (j & (q - 1)) * 64]; /* p, q: after how many cells it repeats, so the sheet has no seams */ const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; }, s = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = x + y + 1024, b = y - x + 1024, f = n(a / 64, b / 64, 4) * 0.46 + n(b / 16, a / 16, 16) * 0.27 + n(a / 8, b / 8, 32) * 0.15 + n(b / 4, a / 4, 64) * 0.12, run = n(x / 8, y / 64, 64, 4) * 0.6 + n(x / 16 + 3, y / 128 + 1, 32, 2) * 0.4; d.data[(y * w + x) * 4 + 3] = 255 * Math.min(1, 0.95 * s(0.5, 0.66, f) + 0.6 * s(0.52, 0.74, run) + 0.12 * r.r()); }
  g.putImageData(d, 0, 0); return c;
})();
const tmp = sheet(), tc = tmp.getContext('2d');
// one coat: drawn on its own, worn by how old it is, then put on top of what was there
export function coat(g, r, alpha, old, draw) {
  tc.setTransform(1, 0, 0, 1, 0, 0); tc.globalCompositeOperation = 'source-over'; tc.globalAlpha = 1; tc.clearRect(0, 0, W, H); draw(tc); tc.setTransform(1, 0, 0, 1, 0, 0); tc.globalCompositeOperation = 'destination-out'; const X = r.range(0, W) | 0, Y = r.range(0, H) | 0;
  tc.globalAlpha = old; for (const a of [0, -W]) for (const b of [0, -H]) tc.drawImage(wear(), X + a, Y + b, W, H); tc.globalAlpha = 1; tc.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha; g.drawImage(tmp, 0, 0); g.globalAlpha = 1;
}
// colours after some years in the sun
export const INK = ['#17181b', '#1b1a1f', '#26262a', '#2c3a55', '#d6d2c8', '#5a2a22', '#24262a'], GREY = ['#8f897d', '#7d7468', '#9a8f7e', '#77736b', '#86604f'];
export const HUE = { A: ['#7c2f27', '#8f4336', '#5f2723'], B: ['#3c5f43', '#55714c', '#2c4a38'], '': ['#33456a', '#6d6a72', '#7a6a3f', '#4d4560'] };
// a stretch of wall that has been hit for years, 1024 by 512. how: what went up, oldest first: w a wildstyle, t a throw-up, b painted over, h a few tags
export function years(g, who, seed, how, k = 1) {
  const r = rng(seed), hue = () => r.pick(HUE[who]); [...how].forEach((c, i) => { const last = i / Math.max(1, how.length - 1), alpha = k * (0.55 + 0.33 * last), old = 1 - 0.3 * last;
    if (c === 'w') { const L = r.pick(['#1a1b1f', '#c9c6bd', '#1a1b1f']); coat(g, r, alpha, old, (q) => wild(q, r, L, hue(), L[1] === 'c' ? null : hue(), 5 + (r.r() * 3 | 0))); }
    if (c === 't') { const L = r.pick(['#1a1b1f', '#1a1b1f', hue()]); coat(g, r, alpha, old, (q) => throwUp(q, r, L, r.pick(['#c4c2ba', '#b9b4a4', hue()]), 3 + (r.r() * 2 | 0))); }
    if (c === 'b') coat(g, r, alpha * 0.82, old * 0.85, (q) => { const p = r.pick(GREY); for (let j = 1 + (r.r() * 2 | 0); j >= 0; j--) { const w = r.range(230, 520), h = r.range(120, 270); buff(q, r, r.range(50, 970 - w), r.range(60, 460 - h), w, h, p); } });
    if (c === 'h') for (let j = 3 + (r.r() * 3 | 0); j > 0; j--) { const h = r.range(70, 170), n = 3 + (r.r() * 3 | 0), wd = n * h * 0.55; coat(g, r, alpha * r.range(0.75, 1.3), old, (q) => hand(q, r, r.range(60, Math.max(70, 930 - wd)), r.range(100, 410), h, r.r() < 0.45 ? hue() : r.pick(INK), n)); }
  });
}
