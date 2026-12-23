import test from 'node:test';
import assert from 'node:assert/strict';
import { TILES, atPost, spot } from '../shared/city.js';
test('an outpost sells indoors and behind its sandbags, and nowhere else', () => {
  const L = TILES.filter((t) => t.kind === 'gun'); assert.equal(L.length, 2);
  for (const t of L) {
    const at = (d, l) => { const p = spot(t, d, l); return atPost(t, p.x, p.z); };
    assert.ok(at(5, 0) && at(11, 2) && at(-2, 3) && at(-7, -9)); assert.ok(!at(-12, 0) && !at(-3, 14) && !at(20, 0));
    const o = TILES.find((x) => x.kind === 'biz'), p = spot(o, 5, 0); assert.ok(!atPost(o, p.x, p.z));
  }
});
import { Game } from '../server/game.js';
import { Human } from '../server/player.js';
import { setOwner } from '../server/turf.js';
test('only the gang that holds it can buy, and it posts two guards who are let go when it is lost', () => {
  const g = new Game(), t = g.tiles.find((x) => x.kind === 'gun'), h = new Human(g, { ping: 0, json() {}, ws: { readyState: 3 } }, 'Tess', { xp: 5000, seed: 1 }, 'k'); g.humans.set('k', h); h.join('A'); h.deploy(g.hq.A.i); h.cash = 5000;
  const p = spot(t, 5, 0); Object.assign(h.actor, { x: p.x, z: p.z, y: 0 }); assert.equal(h.shopTile(), null, 'unclaimed'); const cash = h.cash; h.buy('shotgun'); assert.equal(h.cash, cash); assert.ok(!h.owned.shotgun);
  setOwner(g, t, 'B'); assert.equal(h.shopTile(), null, 'theirs'); setOwner(g, t, 'A'); assert.equal(h.shopTile(), t); h.buy('shotgun'); assert.ok(h.owned.shotgun && h.cash < cash);
  h.actor.shield = 1e9; const posted = (f) => g.actors.filter((n) => n.fac === f && !n.dead && t.posts.includes(n.guard)).length; for (let i = 0; i < 900 && posted('A') < 2; i++) g.step(); assert.equal(posted('A'), 2);
  setOwner(g, t, 'B'); for (let i = 0; i < 1500 && (posted('A') || posted('B') < 2) && t.owner === 'B'; i++) g.step(); assert.equal(posted('A'), 0); 
});
