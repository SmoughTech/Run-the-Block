// The map that is being played. Everything solid comes from solid.js; the layout comes from the city or from the front.
import { WAR } from './mode.js';
export * from './solid.js';
const M = WAR ? await import('./frontmap.js') : await import('./turfmap.js');
export const { HEX_R, AVE_W, ST_W, NX, NZ, BW, BD, PX, PZ, aveX, stZ, blockX0, blockZ0, PARK, buildings, trees, walls, barriers, dumpsters, hydrants, alleys, TILES, props, pieces, edge, ROOM, spot, tall, high, lookouts, LAB, FURN, BASEFURN, OPEN, LOOKFURN, GARAGE, WING, furn, labSpot, storey, homeOf, DUMMIES, BAGS, machine, SEAT_R, atPost, KEYS, GATE, gates, precinct, roadX, kerbside, clutter, lots, jail, KERB, aimed, newLane, roomOf, inside, roomSpot, garageAt, setGate, tileAt, paved, curbNear, route, streetPoint } = M;
// only at the front
export const { works, roads, ZLIM, zoneOf, fieldTo, onRoad } = M;
