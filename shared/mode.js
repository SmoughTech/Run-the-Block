// Which game this is. The server decides when it starts, and a page asks it before loading anything else.
// Turf Wars ('turf') is the city; Total Domination ('front') is the war between two armies.
export const MODES = { front: 'Total Domination', turf: 'Turf Wars' };
export const MODE = Object.hasOwn(MODES, globalThis.RTB_MODE || '') ? globalThis.RTB_MODE : 'turf', WAR = MODE === 'front';
