// Your own body, seen from inside it. At the front the graphics card lifts every corner drawn by the height of the ground under it
// (see lift.js), which would bend a gun held out over the edge of a trench. So while the picture is drawn, whatever belongs to you
// wears copies of its surfaces that all use the height of the ground under your feet.
import * as THREE from 'three';
import { WAR } from '../shared/mode.js';
import './lift.js'; // which has to have put the land into the shaders first: it waits for the map, and anything that does not ask for it runs before it is done
const uMine = { value: new THREE.Vector2() }, twins = new WeakMap(), swapped = [], c = THREE.ShaderChunk;
if (WAR && !c.common.includes('float landLift(vec2 p) {')) throw new Error('mine: the land is not in the shaders yet');
if (WAR) c.common = c.common.replace('uniform sampler2D uLand;', 'uniform sampler2D uLand;\n#ifdef MINE\nuniform vec2 uMine;\n#endif').replace('float landLift(vec2 p) {', 'float landLift(vec2 p) {\n#ifdef MINE\np = uMine;\n#endif\n');
function twin(m) {
  let t = twins.get(m); if (t) return t; const was = m.onBeforeCompile, key = m.customProgramCacheKey; t = m.clone(); t.defines = { ...m.defines, MINE: '' }; t.onBeforeCompile = (s, r) => { was.call(m, s, r); s.uniforms.uMine = uMine; }; t.customProgramCacheKey = () => 'mine-' + key.call(m);
  twins.set(m, t); m.addEventListener('dispose', () => t.dispose()); return t;
}
const depth = new THREE.MeshDepthMaterial(); depth.defines = { MINE: '' }; depth.onBeforeCompile = (s) => { s.uniforms.uMine = uMine; };
export function dressMine(root, x, z) { uMine.value.set(x, z); root.traverse((o) => { if (!o.isMesh) return; swapped.push(o, o.material); o.material = twin(o.material); o.customDepthMaterial = depth; }); }
export function undressMine() { for (let i = 0; i < swapped.length; i += 2) { swapped[i].material = swapped[i + 1]; swapped[i].customDepthMaterial = undefined; } swapped.length = 0; }
