// What stands on the map being played: the shops, gates and street things of the city, or the front.
import { WAR } from '../shared/mode.js';
let M; if (WAR) M = await import('./front.js'); else { const [a, b, c] = await Promise.all([import('./rooms.js'), import('./mural.js'), import('./gates.js'), import('./streets.js'), import('./prison.js')]); M = { ...a, ...b, ...c }; }
export const { fireNear, badge, gateState, updateGates, setFlag, updateFront, artillery } = M;
