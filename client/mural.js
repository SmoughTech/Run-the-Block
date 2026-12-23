// The graffiti: every piece on the walls is drawn here rather than loaded, onto one sheet, and all of it goes up in one draw call.
import * as THREE from 'three';
import * as C from '../shared/city.js';
import { scene, lit, scatter, vcMat } from './world.js';
import { box, merge, canvasTex, rng } from './geo.js';
// ---- letters: a pen stroke for each on a 100 by 100 square, to be sprayed with a fat cap, and how wide it is
const PEN = {
  A: ['M8 98L50 4L92 98M27 66H73', 96], B: ['M16 4V96M16 4H52Q84 6 82 27Q80 48 50 48H16M50 48Q90 50 88 73Q86 96 52 96H16', 92], C: ['M86 22Q64 -2 38 8Q9 20 10 54Q12 88 44 96Q70 99 88 78', 90], D: ['M16 4V96H42Q90 92 90 50Q90 8 42 4Z', 96],
  E: ['M84 6H16V94H86M16 50H68', 88], H: ['M14 4V96M86 4V96M14 50H86', 96], I: ['M50 4V96', 42], K: ['M16 4V96M84 4L22 54M42 40L88 96', 92], L: ['M18 4V94H82', 84], M: ['M10 98V6L50 62L90 6V98', 110], N: ['M14 98V6L86 94V4', 98],
  O: ['M50 4Q10 6 10 50Q10 94 50 96Q90 94 90 50Q90 6 50 4Z', 98], R: ['M16 98V4H52Q86 6 84 30Q80 54 50 54H18M46 54L88 98', 92], S: ['M84 20Q62 -4 34 8Q8 22 24 40Q36 50 58 54Q92 62 82 80Q62 104 13 82', 90], T: ['M4 8H96M50 8V98', 92], V: ['M8 4L50 96L92 4', 94], X: ['M10 4L90 96M90 4L10 96', 92],
};
// ---- TURF is drawn by hand. Each letter: its outline, and the hole in it if it has one. A point with four numbers is a curve, with its handle first
const LETTERS = [
  { p: [[478, 96], [566, 66], [600, 118, 716, 98], [786, 118, 762, 208], [748, 262, 694, 282], [742, 350, 812, 408], [780, 440, 716, 452], [650, 392, 612, 306], [606, 372, 622, 440], [570, 458, 506, 446], [476, 330, 494, 190], [486, 150, 478, 96]], h: [[604, 176], [640, 166, 668, 172], [682, 190, 664, 216], [636, 232, 602, 230]] },
  { p: [[266, 132], [312, 112, 372, 104], [382, 150, 374, 226], [366, 330, 384, 358], [408, 376, 426, 346], [440, 280, 424, 160], [420, 120, 432, 84], [486, 84, 534, 58], [518, 120, 526, 220], [536, 344, 498, 404], [450, 470, 368, 456], [288, 440, 276, 340], [268, 250, 284, 190], [282, 160, 266, 132]] },
  { p: [[34, 72], [70, 96, 126, 92], [230, 86, 330, 40], [322, 92, 340, 146], [290, 172, 226, 176], [212, 290, 246, 424], [250, 444, 234, 466], [170, 446, 96, 462], [128, 420, 130, 370], [138, 270, 126, 186], [84, 190, 40, 226], [52, 150, 34, 72]] },
  { p: [[722, 92], [790, 104, 868, 78], [936, 58, 1000, 16], [986, 74, 1004, 134], [930, 154, 846, 166], [838, 190, 840, 214], [890, 214, 940, 190], [932, 232, 946, 282], [900, 296, 842, 296], [840, 370, 868, 436], [874, 456, 858, 478], [806, 450, 726, 462], [752, 420, 750, 366], [752, 260, 740, 178], [738, 130, 722, 92]] },
];
const trace = (g, p) => { g.moveTo(p[0][0], p[0][1]); for (const q of p.slice(1)) q.length > 2 ? g.quadraticCurveTo(...q) : g.lineTo(...q); g.closePath(); };
const star = (g, x, y, a, b) => { g.beginPath(); g.moveTo(x, y - b); g.quadraticCurveTo(x + a * 0.16, y - b * 0.16, x + a, y); g.quadraticCurveTo(x + a * 0.16, y + b * 0.16, x, y + b); g.quadraticCurveTo(x - a * 0.16, y + b * 0.16, x - a, y); g.quadraticCurveTo(x - a * 0.16, y - b * 0.16, x, y - b); g.closePath(); };
const SHEET = 2048;
const tmp = document.createElement('canvas'); tmp.width = 1024; tmp.height = 512; const tc = tmp.getContext('2d');
// a word: laid out along an arch, each letter leaning its own way and climbing over the last, with a shadow, an outline, a fill and a shine
function word(g, text, o) {
  const r = rng(o.seed), n = text.length, L = [...text].map((c, i) => ({ p: new Path2D(PEN[c][0]), w: PEN[c][1], h: 1 + r.range(-0.07, 0.07) + (i === 0 || i === n - 1 ? o.ends ?? 0.16 : 0), a: r.range(-1, 1) * (o.lean ?? 0.09), y: r.range(-12, 12) })), tot = L.reduce((q, l) => q + l.w * (o.tight ?? 0.92), 0), k = Math.min(840 / tot, 3.1), tall = o.tall ?? 3; let at = 512 - tot * k / 2;
  const cap = o.cap ?? 30;
  for (const l of L) { l.x = at + l.w * k * (o.tight ?? 0.92) / 2; at += l.w * k * (o.tight ?? 0.92); l.cy = 262 + l.y - Math.cos((l.x - 512) / 512 * 1.4) * (o.arch ?? 26) + 14; }
  // the pen is stretched along with the letter, so the stroke is laid down after the stretch is taken off again
  const stroke = (c, l, w, dx, dy) => { const m = new DOMMatrix().translate(l.x + dx, l.cy + dy).rotate(l.a * 57.3).multiply(new DOMMatrix([1, 0, o.slant ?? 0, 1, 0, 0])).scale(k, tall * l.h).translate(-50, -50), q = new Path2D(); q.addPath(l.p, m); c.lineWidth = w; c.lineJoin = o.round ? 'round' : 'miter'; c.miterLimit = 3; c.lineCap = o.round ? 'round' : 'butt'; c.stroke(q); };
  const fat = cap * 1.9, K = o.line ?? '#0d0d10'; if (o.fog) { g.save(); g.filter = 'blur(15px)'; g.strokeStyle = o.fog; for (const l of L) stroke(g, l, fat + 46, 0, 0); g.restore(); }
  if (o.halo) { g.strokeStyle = o.halo; for (const l of L) stroke(g, l, fat + 44, 0, 0); } const [sx, sy] = o.drop ?? [-1, 1.2]; g.strokeStyle = o.shade ?? K; for (let i = o.deep ?? 16; i >= 0; i--) for (const l of L) stroke(g, l, fat + 20, i * sx, i * sy);
  for (const l of L) {
    g.strokeStyle = K; stroke(g, l, fat + 20, 0, 0); tc.setTransform(1, 0, 0, 1, 0, 0); tc.globalCompositeOperation = 'source-over'; tc.clearRect(0, 0, 1024, 512); tc.strokeStyle = '#fff'; stroke(tc, l, fat, 0, 0); tc.globalCompositeOperation = 'source-atop';
    const m = tc.createLinearGradient(0, 90, 0, 430); o.fill.forEach((c, i) => m.addColorStop(i / (o.fill.length - 1), c)); tc.fillStyle = m; tc.fillRect(0, 0, 1024, 512); o.over?.(tc, r, l);
    for (let i = 0; i < 9; i++) { const x = l.x + r.range(-90, 90), y = r.range(90, 430), R = r.range(20, 60), q = tc.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, i % 2 ? 'rgba(255,255,255,.14)' : 'rgba(10,14,20,.16)'); q.addColorStop(1, 'rgba(0,0,0,0)'); tc.fillStyle = q; tc.fillRect(x - R, y - R, R * 2, R * 2); }
    g.drawImage(tmp, 0, 0); if (o.shine) { tc.globalCompositeOperation = 'source-over'; tc.clearRect(0, 0, 1024, 512); tc.strokeStyle = o.shine; stroke(tc, l, fat - 7, 0, 0); tc.globalCompositeOperation = 'destination-out'; stroke(tc, l, fat - 6, -5, 6); g.drawImage(tmp, 0, 0); }
  }
  g.strokeStyle = g.fillStyle = o.drip ?? K; g.lineCap = 'round'; for (let i = 0; i < (o.drips ?? 8); i++) { const l = r.pick(L), x = l.x + r.range(-30, 30), y = l.cy + 50 * tall * l.h - 6, e = r.range(14, 52); g.lineWidth = r.range(2.5, 5); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + e); g.stroke(); g.beginPath(); g.arc(x, y + e, g.lineWidth * 0.8, 0, 7); g.fill(); }
  for (let i = 0; i < 70; i++) { g.fillStyle = i % 2 ? K : o.fill[0]; g.globalAlpha = 0.6; g.beginPath(); g.arc(r.range(20, 1004), r.range(24, 488), r.range(0.7, 2.4), 0, 7); g.fill(); } g.globalAlpha = 1;
}
const stars = (g, L, c, k) => { for (const [x, y, a, b] of L) { star(g, x, y, a, b); g.lineJoin = 'round'; g.strokeStyle = k; g.lineWidth = 13; g.stroke(); g.fillStyle = c; g.fill(); } };
const flame = (g, x, y, s, c) => { g.save(); g.translate(x, y); g.scale(s, s); const p = new Path2D('M0 0C-34 -6 -46 -40 -26 -68C-22 -52 -14 -50 -12 -58C-16 -86 -2 -108 18 -124C12 -96 30 -86 36 -64C40 -72 40 -80 38 -88C58 -62 52 -10 0 0Z'), q = new Path2D('M2 -6C-18 -10 -22 -32 -8 -48C-4 -38 2 -40 4 -52C10 -68 16 -70 18 -78C18 -56 34 -46 28 -24C24 -10 14 -6 2 -6Z'); g.lineJoin = 'round'; g.lineWidth = 11; g.strokeStyle = '#0d0d10'; g.stroke(p); g.fillStyle = c[0]; g.fill(p); g.fillStyle = c[1]; g.fill(q); g.restore(); };
// ---- pictures: a burning skull for the Cinders, a snake ready to strike for the Mambas. 512 by 512
function skull(g) {
  g.lineJoin = g.lineCap = 'round'; for (const [x, y, s] of [[120, 300, 1.5], [390, 300, 1.5], [170, 210, 1.55], [340, 210, 1.55], [256, 190, 1.45]]) flame(g, x, y, s, ['#e2391c', '#ffb52b']); const K = '#0d0d10';
  const head = new Path2D('M256 120C160 120 112 186 118 262C120 300 140 318 152 334C160 350 156 372 172 384C190 394 204 390 210 392L212 430Q256 446 300 430L302 392C308 390 324 394 340 384C356 372 352 350 360 334C372 318 392 300 394 262C400 186 352 120 256 120Z'); g.strokeStyle = K; g.lineWidth = 20; g.stroke(head); const m = g.createLinearGradient(0, 120, 0, 440); m.addColorStop(0, '#fff6e4'); m.addColorStop(0.6, '#e8d2b0'); m.addColorStop(1, '#b98a62'); g.fillStyle = m; g.fill(head);
  g.save(); g.clip(head); g.strokeStyle = 'rgba(140,82,44,.55)'; g.lineWidth = 26; g.translate(10, -8); g.stroke(head); g.restore(); g.fillStyle = K; g.fill(new Path2D('M146 250C150 214 210 216 234 254C240 290 206 312 178 304C156 298 144 278 146 250Z')); g.fill(new Path2D('M366 250C362 214 302 216 278 254C272 290 306 312 334 304C356 298 368 278 366 250Z')); g.fill(new Path2D('M256 296L232 342Q246 350 256 338Q266 350 280 342Z'));
  for (const x of [200, 312]) { g.fillStyle = '#ff7a1c'; g.beginPath(); g.arc(x, 268, 15, 0, 7); g.fill(); g.fillStyle = '#ffe58a'; g.beginPath(); g.arc(x, 268, 7, 0, 7); g.fill(); } g.strokeStyle = K; g.lineWidth = 8; g.stroke(new Path2D('M176 378Q256 404 336 378M208 384V428M232 392V436M256 394V438M280 392V436M304 384V428')); g.lineWidth = 6; g.stroke(new Path2D('M300 128L288 160L306 178L292 204M134 330Q150 326 164 338M378 330Q362 326 348 338'));
}
function snake(g) {
  g.lineJoin = g.lineCap = 'round'; const K = '#0d0d10', body = new Path2D('M96 408C210 470 420 460 420 380C420 306 150 356 138 286C128 226 330 262 356 214C370 184 340 160 300 158'); const lay = (w, c) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(body); };
  lay(96, K); lay(76, '#1f8f43'); g.save(); g.translate(0, 13); lay(40, '#b9e86a'); g.restore(); g.save(); g.translate(0, -12); lay(30, '#2fb85a'); g.restore(); g.setLineDash([5, 25]); lay(74, 'rgba(8,40,22,.6)'); g.setLineDash([]); g.strokeStyle = K; g.lineWidth = 24; g.stroke(new Path2D('M96 408Q56 398 40 356')); g.strokeStyle = '#1f8f43'; g.lineWidth = 11; g.stroke(new Path2D('M96 408Q56 398 40 356'));
  const top = new Path2D('M330 196C300 214 262 206 236 188C196 178 140 170 112 146C108 116 150 92 208 78C268 62 330 78 346 122C354 152 350 180 330 196Z'), jaw = new Path2D('M262 198C224 208 180 226 140 252C160 270 226 262 268 238C292 224 292 204 262 198Z'), mouth = new Path2D('M286 206C230 186 170 176 124 158L150 244C200 228 250 220 286 206Z');
  g.strokeStyle = K; g.lineWidth = 20; g.stroke(jaw); g.stroke(top); g.fillStyle = '#8c1626'; g.fill(mouth); g.fillStyle = '#1f8f43'; g.fill(jaw); g.lineWidth = 7; g.stroke(jaw); const m = g.createLinearGradient(0, 70, 0, 210); m.addColorStop(0, '#6fe07a'); m.addColorStop(1, '#1c8a40'); g.fillStyle = m; g.fill(top); g.lineWidth = 7; g.stroke(top);
  g.fillStyle = '#fff8e6'; for (const p of ['M136 160L152 222L166 170Z', 'M190 176L200 214L212 182Z', 'M164 246L172 216L186 242Z']) { const q = new Path2D(p); g.lineWidth = 6; g.stroke(q); g.fill(q); } g.fillStyle = '#ffd52e'; g.beginPath(); g.ellipse(246, 122, 25, 16, 0.2, 0, 7); g.lineWidth = 9; g.stroke(); g.fill(); g.fillStyle = K; g.beginPath(); g.ellipse(243, 122, 5, 15, 0, 0, 7); g.fill(); g.lineWidth = 11; g.stroke(new Path2D('M206 94L276 106')); g.beginPath(); g.arc(134, 130, 4, 0, 7); g.fill();
  g.strokeStyle = '#e0263a'; g.lineWidth = 8; g.stroke(new Path2D('M196 226C150 222 110 206 78 214M78 214L48 198M78 214L52 234'));
}
// a crown, a hand-written name and a line under it, all in one go of the can
function tag(g, text, c, seed, crown) {
  const r = rng(seed), n = text.length; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = c; let x = 256 - n * 34; for (const q of text) { const p = new Path2D(); p.addPath(new Path2D(PEN[q][0]), new DOMMatrix().translate(x, 78 + r.range(-10, 10)).rotate(r.range(-9, 3)).skewX(-14).scale(0.7, 1.1 + r.range(-0.1, 0.2))); g.lineWidth = r.range(9, 13); g.stroke(p); x += 68; }
  g.lineWidth = 9; g.stroke(new Path2D('M70 222Q240 190 450 206L420 224')); if (crown) g.stroke(new Path2D('M214 58L202 18L232 38L254 8L274 38L306 18L294 58Z')); g.fillStyle = c; for (let i = 0; i < 6; i++) { const a = r.range(90, 420), e = r.range(12, 34); g.fillRect(a, 206, 3, e); g.beginPath(); g.arc(a + 1.5, 206 + e, 3, 0, 7); g.fill(); }
}
const scales = (c, r, l) => { c.strokeStyle = 'rgba(6,46,24,.45)'; c.lineWidth = 3; for (let y = 90; y < 440; y += 17) for (let x = -90; x < 100; x += 24) { c.beginPath(); c.arc(l.x + x + ((y / 17 | 0) % 2) * 12, y, 12, 0.2, 2.94); c.stroke(); } };
const licks = (c, r, l) => { c.fillStyle = 'rgba(255,214,64,.85)'; for (let i = -4; i < 5; i++) { const x = l.x + i * 24 + r.range(-6, 6), h = r.range(50, 150); c.beginPath(); c.moveTo(x - 15, 450); c.quadraticCurveTo(x - 16, 450 - h * 0.5, x + r.range(-10, 10), 450 - h); c.quadraticCurveTo(x + 16, 450 - h * 0.45, x + 15, 450); c.fill(); } };
const bubbles = (a) => (c, r, l) => { c.fillStyle = a; for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(l.x + r.range(-80, 80), r.range(110, 420), r.range(5, 17), 0, 7); c.fill(); } };
const slashes = (a) => (c, r, l) => { c.strokeStyle = a; c.lineWidth = 9; for (let i = -6; i < 7; i++) { c.beginPath(); c.moveTo(l.x + i * 34 - 60, 460); c.lineTo(l.x + i * 34 + 60, 300); c.stroke(); } };
function turf(g) {
  const r = rng(29), K = '#0d0d10'; g.lineJoin = 'round'; g.lineCap = 'round';
  const shape = (L) => { g.beginPath(); trace(g, L.p); if (L.h) trace(g, L.h); };
  // a thin red fog behind it, then the block shadow, dragged down and to the left
  g.save(); g.filter = 'blur(13px)'; g.strokeStyle = 'rgba(196,30,28,.75)'; g.lineWidth = 34; for (const L of LETTERS) { shape(L); g.stroke(); } g.restore();
  g.fillStyle = g.strokeStyle = K; for (let i = 13; i >= 0; i--) { g.save(); g.translate(-i * 1.15, i * 1.35); g.lineWidth = 15; for (const L of LETTERS) { shape(L); g.stroke(); g.fill('evenodd'); } g.restore(); }
  for (const L of LETTERS) {
    shape(L); g.strokeStyle = K; g.lineWidth = 17; g.stroke(); const m = g.createLinearGradient(0, 60, 0, 460); for (const [t, c] of [[0, '#ffffff'], [0.34, '#dfe5ea'], [0.52, '#a4afba'], [0.545, '#5d6873'], [0.6, '#c3ccd4'], [0.85, '#f2f5f7'], [1, '#cfd6dc']]) m.addColorStop(t, c); g.fillStyle = m; g.fill('evenodd');
    g.save(); shape(L); g.clip('evenodd'); // the can: uneven cover, a soft dark edge low on the left, a white line inside the top right
    for (let i = 0; i < 46; i++) { const x = r.range(20, 1004), y = r.range(40, 470), R = r.range(18, 60), q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, i % 2 ? 'rgba(255,255,255,.16)' : 'rgba(70,82,96,.15)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2); }
    g.translate(-7, 8); shape(L); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 5; g.stroke(); g.restore();
  }
  // cuts in the letters, stars, and runs of paint
  g.strokeStyle = K; g.lineWidth = 7; for (const l of [[150, 214, 196, 206], [150, 236, 178, 231], [846, 330, 806, 338], [842, 352, 818, 356], [302, 214, 336, 208], [303, 236, 324, 232], [520, 372, 562, 366], [522, 394, 546, 390]]) { g.beginPath(); g.moveTo(l[0], l[1]); g.lineTo(l[2], l[3]); g.stroke(); }
  for (const [x, y, a, b] of [[972, 372, 26, 60], [938, 440, 13, 28], [44, 318, 17, 38]]) { star(g, x, y, a, b); g.strokeStyle = K; g.lineWidth = 13; g.stroke(); g.fillStyle = '#f6f8fa'; g.fill(); }
  g.lineWidth = 3.4; for (let i = 0; i < 13; i++) { const x = r.range(90, 860), y = 462, e = r.range(10, 40); g.strokeStyle = K; g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x + r.range(-1, 1), y + e); g.stroke(); g.fillStyle = K; g.beginPath(); g.arc(x, y + e, 2.6, 0, 7); g.fill(); }
  for (let i = 0; i < 90; i++) { g.fillStyle = r.r() < 0.5 ? 'rgba(13,13,16,.7)' : 'rgba(235,240,244,.6)'; g.beginPath(); g.arc(r.range(10, 1014), r.range(20, 496), r.range(0.6, 2), 0, 7); g.fill(); }
}
// where each is on the sheet: x, y, width, height, how wide it is on the wall, and who paints it (A, B, or anybody)
export const PIECES = [];
const piece = (who, x, y, w, h, m, fn) => PIECES.push({ who, x, y, w, h, m, fn });
piece('', 0, 0, 1024, 512, 5.6, turf);
piece('A', 1024, 0, 1024, 512, 6.6, (g) => { for (const [x, s] of [[170, 1.15], [330, 1.5], [500, 1.75], [670, 1.5], [840, 1.2]]) flame(g, x, 214, s, ['#d92c16', '#ff9a1f']); word(g, 'CINDERS', { seed: 5, fill: ['#ffe14a', '#ff9a1c', '#e8401a', '#a3160f'], over: licks, shine: '#fff6c8', cap: 25, deep: 18, tall: 2.7, arch: 34, fog: 'rgba(255,90,20,.45)' }); });
piece('B', 0, 512, 1024, 512, 6.6, (g) => { word(g, 'MAMBAS', { seed: 11, round: true, fill: ['#d8ff74', '#5fdc4e', '#179a4b', '#0a5a38'], over: scales, shine: '#f4ffd2', halo: '#f2e13a', cap: 27, deep: 14, drop: [1.1, 1.2], tall: 2.75, arch: 30 }); });
piece('A', 1024, 512, 1024, 512, 5.4, (g) => { word(g, 'ASHES', { seed: 23, round: true, fill: ['#ffffff', '#f1ece6', '#d8d0c8'], line: '#b3170f', shade: '#1a0c0b', shine: null, cap: 36, deep: 17, tall: 2.6, tight: 0.86, drips: 12, drip: '#b3170f', over: bubbles('rgba(179,23,15,.16)') }); stars(g, [[960, 120, 20, 44], [66, 398, 18, 40]], '#fff', '#b3170f'); });
piece('B', 0, 1024, 1024, 512, 5.4, (g) => { word(g, 'VENOM', { seed: 31, fill: ['#b56bff', '#7a35d8', '#3f1a86'], line: '#0c1410', halo: '#8dff3f', shine: '#eed8ff', cap: 27, deep: 16, tall: 2.8, slant: -0.12, lean: 0.12, drips: 16, drip: '#8dff3f', over: slashes('rgba(141,255,63,.5)') }); });
piece('', 1024, 1024, 1024, 512, 5.2, (g) => { word(g, 'RIOT', { seed: 41, fill: ['#6ff0ff', '#1fa4ee', '#1c4fc4'], halo: '#ff4f9d', shine: '#ffffff', cap: 34, deep: 22, drop: [1.3, 1], tall: 2.9, slant: -0.1, over: bubbles('rgba(255,255,255,.45)') }); stars(g, [[84, 110, 22, 48], [950, 410, 18, 40]], '#ffe25a', '#0d0d10'); });
piece('A', 0, 1536, 512, 512, 3.1, skull); piece('B', 512, 1536, 512, 512, 3.1, snake);
const small = (text, o) => (g) => { g.scale(0.5, 0.5); word(g, text, o); };
piece('', 1024, 1536, 512, 256, 3.7, small('BLOCK', { seed: 53, round: true, fill: ['#ffd23c', '#ff9d2b'], cap: 36, deep: 12, tall: 2.5, tight: 0.84, shine: '#fff8d8' }));
piece('', 1536, 1536, 512, 256, 3.7, small('SMOKE', { seed: 59, round: true, fill: ['#ffd6ea', '#ff7db5', '#e2468f'], line: '#3b1030', cap: 35, deep: 12, tall: 2.5, tight: 0.84, shine: '#fff' }));
piece('A', 1024, 1792, 512, 256, 2.4, (g) => tag(g, 'CNDR', '#f3ece0', 3, true)); piece('B', 1536, 1792, 512, 256, 2.4, (g) => tag(g, 'MMBS', '#8df04e', 9, true));
export const muralTex = canvasTex(SHEET, SHEET, (g) => { for (const p of PIECES) { g.save(); g.beginPath(); g.rect(p.x + 2, p.y + 2, p.w - 4, p.h - 4); g.clip(); g.translate(p.x, p.y); p.fn(g); g.restore(); } });
// ---- where it goes: street fronts and the mouths of the alleys. The Cinders paint the south-west, the Mambas the north-east, and anybody the middle
const spots = [], doors = [], R = rng(83), HQ = Object.fromEntries(C.TILES.filter((t) => t.kind === 'hq').map((t) => [t.fac, t])), rich = (c) => { const r = c >> 16, g = (c >> 8) & 255, b = c & 255; return Math.max(r, g, b) - Math.min(r, g, b) > 0.5 * Math.max(r, g, b); }; let last = [];
function paintAt(x, z, nx, nz, room, u0, color) { // nx, nz: the way the wall faces; u0: the middle of the building, which its bricks are laid from
  const a = Math.hypot(x - HQ.A.x, z - HQ.A.z), b = Math.hypot(x - HQ.B.x, z - HQ.B.z), who = Math.min(a, b) < 520 && R.r() < 0.72 ? (a < b ? 'A' : 'B') : '', L = PIECES.map((p, i) => i).filter((i) => (who ? PIECES[i].who === who : !PIECES[i].who || R.r() < 0.15) && !last.includes(i) && PIECES[i].m <= room); if (!L.length) return;
  const i = R.pick(L), p = PIECES[i], w = Math.min(room, p.m * R.range(0.88, 1.1)), h = Math.min(w * p.h / p.w, 3.3); last = [i, ...last].slice(0, 2); spots.push([x + nx * 0.012, 0.62 + h / 2 + R.range(0.05, Math.max(0.06, 3.3 - h) * 0.6), z + nz * 0.012, nx, nz, h * p.w / p.h, h, u0, i, rich(color) ? 1 : 0]);
}
for (const b of C.buildings) {
  if (b.gone || b.y0 || b.h >= 60) continue; const z = b.z + b.face * b.d / 2, e = R.r() < 0.5 ? -1 : 1; // a service door at one end of the front, and paint on the rest of it
  if (b.w > 7) doors.push([b.x + e * (b.w / 2 - 1.5), 0.06, z + b.face * 0.02, 1, 1, 1, b.face > 0 ? 0 : Math.PI, R.pick([0x3f4a52, 0x5a3a30, 0x3b4b3c, 0x55585c, 0x6a5a3c])]); const free = b.w - 3.4; if (R.r() < 0.55 && free > 2.4) paintAt(b.x - e * 1.3, z, 0, b.face, Math.min(free, 7), b.x, b.color);
}
C.alleys.forEach((a, i) => { for (const s of [1, -1]) for (const b of C.buildings) { // s: the way the wall faces
  const x = b.x + s * b.w / 2; if (b.gone || b.y0 || b.h >= 60 || Math.abs(x - (a.x - s * a.w / 2)) > 0.6 || Math.abs(b.z - a.z) > a.d / 2 || R.r() > 0.6) continue; const out = Math.sign(b.z - a.z) || 1, z = b.z + out * (b.d / 2 - 4.3); if (b.d < 9 || C.dumpsters.some((q) => Math.abs(q.x - x) < 4 && Math.abs(q.z - z) < 4.6)) continue; paintAt(x, z, s, 0, 6.4, b.z, b.color);
} });
for (const b of C.edge) if (R.r() < 0.45 && b.h < 60 && Math.abs(b.nx ? b.z : b.x) < C.MAP - 8) paintAt(b.nx ? b.x - b.nx * b.w / 2 : b.x, b.nz ? b.z - b.nz * b.d / 2 : b.z, -b.nx, -b.nz, 7, b.nx ? b.z : b.x, b.color);
export const murals = spots;
{
  const mat = lit(new THREE.MeshLambertMaterial({ map: muralTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { key: 'mural', vpars: 'attribute vec3 aB; flat varying vec3 vB;', vert: 'vB = aB;', fpars: 'flat varying vec3 vB;', color: `{ float along = vB.z > 0.5 ? vWP.z : vWP.x; vec2 z = vec2(0.24, 0.08), q = vec2(along - vB.x + 200.0, vWP.y) / z, w = vec2(along, vWP.y); float row = floor(q.y), bx = fract(q.x + 0.5 * mod(row, 2.0)), by = fract(q.y), near = 1.0 - smoothstep(12.0, 40.0, length(cameraPosition - vWP)); float joint = vB.y * max(1.0 - smoothstep(0.05, 0.1, min(bx, 1.0 - bx)), 1.0 - smoothstep(0.12, 0.22, min(by, 1.0 - by))); float one = h21(vec2(floor(q.x + 0.5 * mod(row, 2.0)), row)); diffuseColor.rgb *= (0.84 + 0.16 * mix(1.0, one, vB.y)) * (1.0 - 0.36 * joint * near) * (0.9 + 0.12 * vnoise(w * 3.0)); diffuseColor.a *= 1.0 - near * (0.22 * joint + 0.45 * smoothstep(0.74, 0.92, vnoise(w * 19.0))); }` });
  // each copy looks at its own part of the sheet, so the geometry carries it
  const n = spots.length, P = new Float32Array(n * 12), N = new Float32Array(n * 12), T = new Float32Array(n * 8), B = new Float32Array(n * 12), I = []; spots.forEach(([x, y, z, nx, nz, w, h, u0, i, j], k) => { const p = PIECES[i], rx = nz, rz = -nx; [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([a, b], v) => { const o = k * 4 + v; P.set([x + rx * a * w / 2, y + b * h / 2, z + rz * a * w / 2], o * 3); N.set([nx, 0, nz], o * 3); T.set([(p.x + (a > 0 ? p.w - 2 : 2)) / SHEET, 1 - (p.y + (b > 0 ? 2 : p.h - 2)) / SHEET], o * 2); B.set([u0, j, Math.abs(nx)], o * 3); }); I.push(k * 4, k * 4 + 2, k * 4 + 1, k * 4 + 2, k * 4 + 3, k * 4 + 1); });
  const geo = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['normal', N, 3], ['uv', T, 2], ['aB', B, 3]]) geo.setAttribute(k, new THREE.BufferAttribute(a, s)); geo.setIndex(I); const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m);
  // steel doors, with a frame, a kick plate, a handle, a step and a lamp hood
  scatter(merge([box(1.24, 2.24, 0.1, 0, 1.18, 0.02, 0x3a3c40), box(1.06, 2.1, 0.06, 0, 1.12, 0.07, 0xffffff), box(1.0, 0.28, 0.02, 0, 0.26, 0.105, 0xb4b8bc), box(0.05, 0.22, 0.06, 0.4, 1.06, 0.13, 0xd0d3d6), box(0.09, 0.09, 0.02, 0.4, 1.3, 0.11, 0xd0d3d6), box(1.5, 0.1, 0.5, 0, 0.03, 0.25, 0x77797d), box(0.3, 0.1, 0.24, 0, 2.52, 0.14, 0x2a2c30)]), vcMat, doors, false, 180);
}
// the badge of whoever holds an outpost, on the wall facing the door and out on the street at both ends
const badges = {}; for (const t of C.TILES) if (t.kind === 'gun') badges[t.i] = Object.fromEntries([[ 'A', skull], ['B', snake]].map(([f, fn]) => {
  const p = PIECES.find((q) => q.fn === fn), L = [[C.ROOM.PART - 0.02, -1.5, 1.85, 2.3], [-0.02, -10.4, 2.1, 2.7], [-0.02, 10.4, 2.1, 2.7]].map(([d, l, y, s]) => { const g = new THREE.PlaneGeometry(s, s), u = g.attributes.uv, q = C.spot(t, d, l); for (let i = 0; i < 4; i++) u.setXY(i, (p.x + u.getX(i) * p.w) / SHEET, 1 - (p.y + (1 - u.getY(i)) * p.h) / SHEET); return g.rotateY(t.side * Math.PI / 2).translate(q.x, y, q.z); });
  const pos = [], nor = [], uv = [], ix = []; L.forEach((g, k) => { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array); ix.push(...[...g.index.array].map((i) => i + k * 4)); }); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix);
  const m = new THREE.Mesh(geo, badgeMat()); m.visible = false; m.receiveShadow = true; scene.add(m); return [f, m];
}));
function badgeMat() { return (badgeMat.m ||= lit(new THREE.MeshLambertMaterial({ map: muralTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))); }
export function badge(i, owner) { if (badges[i]) for (const f in badges[i]) badges[i][f].visible = f === owner; }
