// The front has hills. Everything there is placed and moved by its height above the ground it is on, and the graphics card adds
// the height of the ground itself to every corner drawn, read from one small picture of the land. In the city this does nothing.
import * as THREE from 'three';
import { WAR } from '../shared/mode.js';
import { land } from '../shared/city.js';
export const groundY = WAR ? (x, z) => land.at(x, z) : () => 0;
export const rideY = WAR ? (x, z) => land.ride(x, z) : () => 0; // under a wheel: the ground, or the deck of a bridge
if (WAR) {
  const L = await import('../shared/land.js'), fine = !!document.createElement('canvas').getContext('webgl2')?.getExtension('OES_texture_float_linear'), half = fine ? new Float32Array(L.H) : new Uint16Array(L.H.length); if (!fine) for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(L.H[i]); // whole numbers of 32 bits where the card can blend them: at 16, ground 40 m up comes in steps of 3 cm
  const t = new THREE.DataTexture(half, L.NX, L.NZ, THREE.RedFormat, fine ? THREE.FloatType : THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; const c = THREE.ShaderChunk, f = (n) => n.toFixed(1), u = { value: t };
  c.common += `\n#ifndef LIFT\n#define LIFT\nuniform sampler2D uLand;\nfloat landLift(vec2 p) { return texture2D(uLand, (p - vec2(${f(L.X0)}, ${f(L.Z0)})) / ${f(L.Q)} / vec2(${f(L.NX)}, ${f(L.NZ)}) + 0.5 / vec2(${f(L.NX)}, ${f(L.NZ)})).r; }\n#endif\n`;
  const put = (k, a, b) => { if (!c[k].includes(a)) throw new Error('lift: ' + k); c[k] = c[k].replace(a, b); };
  put('project_vertex', 'mvPosition = modelViewMatrix * mvPosition;', 'mvPosition = modelMatrix * mvPosition; mvPosition.y += landLift(mvPosition.xz); mvPosition = viewMatrix * mvPosition;');
  put('worldpos_vertex', 'worldPosition = modelMatrix * worldPosition;', 'worldPosition = modelMatrix * worldPosition; worldPosition.y += landLift(worldPosition.xz);');
  for (const k in THREE.ShaderLib) { const s = THREE.ShaderLib[k]; if (k === 'sprite') s.vertexShader = s.vertexShader.replace('vec4 mvPosition = modelViewMatrix[ 3 ];', 'vec4 mvPosition = viewMatrix * ( modelMatrix[ 3 ] + vec4( 0.0, landLift( modelMatrix[ 3 ].xz ), 0.0, 0.0 ) );'); if (s.vertexShader.includes('project_vertex') || k === 'sprite') s.uniforms.uLand = u; }
  const was = THREE.Frustum.prototype.intersectsSphere, q = new THREE.Sphere(); THREE.Frustum.prototype.intersectsSphere = function (s) { q.center.copy(s.center); q.center.y += L.landAt(s.center.x, s.center.z); q.radius = s.radius * 1.35 + 9; return was.call(this, q); };
}
