// What each army paints on things. Both are made up: one army is very proud of its pretzel, the other of its dog and its bone.
import { canvasTex } from './geo.js';
export function pretzel(c, x, y, r, color) {
  c.save(); c.translate(x, y); c.scale(r, r); c.strokeStyle = color; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 0.27;
  c.beginPath(); c.moveTo(-0.44, 0.66); c.bezierCurveTo(0.1, 0.3, 0.95, 0.1, 0.8, -0.42); c.bezierCurveTo(0.68, -0.86, 0.12, -0.72, 0, -0.26); c.bezierCurveTo(-0.12, -0.72, -0.68, -0.86, -0.8, -0.42); c.bezierCurveTo(-0.95, 0.1, -0.1, 0.3, 0.44, 0.66); c.stroke();
  c.lineWidth = 0.31; c.beginPath(); c.moveTo(-0.62, 0.42); c.quadraticCurveTo(0, 0.86, 0.62, 0.42); c.stroke(); c.restore();
}
export function hound(c, x, y, r, color, dark) {
  c.save(); c.translate(x, y); c.scale(r, r); c.fillStyle = color; for (const s of [-1, 1]) { c.save(); c.rotate(s * 0.6); c.fillRect(-0.95, 0.42, 1.9, 0.17); for (const e of [-1, 1]) for (const q of [-1, 1]) { c.beginPath(); c.arc(e * 0.97, 0.505 + q * 0.12, 0.16, 0, 7); c.fill(); } c.restore(); }
  c.fillStyle = dark; c.beginPath(); c.ellipse(0, -0.05, 0.75, 0.74, 0, 0, 7); c.fill(); c.fillStyle = color; c.beginPath(); c.ellipse(0, -0.12, 0.6, 0.56, 0, 0, 7); c.fill(); for (const s of [-1, 1]) { c.save(); c.translate(s * 0.66, 0.02); c.rotate(-s * 0.14); c.fillStyle = dark; c.beginPath(); c.ellipse(0, 0, 0.27, 0.68, 0, 0, 7); c.fill(); c.fillStyle = color; c.beginPath(); c.ellipse(0, 0, 0.2, 0.61, 0, 0, 7); c.fill(); c.restore(); c.beginPath(); c.ellipse(s * 0.27, 0.24, 0.34, 0.3, 0, 0, 7); c.fill(); }
  c.fillStyle = dark; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 0.27, -0.2, 0.1, 0, 7); c.fill(); c.fillRect(s * 0.28 - 0.14, -0.4, 0.28, 0.06); } c.beginPath(); c.ellipse(0, 0.06, 0.17, 0.11, 0, 0, 7); c.fill(); c.fillRect(-0.025, 0.1, 0.05, 0.16); c.lineWidth = 0.05; c.strokeStyle = dark; c.beginPath(); c.moveTo(-0.38, 0.36); c.quadraticCurveTo(0, 0.16, 0.38, 0.36); c.stroke(); c.fillStyle = color; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 0.12, 0.3); c.lineTo(s * 0.2, 0.1); c.lineTo(s * 0.27, 0.31); c.fill(); } c.restore();
}
export const banner = (f) => canvasTex(512, 320, (c, w, h) => {
  if (f === 'A') { c.fillStyle = '#a81e1e'; c.fillRect(0, 0, w, h); c.fillStyle = '#111'; c.fillRect(0, 0, w, 14); c.fillRect(0, h - 14, w, 14); c.fillStyle = '#efe9da'; c.beginPath(); c.arc(w * 0.47, h / 2, 112, 0, 7); c.fill(); pretzel(c, w * 0.47, h / 2 + 6, 76, '#141414'); }
  else { c.fillStyle = '#4e6128'; c.fillRect(0, 0, w, h); c.fillStyle = '#efe9da'; c.fillRect(0, h * 0.06, w, 12); c.fillRect(0, h * 0.94 - 12, w, 12); hound(c, w * 0.47, h / 2, 108, '#efe9da', '#26300f'); }
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(20,14,8,${Math.random() * 0.07})`; c.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 14, 2); }
});
export const badge = (f) => canvasTex(128, 128, (c) => { c.clearRect(0, 0, 128, 128); if (f === 'A') { c.fillStyle = '#efe9da'; c.beginPath(); c.arc(64, 64, 60, 0, 7); c.fill(); pretzel(c, 64, 67, 42, '#141414'); } else hound(c, 64, 62, 58, '#efe9da', '#26300f'); });
