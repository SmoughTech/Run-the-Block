// The Complex in numbers and names, for the server that runs it and the page that shows it.
// TERM: seconds an arrested gang member serves; a player serves TERM_HUMAN. WORK_T: seconds one shift of work takes a
// player, and WORK_CUT: seconds it takes off the sentence. DRAIN_T: seconds to get the drain cover up. CUFF_T: seconds to
// stabilize and cuff somebody.
export const TERM = 180, TERM_HUMAN = 120, WORK_T = 7, WORK_CUT = 15, DRAIN_T = 12, CUFF_T = 3;
// what is done at each kind of work place: [what the prompt says, what the job is called while it runs]
export const WORK = { tub: ['Do the laundry', 'Doing the laundry'], press: ['Press license plates', 'Pressing license plates'], rock: ['Break rocks', 'Breaking rocks'], stove: ['Cook for the block', 'Cooking for the block'] };
// what a first responder can be on duty as
export const DUTIES = { cop: 'Police officer', emt: 'EMT', guard: 'Prison guard' };
