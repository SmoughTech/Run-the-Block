import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { buildSkeleton, giveHands, giveFeet, pose, GUN } from '../shared/rig.js';
import { WEAPONS } from '../shared/config.js';

// the gun stays in his hand all the way through a roll and up out of it, and never jumps
for (const [name, leftOK, rightOK] of [['both hands', true, true], ['right hand only', false, true], ['left hand only', true, false]]) test('a weapon stays in his grip through a roll: ' + name, () => {
  for (const w in GUN) { if (!WEAPONS[w]) continue; /* a shape for a gun this game does not have */
    const rig = buildSkeleton(); giveHands(rig); giveFeet(rig, 0, 0, 0); const dt = 1 / 60, H = rig.holder, hand = rig.hand[rightOK ? 'R' : 'L'].w, g = new Vector3(), h = new Vector3(), last = new Vector3();
    const a = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, cap: 'stand', weapon: w, leftOK, rightOK, ready: 1, reloadK: -1, recoil: 0, pumpK: 0, swingK: -1, stompK: -1, speed: 0, ph: 0, t: 0, md: 0, cov: 0, ca: 0, sd: 1, rollK: -1, mk: 0, mant: -1, seat: -1, ch: 0, crouch: false, tps: true, floorDir: -1, clutch: null };
    const step = () => { a.t += dt; pose(a, rig, dt, false); rig.root.updateMatrixWorld(true); H.localToWorld(g.copy(GUN[w].grip)); hand.getWorldPosition(h); return g.distanceTo(h); };
    for (let i = 0; i < 60; i++) step(); last.copy(H.position);
    for (let i = 0; i < 80; i++) {
      a.rollK = i < 37 ? i / 37 : -1; a.ready += ((i < 37 ? 0 : 1) - a.ready) * dt * 12; const d = step();
      assert.ok(d < 0.13, `${w}: ${d.toFixed(2)} m from the hand at frame ${i}`); const j = H.position.distanceTo(last); last.copy(H.position); assert.ok(j < 0.22, `${w}: jumped ${j.toFixed(2)} m at frame ${i}`);
    }
  }
});
