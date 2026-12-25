// Bodies on the hills. At the front the graphics card lifts every corner drawn by the height of the ground under it (see lift.js),
// which would bend a gun held out over the edge of a trench and pull a dead man lying across a bank to twice his length. So while
// the picture is drawn, a body wears copies of its surfaces that take the ground as one flat sheet: the height under its feet,
// worked out here and not read from the card's small picture of the land (whose steps of a few centimetres high up made your own
// gun jump against your eye), and, for somebody lying down, the way that ground slopes.
import * as THREE from 'three';
import { WAR } from '../shared/mode.js';
import './lift.js'; // which has to have put the land into the shaders first: it waits for the map, and anything that does not ask for it runs before it is done
const stores = new WeakMap(), swapped = [], tilted = [], c = THREE.ShaderChunk, ANY = {}, UP = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3(), _v = new THREE.Vector3();
if (WAR && !c.common.includes('float landLift(vec2 p) {')) throw new Error('mine: the land is not in the shaders yet');
if (WAR) c.common = c.common.replace('uniform sampler2D uLand;', 'uniform sampler2D uLand;\n#ifdef MINE\nuniform vec4 uMine;\nuniform vec2 uMineG;\n#endif').replace('float landLift(vec2 p) {', 'float landLift(vec2 p) {\n#ifdef MINE\nreturn uMine.z + dot(uMineG, p - uMine.xy);\n#endif\n');
function store(who) {
  let s = stores.get(who); if (s) return s; s = { u: { value: new THREE.Vector4() }, g: { value: new THREE.Vector2() }, twins: new Map(), depth: new THREE.MeshDepthMaterial() };
  s.depth.defines = { MINE: '' }; s.depth.onBeforeCompile = (sh) => { sh.uniforms.uMine = s.u; sh.uniforms.uMineG = s.g; }; stores.set(who, s); return s;
}
function twin(s, m) {
  let t = s.twins.get(m); if (t) { if (m.color) t.color.copy(m.color); if (m.emissive) { t.emissive.copy(m.emissive); t.emissiveIntensity = m.emissiveIntensity; } t.opacity = m.opacity; t.visible = m.visible; return t; } const was = m.onBeforeCompile, key = m.customProgramCacheKey; t = m.clone(); t.defines = { ...m.defines, MINE: '' }; t.onBeforeCompile = (sh, r) => { was.call(m, sh, r); sh.uniforms.uMine = s.u; sh.uniforms.uMineG = s.g; }; t.customProgramCacheKey = () => 'mine-' + key.call(m);
  s.twins.set(m, t); return t;
}
// who: whose body it is (each keeps its own copies). x, z: where it stands. h: the ground there. gx, gz: how the ground climbs, metres a metre
export function dressMine(root, x, z, h = 0, gx = 0, gz = 0, who = ANY) { const s = store(who); s.u.value.set(x, z, h, 0); s.g.value.set(gx, gz); root.traverse((o) => { if (!o.isMesh) return; swapped.push(o, o.material); o.material = twin(s, o.material); o.customDepthMaterial = s.depth; }); return s; }
// A car on a hillside, and a man lying on one, are not pulled out of shape to fit it: they keep their shape and are turned to lie on it.
// gx, gz: how the ground climbs. Turned about the point px, py, pz, for this picture only.
export const slopeQ = (gx, gz, out) => out.setFromUnitVectors(UP, _n.set(-gx, 1, -gz).normalize());
export function tiltMine(root, q, px, py, pz) { tilted.push(root, root.position.clone(), root.rotation.clone()); root.position.sub(_v.set(px, py, pz)).applyQuaternion(q).add(_v); root.quaternion.premultiply(q); }
export function undressMine() { for (let i = 0; i < tilted.length; i += 3) { tilted[i].position.copy(tilted[i + 1]); tilted[i].rotation.copy(tilted[i + 2]); /* the angles themselves go back, not the turn they add up to: read back from a turn, a heading past a quarter circle comes out as two half turns and a small heading, and whoever then sets the heading alone flips the thing over */ } tilted.length = 0; for (let i = 0; i < swapped.length; i += 2) { swapped[i].material = swapped[i + 1]; swapped[i].customDepthMaterial = undefined; } swapped.length = 0; }
export function forgetMine(who) { const s = stores.get(who); if (!s) return; for (const t of s.twins.values()) t.dispose(); s.depth.dispose(); stores.delete(who); }
