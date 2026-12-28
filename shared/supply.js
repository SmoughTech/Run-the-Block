// Deliveries in the city: which crate goes where. Used by the server to decide and by the page to say so.
import { CRATE_OF } from './frontgame.js';
export const LIQUOR = CRATE_OF['i:liquor'], SUPPLIES = CRATE_OF['i:supplies'];
const DRINKS = /^(BAR|NIGHT CLUB|STRIP CLUB|POOL HALL|HOTEL)$/, FOOD = /^(DINER|PIZZA|DELI|BAGELS|HOT DOGS|FISH MARKET)$/;
// what a business does with a crate: 'liquor' for a case at anywhere that pours, 'food' for a box of supplies at anywhere that cooks
export const takes = (name, crate) => (!name || !crate ? null : crate === LIQUOR && (DRINKS.test(name) || FOOD.test(name)) ? 'liquor' : crate === SUPPLIES && FOOD.test(name) ? 'food' : null);
