// The time of day and the weather, worked out from the server's clock alone, so everyone
// in the city is under the same sky without a word being sent about it.
import { clamp } from './config.js';
export const DAY_LENGTH = 1800, SPELL = 300, START = 8; // seconds for a full day; seconds of one kind of weather; the hour a server starts at
const KINDS = [
  { name: 'Clear', cover: 0.2, rain: 0, storm: 0, fog: 0 }, { name: 'Cloudy', cover: 0.62, rain: 0, storm: 0.1, fog: 0.05 }, { name: 'Rain', cover: 0.86, rain: 0.7, storm: 0.45, fog: 0.15 },
  { name: 'Storm', cover: 1, rain: 1, storm: 1, fog: 0.22 }, { name: 'Fog', cover: 0.5, rain: 0, storm: 0.15, fog: 1 },
];
const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }, smooth = (a, b, x) => { const f = clamp((x - a) / (b - a), 0, 1); return f * f * (3 - 2 * f); };
// Weather comes round like the days do: fine spells, cloud building up, most often rain or a storm, then it clears, sometimes through fog.
// A round is seven spells, a little longer than a day, so the rain falls at a different hour each time.
const [CLEAR, CLOUDY, RAIN, STORM, FOG] = KINDS;
export function kindAt(i) {
  const h = hash(i); if (i <= 0) return CLEAR;
  switch (i % 7) { case 1: return h < 0.5 ? CLEAR : CLOUDY; case 3: return CLOUDY; case 4: return h < 0.5 ? RAIN : h < 0.85 ? STORM : CLOUDY; case 5: return h < 0.35 ? FOG : CLOUDY; case 6: return h < 0.2 ? FOG : CLEAR; default: return CLEAR; }
}
function weather(t, out) { const i = Math.floor(t / SPELL), k = smooth(SPELL - 50, SPELL, t - i * SPELL), A = kindAt(i), B = kindAt(i + 1); for (const n of ['cover', 'rain', 'storm', 'fog']) out[n] = A[n] + (B[n] - A[n]) * k; out.kind = k < 0.5 ? A.name : B.name; return out; }
const _w = {}, _r = new Float32Array(20);
export function skyAt(t, out = {}) {
  t = Math.max(0, t); weather(t, out); const h = (START + t / DAY_LENGTH * 24) % 24, a = (h - 6) / 12 * Math.PI, alt = Math.sin(a);
  out.hour = h; out.alt = alt; out.day = smooth(-0.14, 0.2, alt); out.dusk = clamp(1 - Math.abs(alt - 0.05) / 0.3, 0, 1); out.lamps = 1 - smooth(0.02, 0.24, alt); // street lamps come on at dusk
  const c = Math.cos(a), y = Math.max(0.2, alt), n = Math.hypot(c * 0.9, y, 0.42); out.sx = c * 0.9 / n; out.sy = y / n; out.sz = 0.42 / n;
  // Everything is wet soon after it starts to rain; puddles take longer to fill, and are the last to dry (as in Sunder)
  for (let k = 0; k < 20; k++) _r[k] = t >= k * 20 ? weather(t - k * 20, _w).rain : 0; out.wet = out.pool = 0;
  for (let k = 0; k < 15; k++) { if (k < 9) out.wet = Math.max(out.wet, _r[k] * 1.4 * (1 - k / 9)); out.pool = Math.max(out.pool, (_r[k] + _r[k + 1] + _r[k + 2] + _r[k + 3] + _r[k + 4]) * 0.27 * (1 - k / 15)); } out.wet = clamp(out.wet, 0, 1); out.pool = clamp(out.pool, 0, 1);
  // lightning: some stretches of nine seconds have a strike in them, a double flash
  const q = Math.floor(t / 9), at = 1 + hash(q + 0.5) * 6, d = t - q * 9 - at; out.strike = out.storm > 0.75 && hash(q * 1.7) < 0.6 ? q : -1; out.flash = out.strike >= 0 && d > 0 ? Math.exp(-14 * d) + (d > 0.18 ? 0.7 * Math.exp(-11 * (d - 0.18)) : 0) : 0; out.bearing = hash(q * 3.1) * Math.PI * 2; out.since = d;
  return out;
}
export const clockText = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 6) * 10).padStart(2, '0')}`;
