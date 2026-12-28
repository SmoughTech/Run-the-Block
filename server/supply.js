// Deliveries. The gang that holds the liquor store carries cases from it to the bars, clubs and restaurants it holds,
// and a restaurant it holds takes boxes of supplies from the base. The place then earns more for a while and the carrier is paid.
import { roomOf } from '../shared/city.js';
import { takes, LIQUOR } from '../shared/supply.js';
export const STOCK_MAX = 4, STOCK_EVERY = 45, BOOST = 1.5, BOOST_T = 240, WAIT = 150, PAY = { liquor: 140, food: 160 };
// the business he stands in, on its ground floor
const here = (g, a) => { if (!a || a.y > 3) return null; const rm = roomOf(a.x, a.z); return rm && !rm.look && rm.kind === 'biz' ? g.tiles[rm.i] : null; };
export function supplyReset(g) { for (const t of g.biz) { t.stock = 2; t.stockT = STOCK_EVERY; t.dryAt = 0; t.fedAt = 0; t.boostT = 0; } }
export function supplyTick(g, t) { // twice a second, for every business
  if (t.boostT > 0) t.boostT -= 0.5; if (t.name !== 'LIQUOR' || !t.owner || t.lockT > 0 || t.stock >= STOCK_MAX) return;
  t.stockT -= 0.5; if (t.stockT <= 0) { t.stockT = STOCK_EVERY; t.stock++; }
}
// E with empty arms in the liquor store. True if this was the place for it
export function takeStock(h) {
  const g = h.g, a = h.actor, t = here(g, a); if (!t || t.name !== 'LIQUOR' || t.owner !== h.fac) return false;
  if (t.lockT > 0) { h.say('The police have this place shut', 'warn'); return true; }
  if (t.stock < 1) { h.say(`No cases left. The next one is ready in ${Math.ceil(t.stockT)} seconds`, 'warn'); return true; }
  if (h.lift(LIQUOR)) { t.stock--; h.say(`Case of liquor. ${t.stock} left here`, 'good'); } return true;
}
// E with a crate in his arms. True if this place had a use for it, whether or not it took it
export function deliver(h) {
  const g = h.g, a = h.actor, t = here(g, a), k = t && t.owner === h.fac ? takes(t.name, a.crate) : null; if (!k) return false;
  if (t.lockT > 0) { h.say('The police have this place shut', 'warn'); return true; }
  const key = k === 'liquor' ? 'dryAt' : 'fedAt'; if (g.time < (t[key] || 0)) { h.say(`The ${t.name} has enough for now. It wants more in ${Math.ceil(t[key] - g.time)} seconds`, 'warn'); return true; }
  h.setDown(false); t[key] = g.time + WAIT; t.boostT = Math.min(BOOST_T * 2, Math.max(0, t.boostT || 0) + BOOST_T);
  g.award(h, 30, PAY[k], k === 'liquor' ? 'Liquor delivered' : 'Food supplies delivered', true);
  g.team(h.fac, ['fd', `${h.name} stocked the ${t.name}. It earns half as much again for ${Math.round(t.boostT / 60)} minutes`, 'good']); return true;
}
