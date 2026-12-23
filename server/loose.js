// Street things that a car knocks over. The server only keeps which are standing; how they fly is up to each client.
import { loose, looseNear, touches, knock, TIP } from '../shared/city.js';
import { clamp } from '../shared/config.js';
const BACK = 90, SLOW = { bags: 0.98, bin: 0.975, news: 0.96, post: 0.95, meter: 0.985, hydrant: 0.93 }, r2 = (v) => Math.round(v * 100) / 100, far = (a, p, r) => Math.abs(a.x - p.x) > r || Math.abs(a.z - p.z) > r;
export const looseDown = () => ['lo', loose.filter((p) => p.off).map((p) => p.i)];
export function resetLoose() { for (const p of loose) knock(p, false); }
export function plough(g, c) {
  const sp = Math.hypot(c.vx, c.vz); if (sp < TIP) return; const s = Math.sin(c.yaw), k = Math.cos(c.yaw);
  for (const p of looseNear(c.x, c.z)) if (!p.off && touches(c, p)) { knock(p, true); p.at = g.time; g.all(['lh', p.i, r2(c.vx), r2(c.vz), r2(clamp(((p.x - c.x) * k - (p.z - c.z) * s) / c.hw, -1.3, 1.3))]); c.vx *= SLOW[p.kind]; c.vz *= SLOW[p.kind]; }
}
// after a while somebody stands it up again, when nobody is there to see
export function looseTick(g) {
  for (const p of loose) if (p.off && g.time - p.at > BACK && ![...g.cars.live.values()].some((c) => !far(c, p, 4)) && !g.actors.some((a) => !a.dead && !far(a, p, a.human ? 40 : 1.5))) { knock(p, false); g.all(['lb', p.i]); }
}
