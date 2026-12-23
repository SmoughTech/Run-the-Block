// Friends of the gang: girlfriends and hangers-on who belong at a base. To every rule they are civilians;
// they only dress the part, and drift between a few places round the front door and the bar instead of walking the city.
import { TILES, spot, streetPoint } from '../shared/city.js';
import { rand, d2 } from './util.js';
export const HANGERS = 7;
// d, l: where, measured in from the street and along the front; then where they look
const PLACES = [[-0.8, -4.9, -4, -4.3], [-1.9, -5.6, -0.8, -4.6], [-0.8, 4.4, -4, 4.4], [-0.9, 6.3, -2, 4.6], [-0.9, 9.6, -4, 9], [-0.9, -9.8, -5, -9], [-1.9, 10.8, -0.8, 9.4], [3.1, -2.7, 3.1, -4.2], [5.1, -2.7, 5.1, -4.2], [7.4, 0.4, 5, -1], [6.6, 4.0, 4.4, 2.7], [7.6, -1.9, 7.4, 0.4]];
export const places = Object.fromEntries(TILES.filter((t) => t.kind === 'hq' && t.fac !== 'P').map((t) => [t.fac, PLACES.map(([d, l, fd, fl]) => { const p = spot(t, d, l), q = spot(t, fd, fl); return { x: p.x, z: p.z, yaw: Math.atan2(q.x - p.x, q.z - p.z) }; })]));
const free = (g, f) => { const L = places[f].filter((p) => !g.actors.some((a) => a.hang && a.dest === p && !a.dead)); return L[(Math.random() * L.length) | 0]; };
export function nextPlace(g, n) { n.dest = free(g, n.hang); n.stay = rand(18, 55); return n.dest; }
function add(g, f, at) { const n = g.spawnAI('C', { x: at.x, z: at.z }, null); n.hang = f; n.stay = 0; let k = (Math.random() * 14) | 0; for (let i = 0; i < 14 && g.actors.some((a) => a !== n && a.hang === f && !a.dead && a.seed % 14 === k); i++) k = (k + 1) % 14; n.seed = k + 14 * ((Math.random() * 7e4) | 0); return n; } // no two dressed alike
export function hangStart(g) { for (const f of ['A', 'B']) for (let i = 0; i < HANGERS; i++) { const p = free(g, f), n = add(g, f, p); n.dest = p; n.yaw = p.yaw; n.stay = rand(5, 50); } }
// whoever was killed is replaced, later, by somebody who walks in from down the street
export function hangTick(g) {
  for (const f of ['A', 'B']) {
    const hq = g.hq[f]; if (g.actors.filter((n) => n.hang === f && !n.dead).length >= HANGERS) { g.hangAt[f] = g.time + 25; continue; } if (g.time < g.hangAt[f]) continue;
    let s; for (let i = 0; i < 20 && !(s && Math.hypot(s.x - hq.capX, s.z - hq.capZ) > 32); i++) s = streetPoint(hq.capX, hq.capZ, 45, 90); /* the map's edge can push a point back to the base */ if ([...g.humans.values()].some((h) => h.actor && !h.actor.dead && d2(h.actor, s) < 40)) continue; add(g, f, s); g.hangAt[f] = g.time + 25;
  }
}
