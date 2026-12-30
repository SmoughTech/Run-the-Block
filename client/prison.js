// The prison on the block beside the precinct: a cage of wire fence, with its cells, work places, towers and two gates.
// Everything solid in it comes from the map's own list, so what is drawn is exactly what can be walked into.
import * as THREE from 'three';
import * as C from '../shared/city.js';
import { scene, vcMat } from './world.js';
import { box, merge, canvasTex } from './geo.js';
const J = C.jail;
const COL = { desk: 0x6b4a2e, bunk: 0x4a5560, tub: 0xd7dbe0, press: 0x3d4a57, rock: 0x8a8378, stove: 0x2b2d31, table: 0x7a8088, shed: 0x5d6b52, tower: 0x8d8f8b }, DARK = 0x2a2d31, STEEL = 0x70767d, POST = 0x8b9098;
// chain link: half a metre of it to a tile. It is blended, not cut out, so far away it turns to a grey haze instead of a shimmer
const wire = canvasTex(128, 128, (c) => { c.clearRect(0, 0, 128, 128); c.strokeStyle = '#b9bfc6'; c.lineWidth = 4; for (let i = -4; i <= 8; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32 + 128, 128); c.stroke(); c.beginPath(); c.moveTo(i * 32, 128); c.lineTo(i * 32 + 128, 0); c.stroke(); } });
wire.wrapS = wire.wrapT = THREE.RepeatWrapping;
const wireMat = new THREE.MeshLambertMaterial({ map: wire, transparent: true, depthWrite: false, side: THREE.DoubleSide });
// a sheet of fence l long and h high, standing along x, or along z if turned
function sheet(l, h, x, y, z, turned) {
  const g = new THREE.PlaneGeometry(l, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * l * 2, uv.getY(i) * h * 2);
  const m = new THREE.Mesh(g, wireMat); m.position.set(x, y, z); if (turned) m.rotation.y = Math.PI / 2; m.renderOrder = 3; return m;
}
// one of the two gates: a framed sheet of fence that slides along the fence it is in. gates.js moves it
export function jailGate(q) {
  const G = new THREE.Group(), w = q.w, h = 2.55, f = [box(0.08, h, 0.08, 0, h / 2, -w / 2 + 0.04, STEEL), box(0.08, h, 0.08, 0, h / 2, w / 2 - 0.04, STEEL), box(0.08, 0.08, w, 0, h - 0.04, 0, STEEL), box(0.08, 0.08, w, 0, 0.1, 0, STEEL), box(0.06, 0.06, w, 0, h / 2, 0, STEEL), box(0.12, 0.3, 0.22, 0, 1.1, w / 2 - 0.16, DARK)];
  const frame = new THREE.Mesh(merge(f), vcMat); frame.castShadow = true; G.add(frame, sheet(w, h, 0, h / 2, 0, true)); G.position.set(q.x + (J ? J.s * 0.2 : 0.2), 0, q.z); scene.add(G); return G;
}
if (J) {
  const g = [];
  for (const q of J.solids) {
    const w = q.x1 - q.x0, d = q.z1 - q.z0, x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2;
    if (q.k === 'fence') { // a sheet of wire down the middle of it, a rail along the top, and posts
      const along = d > w, l = along ? d : w, h = q.h - q.y0; scene.add(sheet(l, h, x, q.y0 + h / 2, z, along)); g.push(along ? box(0.07, 0.07, l, x, q.h, z, POST) : box(l, 0.07, 0.07, x, q.h, z, POST)); if (q.y0) { g.push(along ? box(0.07, 0.07, l, x, q.y0, z, POST) : box(l, 0.07, 0.07, x, q.y0, z, POST)); continue; }
      const n = Math.max(1, Math.round(l / 3)); for (let i = 0; i <= n; i++) { const t = -l / 2 + l * i / n; g.push(box(0.1, q.h, 0.1, along ? x : x + t, q.h / 2, along ? z + t : z, POST)); }
      if (q.h > 4) for (let i = 0; i < n; i++) { const t = -l / 2 + l * (i + 0.5) / n, s = l / n; for (const k of [0.16, 0.32, 0.48]) g.push(along ? box(0.03, 0.03, s, x - J.s * k * 0.8, q.h + k, z + t, DARK) : box(s, 0.03, 0.03, x + t, q.h + k, z + (z > (J.z0 + J.z1) / 2 ? -1 : 1) * k * 0.8, DARK)); } // three strands of wire leaning in over the yard
      continue;
    }
    g.push(box(w, q.h - q.y0, d, x, (q.y0 + q.h) / 2, z, COL[q.k] || 0x8a8a8a));
    if (q.k === 'bunk') g.push(box(w - 0.06, 0.1, d - 0.06, x, q.h + 0.05, z, 0xc9c4b4)); // a mattress
    if (q.k === 'shed') g.push(box(w + 0.3, 0.1, d + 0.3, x, q.h + 0.05, z, DARK));
    if (q.k === 'tower') { for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.push(box(0.12, 2.1, 0.12, x + sx * (w / 2 + 0.2), q.h + 1.2, z + sz * (d / 2 + 0.2), DARK)); g.push(box(w + 0.8, 0.16, d + 0.8, x, q.h + 0.08, z, STEEL), box(w + 1.2, 0.14, d + 1.2, x, q.h + 2.3, z, DARK)); for (const [bw, bd, ox, oz] of [[w + 0.8, 0.08, 0, d / 2 + 0.36], [w + 0.8, 0.08, 0, -d / 2 - 0.36], [0.08, d + 0.8, w / 2 + 0.36, 0], [0.08, d + 0.8, -w / 2 - 0.36, 0]]) g.push(box(bw, 1.0, bd, x + ox, q.h + 0.66, z + oz, STEEL)); }
    if (q.k === 'press') g.push(box(w * 0.5, 0.5, d * 0.5, x, q.h + 0.25, z, STEEL));
    if (q.k === 'rock') g.push(box(w * 0.5, 0.3, d * 0.45, x - w * 0.12, q.h + 0.15, z + d * 0.1, 0x8f8880));
  }
  g.push(box(0.9, 0.03, 0.9, J.drain.x, 0.02, J.drain.z, 0x17191c)); // the drain cover behind the shed
  const m = new THREE.Mesh(merge(g), vcMat); m.castShadow = m.receiveShadow = true; scene.add(m);
}
