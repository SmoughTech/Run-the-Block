// The Complex as it stands on the block beside the precinct: its walls, cells, work places and towers.
// Everything solid in it comes from the map's own list, so what is drawn is exactly what can be walked into.
import * as THREE from 'three';
import * as C from '../shared/city.js';
import { scene, vcMat } from './world.js';
import { box, merge, canvasTex } from './geo.js';
const J = C.jail;
const COL = { wall: 0x9a9c98, inner: 0xb9b4a6, desk: 0x6b4a2e, cell: 0x8f9499, bunk: 0x4a5560, tub: 0xd7dbe0, press: 0x3d4a57, rock: 0x8a8378, stove: 0x2b2d31, table: 0x7a8088, shed: 0x5d6b52, tower: 0x8d8f8b }, DARK = 0x2a2d31, STEEL = 0x70767d;
if (J) {
  const g = [];
  for (const q of J.solids) {
    const w = q.x1 - q.x0, d = q.z1 - q.z0, x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2; g.push(box(w, q.h - q.y0, d, x, (q.y0 + q.h) / 2, z, COL[q.k] || 0x8a8a8a));
    if (q.k === 'wall' && q.y0 === 0) g.push(box(w + 0.12, 0.14, d + 0.12, x, q.h + 0.07, z, DARK)); // a dark coping along the top of the wall
    if (q.k === 'bunk') g.push(box(w - 0.06, 0.1, d - 0.06, x, q.h + 0.05, z, 0xc9c4b4)); // a mattress
    if (q.k === 'shed') g.push(box(w + 0.3, 0.1, d + 0.3, x, q.h + 0.05, z, DARK));
    if (q.k === 'tower') { for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.push(box(0.12, 2.1, 0.12, x + sx * (w / 2 + 0.2), q.h + 1.2, z + sz * (d / 2 + 0.2), DARK)); g.push(box(w + 0.8, 0.16, d + 0.8, x, q.h + 0.08, z, STEEL), box(w + 1.2, 0.14, d + 1.2, x, q.h + 2.3, z, DARK)); for (const [bw, bd, ox, oz] of [[w + 0.8, 0.08, 0, d / 2 + 0.36], [w + 0.8, 0.08, 0, -d / 2 - 0.36], [0.08, d + 0.8, w / 2 + 0.36, 0], [0.08, d + 0.8, -w / 2 - 0.36, 0]]) g.push(box(bw, 1.0, bd, x + ox, q.h + 0.66, z + oz, STEEL)); }
    if (q.k === 'press') g.push(box(w * 0.5, 0.5, d * 0.5, x, q.h + 0.25, z, STEEL));
    if (q.k === 'rock') g.push(box(w * 0.5, 0.3, d * 0.45, x - w * 0.12, q.h + 0.15, z + d * 0.1, 0x77716a));
  }
  g.push(box(0.9, 0.03, 0.9, J.drain.x, 0.02, J.drain.z, 0x17191c)); // the drain cover behind the shed
  const m = new THREE.Mesh(merge(g), vcMat); m.castShadow = m.receiveShadow = true; scene.add(m);
  const tex = canvasTex(1024, 128, (c) => { c.fillStyle = '#1d2733'; c.fillRect(0, 0, 1024, 128); c.fillStyle = '#eef1f4'; c.font = 'bold 62px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('PRISON INDUSTRIAL COMPLEX', 512, 68); });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 0.9), new THREE.MeshLambertMaterial({ map: tex })); sign.position.set(J.door.x + J.s * 0.3, 3.7, J.door.z); sign.rotation.y = J.s * Math.PI / 2; scene.add(sign);
}
