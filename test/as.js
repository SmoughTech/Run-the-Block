// a character who has worked one class far enough to wear a given outfit
import { chain, cxFor, PATHS } from '../shared/classes.js';
export function as(id) { if (!id) return { o: '', cl: {} }; const C = chain(id); return { o: C[0], cl: { [C[0]]: { x: cxFor([4, 10, 20][C.length - 1]), p: C[1] ? PATHS[C[0]].indexOf(C[1]) : -1 } } }; }
export const beside = (c, side = 1) => ({ x: c.x + Math.cos(c.yaw) * 1.75 * side, z: c.z - Math.sin(c.yaw) * 1.75 * side }); // 1: the driver's side
