// Which game this is. The server decides when it starts, and a page asks it before loading anything else.
// Turf Wars ('turf') is the city; Total Domination ('front') is the war between two armies.
// The Lab ('lab') is the war's rules in an empty test room, with nobody in it but what is put there.
// Sword and Bow ('blade') is two fortresses at the ends of a valley, and nothing to fight with but a sword and a bow.
export const MODES = { turf: 'Turf Wars', lab: 'Base' }; /* the city, and the Base: a bare room with people, guns, boxes and vehicles and nothing else, for building other games on. It is what The Lab was. Total Domination and Sword and Bow cannot be started */
export const MODE = Object.hasOwn(MODES, globalThis.RTB_MODE || '') ? globalThis.RTB_MODE : 'turf', SANDBOX = MODE === 'lab', BLADE = MODE === 'blade', BARE = SANDBOX || BLADE, THIRD = SANDBOX || BLADE, /* seen from behind, as the city is */ WAR = MODE === 'front' || BARE; /* BARE: the war's rules with none of the war's country */
