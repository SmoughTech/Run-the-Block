// Bank heists. Each gang has a bank near its hideout, and that is where its money is. Rivals who hold the room with nobody
// of the bank's gang in it open the vault; a tenth of what the gang has comes out as bags. The raid then runs until every
// bag has reached somebody's headquarters, theirs or the bank's own, or until the time is up.
import { FAC, rivalOf, clamp } from '../shared/config.js';
import { spot } from '../shared/city.js';
export const HEIST_SHARE = 0.1, HEIST_TIME = 480, VAULT_REST = 600, VAULT_MIN = 200, BAG_SIZE = 2000;
const SPOTS = [[11.3, -4.4], [10.6, -4.4], [11.3, -3.6], [10.6, -3.6], [11.3, -5.2], [10.6, -5.2]], money = (v) => '$' + Math.round(v).toLocaleString('en-US');
export function heistReset(g) { g.heist = { A: null, B: null }; for (const t of g.tiles) if (t.bank) { t.owner = t.bank; t.vaultT = 0; t.prog = 0; t.progFac = null; t.toldT = -99; } }
// what is still lying in bags that came out of this gang's vault: it is theirs until somebody carries it off
export const owed = (g, f) => (g.heist ? g.pickups.reduce((s, p) => s + (p.heist === f ? p.v : 0), 0) : 0);
export function bankTick(g, t) { // twice a second, for each bank
  const f = t.bank, r = rivalOf(f), c = t.present, men = t.men[r], H = g.heist[f]; t.owner = f; t.contested = c[r] > 0 && c[f] > 0;
  if (t.lockT > 0) t.lockT -= 0.5; if (t.vaultT > 0) t.vaultT -= 0.5; if (H && g.time >= H.end) endHeist(g, f);
  if (men.length && !c[f] && !c.P && t.vaultT <= 0 && !g.heist[f]) {
    if (t.progFac !== r) { t.progFac = r; t.prog = 0; }
    if (g.time - t.toldT > 40) { t.toldT = g.time; g.team(f, ['fd', `${FAC[r].name} are breaking into your bank`, 'gone']); }
    t.prog += Math.min(4, 1.5 + 0.6 * (men.length - 1)); if (t.prog >= 100) open(g, t, r, men);
  } else if (t.prog > 0) { t.prog = Math.max(0, t.prog - 2); if (!t.prog) t.progFac = null; }
}
function open(g, t, r, men) {
  const f = t.bank, G = g.gang[f]; t.prog = 0; t.progFac = null; let V = Math.floor(G.money * HEIST_SHARE);
  if (V < VAULT_MIN) { t.vaultT = 120; for (const h of men) h.say('There is almost nothing in this vault', 'warn'); return; }
  const n = clamp(Math.round(V / BAG_SIZE), 3, SPOTS.length), each = Math.floor(V / n); V = each * n; G.money -= V; t.vaultT = VAULT_REST; g.worldDirty = true;
  for (let i = 0; i < n; i++) { const s = spot(t, ...SPOTS[i]); g.addPickup('cash', s.x, s.z, each, t.i); g.pickups[g.pickups.length - 1].heist = f; }
  g.heist[f] = { by: r, V, n, home: 0, back: 0, end: g.time + HEIST_TIME };
  g.all(['fd', `${FAC[r].name} opened the ${FAC[f].name} vault: ${n} bags, ${money(V)}`, r]);
  for (const h of men) { g.award(h, 80, 0, 'Vault opened'); h.say(`Carry all ${n} bags to your headquarters within ${Math.round(HEIST_TIME / 60)} minutes`, 'warn'); }
}
// money reached the headquarters of gang f. While a raid is on, it counts for whichever side brought it in
export function banked(g, f, v) {
  if (!g.heist) return; const left = (H) => (H ? H.V - H.home - H.back : 0), raid = g.heist[rivalOf(f)], own = g.heist[f];
  if (left(raid) > 0) { raid.home += Math.min(v, left(raid)); g.all(['fd', `Heist: ${money(raid.home)} of ${money(raid.V)} is home with the ${FAC[f].name}`, f]); if (left(raid) <= 0) endHeist(g, rivalOf(f)); }
  else if (left(own) > 0) { const n = Math.min(v, left(own)); own.back += n; g.all(['fd', `${FAC[f].name} got ${money(n)} of their money back`, f]); if (left(own) <= 0) endHeist(g, f); }
}
// it is over: whatever is still lying in the vault's own bags goes back in
function endHeist(g, f) {
  const H = g.heist[f]; if (!H) return; g.heist[f] = null; let back = 0; for (const p of [...g.pickups]) if (p.heist === f) { back += p.v; g.takePickup(p); }
  if (back) g.gang[f].money += back;
  g.all(['fd', H.home >= H.V ? `${FAC[H.by].name} got every bag home: ${money(H.home)} from the ${FAC[f].name} bank` : `The raid on the ${FAC[f].name} bank is over. ${FAC[H.by].name} got ${money(H.home)} of ${money(H.V)}`, H.by]);
  g.worldDirty = true; g.saveSoon();
}
