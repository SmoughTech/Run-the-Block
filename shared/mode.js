// Which game this is. The server decides when it starts, and a page asks it before loading anything else.
// Turf Wars ('turf') is the city; Total Domination ('front') is the war between two armies.
// The Lab ('lab') is the war's rules in an empty test room, with nobody in it but what is put there.
export const MODES = { front: 'Total Domination', turf: 'Turf Wars', lab: 'The Lab' };
export const MODE = Object.hasOwn(MODES, globalThis.RTB_MODE || '') ? globalThis.RTB_MODE : 'turf', SANDBOX = MODE === 'lab', WAR = MODE === 'front' || SANDBOX;
