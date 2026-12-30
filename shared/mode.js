// Which game this is. The server decides when it starts, and a page asks it before loading anything else.
// Turf Wars ('turf') is the city; Total Domination ('front') is the war between two armies.
// The Lab ('lab') is the war's rules in an empty test room, with nobody in it but what is put there.
// Sword and Bow ('blade') is two fortresses at the ends of a valley, and nothing to fight with but a sword and a bow.
export const MODES = { turf: 'Turf Wars' }; /* the city is the only game now. Total Domination, The Lab and Sword and Bow cannot be started: their code is still here until it has been taken out with the game running */
export const MODE = Object.hasOwn(MODES, globalThis.RTB_MODE || '') ? globalThis.RTB_MODE : 'turf', SANDBOX = MODE === 'lab', BLADE = MODE === 'blade', BARE = SANDBOX || BLADE, WAR = MODE === 'front' || BARE; /* BARE: the war's rules with none of the war's country */
