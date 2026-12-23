// The gates of the precinct and the two hideouts: they open for a car with one of their own at the wheel and close behind it. Nobody else's car gets them open.
import { gates, setGate, movers } from '../shared/city.js';
import { CAR } from '../shared/car.js';
export const NEAR = 15, HOLD = 1.2;
export const gateBits = () => gates.reduce((m, g) => m | (g.open ? 1 << g.i : 0), 0);
export function resetGates(g) { g.gateT = gates.map(() => 0); for (const q of gates) setGate(q.i, false); }
// heading along the avenue, on this gate's side of the guard house, and close
const wants = (q, c) => c.seats[0] && c.seats[0].fac === q.fac && Math.abs(c.x - q.X) < 8.5 && Math.abs(c.z - q.z) < NEAR && Math.abs(Math.cos(c.yaw)) > 0.6 && (c.x - q.X) * q.s > (q.fac === 'P' ? -0.5 : -5);
// any car, or anybody lying there, that the barrier would come up under
const over = (q, c) => { const s = Math.abs(Math.sin(c.yaw)), k = Math.abs(Math.cos(c.yaw)); return Math.abs(c.x - q.x) < q.w / 2 + CAR.hw * k + CAR.hl * s && Math.abs(c.z - q.z) < 0.7 + CAR.hl * k + CAR.hw * s; };
export function gatesTick(g, dt) {
  let moved = false;
  for (const q of gates) {
    if (movers.some((c) => wants(q, c))) g.gateT[q.i] = HOLD; else g.gateT[q.i] -= dt;
    const open = g.gateT[q.i] > 0 || (q.open && (movers.some((c) => over(q, c)) || g.actors.some((a) => !a.car && Math.abs(a.x - q.x) < q.w / 2 + 0.4 && Math.abs(a.z - q.z) < 0.75)));
    if (open !== q.open) { setGate(q.i, open); moved = true; }
  }
  if (moved) g.all(['gt', gateBits()]);
}
